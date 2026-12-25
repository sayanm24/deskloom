#![windows_subsystem = "windows"]
mod audio;
mod config;
mod desktop;
mod ani;
mod input;
mod pack;
mod pointer;
mod stats;
mod stream;
mod update;

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use config::{Config, Hotkeys};
use desktop::Mon;
use rand::seq::SliceRandom;
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering::Relaxed},
        Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Listener, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Every webview in the app must use identical arguments or WebView2 refuses to start the next one.
const WEB_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion \
--autoplay-policy=no-user-gesture-required --disable-background-timer-throttling \
--disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
/// tools/smoke.ps1 puts a port in DESKLOOM_DEBUG so the self-test can look inside the pages.
/// The faster graphics card, on PCs that have two. Read once at the start, because the arguments must never differ.
static FAST_GPU: AtomicBool = AtomicBool::new(true);
fn web_args() -> String {
    let base = if FAST_GPU.load(Relaxed) { format!("{WEB_ARGS} --force_high_performance_gpu") } else { WEB_ARGS.to_string() };
    let port = std::env::var("DESKLOOM_DEBUG").ok().and_then(|p| p.parse::<u16>().ok());
    port.map_or(base.clone(), |p| format!("{base} --remote-debugging-port={p}"))
}

#[derive(Clone, Serialize)]
pub struct Wall {
    pub label: String,
    pub hwnd: isize,
    pub mon: Mon,
    pub paused: bool,
}

#[derive(Default)]
pub struct Shared {
    pub cfg: Mutex<Config>,
    pub walls: Mutex<Vec<Wall>>,
    user_paused: AtomicBool,
    generation: AtomicU32,
    rotated: Mutex<Option<Instant>>,
    keys: Mutex<Option<Hotkeys>>,
    cursor: Mutex<Option<config::CursorSet>>,
    pet_lock: Mutex<()>,
    notice: Mutex<Option<String>>,
    /// Why wallpapers are paused, in words for the panel.
    status: Mutex<String>,
}

fn data_dir(app: &AppHandle) -> PathBuf {
    app.path().app_data_dir().expect("app data folder")
}
fn cfg_path(app: &AppHandle) -> PathBuf {
    data_dir(app).join("config.json")
}

/// Tell the panel about a problem the user can act on.
fn notice(app: &AppHandle, msg: impl Into<String>) {
    let msg = msg.into();
    *app.state::<Shared>().notice.lock().unwrap() = Some(msg.clone());
    let _ = app.emit("notice", msg);
}

/// Let the webviews read only files that are in the library.
fn allow_library(app: &AppHandle, c: &Config) {
    let scope = app.asset_protocol_scope();
    let _ = scope.allow_directory(data_dir(app).join("library"), true);
    for i in &c.library {
        match i.kind.as_str() {
            "video" | "image" => {
                let _ = scope.allow_file(&i.src);
            }
            "web" if !i.src.starts_with("http") => {
                if let Some(d) = Path::new(&i.src).parent() {
                    let _ = scope.allow_directory(d, true);
                }
            }
            _ => {}
        }
    }
}

/// Single place where settings change: store, save, notify windows, apply side effects.
fn update(app: &AppHandle, f: impl FnOnce(&mut Config)) {
    let sh = app.state::<Shared>();
    let c = {
        let mut g = sh.cfg.lock().unwrap();
        f(&mut g);
        g.clone()
    };
    if let Err(e) = c.save(&cfg_path(app)) {
        notice(app, format!("Settings could not be saved: {e}"));
    }
    // The windows first: nothing below may delay a new wallpaper.
    allow_library(app, &c);
    let _ = app.emit("config", &c);
    apply(app, &c);
}

fn apply(app: &AppHandle, c: &Config) {
    let sh = app.state::<Shared>();
    allow_library(app, c);
    input::VOLUME.store(c.extras.taskbar_volume, Relaxed);
    input::ICONS.store(c.extras.taskbar_icons, Relaxed);
    input::PET.store(c.extras.pet, Relaxed);
    input::EXACT.store(c.extras.pet_exact, Relaxed);
    let e = &c.extras;
    stream::KEYS.store(e.pet_stream_keys, Relaxed);
    stream::pet(json!({ "kind": e.pet_kind, "color": e.pet_color, "name": e.pet_name, "showName": e.pet_show_name, "desk": e.pet_desk, "face": e.pet_face, "accent": e.pet_accent,
        "feelings": e.pet_feelings, "patience": e.pet_patience, "tired": e.pet_tired, "woken": e.pet_woken, "nap": e.pet_nap, "lively": e.pet_lively, "talk": e.pet_talk, "mouse": e.pet_mouse, "left": e.pet_left, "right": e.pet_right }).to_string());
    if !e.pet_stream {
        stream::stop();
    } else if !e.pet_token.is_empty() {
        start_stream(app, &e.pet_token);
    }
    let keys: Vec<String> = desktop::monitors().into_iter().map(|m| m.key).collect();
    audio::WANT.store(c.wants_audio(&keys), Relaxed);

    let mut cur = sh.cursor.lock().unwrap();
    if *cur != c.extras.cursor {
        if let Err(e) = pointer::apply(app, c.extras.cursor.as_ref()) {
            notice(app, e);
        }
        *cur = c.extras.cursor.clone();
    }
    drop(cur);

    let auto = app.autolaunch();
    if auto.is_enabled().unwrap_or(false) != c.settings.autostart {
        let r = if c.settings.autostart { auto.enable() } else { auto.disable() };
        if let Err(e) = r {
            notice(app, format!("Start with Windows could not be changed: {e}"));
        }
    }

    let mut keys = sh.keys.lock().unwrap();
    if keys.as_ref() != Some(&c.settings.hotkeys) {
        *keys = Some(c.settings.hotkeys.clone());
        drop(keys);
        bind_keys(app, &c.settings.hotkeys);
    }
}

fn bind_keys(app: &AppHandle, k: &Hotkeys) {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let list: [(&str, fn(&AppHandle)); 3] = [(&k.next, next), (&k.pause, toggle_pause), (&k.mute, toggle_mute)];
    for (s, f) in list {
        if s.trim().is_empty() {
            continue;
        }
        let r = gs.on_shortcut(s, move |app, _, ev| {
            if ev.state == ShortcutState::Pressed {
                let app = app.clone();
                thread::spawn(move || f(&app));
            }
        });
        if r.is_err() {
            notice(app, format!("{s} is taken by another app. Pick a different shortcut in Settings."));
        }
    }
}

fn next(app: &AppHandle) {
    *app.state::<Shared>().rotated.lock().unwrap() = Some(Instant::now());
    let mons = desktop::monitors();
    update(app, |c| rotate(c, &mons.iter().map(|m| m.key.clone()).collect::<Vec<_>>()));
}

fn rotate(c: &mut Config, keys: &[String]) {
    let mut pool: Vec<String> = c.library.iter().filter(|i| i.rot).map(|i| i.id.clone()).collect();
    if pool.is_empty() {
        pool = c.library.iter().map(|i| i.id.clone()).collect();
    }
    if pool.is_empty() {
        return;
    }
    let mut shared: Option<String> = None;
    for k in keys {
        let cur = c.item_for(k).map(|i| i.id.clone());
        let pick = if let (true, Some(s)) = (c.span, &shared) {
            s.clone()
        } else if c.playlist.shuffle {
            let other: Vec<_> = pool.iter().filter(|p| Some(*p) != cur.as_ref()).collect();
            other.choose(&mut rand::thread_rng()).map(|s| s.to_string()).unwrap_or(pool[0].clone())
        } else {
            let at = cur.and_then(|c| pool.iter().position(|p| *p == c));
            pool[at.map_or(0, |i| (i + 1) % pool.len())].clone()
        };
        shared = Some(pick.clone());
        c.screens.insert(k.clone(), pick);
    }
}

fn toggle_pause(app: &AppHandle) {
    let sh = app.state::<Shared>();
    let v = !sh.user_paused.load(Relaxed);
    sh.user_paused.store(v, Relaxed);
    refresh_pause(app);
    let _ = app.emit("user-paused", v);
}

fn toggle_mute(app: &AppHandle) {
    update(app, |c| c.settings.muted = !c.settings.muted);
}

fn refresh_pause(app: &AppHandle) {
    let sh = app.state::<Shared>();
    let (mode, battery) = {
        let c = sh.cfg.lock().unwrap();
        (c.settings.pause.clone(), c.settings.battery)
    };
    let user = sh.user_paused.load(Relaxed);
    let batt = battery && desktop::on_battery();
    let all = user || batt;
    let why = if user { "Paused" } else if batt { "Paused on battery" } else { "" };
    let mut st = sh.status.lock().unwrap();
    if *st != why {
        *st = why.into();
        let _ = app.emit("status", why);
    }
    drop(st);
    let mut walls = sh.walls.lock().unwrap();
    let mons: Vec<Mon> = walls.iter().map(|w| w.mon.clone()).collect();
    let cov = desktop::covered(&mons, &mode);
    for (w, c) in walls.iter_mut().zip(cov) {
        let p = all || c;
        if p != w.paused {
            w.paused = p;
            let _ = app.emit_to(w.label.as_str(), "paused", p);
        }
    }
}

fn build_walls(app: &AppHandle, mons: Vec<Mon>) {
    let sh = app.state::<Shared>();
    let old: Vec<Wall> = std::mem::take(&mut *sh.walls.lock().unwrap());
    for w in old {
        if let Some(x) = app.get_webview_window(&w.label) {
            let _ = x.destroy();
        }
    }
    let g = sh.generation.fetch_add(1, Relaxed);
    for (i, m) in mons.into_iter().enumerate() {
        let label = format!("wall-{g}-{i}");
        // Registered first: the page asks for its monitor as soon as it loads.
        sh.walls.lock().unwrap().push(Wall { label: label.clone(), hwnd: 0, mon: m.clone(), paused: false });
        let built = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("wall.html".into()))
            .title("DeskLoom wallpaper")
            .decorations(false)
            .shadow(false)
            .resizable(false)
            .skip_taskbar(true)
            .focused(false)
            .visible(false)
            .additional_browser_args(&web_args())
            .build();
        let res = built.map_err(|e| e.to_string()).and_then(|w| {
            let h = w.hwnd().map_err(|e| e.to_string())?.0 as isize;
            if let Some(x) = sh.walls.lock().unwrap().iter_mut().find(|x| x.label == label) {
                x.hwnd = h;
            }
            desktop::attach(h, &m)
        });
        if let Err(e) = res {
            notice(app, format!("Wallpaper could not start on {}: {e}", m.key));
        }
    }
    let _ = app.emit("monitors", desktop::monitors());
}

/// Watches for monitor changes, Explorer restarts, covering windows and the rotation timer.
fn supervise(app: AppHandle) {
    let sh = app.state::<Shared>();
    let mut fails = 0u32;
    *sh.rotated.lock().unwrap() = Some(Instant::now());
    loop {
        let mons = desktop::monitors();
        let (same, alive) = {
            let w = sh.walls.lock().unwrap();
            (w.len() == mons.len() && w.iter().zip(&mons).all(|(a, b)| a.mon == *b), w.iter().all(|w| desktop::alive(w.hwnd)))
        };
        if !mons.is_empty() && (!same || !alive) {
            // Back off if Explorer is still starting up.
            thread::sleep(Duration::from_millis(300 * fails.min(20) as u64));
            build_walls(&app, desktop::monitors());
            fails += 1;
        } else {
            fails = 0;
        }
        refresh_pause(&app);
        pointer::sync(&app);
        let due = {
            let c = sh.cfg.lock().unwrap();
            let r = sh.rotated.lock().unwrap();
            c.playlist.on && r.is_some_and(|t| t.elapsed() >= Duration::from_secs(c.playlist.minutes.max(1) as u64 * 60))
        };
        if due {
            next(&app);
        }
        // Look more often while something stands still, so that it moves again the moment it can be seen.
        let still = sh.walls.lock().unwrap().iter().any(|w| w.paused);
        thread::sleep(Duration::from_millis(if still { 200 } else { 600 }));
    }
}

fn show_panel(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("panel") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        return;
    }
    let app = app.clone();
    // Building a window inside an event handler deadlocks WebView2, so do it on a thread.
    thread::spawn(move || {
        let w = WebviewWindowBuilder::new(&app, "panel", WebviewUrl::App("index.html".into()))
            .title("DeskLoom")
            .inner_size(1240.0, 780.0)
            .min_inner_size(960.0, 620.0)
            .center()
            .theme(Some(tauri::Theme::Dark))
            .background_color(tauri::window::Color(28, 34, 51, 255))
            .additional_browser_args(&web_args())
            .build();
        // Closing the panel frees its memory; wallpapers and the tray icon keep running.
        drop(w);
    });
}

fn start_stream(app: &AppHandle, token: &str) -> Option<u16> {
    let a = app.clone();
    stream::start(token.to_string(), move |p| a.asset_resolver().get(p.to_string()).map(|x| (x.bytes, x.mime_type)))
}

fn sync_pet(app: &AppHandle) {
    /// Where the pet's feet are inside its window, so it grows from the ground up and never jumps.
    static FEET: Mutex<Option<(f64, f64)>> = Mutex::new(None);
    let sh = app.state::<Shared>();
    let _one = sh.pet_lock.lock().unwrap();
    let e = sh.cfg.lock().unwrap().extras.clone();
    let s = e.pet_size.clamp(0.35, 4.0);
    let (l, _, bw, bh) = e.pet_box();
    let (w0, h0) = ((bw * s).round(), (bh * s).round());
    let feet = (-l * s, h0);
    let old = FEET.lock().unwrap().replace(feet);
    match (e.pet, app.get_webview_window("pet")) {
        (true, Some(w)) => {
            if old == Some(feet) {
                return;
            }
            if let (Some(o), Ok(p), Ok(k)) = (old, w.outer_position(), w.scale_factor()) {
                let _ = w.set_position(tauri::PhysicalPosition::new(p.x + ((o.0 - feet.0) * k) as i32, p.y + ((o.1 - feet.1) * k) as i32));
            }
            let _ = w.set_size(tauri::LogicalSize::new(w0, h0));
        }
        (true, None) => {
            let m = desktop::monitors().into_iter().next();
            let (x, y) = e.pet_pos.or(m.map(|m| (m.x + m.w - (w0 * m.scale) as i32 - 24, m.y + m.h - ((h0 + 60.0) * m.scale) as i32))).unwrap_or((200, 200));
            let w = WebviewWindowBuilder::new(app, "pet", WebviewUrl::App("pet.html".into()))
                .title("DeskLoom pet")
                .inner_size(w0, h0)
                .transparent(true)
                .decorations(false)
                .shadow(false)
                .resizable(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .focused(false)
                .additional_browser_args(&web_args())
                .build();
            match w {
                Ok(w) => {
                    let _ = w.set_position(tauri::PhysicalPosition::new(x, y));
                }
                Err(e) => notice(app, format!("The pet could not start: {e}")),
            }
        }
        (false, Some(w)) => {
            let _ = w.destroy();
        }
        _ => {}
    }
}

/// Tells the pet whether a song is playing. It also gets the real beat while a visualizer listens to the sound anyway;
/// otherwise it keeps its own rhythm, so nothing listens just for the pet.
fn pet_music(app: AppHandle) {
    static SONG: AtomicBool = AtomicBool::new(false);
    fn tell(app: &AppHandle, on: bool, beat: bool) {
        let v = json!({ "on": on, "beat": beat });
        stream::send("music", &v.to_string());
        let _ = app.emit_to("pet", "music", v);
    }
    let (a, bass) = (app.clone(), Mutex::new((0f32, Instant::now())));
    app.listen_any("audio", move |e| {
        if !SONG.load(Relaxed) {
            return;
        }
        let Ok(b) = serde_json::from_str::<Vec<f32>>(e.payload()) else { return };
        let now = b.iter().take(9).sum::<f32>() / 9.0;
        let mut l = bass.lock().unwrap();
        if now > l.0 * 1.15 + 0.03 && l.1.elapsed() > Duration::from_millis(260) {
            l.1 = Instant::now();
            tell(&a, true, true);
        }
        l.0 += (now - l.0) * 0.12;
    });
    let mut known = String::new();
    loop {
        let e = app.state::<Shared>().cfg.lock().unwrap().extras.clone();
        let on = e.pet_music && (e.pet || e.pet_stream) && {
            let s = tauri::async_runtime::block_on(stats::now_playing(known.clone())).unwrap_or_default();
            known = format!("{}|{}", s["title"].as_str().unwrap_or(""), s["artist"].as_str().unwrap_or(""));
            s["playing"] == true
        };
        if SONG.swap(on, Relaxed) || on {
            tell(&app, on, false);
        }
        thread::sleep(Duration::from_secs(3));
    }
}

fn quit(app: &AppHandle) {
    if input::ICONS.load(Relaxed) && !desktop::icons_visible() {
        desktop::toggle_icons();
    }
    pointer::leave(app);
    desktop::restore_wallpaper();
    app.exit(0);
}

// ---------- commands ----------

#[tauri::command]
fn get_state(app: AppHandle) -> Value {
    let sh = app.state::<Shared>();
    let c = sh.cfg.lock().unwrap().clone();
    let n = sh.notice.lock().unwrap().take();
    json!({ "config": c, "monitors": desktop::monitors(), "paused": sh.user_paused.load(Relaxed),
            "notice": n, "status": *sh.status.lock().unwrap(), "version": env!("CARGO_PKG_VERSION") })
}

#[tauri::command]
fn wall_info(app: AppHandle, window: WebviewWindow) -> Value {
    let sh = app.state::<Shared>();
    let walls = sh.walls.lock().unwrap();
    let me = walls.iter().find(|w| w.label == window.label());
    json!({ "wall": me, "all": walls.iter().map(|w| w.mon.clone()).collect::<Vec<_>>(), "config": *sh.cfg.lock().unwrap() })
}

/// The panel is showing this wallpaper: let the screens get it ready, so that it starts at once when it is chosen.
#[tauri::command]
fn prepare(app: AppHandle, id: Option<String>, keys: Vec<String>) {
    let _ = app.emit("prepare", json!({ "id": id, "keys": keys }));
}

/// A screen says that its new wallpaper is there and moving, or why not.
#[tauri::command]
fn wall_ready(app: AppHandle, id: String, key: String, error: Option<String>) {
    let _ = app.emit_to("panel", "wall-ready", json!({ "id": id, "key": key, "error": error }));
}

/// Wallpaper packs waiting in the folders where downloads usually end up. Only looks at the list of names inside each zip.
#[tauri::command]
async fn find_packs(app: AppHandle) -> Vec<Value> {
    let p = app.path();
    [p.download_dir(), p.desktop_dir(), p.document_dir()].into_iter().flatten().flat_map(|d| pack::look(&d)).collect()
}

/// Scrolling over the pet resizes it.
#[tauri::command]
async fn pet_size(app: AppHandle, size: f64) {
    update(&app, |c| c.extras.pet_size = size.clamp(0.35, 4.0));
    sync_pet(&app);
}

/// The address OBS opens. It stays the same, so the source only has to be added once.
#[tauri::command]
async fn stream_link(app: AppHandle) -> Result<String, String> {
    let mut token = app.state::<Shared>().cfg.lock().unwrap().extras.pet_token.clone();
    if token.is_empty() {
        token = format!("{:032x}", rand::random::<u128>());
        let t = token.clone();
        update(&app, move |c| c.extras.pet_token = t);
    }
    let port = start_stream(&app, &token).ok_or("No free port was found for the stream link.")?;
    Ok(format!("http://127.0.0.1:{port}/{token}/"))
}

#[tauri::command]
async fn save_config(app: AppHandle, config: Config) {
    update(&app, |c| {
        // The pet window owns its position; the panel's copy may be old.
        let (pos, token) = (c.extras.pet_pos, std::mem::take(&mut c.extras.pet_token));
        *c = config;
        c.extras.pet_pos = pos;
        c.extras.pet_token = token;
    });
    sync_pet(&app);
    refresh_pause(&app);
}

#[tauri::command]
async fn control(app: AppHandle, action: String) {
    match action.as_str() {
        "next" => next(&app),
        "pause" => toggle_pause(&app),
        "mute" => toggle_mute(&app),
        "icons" => desktop::toggle_icons(),
        "play" => input::media_key(windows::Win32::UI::Input::KeyboardAndMouse::VK_MEDIA_PLAY_PAUSE),
        "track-next" => input::media_key(windows::Win32::UI::Input::KeyboardAndMouse::VK_MEDIA_NEXT_TRACK),
        "track-back" => input::media_key(windows::Win32::UI::Input::KeyboardAndMouse::VK_MEDIA_PREV_TRACK),
        "quit" => quit(&app),
        _ => {}
    }
}

#[tauri::command]
async fn toggle_todo(app: AppHandle, id: String) {
    update(&app, |c| {
        if let Some(t) = c.todos.iter_mut().find(|t| t.id == id) {
            t.done = !t.done;
        }
    });
}

/// Classify picked or dropped files and let the panel preview them.
#[tauri::command]
fn inspect_paths(app: AppHandle, paths: Vec<String>) -> Vec<Value> {
    paths
        .into_iter()
        .map(|p| {
            let path = Path::new(&p);
            let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
            let kind = match ext.as_str() {
                "mp4" | "webm" | "mov" | "m4v" => "video",
                "jpg" | "jpeg" | "png" | "webp" | "gif" | "avif" | "bmp" => "image",
                "html" | "htm" => "web",
                "zip" => "pack",
                _ => "",
            };
            if (kind == "video" || kind == "image") && path.is_file() {
                let _ = app.asset_protocol_scope().allow_file(path);
            }
            json!({ "path": p, "kind": kind, "name": path.file_stem().and_then(|s| s.to_str()).unwrap_or("Wallpaper") })
        })
        .collect()
}

/// Pictures and videos directly inside a folder the user picked.
#[tauri::command]
async fn list_folder(path: String) -> Vec<String> {
    let ok = ["mp4", "webm", "mov", "m4v", "jpg", "jpeg", "png", "webp", "gif", "avif", "bmp"];
    let mut v: Vec<String> = fs::read_dir(path)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file() && p.extension().and_then(|e| e.to_str()).is_some_and(|e| ok.contains(&e.to_lowercase().as_str())))
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
    v.sort();
    v.truncate(200);
    v
}

fn library_file(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    if name.is_empty() || name.len() > 80 || !name.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) || name.contains("..") {
        return Err("Bad file name".into());
    }
    let d = data_dir(app).join("library");
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d.join(name))
}

#[tauri::command]
async fn save_asset(app: AppHandle, name: String, data: String) -> Result<String, String> {
    let p = library_file(&app, &name)?;
    fs::write(&p, B64.decode(data).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().into())
}

/// Adds the living pictures in a zip to the library folder.
#[tauri::command]
async fn import_pack(app: AppHandle, path: String) -> Result<Vec<Value>, String> {
    pack::import(Path::new(&path), &data_dir(&app).join("library"), None)
}

/// Removes files DeskLoom made itself. The user's own originals are never touched.
#[tauri::command]
async fn delete_assets(app: AppHandle, names: Vec<String>) {
    for n in names {
        if let Ok(p) = library_file(&app, &n) {
            if p.is_dir() {
                pack::remove(&data_dir(&app).join("library"), &n);
            } else {
                let _ = fs::remove_file(p);
            }
        }
    }
}

#[tauri::command]
async fn set_lock_image(app: AppHandle, data: String) -> Result<(), String> {
    // A new name each time: Windows ignores a changed file with the same path.
    let sh = app.state::<Shared>();
    let n = sh.generation.fetch_add(1, Relaxed) % 2;
    let p = library_file(&app, &format!("lock-{n}.jpg"))?;
    fs::write(&p, B64.decode(data).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let r = desktop::set_lock_screen(&p.to_string_lossy());
    if let Err(e) = &r {
        notice(&app, e.clone());
    }
    r
}

#[tauri::command]
async fn fetch_feed(url: String) -> Result<String, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("The news address must start with https://".into());
    }
    let r = ureq::get(&url).timeout(Duration::from_secs(12)).set("User-Agent", "DeskLoom/0.1").call().map_err(|e| e.to_string())?;
    let mut s = Vec::new();
    r.into_reader().take(2_000_000).read_to_end(&mut s).map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&s).into())
}

#[tauri::command]
fn open_url(url: String) {
    desktop::open_url(&url);
}

fn main() {
    if pointer::is_guard() {
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_panel(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .manage(Shared::default())
        .invoke_handler(tauri::generate_handler![
            get_state, wall_info, wall_ready, prepare, find_packs, save_config, pet_size, stream_link, control, toggle_todo, inspect_paths, save_asset, delete_assets, import_pack,
            set_lock_image, fetch_feed, open_url, list_folder, stats::system_stats, stats::now_playing, pointer::set_pointer, pointer::read_pointer,
            update::app::update_status, update::app::update_check, update::app::update_seen, update::app::update_wallpapers, update::app::update_get, update::app::update_cancel, update::app::update_install
        ])
        .on_window_event(|w, e| {
            if let (WindowEvent::Moved(p), "pet") = (e, w.label()) {
                // Minimizing reports a far off-screen position; ignore it.
                if p.x > -30000 {
                    w.app_handle().state::<Shared>().cfg.lock().unwrap().extras.pet_pos = Some((p.x, p.y));
                }
            }
        })
        .setup(|app| {
            let h = app.handle().clone();
            let c = Config::load(&cfg_path(&h));
            FAST_GPU.store(c.settings.gpu != "saver", Relaxed);
            *app.state::<Shared>().cfg.lock().unwrap() = c.clone();
            apply(&h, &c);

            let open = MenuItem::with_id(app, "open", "Open DeskLoom", true, None::<&str>)?;
            let nx = MenuItem::with_id(app, "next", "Next wallpaper", true, None::<&str>)?;
            let pa = MenuItem::with_id(app, "pause", "Pause or resume", true, None::<&str>)?;
            let mu = MenuItem::with_id(app, "mute", "Mute or unmute", true, None::<&str>)?;
            let up = MenuItem::with_id(app, "updates", "Check for updates", true, None::<&str>)?;
            let q = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &nx, &pa, &mu, &PredefinedMenuItem::separator(app)?, &up, &q])?;
            TrayIconBuilder::with_id("main")
                .icon(app.default_window_icon().cloned().expect("icon"))
                .tooltip("DeskLoom")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "open" => show_panel(app),
                    "quit" => quit(app),
                    "updates" => update::app::from_tray(app),
                    id => {
                        let f: fn(&AppHandle) = match id {
                            "next" => next,
                            "pause" => toggle_pause,
                            _ => toggle_mute,
                        };
                        let app = app.clone();
                        thread::spawn(move || f(&app));
                    }
                })
                .on_tray_icon_event(|t, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        show_panel(t.app_handle());
                    }
                })
                .build(app)?;

            input::spawn(h.clone());
            pointer::spawn(h.clone());
            audio::spawn(h.clone());
            let p = h.clone();
            thread::spawn(move || pet_music(p));
            update::app::spawn(h.clone(), up);
            let s = h.clone();
            thread::spawn(move || {
                sync_pet(&s);
                supervise(s)
            });
            if !std::env::args().any(|a| a == "--hidden") {
                show_panel(&h);
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("DeskLoom could not start")
        .run(|app, e| match e {
            // Closing the last window must not end the app; only Quit does (it sets a code).
            tauri::RunEvent::ExitRequested { api, code: None, .. } => api.prevent_exit(),
            tauri::RunEvent::Exit => {
                pointer::leave(app);
                let c = app.state::<Shared>().cfg.lock().unwrap().clone();
                let _ = c.save(&cfg_path(app));
            }
            _ => {}
        });
}
