//! Finds a newer DeskLoom on GitHub, downloads its installer, checks it and starts it.
//! Nothing is downloaded or installed without a click. Everything above `mod app` knows nothing
//! about the rest of DeskLoom, so its tests run on any system.
use semver::Version;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{self, Read, Write},
    path::Path,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use url::Url;

const HERE: &str = env!("CARGO_PKG_VERSION");
const PAGE: &str = "https://github.com/sayanm24/deskloom/releases";
const NOTES: &str = include_str!("../../CHANGELOG.md");
/// Which run of build.yml made this program. A version can be repaired without a new number; its notes then carry a higher one.
fn build() -> u64 {
    option_env!("GITHUB_RUN_NUMBER").and_then(|n| n.parse().ok()).unwrap_or(0)
}
/// Start of our folders in the temp folder.
const TEMP: &str = "DeskLoom-update-";

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Release {
    pub version: String,
    pub date: String,
    pub notes: String,
    pub page: String,
    pub file: String,
    pub size: u64,
    /// SHA-256 in hex; empty if GitHub gave none, and then it is never installed from here.
    pub sha: String,
    /// The run of build.yml that made it, 0 if its notes don't say.
    pub build: u64,
    pub packs: Vec<Pack>,
}

/// Wallpapers that are published next to an installer: NAME.wallpaper.mp4, .webm or .zip.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Pack {
    /// The whole file name.
    pub key: String,
    file: String,
    pub size: u64,
    sha: String,
    /// When it was uploaded, in ms.
    pub when: u64,
}
impl Pack {
    pub fn save(&self, to: &Path, tick: &mut dyn FnMut(u64)) -> Result<(), Fault> {
        let r = Release { file: self.file.clone(), size: self.size, sha: self.sha.clone(), ..Default::default() };
        download(&r, to, &|| false, tick)
    }
}

/// What came out of a published file, so it is fetched once and a wallpaper the user removed stays away.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Taken {
    pub when: u64,
    pub keys: Vec<String>,
}

/// The published files this PC should fetch, from all versions; the newest of each name. `have`: key and age of what is in the library.
pub fn wanted(list: &[Release], taken: &HashMap<String, Taken>, have: &[(String, u64)]) -> Vec<Pack> {
    let mut best: Vec<&Pack> = vec![];
    for p in list.iter().flat_map(|r| &r.packs) {
        match best.iter_mut().find(|b| b.key == p.key) {
            Some(b) if b.when >= p.when => {}
            Some(b) => *b = p,
            None => best.push(p),
        }
    }
    let here = |k: &str| have.iter().find(|h| h.0 == k).map(|h| h.1);
    let new = |p: &&Pack| match taken.get(&p.key) {
        Some(t) => p.when > t.when && (t.keys.is_empty() || t.keys.iter().any(|k| here(k).is_some())),
        None => here(p.key.split(".wallpaper.").next().unwrap_or("")).is_none_or(|age| p.when > age),
    };
    best.into_iter().filter(new).cloned().collect()
}

/// Everything that can go wrong, so each case gets its own plain words.
#[derive(Debug, Clone, PartialEq)]
pub enum Fault {
    Offline,
    Secure,
    /// Minutes until GitHub answers again.
    Limit(u64),
    Server(u16),
    Gone,
    Unreadable,
    Stranger,
    NoSum,
    Cut,
    Mismatch,
    Full,
    Blocked,
    Other(String),
    Unfinished(String),
    Stopped,
}
impl Fault {
    pub fn text(&self) -> String {
        match self {
            Self::Offline => "GitHub could not be reached. Check your internet connection, then try again.".into(),
            Self::Secure => "A secure connection to GitHub could not be made. An antivirus or network filter may be in the way. Your browser may still open the release page.".into(),
            Self::Limit(m) => format!("GitHub allows a limited number of checks an hour from one network. Try again in {m} minute{}.", if *m == 1 { "" } else { "s" }),
            Self::Server(c) => format!("GitHub is having trouble right now (error {c}). Try again later."),
            Self::Gone => "That file is no longer on GitHub. Check again to see what is there now.".into(),
            Self::Unreadable => "GitHub sent an answer that DeskLoom could not read. Try again later.".into(),
            Self::Stranger => "The download led to an address outside GitHub, so it was stopped. Nothing was installed.".into(),
            Self::NoSum => "GitHub lists no checksum for this version, so DeskLoom can't tell whether the file is intact. Get it from the release page instead.".into(),
            Self::Cut => "The connection was lost before the download finished. Try again.".into(),
            Self::Mismatch => "The downloaded file is not the same as the one on GitHub, so it was deleted. If this happens again, use the release page.".into(),
            Self::Full => "There is not enough free space on your Windows drive. Free up about 200 MB, then try again.".into(),
            Self::Blocked => "Windows or your antivirus blocked the update file. DeskLoom itself has not changed. Allow the file, or get it from the release page.".into(),
            Self::Other(e) => format!("Windows reported a problem: {e}"),
            Self::Unfinished(v) => format!("The update to {v} did not finish, so you still have {HERE}. Try again, or get it from the release page."),
            Self::Stopped => String::new(),
        }
    }
    /// The release page helps more than trying again.
    pub fn page(&self) -> bool {
        matches!(self, Self::Secure | Self::Stranger | Self::NoSum | Self::Mismatch | Self::Blocked)
    }
}
impl From<io::Error> for Fault {
    fn from(e: io::Error) -> Self {
        use io::ErrorKind::*;
        match (e.kind(), e.raw_os_error()) {
            (StorageFull | QuotaExceeded, _) => Self::Full,
            // Virus found or removed, refused by policy, refused by Smart App Control. A missing file was taken away after we wrote it.
            (PermissionDenied | NotFound, _) | (_, Some(225 | 226 | 1260 | 4551)) => Self::Blocked,
            _ => Self::Other(e.to_string()),
        }
    }
}

// ---------- versions and notes ----------

fn ver(s: &str) -> Option<Version> {
    Version::parse(s.trim().trim_start_matches(['v', 'V'])).ok()
}
/// Newest first. 0.5.0-beta.2 comes before 0.5.0; build numbers after a + don't count.
fn newest_first(v: &mut [Release]) {
    v.sort_by(|a, b| match (ver(&a.version), ver(&b.version)) {
        (Some(a), Some(b)) => b.cmp_precedence(&a),
        (a, b) => b.is_some().cmp(&a.is_some()),
    });
}
/// The newest release above this version, so it can never go back.
pub fn newer(list: &[Release], here: &str) -> Option<Release> {
    let here = ver(here)?;
    list.first().filter(|r| ver(&r.version).is_some_and(|v| v.cmp_precedence(&here).is_gt())).cloned()
}

/// This very version, repaired after the copy on this PC was made. A copy that doesn't know its build never asks.
pub fn repaired(list: &[Release], here: &str, build: u64) -> Option<Release> {
    list.iter().find(|r| build > 0 && r.version == here && r.build > build).cloned()
}

/// "2026-12-24T20:37:00Z" in ms.
fn moment(s: &str) -> u64 {
    let n: Vec<i64> = s.split(|c: char| !c.is_ascii_digit()).filter_map(|x| x.parse().ok()).collect();
    let [y, m, d, h, min, sec, ..] = n[..] else { return 0 };
    // Days since 1970, counted in years that begin in March.
    let (y, m) = if m > 2 { (y, m - 3) } else { (y - 1, m + 9) };
    let days = 365 * y + y / 4 - y / 100 + y / 400 + (153 * m + 2) / 5 + d - 1 - 719_468;
    ((((days * 24 + h) * 60 + min) * 60 + sec) * 1000).max(0) as u64
}

/// "## 0.3.0 - 2026-12-23" starts a version in CHANGELOG.md. build.yml cuts it the same way.
fn changelog(md: &str) -> Vec<Release> {
    let mut out: Vec<Release> = vec![];
    for l in md.lines() {
        if let Some(h) = l.strip_prefix("## ") {
            let mut w = h.split_whitespace();
            out.push(Release { version: w.next().unwrap_or("").into(), date: w.last().unwrap_or("").into(), ..Default::default() });
        } else if let Some(r) = out.last_mut() {
            r.notes += l;
            r.notes.push('\n');
        }
    }
    out.iter_mut().for_each(|r| r.notes = r.notes.trim().into());
    out.retain(|r| ver(&r.version).is_some() && !r.notes.is_empty());
    out
}

/// Every version known except the one on offer. The words packed with the app win: for old releases GitHub has only a link.
pub fn history(md: &str, list: &[Release], here: &str, offer: Option<&Release>) -> Vec<Release> {
    let mut v: Vec<Release> = list.iter().filter(|r| Some(&r.version) != offer.map(|o| &o.version)).cloned().collect();
    for p in changelog(md) {
        match v.iter_mut().find(|r| r.version == p.version) {
            Some(r) => r.notes = p.notes,
            None if ver(&p.version) <= ver(here) => v.push(p),
            None => {}
        }
    }
    newest_first(&mut v);
    v
}

// ---------- GitHub ----------

#[cfg(test)]
thread_local!(static LOCAL: std::cell::RefCell<String> = const { std::cell::RefCell::new(String::new()) });

/// The self-test's own list of releases. It counts only together with the self-test's port, only on this PC, and never for an installer.
fn feed() -> Option<String> {
    std::env::var("DESKLOOM_DEBUG").ok()?;
    std::env::var("DESKLOOM_FEED").ok().filter(|f| f.starts_with("http://127.0.0.1:"))
}

fn api() -> String {
    if let Some(f) = feed() {
        return f + "/api";
    }
    #[cfg(test)]
    if let Some(l) = LOCAL.with(|l| Some(l.borrow().clone()).filter(|l| !l.is_empty())) {
        return l + "/api";
    }
    "https://api.github.com/repos/sayanm24/deskloom/releases?per_page=30".into()
}

/// Only https and only GitHub. A file must start in this project's releases; from there GitHub sends us to its file hosts.
/// Their names have changed before, so any host of that domain is fine: the checksum decides what is kept.
fn trusted(u: &Url, file: bool, first: bool) -> bool {
    #[cfg(test)]
    if LOCAL.with(|l| !l.borrow().is_empty() && u.as_str().starts_with(&*l.borrow())) {
        return true;
    }
    if feed().is_some_and(|f| u.as_str().starts_with(&(f + "/"))) {
        return !file || u.path().contains(".wallpaper.");
    }
    let plain = u.scheme() == "https" && u.port().is_none() && u.username().is_empty() && u.password().is_none();
    plain
        && match u.host_str().unwrap_or("") {
            "api.github.com" => !file,
            "github.com" => file && u.path().to_ascii_lowercase().starts_with("/sayanm24/deskloom/releases/download/"),
            h => file && !first && h.ends_with(".githubusercontent.com"),
        }
}

fn get(url: &str, file: bool) -> Result<ureq::Response, Fault> {
    // Redirects are followed by hand so each address is checked before it is opened.
    let agent = ureq::AgentBuilder::new().redirects(0).timeout_connect(Duration::from_secs(15)).timeout_read(Duration::from_secs(30)).user_agent("DeskLoom").build();
    let mut u = Url::parse(url).map_err(|_| Fault::Stranger)?;
    for hop in 0..6 {
        if !trusted(&u, file, hop == 0) {
            return Err(Fault::Stranger);
        }
        let ask = agent.get(u.as_str()).set("Accept", if file { "application/octet-stream" } else { "application/vnd.github+json" });
        match ask.call() {
            Ok(r) if (300..400).contains(&r.status()) => {
                u = r.header("location").and_then(|l| u.join(l).ok()).ok_or(Fault::Server(r.status()))?;
            }
            Ok(r) => return Ok(r),
            Err(ureq::Error::Status(404 | 410, _)) => return Err(Fault::Gone),
            Err(ureq::Error::Status(c @ (403 | 429), r)) => {
                let n = |h: &str| r.header(h).and_then(|v| v.parse::<u64>().ok());
                let left = n("retry-after").or(n("x-ratelimit-reset").filter(|_| n("x-ratelimit-remaining") == Some(0)).map(|t| t.saturating_sub(now() / 1000)));
                return Err(left.map_or(Fault::Server(c), |s| Fault::Limit(s.div_ceil(60).max(1))));
            }
            Err(ureq::Error::Status(c, _)) => return Err(Fault::Server(c)),
            Err(ureq::Error::Transport(e)) => return Err(if e.to_string().contains("tls") { Fault::Secure } else { Fault::Offline }),
        }
    }
    Err(Fault::Server(310))
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

/// Published releases that have the Windows installer, newest first. All of ours are marked "pre-release", so that mark means nothing here.
fn parse(json: &str) -> Result<Vec<Release>, Fault> {
    #[derive(Deserialize)]
    struct Asset {
        name: String,
        size: u64,
        browser_download_url: String,
        digest: Option<String>,
        updated_at: Option<String>,
    }
    #[derive(Deserialize)]
    struct Entry {
        tag_name: String,
        html_url: String,
        draft: bool,
        published_at: Option<String>,
        body: Option<String>,
        assets: Vec<Asset>,
    }
    let all: Vec<Entry> = serde_json::from_str(json).map_err(|_| Fault::Unreadable)?;
    let mut v: Vec<Release> = all
        .into_iter()
        .filter(|e| !e.draft)
        .filter_map(|e| {
            let version = ver(&e.tag_name)?.to_string();
            let sum = |a: &Asset| {
                let d = a.digest.as_deref().and_then(|d| d.strip_prefix("sha256:")).filter(|d| d.len() == 64 && d.bytes().all(|b| b.is_ascii_hexdigit()));
                d.unwrap_or("").to_ascii_lowercase()
            };
            let pack = |a: &Asset| {
                let ok = [".zip", ".mp4", ".webm"].iter().any(|e| a.name.strip_suffix(e).and_then(|n| n.strip_suffix(".wallpaper")).is_some_and(|n| !n.is_empty()));
                let key = Some(a.name.clone()).filter(|n| ok && n.len() <= 120)?;
                Some(Pack { key, file: a.browser_download_url.clone(), size: a.size, sha: sum(a), when: moment(a.updated_at.as_deref()?) }).filter(|p| !p.sha.is_empty())
            };
            let packs = e.assets.iter().filter_map(pack).take(200).collect();
            let a = e.assets.into_iter().find(|a| a.name == installer(&version))?;
            let sha = sum(&a);
            let body = e.body.unwrap_or_default();
            let build = body.split("<!-- build ").nth(1).and_then(|b| b.split(' ').next()).and_then(|n| n.parse().ok()).unwrap_or(0);
            Some(Release {
                date: e.published_at.unwrap_or_default(),
                notes: body.chars().take(20_000).collect(),
                page: if e.html_url.starts_with(PAGE) { e.html_url } else { PAGE.into() },
                sha,
                build,
                packs,
                file: a.browser_download_url,
                size: a.size,
                version,
            })
        })
        .collect();
    newest_first(&mut v);
    Ok(v)
}

fn installer(version: &str) -> String {
    format!("DeskLoom_{version}_x64-setup.exe")
}

pub fn check() -> Result<Vec<Release>, Fault> {
    let mut s = String::new();
    get(&api(), false)?.into_reader().take(5_000_000).read_to_string(&mut s).map_err(|_| Fault::Cut)?;
    parse(&s)
}

// ---------- the file ----------

/// Saves the installer. It stays on the disk only if its size and SHA-256 are what GitHub lists.
pub fn download(r: &Release, to: &Path, stop: &dyn Fn() -> bool, tick: &mut dyn FnMut(u64)) -> Result<(), Fault> {
    if r.sha.is_empty() {
        return Err(Fault::NoSum);
    }
    let mut from = get(&r.file, true)?.into_reader();
    let res = File::create(to).map_err(Fault::from).and_then(|mut f| {
        copy(r, &mut from, &mut f, stop, tick)?;
        Ok(f.sync_all()?)
    });
    if res.is_err() {
        let _ = fs::remove_file(to);
    }
    res
}

fn copy(r: &Release, from: &mut dyn Read, to: &mut dyn Write, stop: &dyn Fn() -> bool, tick: &mut dyn FnMut(u64)) -> Result<(), Fault> {
    let (mut hash, mut done, mut buf) = (Sha256::new(), 0u64, vec![0u8; 1 << 16]);
    loop {
        if stop() {
            return Err(Fault::Stopped);
        }
        let n = from.read(&mut buf).map_err(|_| Fault::Cut)?;
        if n == 0 {
            break;
        }
        done += n as u64;
        if done > r.size {
            return Err(Fault::Mismatch);
        }
        to.write_all(&buf[..n])?;
        hash.update(&buf[..n]);
        tick(done);
    }
    match done == r.size {
        false => Err(Fault::Cut),
        true if hex(hash) == r.sha => Ok(()),
        true => Err(Fault::Mismatch),
    }
}

fn hex(h: Sha256) -> String {
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

/// Looks at the saved file once more right before it runs. While the returned handle lives, Windows lets nobody change the file.
pub fn verify(r: &Release, file: &Path) -> Result<File, Fault> {
    let mut o = fs::OpenOptions::new();
    o.read(true);
    #[cfg(windows)]
    std::os::windows::fs::OpenOptionsExt::share_mode(&mut o, 1);
    let mut f = o.open(file)?;
    copy(r, &mut f, &mut io::sink(), &|| false, &mut |_| {}).map_err(|_| Fault::Mismatch)?;
    Ok(f)
}

/// Removes downloads that earlier runs left behind.
fn sweep(temp: &Path, before: SystemTime) {
    for d in fs::read_dir(temp).into_iter().flatten().flatten() {
        if d.file_name().to_string_lossy().starts_with(TEMP) && d.metadata().and_then(|m| m.modified()).is_ok_and(|t| t < before) {
            let _ = fs::remove_dir_all(d.path());
        }
    }
}

/// Kept next to the settings, so the panel has something to show before the first check of the day.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
struct Book {
    list: Vec<Release>,
    /// Last check that worked, in ms.
    checked: u64,
    /// Version already announced on the desktop.
    told: String,
    /// Version whose news the user has seen.
    seen: String,
    /// Version whose installer was started.
    trying: String,
}
impl Book {
    fn load(p: &Path) -> Self {
        fs::read(p).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }
    fn save(&self, p: &Path) {
        let tmp = p.with_extension("tmp");
        if serde_json::to_vec(self).is_ok_and(|b| fs::write(&tmp, b).is_ok()) {
            let _ = fs::rename(tmp, p);
        }
    }
    /// Is this the first start of a newer version? `known`: DeskLoom was used on this PC before.
    fn is_new(&self, here: &str, known: bool) -> bool {
        if self.seen.is_empty() { known } else { ver(here) > ver(&self.seen) }
    }
}

#[cfg(windows)]
pub mod app {
    use super::*;
    use crate::{data_dir, pack, Shared};
    use serde_json::{json, Value};
    use std::{
        path::PathBuf,
        process::Command,
        sync::{
            atomic::{AtomicBool, AtomicU32, Ordering::Relaxed},
            LazyLock, Mutex, OnceLock,
        },
        thread,
        time::Instant,
    };
    use tauri::{menu::MenuItem, AppHandle, Emitter, Manager, WebviewWindow, Wry};
    use windows::{
        core::HSTRING,
        Data::Xml::Dom::XmlDocument,
        Foundation::TypedEventHandler,
        UI::Notifications::{ToastNotification, ToastNotificationManager},
    };

    #[derive(Default)]
    struct Live {
        /// checking | downloading | ready | installing | failed, or empty when nothing is going on
        phase: &'static str,
        /// What failed: check | get | install
        stage: &'static str,
        fault: Option<Fault>,
        /// Being downloaded or ready to install.
        target: Option<Release>,
        file: PathBuf,
        done: u64,
        fresh: bool,
        book: Book,
    }
    impl Live {
        fn busy(&self) -> bool {
            matches!(self.phase, "checking" | "downloading" | "ready" | "installing")
        }
        fn next(&self) -> Option<Release> {
            self.target.clone().or_else(|| on_offer(&self.book.list))
        }
        fn rest(&mut self) {
            (self.phase, self.target, self.fault) = ("", None, None);
        }
        fn fail(&mut self, stage: &'static str, f: Fault) {
            self.rest();
            (self.phase, self.stage, self.fault) = ("failed", stage, Some(f));
        }
        fn status(&self) -> Value {
            let next = self.next();
            let phase = match self.phase {
                "" if next.is_some() => "found",
                "" if self.book.checked == 0 => "idle",
                "" => "current",
                p => p,
            };
            json!({ "phase": phase, "here": HERE, "checked": self.book.checked, "done": self.done, "fresh": self.fresh, "releases": PAGE,
                    "older": history(NOTES, &self.book.list, HERE, next.as_ref()), "next": next,
                    "trouble": self.fault.as_ref().map(|f| json!({ "stage": self.stage, "text": f.text(), "page": f.page() })) })
        }
    }
    static LIVE: LazyLock<Mutex<Live>> = LazyLock::new(Default::default);
    /// Goes up when a download starts or is cancelled; a download with an old number stops.
    static JOB: AtomicU32 = AtomicU32::new(0);
    /// The panel should open on the Updates tab.
    static SHOW: AtomicBool = AtomicBool::new(false);
    static ITEM: OnceLock<MenuItem<Wry>> = OnceLock::new();
    /// A toast must stay alive for its click to arrive.
    static TOAST: Mutex<Option<ToastNotification>> = Mutex::new(None);

    fn on_offer(list: &[Release]) -> Option<Release> {
        newer(list, HERE).or_else(|| repaired(list, HERE, build()))
    }

    fn change(app: &AppHandle, f: impl FnOnce(&mut Live)) {
        let v = {
            let mut l = LIVE.lock().unwrap();
            f(&mut l);
            l.status()
        };
        let _ = app.emit_to("panel", "update", v);
    }
    fn book(app: &AppHandle) -> PathBuf {
        data_dir(app).join("updates.json")
    }
    fn wishes(app: &AppHandle) -> crate::config::Updates {
        app.state::<Shared>().cfg.lock().unwrap().settings.updates.clone()
    }

    /// Open the panel on the Updates tab.
    pub fn open(app: &AppHandle) {
        if app.get_webview_window("panel").is_some() {
            let _ = app.emit_to("panel", "show-updates", ());
        } else {
            SHOW.store(true, Relaxed);
        }
        crate::show_panel(app);
    }

    /// The tray menu item: open the tab, and look now unless something is already found.
    pub fn from_tray(app: &AppHandle) {
        open(app);
        let app = app.clone();
        thread::spawn(move || {
            let known = LIVE.lock().unwrap().next().is_some();
            if !known {
                look(&app, true);
            }
        });
    }

    /// Ask GitHub. When nobody asked for the check, a failure stays silent and is tried again later.
    fn look(app: &AppHandle, by_hand: bool) -> bool {
        let mut go = false;
        change(app, |l| {
            go = !l.busy();
            if go && by_hand {
                l.rest();
                l.phase = "checking";
            }
        });
        if !go {
            return false;
        }
        let res = check();
        let (ok, wish) = (res.is_ok(), wishes(app));
        let mut tell = None;
        change(app, |l| {
            match res {
                Ok(list) => {
                    l.book.list = list;
                    l.book.checked = now();
                    // A check nobody asked for leaves a running download or a message on the screen alone.
                    if by_hand || (l.phase, l.stage) == ("failed", "check") {
                        l.rest();
                    }
                    let name = |r: &Release| if r.version == HERE { format!("{HERE}+{}", r.build) } else { r.version.clone() };
                    if let Some(r) = l.next().filter(|r| name(r) != l.book.told) {
                        l.book.told = name(&r);
                        tell = (!by_hand && wish.notify).then_some(r.version);
                    }
                    l.book.save(&book(app));
                }
                Err(f) if by_hand => l.fail("check", f),
                Err(_) => {}
            }
        });
        hint(app, wish.notify);
        if let Some(v) = tell {
            let _ = toast(app, &v);
        }
        ok
    }

    /// The tray icon's own words about an update.
    fn hint(app: &AppHandle, notify: bool) {
        let next = LIVE.lock().unwrap().next().map(|r| r.version);
        if let Some(i) = ITEM.get() {
            let _ = i.set_text(next.as_ref().map_or("Check for updates".into(), |v| format!("Update to {v}")));
        }
        if let Some(t) = app.tray_by_id("main") {
            let _ = t.set_tooltip(Some(next.filter(|_| notify).map_or("DeskLoom".into(), |v| format!("DeskLoom: version {v} is available"))));
        }
    }

    fn toast(app: &AppHandle, version: &str) -> windows::core::Result<()> {
        let x = XmlDocument::new()?;
        x.LoadXml(&HSTRING::from(format!(
            "<toast><visual><binding template=\"ToastGeneric\"><text>DeskLoom {version} is available</text><text>Click to see what is new. Nothing is installed until you say so.</text></binding></visual></toast>"
        )))?;
        let t = ToastNotification::CreateToastNotification(&x)?;
        let a = app.clone();
        t.Activated(&TypedEventHandler::new(move |_, _| {
            open(&a);
            Ok(())
        }))?;
        // The installer gives the start menu shortcut this same id; without it Windows shows no toast.
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(app.config().identifier.as_str()))?.Show(&t)?;
        *TOAST.lock().unwrap() = Some(t);
        Ok(())
    }

    pub fn spawn(app: AppHandle, item: MenuItem<Wry>) {
        let _ = ITEM.set(item);
        let mut b = Book::load(&book(&app));
        {
            let mut l = LIVE.lock().unwrap();
            let known = crate::cfg_path(&app).exists();
            l.fresh = b.is_new(HERE, known);
            if !known {
                b.seen = HERE.into();
            }
            let v = std::mem::take(&mut b.trying);
            if ver(HERE) < ver(&v) {
                l.fail("install", Fault::Unfinished(v));
            }
            b.save(&book(&app));
            l.book = b;
        }
        let born = SystemTime::now();
        thread::spawn(move || {
            hint(&app, wishes(&app).notify);
            // Let the wallpapers start first, and the installer that opened us finish.
            thread::sleep(Duration::from_secs(25));
            sweep(&std::env::temp_dir(), born);
            let mut due = Instant::now();
            loop {
                if Instant::now() >= due && wishes(&app).auto {
                    due = Instant::now() + Duration::from_secs(if look(&app, false) { 24 * 3600 } else { 15 * 60 });
                }
                thread::sleep(Duration::from_secs(30));
            }
        });
    }

    // Wallpapers can be web pages, so only the panel may start these.

    #[tauri::command]
    pub async fn update_status() -> Value {
        let mut v = LIVE.lock().unwrap().status();
        v["show"] = SHOW.swap(false, Relaxed).into();
        v
    }

    /// Newer copies of the wallpapers in the library: from this version's release on GitHub, and from packs in the folders where
    /// downloads end up. With `look` it only names what waits on this PC and asks nobody.
    #[tauri::command]
    pub async fn update_wallpapers(app: AppHandle, look: bool) -> Value {
        tauri::async_runtime::spawn_blocking(move || {
            let p = app.path();
            let dirs: Vec<PathBuf> = [p.download_dir(), p.desktop_dir(), p.document_dir()].into_iter().flatten().collect();
            let library = data_dir(&app).join("library");
            let have: Vec<(String, PathBuf)> = {
                let shared = app.state::<Shared>();
                let c = shared.cfg.lock().unwrap();
                let living = c.library.iter().filter(|i| i.kind == "living");
                living.filter_map(|i| Some((i.opts["pack"].as_str().filter(|k| !k.is_empty())?.to_string(), Path::new(&i.src).parent()?.to_path_buf()))).collect()
            };
            let fresh = pack::fresher(&dirs, &have);
            if look {
                return json!({ "waiting": fresh.iter().map(|f| &f.name).collect::<Vec<_>>() });
            }
            let (mut got, mut trouble) = (vec![], vec![]);
            let mut take = |zip: &Path, key: &str| match pack::import(zip, &library, Some(&[key.to_string()])) {
                Ok(v) => got.extend(v),
                Err(e) => trouble.push(e),
            };
            for f in &fresh {
                take(&f.zip, &f.key);
            }
            let mut offline = None;
            match check() {
                Err(f) => offline = Some(f.text()),
                Ok(list) => {
                    let file = data_dir(&app).join("published.json");
                    let mut taken: HashMap<String, Taken> = fs::read(&file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
                    let here: Vec<(String, u64)> = {
                        let shared = app.state::<Shared>();
                        let c = shared.cfg.lock().unwrap();
                        let own = c.library.iter().filter_map(|i| Some((i.opts["pack"].as_str().filter(|k| !k.is_empty())?.to_string(), Path::new(&i.src).parent()?)));
                        own.map(|(k, d)| (k, pack::age(d))).collect()
                    };
                    let new = wanted(&list, &taken, &here);
                    let total: u64 = new.iter().map(|p| p.size).filter(|s| *s <= pack::WALL_MAX).sum();
                    let mut before = 0;
                    for (n, k) in new.iter().enumerate() {
                        let mut keys = vec![];
                        if k.size > pack::WALL_MAX {
                            trouble.push(format!("{} is larger than 300 MB, so it was skipped.", k.key));
                        } else {
                            let tmp = std::env::temp_dir().join(format!("{TEMP}{:016x}.wall", rand::random::<u64>()));
                            let mut told = 0;
                            let res = k.save(&tmp, &mut |done| {
                                if done >= told {
                                    told = done + (1 << 20);
                                    let _ = app.emit_to("panel", "wallpapers", json!({ "at": n + 1, "of": new.len(), "done": before + done, "total": total }));
                                }
                            });
                            before += k.size;
                            if let Err(f) = res {
                                offline = Some(f.text());
                                continue;
                            }
                            let (v, bad) = pack::published(&tmp, &k.key, &library);
                            let _ = fs::remove_file(&tmp);
                            keys = v.iter().filter_map(|v| v["key"].as_str().map(String::from)).collect();
                            got.extend(v);
                            trouble.extend(bad);
                        }
                        taken.insert(k.key.clone(), Taken { when: k.when, keys });
                    }
                    if !new.is_empty() {
                        let _ = fs::write(&file, serde_json::to_vec(&taken).unwrap_or_default());
                    }
                    change(&app, |l| {
                        l.book.list = list;
                        l.book.checked = now();
                        l.book.save(&book(&app));
                    });
                }
            }
            trouble.extend(offline);
            json!({ "got": got, "trouble": trouble.join(" ") })
        })
        .await
        .unwrap_or_else(|_| json!({ "got": [], "trouble": "The wallpapers could not be updated. Try again." }))
    }

    #[tauri::command]
    pub async fn update_check(app: AppHandle, window: WebviewWindow) {
        if window.label() == "panel" {
            look(&app, true);
        }
    }

    /// The user has seen what is new in this version.
    #[tauri::command]
    pub async fn update_seen(app: AppHandle) {
        change(&app, |l| {
            l.fresh = false;
            l.book.seen = HERE.into();
            l.book.save(&book(&app));
        });
    }

    #[tauri::command]
    pub async fn update_get(app: AppHandle, window: WebviewWindow) {
        let mut go = None;
        change(&app, |l| {
            if let Some(r) = on_offer(&l.book.list).filter(|_| !l.busy() && window.label() == "panel") {
                l.rest();
                (l.phase, l.target, l.done) = ("downloading", Some(r.clone()), 0);
                go = Some((r, JOB.fetch_add(1, Relaxed) + 1));
            }
        });
        let Some((r, job)) = go else { return };
        thread::spawn(move || {
            // A new folder each time: an installer also loads what lies next to it.
            let dir = std::env::temp_dir().join(format!("{TEMP}{:016x}", rand::random::<u64>()));
            let file = dir.join(installer(&r.version));
            let mut last = Instant::now();
            let res = fs::create_dir(&dir).map_err(Fault::from).and_then(|_| {
                download(&r, &file, &|| JOB.load(Relaxed) != job, &mut |n| {
                    if last.elapsed().as_millis() > 90 && JOB.load(Relaxed) == job {
                        last = Instant::now();
                        LIVE.lock().unwrap().done = n;
                        let _ = app.emit_to("panel", "update-done", n);
                    }
                })
            });
            let keep = res.is_ok();
            let mut mine = false;
            change(&app, |l| {
                mine = JOB.load(Relaxed) == job;
                match res {
                    _ if !mine => {}
                    Ok(()) => (l.phase, l.file, l.done) = ("ready", file, r.size),
                    Err(f) => l.fail("get", f),
                }
            });
            if !(keep && mine) {
                let _ = fs::remove_dir_all(dir);
            }
        });
    }

    #[tauri::command]
    pub async fn update_cancel(app: AppHandle) {
        change(&app, |l| {
            if l.phase == "downloading" {
                JOB.fetch_add(1, Relaxed);
                l.rest();
            }
        });
    }

    #[tauri::command]
    pub async fn update_install(app: AppHandle, window: WebviewWindow) {
        let mut go = None;
        change(&app, |l| {
            if l.phase == "ready" && window.label() == "panel" {
                l.phase = "installing";
                go = l.target.clone().map(|r| (r, l.file.clone()));
            }
        });
        let Some((r, file)) = go else { return };
        let mark = |v: &str| {
            let mut l = LIVE.lock().unwrap();
            l.book.trying = v.into();
            l.book.save(&book(&app));
        };
        mark(&r.version);
        match verify(&r, &file).and_then(|held| start(&file).map(|_| held)) {
            // Same as Quit in the tray: icons, pointer and the normal wallpaper come back, then settings are saved.
            Ok(_held) => crate::quit(&app),
            Err(f) => {
                mark("");
                let _ = file.parent().map(fs::remove_dir_all);
                change(&app, |l| l.fail("install", f));
            }
        }
    }

    /// The same switches as Tauri's own updater. /P: only a progress bar. /R: open DeskLoom again afterwards.
    /// /UPDATE: put the new files over the old ones without running the uninstaller, and leave shortcuts and "Start with Windows" alone.
    fn start(file: &Path) -> Result<(), Fault> {
        let mut tries = 0;
        loop {
            match Command::new(file).args(["/P", "/R", "/UPDATE"]).current_dir(file.parent().unwrap_or(file)).spawn() {
                Ok(_) => return Ok(()),
                // An antivirus can hold a new file for a moment.
                Err(e) if e.raw_os_error() == Some(32) && tries < 10 => {
                    tries += 1;
                    thread::sleep(Duration::from_millis(400));
                }
                Err(e) => return Err(e.into()),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{net::TcpListener, thread};

    fn sum(b: &[u8]) -> String {
        hex(Sha256::new_with_prefix(b))
    }
    fn rel(v: &str) -> Release {
        Release { version: v.into(), ..Default::default() }
    }
    fn entry(tag: &str, draft: bool, file: &str, digest: &str) -> String {
        format!(
            r#"{{"tag_name":"{tag}","html_url":"{PAGE}/tag/{tag}","draft":{draft},"prerelease":true,"published_at":"2026-12-23T15:36:58Z","body":"n","assets":[{{"name":"{file}","size":9,"browser_download_url":"https://github.com/sayanm24/deskloom/releases/download/{tag}/{file}","digest":{digest}}}]}}"#
        )
    }

    #[test]
    fn finds_a_repair_of_the_same_version() {
        let sha = format!("\"sha256:{}\"", "ab".repeat(32));
        let v = parse(&format!("[{}]", entry("v0.4.1", false, &installer("0.4.1"), &sha).replace("\"body\":\"n\"", "\"body\":\"n\\n<!-- build 57 -->\""))).unwrap();
        assert_eq!(repaired(&v, "0.4.1", 56).map(|r| r.build), Some(57));
        for (here, build) in [("0.4.1", 57), ("0.4.1", 60), ("0.4.1", 0), ("0.4.0", 3)] {
            assert_eq!(repaired(&v, here, build), None, "{here} {build}");
        }
        assert_eq!(repaired(&parse(&format!("[{}]", entry("v0.4.1", false, &installer("0.4.1"), &sha))).unwrap(), "0.4.1", 5), None);
    }

    #[test]
    fn reads_wallpapers_and_moments() {
        assert_eq!(moment("1970-01-02T00:00:01Z"), 86_401_000);
        assert_eq!(moment("2026-12-24T20:37:00Z"), 1_798_144_620_000);
        assert_eq!(moment("2028-02-29T12:00:00Z"), 1_835_438_400_000);
        assert_eq!(moment("soon"), 0);
        let sha = format!("\"sha256:{}\"", "ab".repeat(32));
        let json = entry("v0.4.1", false, &installer("0.4.1"), &sha).replace("\"assets\":[", &format!(
            r#""assets":[{{"name":"river.wallpaper.zip","size":5,"browser_download_url":"https://github.com/x","digest":{sha},"updated_at":"2026-12-24T20:37:00Z"}},{{"name":"nosum.wallpaper.zip","size":5,"browser_download_url":"x","digest":null,"updated_at":"2026-12-24T20:37:00Z"}},"#
        ));
        let v = parse(&format!("[{json}]")).unwrap();
        assert_eq!(v[0].packs.iter().map(|p| (p.key.as_str(), p.when)).collect::<Vec<_>>(), [("river.wallpaper.zip", 1_798_144_620_000)]);
    }

    #[test]
    fn fetches_a_wallpaper_once() {
        let p = |key: &str, when| Pack { key: key.into(), when, ..Default::default() };
        let r = |packs| Release { packs, ..Default::default() };
        let list = [r(vec![p("sea.wallpaper.mp4", 50)]), r(vec![p("sea.wallpaper.mp4", 20), p("old.wallpaper.zip", 30)])];
        let names = |t: &[(&str, u64, &[&str])], have: &[(&str, u64)]| {
            let t = t.iter().map(|(n, when, k)| (n.to_string(), Taken { when: *when, keys: k.iter().map(|k| k.to_string()).collect() })).collect();
            let have: Vec<_> = have.iter().map(|(k, a)| (k.to_string(), *a)).collect();
            wanted(&list, &t, &have).into_iter().map(|p| (p.key.split('.').next().unwrap().to_string(), p.when)).collect::<Vec<_>>()
        };
        let both = vec![("sea".to_string(), 50), ("old".to_string(), 30)];
        assert_eq!(names(&[], &[]), both, "new on this PC");
        assert_eq!(names(&[("sea.wallpaper.mp4", 50, &["sea"])], &[("sea", 9)]), both[1..], "already here");
        assert_eq!(names(&[("sea.wallpaper.mp4", 20, &["sea"])], &[("sea", 9)]), both, "replaced by a newer one");
        assert_eq!(names(&[("sea.wallpaper.mp4", 20, &["sea"])], &[]), both[1..], "removed by the user");
        assert_eq!(names(&[("sea.wallpaper.mp4", 20, &[])], &[]), both, "was broken, is new now");
        assert_eq!(names(&[], &[("old", 99)]), both[..1], "came from a zip");
    }

    /// A tiny web server; the answer for each path is a status line with headers, and a body.
    fn serve(answer: impl Fn(&str, &str) -> (String, Vec<u8>) + Send + 'static) -> String {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", l.local_addr().unwrap());
        let b = base.clone();
        thread::spawn(move || {
            for mut s in l.incoming().flatten() {
                let (mut req, mut c) = (vec![], [0u8; 1]);
                while !req.ends_with(b"\r\n\r\n") && s.read(&mut c).unwrap_or(0) == 1 {
                    req.push(c[0]);
                }
                let req = String::from_utf8_lossy(&req).into_owned();
                let (head, body) = answer(req.split(' ').nth(1).unwrap_or(""), &b);
                let _ = s.write_all(format!("HTTP/1.1 {head}\r\nConnection: close\r\n\r\n").as_bytes());
                let _ = s.write_all(&body);
            }
        });
        LOCAL.with(|l| *l.borrow_mut() = base.clone());
        base
    }
    fn whole(body: &[u8]) -> (String, Vec<u8>) {
        (format!("200 OK\r\nContent-Length: {}", body.len()), body.to_vec())
    }
    struct Dir(std::path::PathBuf);
    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn dir(name: &str) -> Dir {
        let d = std::env::temp_dir().join(format!("deskloom-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir(&d).unwrap();
        Dir(d)
    }

    #[test]
    fn picks_the_highest_version_and_never_goes_back() {
        let sha = format!("\"sha256:{}\"", "AB".repeat(32));
        let f = |v: &str| installer(v);
        let json = format!(
            "[{}]",
            [
                entry("v0.4.9", false, &f("0.4.9"), &sha),
                entry("v0.10.0", false, &f("0.10.0"), "null"),
                entry("v0.10.0-beta.11", false, &f("0.10.0-beta.11"), &sha),
                entry("v0.10.0-beta.2", false, &f("0.10.0-beta.2"), &sha),
                entry("v0.12.0", true, &f("0.12.0"), &sha),
                entry("v0.11.0", false, "source.zip", &sha),
                entry("v0.13.0", false, &f("0.4.0"), &sha),
                entry("nightly", false, &f("nightly"), &sha),
            ]
            .join(",")
        );
        let v = parse(&json).unwrap();
        assert_eq!(v.iter().map(|r| r.version.as_str()).collect::<Vec<_>>(), ["0.10.0", "0.10.0-beta.11", "0.10.0-beta.2", "0.4.9"]);
        assert_eq!((v[0].sha.as_str(), v[1].sha.clone()), ("", "ab".repeat(32)));
        assert_eq!(newer(&v, "0.9.12").unwrap().version, "0.10.0");
        assert_eq!(newer(&v, "0.10.0-beta.11").unwrap().version, "0.10.0");
        for here in ["0.10.0", "0.10.0+7", "0.10.1", "1.0.0"] {
            assert_eq!(newer(&v, here), None, "{here}");
        }
        assert_eq!(newer(&v[1..], "0.10.0"), None, "a beta is older than its release");
        assert_eq!(newer(&[], "0.1.0"), None);
        assert_eq!(parse("<html>").unwrap_err(), Fault::Unreadable);
    }

    #[test]
    fn opens_only_github() {
        let ok = |s: &str, file, first| trusted(&Url::parse(s).unwrap(), file, first);
        let good = "https://github.com/sayanm24/deskloom/releases/download/v0.4.0/DeskLoom_0.4.0_x64-setup.exe";
        assert!(ok(good, true, true) && ok(&api(), false, true));
        assert!(ok("https://release-assets.githubusercontent.com/x?sig=1", true, false));
        assert!(!ok("https://release-assets.githubusercontent.com/x", true, true), "a file must start at the project");
        for bad in [
            "http://github.com/sayanm24/deskloom/releases/download/v1/a.exe",
            "https://github.com/someone/deskloom/releases/download/v1/a.exe",
            "https://github.com/sayanm24/deskloom/releases/download/../../../../someone/x/releases/download/v1/a.exe",
            "https://github.com@evil.example/sayanm24/deskloom/releases/download/v1/a.exe",
            "https://me:pw@github.com/sayanm24/deskloom/releases/download/v1/a.exe",
            "https://github.com:8443/sayanm24/deskloom/releases/download/v1/a.exe",
            "https://github.com.evil.example/sayanm24/deskloom/releases/download/v1/a.exe",
            "https://evilgithubusercontent.com/a.exe",
            "https://api.github.com/a.exe",
            "file:///c:/windows/system32/calc.exe",
        ] {
            assert!(!ok(bad, true, false), "{bad}");
        }
        assert!(!ok(good, false, true));
    }

    #[test]
    fn check_says_what_went_wrong() {
        let sha = format!("\"sha256:{}\"", "0".repeat(64));
        let list = format!("[{}]", entry("v9.0.0", false, &installer("9.0.0"), &sha));
        serve(move |_, _| whole(list.as_bytes()));
        assert_eq!(check().unwrap()[0].version, "9.0.0");
        let t = now() / 1000 + 600;
        serve(move |_, _| (format!("403 Forbidden\r\nContent-Length: 0\r\nX-RateLimit-Remaining: 0\r\nX-RateLimit-Reset: {t}"), vec![]));
        assert!(matches!(check(), Err(Fault::Limit(10))), "{:?}", check());
        serve(|_, _| ("429 Slow\r\nContent-Length: 0\r\nRetry-After: 61".into(), vec![]));
        assert_eq!(check().unwrap_err(), Fault::Limit(2));
        serve(|_, _| ("403 No\r\nContent-Length: 0".into(), vec![]));
        assert_eq!(check().unwrap_err(), Fault::Server(403));
        serve(|_, _| ("503 Down\r\nContent-Length: 0".into(), vec![]));
        assert_eq!(check().unwrap_err(), Fault::Server(503));
        serve(|_, _| whole(b"<html>sign in to the hotel wifi</html>"));
        assert_eq!(check().unwrap_err(), Fault::Unreadable);
        serve(|_, _| ("302 Go\r\nContent-Length: 0\r\nLocation: http://evil.example/".into(), vec![]));
        assert_eq!(check().unwrap_err(), Fault::Stranger);
        serve(|_, b| (format!("302 Go\r\nContent-Length: 0\r\nLocation: {b}/again"), vec![]));
        assert_eq!(check().unwrap_err(), Fault::Server(310), "endless redirects end");
        let free = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        LOCAL.with(|l| *l.borrow_mut() = format!("http://{free}"));
        assert_eq!(check().unwrap_err(), Fault::Offline);
    }

    #[test]
    fn keeps_a_download_only_if_it_matches() {
        let body: Vec<u8> = (0..300_000u32).map(|i| (i * 7) as u8).collect();
        let sent = body.clone();
        let base = serve(move |p, b| match p {
            "/get" => (format!("302 Found\r\nContent-Length: 0\r\nLocation: {b}/file"), vec![]),
            "/file" => whole(&sent),
            "/short" => (format!("200 OK\r\nContent-Length: {}", sent.len()), sent[..100_000].to_vec()),
            "/unsaid" => ("200 OK".into(), sent[..100_000].to_vec()),
            "/away" => ("302 Found\r\nContent-Length: 0\r\nLocation: https://evil.example/file".into(), vec![]),
            _ => ("404 Not Found\r\nContent-Length: 0".into(), vec![]),
        });
        let d = dir("get");
        let to = d.0.join("a.exe");
        let good = Release { file: base.clone() + "/get", size: body.len() as u64, sha: sum(&body), ..rel("9.0.0") };
        let mut seen = vec![];
        download(&good, &to, &|| false, &mut |n| seen.push(n)).unwrap();
        assert_eq!(fs::read(&to).unwrap(), body);
        assert!(seen.windows(2).all(|w| w[0] < w[1]) && seen.last() == Some(&good.size));
        drop(verify(&good, &to).unwrap());

        // Changed or taken away between download and install.
        fs::write(&to, [&body[..299_999], b"!"].concat()).unwrap();
        assert_eq!(verify(&good, &to).unwrap_err(), Fault::Mismatch);
        fs::remove_file(&to).unwrap();
        assert_eq!(verify(&good, &to).unwrap_err(), Fault::Blocked);

        let fails = |r: Release, stop: bool| {
            let e = download(&r, &to, &|| stop, &mut |_| {}).unwrap_err();
            assert!(!to.exists(), "left behind after {e:?}");
            e
        };
        let with = |path: &str| Release { file: base.clone() + path, ..good.clone() };
        assert_eq!(fails(Release { sha: sum(b"other"), ..good.clone() }, false), Fault::Mismatch);
        assert_eq!(fails(Release { size: 200_000, ..good.clone() }, false), Fault::Mismatch);
        assert_eq!(fails(Release { sha: String::new(), ..good.clone() }, false), Fault::NoSum);
        assert_eq!(fails(with("/short"), false), Fault::Cut);
        assert_eq!(fails(with("/unsaid"), false), Fault::Cut);
        assert_eq!(fails(with("/away"), false), Fault::Stranger);
        assert_eq!(fails(with("/none"), false), Fault::Gone);
        assert_eq!(fails(Release { file: "https://evil.example/a.exe".into(), ..good.clone() }, false), Fault::Stranger);
        assert_eq!(fails(good.clone(), true), Fault::Stopped);
        #[cfg(target_os = "linux")]
        {
            let mut full = fs::OpenOptions::new().write(true).open("/dev/full").unwrap();
            assert_eq!(copy(&good, &mut &body[..], &mut full, &|| false, &mut |_| {}).unwrap_err(), Fault::Full);
        }
        assert_eq!(Fault::from(io::Error::from(io::ErrorKind::PermissionDenied)), Fault::Blocked);
    }

    #[test]
    fn reads_the_changelog() {
        let md = "# Changelog\r\nintro\r\n\r\n## 0.5.0\r\n\r\n## 0.4.0 - 2026-12-24\r\n\r\n### New\r\n- one\r\n\r\n## 0.3.0 - 2026-12-23\r\n- old\r\n";
        let v = changelog(md);
        assert_eq!(v.len(), 2, "an empty part is skipped");
        assert_eq!((v[0].version.as_str(), v[0].date.as_str(), v[0].notes.as_str()), ("0.4.0", "2026-12-24", "### New\n- one"));
        let hub = |v: &str| Release { notes: "link".into(), size: 5, ..rel(v) };
        let h = history(md, &[hub("0.6.0"), hub("0.5.0"), hub("0.3.0"), hub("0.2.0")], "0.4.0", Some(&hub("0.6.0")));
        let got: Vec<_> = h.iter().map(|r| (r.version.as_str(), r.notes.as_str(), r.size)).collect();
        assert_eq!(got, [("0.5.0", "link", 5), ("0.4.0", "### New\n- one", 0), ("0.3.0", "- old", 5), ("0.2.0", "link", 5)]);
        assert!(history(md, &[], "0.3.0", None).iter().all(|r| r.version == "0.3.0"), "no news from the future");
        // The file that ships with the app.
        assert!(changelog(NOTES).iter().any(|r| r.version == "0.3.0" && r.date == "2026-12-23"));
    }

    #[test]
    fn tells_about_a_new_version_once() {
        let b = |seen: &str| Book { seen: seen.into(), ..Default::default() };
        assert!(!b("").is_new("0.4.0", false), "first install");
        assert!(b("").is_new("0.4.0", true), "from a version without updates");
        assert!(b("0.4.0").is_new("0.5.0", true) && b("0.5.0-beta.1").is_new("0.5.0", true));
        assert!(!b("0.5.0").is_new("0.5.0", true) && !b("0.5.0").is_new("0.4.0", true));
        let d = dir("book");
        let p = d.0.join("updates.json");
        Book { list: vec![rel("1.0.0")], checked: 5, ..b("0.4.0") }.save(&p);
        let r = Book::load(&p);
        assert_eq!((r.list.len(), r.checked, r.seen.as_str()), (1, 5, "0.4.0"));
        fs::write(&p, "{broken").unwrap();
        assert_eq!(Book::load(&p).checked, 0);
    }

    #[test]
    fn sweeps_only_old_downloads() {
        let d = dir("sweep");
        for n in [&format!("{TEMP}1"), "other"] {
            fs::create_dir(d.0.join(n)).unwrap();
        }
        sweep(&d.0, SystemTime::now() - Duration::from_secs(60));
        assert!(d.0.join(format!("{TEMP}1")).exists());
        sweep(&d.0, SystemTime::now() + Duration::from_secs(60));
        assert!(!d.0.join(format!("{TEMP}1")).exists() && d.0.join("other").exists());
    }
}
