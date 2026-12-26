use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::HashMap, fs, path::Path};

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Item {
    pub id: String,
    pub name: String,
    /// video | image | web | scene | shader | living (src is the pack.json of an imported pack)
    pub kind: String,
    pub src: String,
    pub thumb: String,
    /// part of the rotation
    pub rot: bool,
    pub opts: Value,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct Todo {
    pub id: String,
    pub text: String,
    pub done: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Playlist {
    pub on: bool,
    pub minutes: u32,
    pub shuffle: bool,
}
impl Default for Playlist {
    fn default() -> Self {
        Self { on: false, minutes: 30, shuffle: false }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CursorImg {
    /// straight-alpha RGBA, base64
    pub rgba: String,
    pub size: u32,
    pub hx: u32,
    pub hy: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct CursorSet {
    /// Folder with one pointer file per role (pointer.rs).
    pub stamp: String,
    /// How it was made, for the panel.
    pub look: Value,
    /// These three are from 0.3, which kept two pictures here.
    pub label: String,
    pub arrow: Option<CursorImg>,
    pub hand: Option<CursorImg>,
}

/// What follows the pointer, and what a click does. Drawn by src/lib/trails.ts.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Trail {
    pub kind: String,
    pub click: String,
    pub color: String,
    pub color2: String,
    pub length: f64,
    pub size: f64,
    pub amount: f64,
}
impl Default for Trail {
    fn default() -> Self {
        Self { kind: "none".into(), click: "none".into(), color: "#7ad7ff".into(), color2: "#ff7ad9".into(), length: 0.5, size: 0.5, amount: 0.5 }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Extras {
    pub taskbar_volume: bool,
    pub taskbar_icons: bool,
    pub pet: bool,
    pub pet_color: String,
    pub pet_pos: Option<(i32, i32)>,
    pub cursor: Option<CursorSet>,
    pub trail: Trail,
    pub pet_kind: String,
    pub pet_name: String,
    pub pet_show_name: bool,
    pub pet_keyboard: bool,
    pub pet_mouse: bool,
    /// true: light up the real key. false: only left/right hand leaves the input code.
    pub pet_exact: bool,
    pub pet_left: String,
    pub pet_right: String,
    pub pet_size: f64,
    /// none | keyboard | laptop | gaming
    pub pet_desk: String,
    pub pet_face: bool,
    pub pet_accent: String,
    pub pet_feelings: bool,
    pub pet_patience: u32,
    pub pet_tired: String,
    pub pet_woken: String,
    pub pet_nap: u32,
    pub pet_stream: bool,
    pub pet_stream_keys: bool,
    /// 0: only blinks and breathes. 1: always up to something.
    pub pet_lively: f64,
    pub pet_talk: bool,
    /// Dances when music plays.
    pub pet_music: bool,
    pub pet_hair: bool,
    /// Late at night it gets sleepy and sends you to bed.
    pub pet_bedtime: bool,
    /// Random part of the streaming address.
    pub pet_token: String,
}
impl Extras {
    /// The pet's picture area in drawing units (left, top, width, height); same numbers as petBox() in petart.ts.
    pub fn pet_box(&self) -> (f64, f64, f64, f64) {
        let (none, lap) = (self.pet_desk == "none", self.pet_desk == "laptop");
        // A laptop has a trackpad, never a mouse.
        let m = self.pet_mouse && !lap;
        let top = if self.pet_feelings { -92.0 } else { -44.0 };
        let foot = if none { if m { 262.0 } else { 242.0 } } else if lap { 297.0 } else { 280.0 };
        let wide = if none { 140.0 } else if lap { 150.0 } else { 138.0 };
        let far = if none { 166.0 } else { 236.0 };
        let (l, r) = (if m && self.pet_face { -far } else { -wide }, if m && !self.pet_face { far } else { wide });
        (l, top, r - l, foot - top + if self.pet_show_name { 28.0 } else { 0.0 })
    }
}
impl Default for Extras {
    fn default() -> Self {
        Self {
            taskbar_volume: false,
            taskbar_icons: false,
            pet: false,
            pet_color: String::new(),
            pet_pos: None,
            cursor: None,
            trail: Trail::default(),
            pet_kind: "owl".into(),
            pet_name: String::new(),
            pet_show_name: true,
            pet_keyboard: true,
            pet_mouse: true,
            pet_exact: true,
            pet_left: "Left".into(),
            pet_right: "Right".into(),
            pet_size: 0.8,
            pet_desk: "keyboard".into(),
            pet_face: true,
            pet_accent: String::new(),
            pet_feelings: true,
            pet_patience: 80,
            pet_tired: String::new(),
            pet_woken: String::new(),
            pet_nap: 60,
            pet_stream: false,
            pet_stream_keys: false,
            pet_lively: 0.6,
            pet_talk: true,
            pet_music: true,
            pet_hair: false,
            pet_bedtime: true,
            pet_token: String::new(),
        }
    }
}

/// How wallpapers react to the mouse.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Motion {
    pub on: bool,
    pub strength: f64,
    pub smooth: f64,
    pub invert: bool,
    pub x: bool,
    pub y: bool,
    pub desktop_only: bool,
}
impl Default for Motion {
    fn default() -> Self {
        Self { on: true, strength: 1.0, smooth: 0.5, invert: false, x: true, y: true, desktop_only: false }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct Updates {
    /// Look for a new version after the start and then once a day.
    pub auto: bool,
    /// Say so on the desktop.
    pub notify: bool,
}
impl Default for Updates {
    fn default() -> Self {
        Self { auto: true, notify: true }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct Hotkeys {
    pub next: String,
    pub pause: String,
    pub mute: String,
}
impl Default for Hotkeys {
    fn default() -> Self {
        Self { next: "Ctrl+Alt+Right".into(), pause: "Ctrl+Alt+P".into(), mute: "Ctrl+Alt+M".into() }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// maximized | fullscreen | never
    pub pause: String,
    pub battery: bool,
    pub muted: bool,
    pub volume: f64,
    pub fps: u32,
    pub quality: f64,
    /// fast | saver: which graphics card, on PCs with two.
    pub gpu: String,
    pub autostart: bool,
    pub lock_sync: bool,
    pub hotkeys: Hotkeys,
    pub weather: Value,
    pub news_url: String,
    pub motion: Motion,
    pub updates: Updates,
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            pause: "maximized".into(),
            battery: true,
            muted: true,
            volume: 0.5,
            fps: 60,
            quality: 1.0,
            gpu: "fast".into(),
            autostart: false,
            lock_sync: false,
            hotkeys: Hotkeys::default(),
            weather: json!({ "city": "Kolkata", "lat": 22.5726, "lon": 88.3639 }),
            news_url: "https://feeds.bbci.co.uk/news/world/rss.xml".into(),
            motion: Motion::default(),
            updates: Updates::default(),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    pub library: Vec<Item>,
    /// Built-ins already offered once, so removing one is permanent and updates can add new ones.
    pub seen: Vec<String>,
    /// Item last set as the lock screen.
    pub lock: String,
    /// monitor key -> item id
    pub screens: HashMap<String, String>,
    pub span: bool,
    pub fit: String,
    pub widgets: Vec<Value>,
    pub todos: Vec<Todo>,
    pub playlist: Playlist,
    pub extras: Extras,
    pub settings: Settings,
}

const BUILTINS: [(&str, &str); 6] = [
    ("aurora", "Northern ridge"),
    ("rainglass", "Rain on glass"),
    ("nightdrive", "Night drive"),
    ("warp", "Star drift"),
    ("ink", "Ink in water"),
    ("pulse", "Bass rings"),
];

const REALISTIC: [(&str, &str); 4] =
    [("sea", "Golden sea"), ("cloudsea", "Above the clouds"), ("orbit", "Home planet"), ("peaks", "Mirror lake")];
/// Drawn by src/lib/live, like the realistic ones.
const SPACE: [(&str, &str); 9] = [
    ("incursion", "Two Earths"),
    ("blackhole", "Black hole"),
    ("wormhole", "Wormhole"),
    ("galaxy", "Spiral galaxy"),
    ("nebula", "Star nursery"),
    ("saturn", "Saturn"),
    ("jupiter", "Jupiter"),
    ("sun", "The Sun"),
    ("pulsar", "Pulsar"),
];
/// Public-domain anime pictures split into layers (tools/art.py), animated by src/lib/live/art.ts.
const LIVING: [(&str, &str); 4] = [("lantern", "Lantern festival"), ("moonhair", "Moonlight and petals"), ("citynight", "City at night"), ("rainwalk", "Walk in the rain")];
/// id, name, particles
const ANIME: [(&str, &str, &str); 5] = [
    ("summer", "Summer hill", "dust"),
    ("crossing", "Last crossing", "none"),
    ("lanterns", "Lantern lake", "fireflies"),
    ("sakura", "Sakura walk", "petals"),
    ("rooftop", "Rooftop night", "snow"),
];

fn builtins() -> Vec<Item> {
    let shader = |id: &str, name: &str| Item {
        id: format!("b-{id}"),
        name: name.into(),
        kind: "shader".into(),
        src: id.into(),
        rot: true,
        opts: json!({ "audio": id == "pulse" }),
        ..Default::default()
    };
    let scene = |(id, name, particles): &(&str, &str, &str)| Item {
        id: format!("b-{id}"),
        name: name.to_string(),
        kind: "scene".into(),
        src: format!("/scenes/{id}.jpg"),
        rot: true,
        opts: json!({ "depth": format!("/scenes/{id}-depth.jpg"), "amount": 0.4, "focus": 0.3, "motion": "sway",
                      "speed": 1.0, "particles": particles, "density": 0.4 }),
        ..Default::default()
    };
    let ready = |mut i: Item| {
        i.thumb = format!("/scenes/thumbs/{}.jpg", i.src);
        i
    };
    let living = |(src, name): &(&str, &str)| Item { id: format!("b-art-{src}"), ..ready(shader(src, name)) };
    let real = REALISTIC.iter().map(|(i, n)| ready(shader(i, n)));
    let space = SPACE.iter().map(|(i, n)| ready(shader(i, n)));
    real.chain(space).chain(LIVING.iter().map(living)).chain(BUILTINS.iter().map(|(i, n)| shader(i, n))).chain(ANIME.iter().map(scene)).collect()
}

impl Default for Config {
    fn default() -> Self {
        Self {
            library: builtins(),
            screens: HashMap::new(),
            span: false,
            seen: builtins().into_iter().map(|i| i.id).collect(),
            lock: String::new(),
            fit: "cover".into(),
            widgets: vec![json!({
                "id": "w-clock", "type": "clock", "screen": "all",
                "x": 0.06, "y": 0.1, "scale": 1.0, "color": "#ffffff", "style": "digital"
            })],
            todos: vec![],
            playlist: Playlist::default(),
            extras: Extras::default(),
            settings: Settings::default(),
        }
    }
}

impl Config {
    pub fn load(path: &Path) -> Self {
        let Ok(text) = fs::read_to_string(path) else { return Self::default() };
        match serde_json::from_str(&text) {
            Ok(c) => Self::upgrade(c, &text),
            Err(_) => {
                // Keep the unreadable file so nothing is lost, then start fresh.
                let _ = fs::copy(path, path.with_extension("broken.json"));
                Self::default()
            }
        }
    }

    /// Offer wallpapers that are new in this version, without bringing back removed ones.
    fn upgrade(mut c: Self, text: &str) -> Self {
        if !text.contains("\"seen\"") {
            c.seen = BUILTINS.iter().map(|(id, _)| format!("b-{id}")).collect();
            c.seen.push("b-blackhole".into());
        }
        if !c.extras.pet_keyboard {
            c.extras.pet_desk = "none".into();
            c.extras.pet_keyboard = true;
        }
        for i in builtins() {
            // Redrawn scenes need their new preview picture.
            if !i.thumb.is_empty() {
                if let Some(x) = c.library.iter_mut().find(|x| x.id == i.id) {
                    x.thumb = i.thumb.clone();
                    if x.name == "Event horizon" {
                        x.name = i.name.clone();
                    }
                }
            }
            if !c.seen.contains(&i.id) {
                c.seen.push(i.id.clone());
                c.library.push(i);
            }
        }
        c
    }

    pub fn save(&self, path: &Path) -> std::io::Result<()> {
        if let Some(d) = path.parent() {
            fs::create_dir_all(d)?;
        }
        let tmp = path.with_extension("tmp");
        fs::write(&tmp, serde_json::to_vec(self)?)?;
        fs::rename(tmp, path)
    }

    /// Item shown on a monitor; falls back to the first in the library.
    pub fn item_for(&self, key: &str) -> Option<&Item> {
        self.screens.get(key).and_then(|id| self.library.iter().find(|i| &i.id == id)).or(self.library.first())
    }

    pub fn wants_audio(&self, keys: &[String]) -> bool {
        self.widgets.iter().any(|w| w["type"] == "visualizer")
            || keys.iter().filter_map(|k| self.item_for(k)).any(|i| i.opts["audio"] == true)
    }
}
