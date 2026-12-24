//! The mouse pointer. The panel draws the pictures; this makes real pointer files of them, puts them on every role,
//! puts them back when Windows drops them, and always gives the user's own pointers back, even after a crash.
//! Also the see-through windows for trails and click effects.
use crate::{
    ani,
    config::{CursorSet, Trail},
    desktop::{self, Mon},
    Shared,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    ffi::c_void,
    fs,
    mem::size_of,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Child, Command},
    sync::{
        atomic::{AtomicIsize, Ordering::Relaxed},
        Mutex,
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{ipc::InvokeBody, AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use windows::{
    core::{w, HSTRING},
    Win32::{
        Foundation::*,
        System::{LibraryLoader::GetModuleHandleW, Threading::*},
        UI::{Input::*, WindowsAndMessaging::*},
    },
};

/// Undocumented but stable: the handwriting pen. Windows versions without it simply refuse.
const OCR_NWPEN: SYSTEM_CURSOR_ID = SYSTEM_CURSOR_ID(32631);
const ROLES: [(&str, SYSTEM_CURSOR_ID); 15] = [
    ("arrow", OCR_NORMAL),
    ("hand", OCR_HAND),
    ("text", OCR_IBEAM),
    ("wait", OCR_WAIT),
    ("work", OCR_APPSTARTING),
    ("help", OCR_HELP),
    ("cross", OCR_CROSS),
    ("move", OCR_SIZEALL),
    ("ns", OCR_SIZENS),
    ("we", OCR_SIZEWE),
    ("nwse", OCR_SIZENWSE),
    ("nesw", OCR_SIZENESW),
    ("no", OCR_NO),
    ("up", OCR_UP),
    ("pen", OCR_NWPEN),
];

fn folder(app: &AppHandle) -> PathBuf {
    crate::data_dir(app).join("pointers")
}

/// Back to the user's own pointer scheme.
pub fn reset() {
    unsafe {
        let _ = SystemParametersInfoW(SPI_SETCURSORS, 0, None, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0));
    }
}

/// Puts a set on, or takes it off. While one is on, a small helper process waits to undo it should DeskLoom die.
pub fn apply(app: &AppHandle, set: Option<&CursorSet>) -> Result<(), String> {
    let (dir, mark) = (folder(app), folder(app).join("on"));
    let Some(set) = set else {
        reset();
        guard(false);
        let _ = fs::remove_file(mark);
        return Ok(());
    };
    let from = if set.stamp.is_empty() { from_0_3(&dir, set)? } else { dir.join(clean(&set.stamp)?) };
    let files: Vec<_> = ROLES
        .iter()
        .filter_map(|(name, id)| ["ani", "cur"].iter().map(|e| from.join(format!("{name}.{e}"))).find(|p| p.is_file()).map(|p| (p, *id)))
        .collect();
    if !files.iter().any(|(_, id)| *id == OCR_NORMAL) {
        return Err("The pointer files are missing. Choose the pointer again.".into());
    }
    guard(true);
    let _ = fs::write(mark, "");
    if files.len() < ROLES.len() {
        reset(); // roles this set doesn't have must not keep the last set's pictures
    }
    for (p, id) in files {
        put(&p, id).or_else(|e| if id == OCR_NORMAL { Err(e) } else { Ok(()) })?;
    }
    // Only the set in use is kept.
    for d in fs::read_dir(&dir).into_iter().flatten().flatten().map(|d| d.path()).filter(|d| d.is_dir() && *d != from) {
        let _ = fs::remove_dir_all(d);
    }
    Ok(())
}

fn put(p: &Path, id: SYSTEM_CURSOR_ID) -> Result<(), String> {
    let n = ani::size(&fs::read(p).map_err(|e| e.to_string())?).unwrap_or(0) as i32;
    unsafe {
        let h = LoadImageW(None, &HSTRING::from(p), IMAGE_CURSOR, n, n, LR_LOADFROMFILE).map_err(|e| format!("Windows could not read the pointer: {}", e.message()))?;
        // SetSystemCursor owns the handle from here on and frees it.
        SetSystemCursor(HCURSOR(h.0), id).map_err(|e| format!("Windows refused the pointer: {}", e.message()))
    }
}

fn clean(s: &str) -> Result<&str, String> {
    if !s.is_empty() && s.len() < 40 && s.chars().all(|c| c.is_ascii_alphanumeric()) { Ok(s) } else { Err("Bad pointer name".into()) }
}

/// Settings from 0.3 hold the arrow and the hand themselves instead of naming files.
fn from_0_3(dir: &Path, set: &CursorSet) -> Result<PathBuf, String> {
    let d = dir.join("old");
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    for (role, c) in [("arrow", &set.arrow), ("work", &set.arrow), ("hand", &set.hand)] {
        let Some(c) = c else { continue };
        let px = B64.decode(&c.rgba).map_err(|e| e.to_string())?;
        if !(16..=256).contains(&c.size) || px.len() != (c.size * c.size * 4) as usize || c.hx >= c.size || c.hy >= c.size {
            return Err("Pointer picture has the wrong size".into());
        }
        fs::write(d.join(format!("{role}.cur")), ani::cur(c.size, c.hx, c.hy, &px)).map_err(|e| e.to_string())?;
    }
    Ok(d)
}

#[derive(Deserialize)]
struct Part {
    role: String,
    px: u32,
    hx: u32,
    hy: u32,
    /// 1/60 s per frame; one entry for a still picture
    ticks: Vec<u32>,
}

/// The panel's pictures as one block: length of the list, the list as JSON, then all pixels. Returns the name of the new set.
#[tauri::command]
pub async fn set_pointer(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let b = raw(&request)?;
    let bad = || "The pointer pictures did not arrive whole".to_string();
    let n = b.get(..4).map(|x| u32::from_le_bytes([x[0], x[1], x[2], x[3]]) as usize).ok_or_else(bad)?;
    let parts: Vec<Part> = serde_json::from_slice(b.get(4..4 + n).ok_or_else(bad)?).map_err(|e| e.to_string())?;
    let stamp = format!("p{:x}", SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis()));
    let dir = folder(&app).join(&stamp);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut at = 4 + n;
    for p in parts {
        let one = (p.px * p.px * 4) as usize;
        if !ROLES.iter().any(|r| r.0 == p.role) || !(16..=256).contains(&p.px) || p.hx >= p.px || p.hy >= p.px || !(1..=240).contains(&p.ticks.len()) {
            return Err("Pointer picture has the wrong size".into());
        }
        let all = b.get(at..at + one * p.ticks.len()).ok_or_else(bad)?;
        at += all.len();
        let (ext, file) = match p.ticks.len() {
            1 => ("cur", ani::cur(p.px, p.hx, p.hy, all)),
            _ => ("ani", ani::ani(p.px, p.hx, p.hy, &all.chunks_exact(one).collect::<Vec<_>>(), &p.ticks)),
        };
        fs::write(dir.join(format!("{}.{ext}", p.role)), file).map_err(|e| format!("The pointer could not be saved: {e}"))?;
    }
    Ok(stamp)
}

/// Opens a .cur or .ani file the user picked, for the panel.
#[tauri::command]
pub async fn read_pointer(request: tauri::ipc::Request<'_>) -> Result<Value, String> {
    let a = ani::read(&raw(&request)?)?;
    let f: Vec<_> = a.frames.iter().map(|f| json!({ "w": f.w, "h": f.h, "hx": f.hx, "hy": f.hy, "png": f.png, "data": B64.encode(&f.data) })).collect();
    Ok(json!({ "frames": f, "ms": a.ms }))
}

fn raw(r: &tauri::ipc::Request<'_>) -> Result<Vec<u8>, String> {
    match r.body() {
        InvokeBody::Raw(b) => Ok(b.clone()),
        // The slower road Tauri takes when its fast one is blocked.
        InvokeBody::Json(v) => serde_json::from_value(v.clone()).map_err(|e| e.to_string()),
    }
}

// ---------- never leave a strange pointer behind ----------

static GUARD: Mutex<Option<Child>> = Mutex::new(None);

fn guard(on: bool) {
    let mut g = GUARD.lock().unwrap();
    let alive = g.as_mut().is_some_and(|c| matches!(c.try_wait(), Ok(None)));
    if on && !alive {
        *g = std::env::current_exe().ok().and_then(|exe| {
            Command::new(exe).args(["--pointer-guard", &std::process::id().to_string()]).creation_flags(CREATE_NO_WINDOW.0).spawn().ok()
        });
    } else if !on {
        if let Some(mut c) = g.take() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }
}

/// True when this process is the helper: it sleeps until DeskLoom is gone, puts the normal pointers back and ends.
pub fn is_guard() -> bool {
    let mut a = std::env::args().skip(1);
    if a.next().as_deref() != Some("--pointer-guard") {
        return false;
    }
    unsafe {
        if let Ok(h) = OpenProcess(PROCESS_SYNCHRONIZE, false, a.next().and_then(|p| p.parse().ok()).unwrap_or(0)) {
            WaitForSingleObject(h, INFINITE);
        }
    }
    reset();
    true
}

/// On the way out. Pointers that another program set stay as they are.
pub fn leave(app: &AppHandle) {
    if folder(app).join("on").exists() {
        let _ = apply(app, None);
    }
}

// ---------- trails and click effects ----------

struct Pane {
    label: String,
    mon: Mon,
    hwnd: isize,
    hidden: bool,
}
static PANES: Mutex<Vec<Pane>> = Mutex::new(vec![]);
/// Our own hidden window, which hears the mouse and Windows' announcements.
static EAR: AtomicIsize = AtomicIsize::new(0);
const LISTEN: u32 = WM_APP + 1;
const AGAIN: u32 = WM_APP + 2;

fn wanted(t: &Trail) -> bool {
    t.kind != "none" || t.click != "none"
}
fn win(h: isize) -> HWND {
    HWND(h as *mut c_void)
}

/// Keeps one see-through window per monitor while an effect is on, and hides it under games and fullscreen apps.
pub fn sync(app: &AppHandle) {
    static ONE: Mutex<bool> = Mutex::new(false);
    let mut listening = ONE.lock().unwrap();
    let on = wanted(&app.state::<Shared>().cfg.lock().unwrap().extras.trail);
    if !on && !*listening {
        return;
    }
    let mons = if on { desktop::monitors() } else { vec![] };
    let same = {
        let p = PANES.lock().unwrap();
        p.len() == mons.len() && p.iter().zip(&mons).all(|(p, m)| p.mon == *m && unsafe { IsWindow(Some(win(p.hwnd))) }.as_bool())
    };
    // When Windows says no, wait before asking again instead of repeating the message all the time.
    static REST: Mutex<Option<Instant>> = Mutex::new(None);
    let mut rest = REST.lock().unwrap();
    if !on {
        *rest = None;
    }
    if !same && rest.is_none_or(|t| t.elapsed() > Duration::from_secs(30)) {
        *rest = None;
        let old = std::mem::take(&mut *PANES.lock().unwrap());
        for w in old.iter().filter_map(|p| app.get_webview_window(&p.label)) {
            let _ = w.destroy();
        }
        for (i, m) in mons.iter().enumerate() {
            match open(app, m, i) {
                Ok(p) => PANES.lock().unwrap().push(p),
                Err(e) => {
                    *rest = Some(Instant::now());
                    crate::notice(app, format!("The trail could not start on {}: {e}", m.key))
                }
            }
        }
    }
    if *listening != on {
        *listening = on;
        unsafe {
            let _ = PostMessageW(Some(win(EAR.load(Relaxed))), LISTEN, WPARAM(on as usize), LPARAM(0));
        }
    }
    let cov = covered(&mons);
    for (p, c) in PANES.lock().unwrap().iter_mut().zip(cov) {
        if p.hidden != c {
            p.hidden = c;
            unsafe {
                let _ = ShowWindow(win(p.hwnd), if c { SW_HIDE } else { SW_SHOWNOACTIVATE });
            }
        }
    }
}

/// Like the wallpaper's own check, but a maximized window with a title bar is not a game, even when the taskbar hides itself.
fn covered(mons: &[Mon]) -> Vec<bool> {
    let mut c = desktop::covered(mons, "fullscreen");
    unsafe {
        let f = GetForegroundWindow();
        let mut r = RECT::default();
        if IsZoomed(f).as_bool() && GetWindowLongPtrW(f, GWL_STYLE) as u32 & WS_CAPTION.0 == WS_CAPTION.0 && GetWindowRect(f, &mut r).is_ok() {
            let (x, y) = ((r.left + r.right) / 2, (r.top + r.bottom) / 2);
            if let Some(i) = mons.iter().position(|m| x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h) {
                c[i] = false;
            }
        }
    }
    c
}

fn open(app: &AppHandle, m: &Mon, i: usize) -> Result<Pane, String> {
    let label = format!("trail-{:x}-{i}", rand::random::<u32>());
    let w = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("trail.html".into()))
        .title("DeskLoom trail")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .additional_browser_args(&crate::web_args())
        .build()
        .map_err(|e| e.to_string())?;
    w.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
    let h = w.hwnd().map_err(|e| e.to_string())?.0 as isize;
    unsafe {
        // Never clicked, never focused, not in Alt+Tab.
        let ex = GetWindowLongPtrW(win(h), GWL_EXSTYLE) as u32 & !WS_EX_APPWINDOW.0;
        SetWindowLongPtrW(win(h), GWL_EXSTYLE, (ex | WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0 | WS_EX_TRANSPARENT.0 | WS_EX_LAYERED.0) as isize);
        // A layered window stays invisible until its opacity is set.
        let _ = SetLayeredWindowAttributes(win(h), COLORREF(0), 255, LWA_ALPHA);
        // Otherwise the taskbar takes a window this size for a fullscreen app and steps back.
        let _ = SetPropW(win(h), w!("NonRudeHWND"), Some(HANDLE(1 as *mut c_void)));
        SetWindowPos(win(h), Some(HWND_TOPMOST), m.x, m.y, m.w, m.h, SWP_NOACTIVATE | SWP_FRAMECHANGED).map_err(|e| e.to_string())?;
    }
    // Shown by the next round, when the page has had time to load.
    Ok(Pane { label, mon: m.clone(), hwnd: h, hidden: true })
}

unsafe extern "system" fn ear(h: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    // 0x2029: the pointer size slider in Windows settings.
    let lost = match msg {
        WM_DISPLAYCHANGE => true,
        WM_SETTINGCHANGE => wp.0 as u32 == SPI_SETCURSORS.0 || wp.0 == 0x2029,
        WM_POWERBROADCAST => wp.0 as u32 == PBT_APMRESUMEAUTOMATIC,
        _ => false,
    };
    if lost {
        let _ = PostMessageW(Some(h), AGAIN, WPARAM(0), LPARAM(0));
    }
    DefWindowProcW(h, msg, wp, lp)
}

/// One thread that sleeps until the mouse moves (only while an effect is on) or Windows says the pointers were reloaded.
pub fn spawn(app: AppHandle) {
    // The last run was stopped before it could tidy up.
    if app.state::<Shared>().cfg.lock().unwrap().extras.cursor.is_none() {
        leave(&app);
    }
    thread::spawn(move || unsafe {
        let class = WNDCLASSW { lpfnWndProc: Some(ear), lpszClassName: w!("DeskLoomEar"), hInstance: GetModuleHandleW(None).map(Into::into).unwrap_or_default(), ..Default::default() };
        RegisterClassW(&class);
        let Ok(h) = CreateWindowExW(WS_EX_TOOLWINDOW, w!("DeskLoomEar"), w!(""), WS_POPUP, 0, 0, 0, 0, None, None, Some(class.hInstance), None) else { return };
        EAR.store(h.0 as isize, Relaxed);
        listen(h, wanted(&app.state::<Shared>().cfg.lock().unwrap().extras.trail));
        let (mut sent, mut at, mut owed) = (Instant::now(), (i32::MIN, 0), false);
        let mut again: Option<Instant> = None;
        loop {
            let mut m = MSG::default();
            if !PeekMessageW(&mut m, None, 0, 0, PM_REMOVE).as_bool() {
                let wait = if owed { 6 } else if again.is_some() { 300 } else { INFINITE };
                if MsgWaitForMultipleObjects(None, false, wait, QS_ALLINPUT) == WAIT_TIMEOUT {
                    if std::mem::take(&mut owed) {
                        tell(&app, &mut at, -1);
                    }
                    // Windows reloads its own pointers a moment after it says so.
                    if again.is_some_and(|t| t.elapsed() > Duration::from_millis(1200)) {
                        again = None;
                        let set = app.state::<Shared>().cfg.lock().unwrap().extras.cursor.clone();
                        if let Some(s) = set {
                            let _ = apply(&app, Some(&s));
                        }
                    }
                }
                continue;
            }
            match m.message {
                WM_INPUT => {
                    let b = button(m.lParam);
                    if b >= 0 || sent.elapsed() >= Duration::from_millis(5) {
                        tell(&app, &mut at, b);
                        sent = Instant::now();
                    }
                    owed = true;
                }
                LISTEN => listen(h, m.wParam.0 != 0),
                AGAIN => again = Some(Instant::now()),
                _ => {}
            }
            DispatchMessageW(&m);
        }
    });
}

/// Raw mouse input: unlike a hook it can never slow the mouse down, and it is silent while the mouse rests.
unsafe fn listen(h: HWND, on: bool) {
    let d = RAWINPUTDEVICE { usUsagePage: 1, usUsage: 2, dwFlags: if on { RIDEV_INPUTSINK } else { RIDEV_REMOVE }, hwndTarget: if on { h } else { HWND::default() } };
    let _ = RegisterRawInputDevices(&[d], size_of::<RAWINPUTDEVICE>() as u32);
}

/// 0 left, 1 right, 2 middle, -1 none.
unsafe fn button(lp: LPARAM) -> i32 {
    let (mut r, mut n) = (RAWINPUT::default(), size_of::<RAWINPUT>() as u32);
    if GetRawInputData(HRAWINPUT(lp.0 as *mut c_void), RID_INPUT, Some(&mut r as *mut _ as *mut c_void), &mut n, size_of::<RAWINPUTHEADER>() as u32) == u32::MAX {
        return -1;
    }
    let f = r.data.mouse.Anonymous.Anonymous.usButtonFlags as u32;
    [RI_MOUSE_LEFT_BUTTON_DOWN, RI_MOUSE_RIGHT_BUTTON_DOWN, RI_MOUSE_MIDDLE_BUTTON_DOWN].iter().position(|b| f & b != 0).map_or(-1, |i| i as i32)
}

/// Tells the page of the monitor the mouse is on. Nothing is sent while an app hides the pointer.
unsafe fn tell(app: &AppHandle, last: &mut (i32, i32), b: i32) {
    let mut c = CURSORINFO { cbSize: size_of::<CURSORINFO>() as u32, ..Default::default() };
    if GetCursorInfo(&mut c).is_err() || c.flags.0 & CURSOR_SHOWING.0 == 0 {
        return;
    }
    let (x, y) = (c.ptScreenPos.x, c.ptScreenPos.y);
    if b < 0 && (x, y) == *last {
        return;
    }
    *last = (x, y);
    let to = PANES.lock().unwrap().iter().find(|p| !p.hidden && x >= p.mon.x && x < p.mon.x + p.mon.w && y >= p.mon.y && y < p.mon.y + p.mon.h).map(|p| (p.label.clone(), x - p.mon.x, y - p.mon.y));
    if let Some((label, x, y)) = to {
        let _ = app.emit_to(label.as_str(), "mouse", [x, y, b]);
    }
}
