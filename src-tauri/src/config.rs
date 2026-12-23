use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::HashMap, fs, path::Path};

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Item {
    pub id: String,
    pub name: String,
    /// video | image | web | scene | shader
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

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CursorSet {
    pub arrow: CursorImg,
    pub hand: CursorImg,
    #[serde(default)]
    pub label: String,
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
            pet_kind: "owl".into(),
            pet_name: String::new(),
            pet_show_name: true,
            pet_keyboard: true,
            pet_mouse: true,
            pet_exact: true,
            pet_left: "Left".into(),
            pet_right: "Right".into(),
            pet_size: 0.8,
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
    pub autostart: bool,
    pub lock_sync: bool,
    pub hotkeys: Hotkeys,
    pub weather: Value,
    pub news_url: String,
    pub motion: Motion,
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
            autostart: false,
            lock_sync: false,
            hotkeys: Hotkeys::default(),
            weather: json!({ "city": "Kolkata", "lat": 22.5726, "lon": 88.3639 }),
            news_url: "https://feeds.bbci.co.uk/news/world/rss.xml".into(),
            motion: Motion::default(),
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

const BUILTINS: [(&str, &str); 7] = [
    ("blackhole", "Event horizon"),
    ("aurora", "Northern ridge"),
    ("rainglass", "Rain on glass"),
    ("nightdrive", "Night drive"),
    ("warp", "Star drift"),
    ("ink", "Ink in water"),
    ("pulse", "Bass rings"),
];

const REALISTIC: [(&str, &str); 4] =
    [("sea", "Golden sea"), ("cloudsea", "Above the clouds"), ("orbit", "Home planet"), ("peaks", "Mirror lake")];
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
    BUILTINS.iter().chain(&REALISTIC).map(|(i, n)| shader(i, n)).chain(ANIME.iter().map(scene)).collect()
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
        }
        for i in builtins() {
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
