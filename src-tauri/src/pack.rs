//! Living picture packs: a zip with one or more wallpapers, each a pack.json with its pictures and meshes.
//! The zip may come from anywhere, so everything in it is checked before a single file is kept.
use flate2::{read::DeflateDecoder, Crc};
use serde_json::{json, Value};
use std::{
    collections::{BTreeSet, HashMap},
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};

const MB: u64 = 1 << 20;
const FILE_MAX: u64 = 64 * MB;
const ALL_MAX: u64 = 1500 * MB;
const SIDE_MAX: u32 = 8192;
const EFFECTS: [&str; 15] =
    ["snow", "settle", "petals", "leaves", "embers", "sparks", "dust", "bokeh", "rain", "mist", "glint", "tear", "rays", "fog", "flames"];

struct Entry {
    at: u64,
    packed: u64,
    size: u64,
    crc: u32,
    deflated: bool,
}

fn u16_at(b: &[u8], i: usize) -> Option<u64> {
    Some(u16::from_le_bytes(b.get(i..i + 2)?.try_into().ok()?) as u64)
}
fn u32_at(b: &[u8], i: usize) -> Option<u64> {
    Some(u32::from_le_bytes(b.get(i..i + 4)?.try_into().ok()?) as u64)
}

/// The list at the end of the zip: name -> where it is and how large it says it is.
fn list(f: &mut File) -> Option<HashMap<String, Entry>> {
    let len = f.seek(SeekFrom::End(0)).ok()?;
    let tail = len.min(66_000);
    f.seek(SeekFrom::Start(len - tail)).ok()?;
    let mut b = vec![];
    f.take(tail).read_to_end(&mut b).ok()?;
    let end = b.windows(4).rposition(|w| w == b"PK\x05\x06")?;
    let (count, size, start) = (u16_at(&b, end + 10)?, u32_at(&b, end + 12)?, u32_at(&b, end + 16)?);
    if count > 2000 || size > 2 * MB || start + size > len {
        return None;
    }
    f.seek(SeekFrom::Start(start)).ok()?;
    let mut d = vec![];
    f.take(size).read_to_end(&mut d).ok()?;
    let (mut all, mut i) = (HashMap::new(), 0);
    for _ in 0..count {
        if d.get(i..i + 4)? != b"PK\x01\x02" {
            return None;
        }
        let (flags, how) = (u16_at(&d, i + 8)?, u16_at(&d, i + 10)?);
        let (n, x, c) = (u16_at(&d, i + 28)? as usize, u16_at(&d, i + 30)? as usize, u16_at(&d, i + 32)? as usize);
        let name = std::str::from_utf8(d.get(i + 46..i + 46 + n)?).unwrap_or("").replace('\\', "/");
        // Encrypted or unusually packed files are left out, and then reported as missing.
        if flags & 1 == 0 && (how == 0 || how == 8) && !name.ends_with('/') {
            all.insert(name, Entry { at: u32_at(&d, i + 42)?, packed: u32_at(&d, i + 20)?, size: u32_at(&d, i + 24)?, crc: u32_at(&d, i + 16)? as u32, deflated: how == 8 });
        }
        i += 46 + n + x + c;
    }
    Some(all)
}

/// Unpacks one file, never more than it said and never more than `max`.
fn read(f: &mut File, e: &Entry, max: u64) -> Option<Vec<u8>> {
    if e.size > max {
        return None;
    }
    let mut h = [0u8; 30];
    f.seek(SeekFrom::Start(e.at)).ok()?;
    f.read_exact(&mut h).ok()?;
    if &h[..4] != b"PK\x03\x04" {
        return None;
    }
    f.seek(SeekFrom::Current((u16_at(&h, 26)? + u16_at(&h, 28)?) as i64)).ok()?;
    let mut v = Vec::with_capacity(e.size as usize);
    let raw = f.take(e.packed);
    if e.deflated {
        DeflateDecoder::new(raw).take(e.size + 1).read_to_end(&mut v).ok()?;
    } else {
        raw.take(e.size + 1).read_to_end(&mut v).ok()?;
    }
    let mut c = Crc::new();
    c.update(&v);
    (v.len() as u64 == e.size && c.sum() == e.crc).then_some(v)
}

/// Only plain names: no folders, no dots at the start, no Windows device tricks.
fn plain(n: &str, kinds: &[&str]) -> bool {
    n.split_once('.').is_some_and(|(a, k)| {
        !a.is_empty() && a.len() <= 40 && kinds.contains(&k) && a.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    }) && !["con", "nul", "aux", "prn"].contains(&n.split('.').next().unwrap_or("").to_ascii_lowercase().as_str())
}

/// Width and height from the start of a picture, without decoding it.
fn picture_size(b: &[u8]) -> Option<(u32, u32)> {
    let be = |i: usize| Some(u32::from_be_bytes(b.get(i..i + 4)?.try_into().ok()?));
    if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Some((be(16)?, be(20)?));
    }
    if b.get(4..8)? == b"ftyp" && b.get(8..12)? == b"avif" {
        // Every size the file mentions counts, so a large one can't hide behind a small one.
        let head = &b[..b.len().min(8192)];
        let sizes: Vec<_> = head.windows(4).enumerate().filter(|(_, w)| w == b"ispe").filter_map(|(i, _)| Some((be(i + 8)?, be(i + 12)?))).collect();
        return Some((sizes.iter().map(|s| s.0).max()?, sizes.iter().map(|s| s.1).max()?));
    }
    None
}

fn good_mesh(b: &[u8]) -> bool {
    let (Some(n), Some(m)) = (u32_at(b, 4), u32_at(b, 8)) else { return false };
    let v = 12 + n as usize * 60;
    b.starts_with(b"DLM1") && (3..65_536).contains(&n) && m % 3 == 0 && m <= 600_000 && b.len() == v + m as usize * 2
        && b[12..v].chunks_exact(4).all(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]]).abs() < 1e4)
        && b[v..].chunks_exact(2).all(|c| (u16::from_le_bytes([c[0], c[1]]) as u64) < n)
}

/// Every number is sane and every text short.
fn calm(v: &Value) -> bool {
    match v {
        Value::Number(n) => n.as_f64().is_some_and(|x| x.abs() <= 1e5),
        Value::String(s) => s.len() <= 300,
        Value::Array(a) => a.len() <= 4000 && a.iter().all(calm),
        Value::Object(o) => o.len() <= 80 && o.values().all(calm),
        _ => true,
    }
}
fn items<'a>(p: &'a Value, k: &str, max: usize) -> Result<&'a [Value], String> {
    match &p[k] {
        Value::Null => Ok(&[]),
        Value::Array(a) if a.len() <= max && a.iter().all(|x| x.is_object()) => Ok(a),
        _ => Err(format!("its list of {k} is damaged or too long")),
    }
}
fn numbers(v: &Value, n: usize) -> bool {
    v.as_array().is_some_and(|a| a.len() == n && a.iter().all(Value::is_number))
}

/// Checks pack.json and returns the files it needs.
fn check(p: &Value) -> Result<BTreeSet<String>, String> {
    if p["format"] != "deskloom-living" {
        return Err("it is not a DeskLoom wallpaper pack".into());
    }
    match p["version"].as_u64() {
        Some(1) => {}
        Some(v) if v > 1 => return Err("it needs a newer version of DeskLoom".into()),
        _ => return Err("its version is missing".into()),
    }
    if !calm(p) {
        return Err("it holds impossible values".into());
    }
    if !p["name"].as_str().is_some_and(|n| !n.trim().is_empty() && n.chars().count() <= 60 && !n.chars().any(char::is_control)) {
        return Err("it has no usable name".into());
    }
    if !["w", "h"].iter().all(|k| p[k].as_u64().is_some_and(|v| (64..=16384).contains(&v))) || !numbers(&p["area"], 4) || !numbers(&p["view"]["focus"], 2) || !p["view"]["zoom"].is_number() {
        return Err("its picture size is damaged".into());
    }
    let mut need = BTreeSet::from(["thumb.jpg".to_string()]);
    let mut want = |v: &Value, kinds: &[&str]| -> Result<(), String> {
        let n = v.as_str().unwrap_or("");
        if !plain(n, kinds) {
            return Err(format!("it names a file DeskLoom does not accept ({})", n.chars().take(40).collect::<String>()));
        }
        need.insert(n.to_string());
        Ok(())
    };
    let (pic, mesh) = (["avif", "png"], ["bin"]);
    let layers = items(p, "layers", 24)?;
    if layers.is_empty() {
        return Err("it has no layers".into());
    }
    let strands = items(p, "strands", 200)?;
    let bodies = items(p, "bodies", 4)?;
    for l in layers {
        want(&l["img"], &pic)?;
        want(&l["mesh"], &mesh)?;
        if !l["flow"].is_null() {
            want(&l["flow"], &pic)?;
        }
        if !numbers(&l["box"], 4) || !l["name"].is_string() || !l["body"].as_i64().is_some_and(|b| (-1..4).contains(&b)) {
            return Err("one of its layers is damaged".into());
        }
    }
    for e in items(p, "eyes", 8)? {
        want(&e["img"], &pic)?;
        want(&e["mesh"], &mesh)?;
        let lids = e["lids"].as_array().is_some_and(|l| l.len() == 96 && l.iter().all(|x| numbers(x, 4)));
        if !lids || !["at", "ex", "glance"].iter().all(|k| numbers(&e[k], 2)) || !["room", "iris"].iter().all(|k| numbers(&e[k], 4)) || !e["cells"].as_u64().is_some_and(|c| (1..=12).contains(&c)) {
            return Err("one of its eyes is damaged".into());
        }
    }
    for k in ["maps", "relief"] {
        if !p[k].is_null() {
            want(&p[k], &pic)?;
        }
    }
    if !strands.iter().all(|s| s["pts"].as_array().map_or(numbers(&s["pivot"], 2), |a| a.len() == 12 && a.iter().all(|q| numbers(q, 2)))) || !bodies.iter().all(|b| numbers(&b["pivot"], 2)) {
        return Err("its movement is damaged".into());
    }
    for x in items(p, "fx", 32)? {
        if !EFFECTS.contains(&x["type"].as_str().unwrap_or("")) || x["count"].as_f64().is_some_and(|c| !(0.0..=3000.0).contains(&c)) || x["points"].as_array().is_some_and(|a| a.is_empty() || !a.iter().all(|q| numbers(q, 2))) {
            return Err("one of its effects is unknown or too large".into());
        }
    }
    if !items(p, "lights", 8)?.iter().all(|l| numbers(&l["at"], 2) && numbers(&l["color"], 3)) || !items(p, "settings", 24)?.iter().all(|s| s["k"].is_string() && s["label"].is_string()) {
        return Err("its lights or settings are damaged".into());
    }
    items(p, "order", 80)?;
    Ok(need)
}

/// When a pack was made, in ms. It is text, because a number this large would be refused as impossible. Packs from before 25 December 2026 don't say.
fn made(p: &Value) -> Option<u64> {
    p["made"].as_str()?.parse().ok()
}
fn changed(p: &Path) -> u64 {
    let t = fs::metadata(p).and_then(|m| m.modified()).ok();
    t.and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64)
}
/// How new the installed copy of a pack is, in ms.
pub fn age(home: &Path) -> u64 {
    let p = home.join("pack.json");
    let own = fs::read(&p).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).and_then(|v| made(&v));
    own.unwrap_or(0).max(changed(&p))
}

/// A newer copy of an installed wallpaper that lies in a folder.
pub struct Fresh {
    pub key: String,
    pub name: String,
    pub zip: PathBuf,
    when: u64,
}
/// Looks through the zips in `dirs` for newer copies of the wallpapers in `have` (key and folder); the newest of each wins.
/// A pack that says when it was made is compared by that, any other by the age of its file. The same pictures again are not news.
pub fn fresher(dirs: &[PathBuf], have: &[(String, PathBuf)]) -> Vec<Fresh> {
    let mut best: Vec<Fresh> = vec![];
    for zip in dirs.iter().flat_map(|d| zips(d)) {
        let Some((mut f, all, names)) = open(&zip) else { continue };
        for n in names {
            let Some(v) = read(&mut f, &all[&n], 4 * MB).and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
            let Some((key, home)) = have.iter().find(|(k, _)| Some(k.as_str()) == v["id"].as_str()) else { continue };
            let here = fs::read(home.join("pack.json")).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).unwrap_or_default();
            let newer = match (made(&v), made(&here)) {
                (Some(a), Some(b)) => a > b,
                (a, b) => b.is_none() && (a.is_some() || changed(&zip) > changed(&home.join("pack.json"))),
            };
            let Ok(need) = check(&v) else { continue };
            let d = n.trim_end_matches("pack.json");
            let same = |n: &str| {
                let (Some(e), Ok(b)) = (all.get(&format!("{d}{n}")), fs::read(home.join(n))) else { return false };
                let mut c = Crc::new();
                c.update(&b);
                e.size == b.len() as u64 && e.crc == c.sum()
            };
            if !newer || (same("pack.json") && need.iter().all(|n| same(n))) {
                continue;
            }
            let x = Fresh { key: key.clone(), name: v["name"].as_str().unwrap_or("").into(), zip: zip.clone(), when: made(&v).unwrap_or(0).max(changed(&zip)) };
            match best.iter_mut().find(|b| b.key == x.key) {
                Some(b) if b.when >= x.when => {}
                Some(b) => *b = x,
                None => best.push(x),
            }
        }
    }
    best
}

/// Copies the wallpapers in the zip into `library` and describes each for the panel. `only`: just the ones with these keys.
pub fn import(zip: &Path, library: &Path, only: Option<&[String]>) -> Result<Vec<Value>, String> {
    let mut f = File::open(zip).map_err(|_| "This file could not be opened.".to_string())?;
    let all = list(&mut f).ok_or("This is not a zip file DeskLoom can read.")?;
    let mut packs: Vec<&str> = all.keys().filter_map(|n| n.strip_suffix("pack.json")).filter(|d| d.is_empty() || (d.ends_with('/') && d.matches('/').count() <= 2)).collect();
    packs.sort_unstable();
    if let Some(keys) = only {
        packs.retain(|d| {
            let v = read(&mut f, &all[&format!("{d}pack.json")], 4 * MB).and_then(|b| serde_json::from_slice::<Value>(&b).ok());
            v.is_some_and(|v| keys.iter().any(|k| v["id"].as_str() == Some(k)))
        });
    }
    if packs.is_empty() {
        return Err("There is no DeskLoom wallpaper in this zip file.".into());
    }
    if packs.len() > 40 || all.values().map(|e| e.size).sum::<u64>() > ALL_MAX {
        return Err("This zip file is too large.".into());
    }
    let (mut done, mut bad) = (vec![], vec![]);
    for d in packs {
        let title = d.trim_end_matches('/').rsplit('/').next().filter(|s| !s.is_empty()).unwrap_or("This pack").chars().take(40).collect::<String>();
        match one(&mut f, &all, d, library) {
            Ok(v) => done.push(v),
            Err(e) => bad.push(format!("{title}: {e}.")),
        }
    }
    if done.is_empty() {
        return Err(format!("Nothing was added. {}", bad.join(" ")));
    }
    if !bad.is_empty() {
        done.push(json!({ "error": bad.join(" ") }));
    }
    Ok(done)
}

fn zips(dir: &Path) -> Vec<PathBuf> {
    let Ok(d) = fs::read_dir(dir) else { return vec![] };
    d.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("zip"))).take(200).collect()
}
/// A zip that holds wallpapers, and the names of their pack.json files.
fn open(p: &Path) -> Option<(File, HashMap<String, Entry>, Vec<String>)> {
    let mut f = File::open(p).ok()?;
    let all = list(&mut f)?;
    let mut names: Vec<_> = all.keys().filter(|n| (*n == "pack.json" || n.ends_with("/pack.json")) && n.matches('/').count() <= 2).cloned().collect();
    names.sort_unstable();
    (!names.is_empty() && names.len() <= 40).then_some((f, all, names))
}

/// The packs lying in a folder: where, and the key and name of every wallpaper in them.
pub fn look(dir: &Path) -> Vec<Value> {
    zips(dir).into_iter().filter_map(|p| {
        let (mut f, all, names) = open(&p)?;
        let inside: Vec<Value> = names.iter().filter_map(|n| {
            let v: Value = serde_json::from_slice(&read(&mut f, &all[n], 4 * MB)?).ok()?;
            check(&v).ok()?;
            Some(json!({ "key": v["id"].as_str().filter(|k| !k.is_empty())?, "name": v["name"].as_str()? }))
        }).collect();
        let m = fs::metadata(&p).ok()?;
        let when = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |t| t.as_secs());
        (!inside.is_empty()).then(|| json!({ "rev": format!("{}-{when}", m.len()), "path": p.to_string_lossy(), "folder": dir.file_name().map(|n| n.to_string_lossy().into_owned()), "inside": inside }))
    }).collect()
}

fn one(f: &mut File, all: &HashMap<String, Entry>, dir: &str, library: &Path) -> Result<Value, String> {
    let mut get = |n: &str, max: u64| all.get(&format!("{dir}{n}")).ok_or(format!("{n} is missing")).and_then(|e| read(f, e, max).ok_or(format!("{n} is damaged or too large")));
    let text = get("pack.json", 4 * MB)?;
    let p: Value = serde_json::from_slice(&text).map_err(|_| "its pack.json can't be read")?;
    let need = check(&p)?;
    let id = format!("pk-{:016x}", rand::random::<u64>());
    let (part, home) = (library.join(format!("{id}.part")), library.join(&id));
    let mut copy = || -> Result<(), String> {
        fs::create_dir_all(&part).map_err(|e| e.to_string())?;
        for n in &need {
            let b = get(n, FILE_MAX)?;
            let ok = match n.rsplit('.').next() {
                Some("bin") => good_mesh(&b),
                Some("jpg") => b.starts_with(&[0xff, 0xd8, 0xff]),
                _ => picture_size(&b).is_some_and(|(w, h)| (1..=SIDE_MAX).contains(&w) && (1..=SIDE_MAX).contains(&h)),
            };
            if !ok {
                return Err(format!("{n} is damaged or too large"));
            }
            fs::write(part.join(n), b).map_err(|e| format!("it could not be saved: {e}"))?;
        }
        fs::write(part.join("pack.json"), &text).map_err(|e| format!("it could not be saved: {e}"))?;
        fs::rename(&part, &home).map_err(|e| format!("it could not be saved: {e}"))
    };
    if let Err(e) = copy() {
        let _ = fs::remove_dir_all(&part);
        return Err(e);
    }
    let path = |n: &str| home.join(n).to_string_lossy().into_owned();
    Ok(json!({ "id": id, "name": p["name"], "group": p["group"].as_str().filter(|g| g.len() <= 16), "key": p["id"].as_str().unwrap_or(""), "src": path("pack.json"), "thumb": path("thumb.jpg") }))
}

/// The largest wallpaper file DeskLoom fetches.
pub const WALL_MAX: u64 = 300 * MB;

/// "night-city_2" as people write it: "Night City 2".
fn title(key: &str) -> String {
    let words = key.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).map(|w| {
        let mut c = w.chars();
        c.next().map(|f| f.to_uppercase().chain(c).collect::<String>()).unwrap_or_default()
    });
    let t = words.collect::<Vec<_>>().join(" ").chars().take(40).collect::<String>();
    if t.is_empty() { "Video".into() } else { t }
}

/// The kind of video by its first bytes; a name proves nothing.
fn film(head: &[u8]) -> Option<&'static str> {
    if head.get(4..8) == Some(b"ftyp") {
        return Some("mp4");
    }
    head.starts_with(&[0x1a, 0x45, 0xdf, 0xa3]).then_some("webm")
}

/// Puts a video in a folder of its own in `library` and describes it for the panel.
fn video(bytes: &mut dyn Read, key: &str, name: &str, library: &Path) -> Result<Value, String> {
    let mut head = vec![];
    bytes.take(64).read_to_end(&mut head).map_err(|e| e.to_string())?;
    let kind = film(&head).ok_or("it is not an MP4 or WebM video")?;
    let id = format!("pk-{:016x}", rand::random::<u64>());
    let home = library.join(&id);
    let to = home.join(format!("video.{kind}"));
    let put = || -> std::io::Result<()> {
        fs::create_dir_all(&home)?;
        let mut f = File::create(&to)?;
        std::io::Write::write_all(&mut f, &head)?;
        std::io::copy(bytes, &mut f)?;
        f.sync_all()
    };
    let mut put = put;
    if let Err(e) = put() {
        let _ = fs::remove_dir_all(&home);
        return Err(format!("it could not be saved: {e}"));
    }
    Ok(json!({ "id": id, "name": title(name), "group": null, "key": key, "src": to.to_string_lossy(), "thumb": "", "kind": "video" }))
}

/// Everything in a published wallpaper file: a video, or a zip with videos and packs. Also says what was left out, and why.
pub fn published(file: &Path, name: &str, library: &Path) -> (Vec<Value>, Vec<String>) {
    let (mut got, mut bad) = (vec![], vec![]);
    let key = name.split(".wallpaper.").next().unwrap_or(name);
    if !name.ends_with(".zip") {
        match File::open(file).map_err(|e| e.to_string()).and_then(|mut f| video(&mut f, key, key, library)) {
            Ok(v) => got.push(v),
            Err(e) => bad.push(format!("{name}: {e}.")),
        }
        return (got, bad);
    }
    let Some((mut f, all)) = File::open(file).ok().and_then(|mut f| list(&mut f).map(|a| (f, a))) else {
        return (got, vec![format!("{name}: it is not a zip file DeskLoom can read.")]);
    };
    if all.values().map(|e| e.size).sum::<u64>() > ALL_MAX {
        return (got, vec![format!("{name}: it is too large.")]);
    }
    if all.keys().any(|n| n == "pack.json" || n.ends_with("/pack.json")) {
        match import(file, library, None) {
            Ok(v) => v.into_iter().for_each(|v| match v["error"].as_str() {
                Some(e) => bad.push(e.into()),
                None => got.push(v),
            }),
            Err(e) => bad.push(format!("{name}: {e}")),
        }
    }
    let mut films: Vec<&String> = all.keys().filter(|n| {
        let l = n.to_lowercase();
        (l.ends_with(".mp4") || l.ends_with(".webm")) && !l.starts_with("__macosx") && !l.rsplit('/').next().unwrap_or("").starts_with('.')
    }).collect();
    films.sort_unstable();
    for n in films.into_iter().take(40) {
        let own = n.rsplit('/').next().unwrap_or(n);
        let own = own.rsplit_once('.').map_or(own, |x| x.0);
        let one = read(&mut f, &all[n], WALL_MAX).ok_or("it is damaged or too large".to_string());
        match one.and_then(|b| video(&mut &b[..], &format!("{key}/{own}"), own, library)) {
            Ok(v) => got.push(v),
            Err(e) => bad.push(format!("{own}: {e}.")),
        }
    }
    if got.is_empty() && bad.is_empty() {
        bad.push(format!("{name}: there is no video or DeskLoom wallpaper in it."));
    }
    (got, bad)
}

/// Removes the files of one pack.
pub fn remove(library: &Path, name: &str) {
    if name.strip_prefix("pk-").is_some_and(|h| h.len() == 16 && h.chars().all(|c| c.is_ascii_hexdigit())) {
        let _ = fs::remove_dir_all(library.join(name));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    /// A tiny zip writer, so tests can also make broken files.
    fn zip(files: &[(&str, Vec<u8>)], lie: Option<u32>) -> Vec<u8> {
        let (mut o, mut dir) = (vec![], vec![]);
        for (n, b) in files {
            let (at, mut c) = (o.len() as u32, Crc::new());
            c.update(b);
            let mut z = flate2::write::DeflateEncoder::new(vec![], flate2::Compression::fast());
            z.write_all(b).unwrap();
            let z = z.finish().unwrap();
            let size = lie.unwrap_or(b.len() as u32);
            let mut head = vec![20, 0, 0, 0, 8, 0, 0, 0, 0, 0];
            for v in [c.sum(), z.len() as u32, size] {
                head.extend(v.to_le_bytes());
            }
            head.extend((n.len() as u16).to_le_bytes());
            head.extend([0, 0]);
            o.extend(b"PK\x03\x04");
            o.extend(&head);
            o.extend(n.as_bytes());
            o.extend(&z);
            dir.extend(b"PK\x01\x02\x14\x00");
            dir.extend(&head);
            dir.extend([0; 10]);
            dir.extend(at.to_le_bytes());
            dir.extend(n.as_bytes());
        }
        let (at, n) = (o.len() as u32, (files.len() as u16).to_le_bytes());
        o.extend(&dir);
        o.extend(b"PK\x05\x06\0\0\0\0");
        o.extend(n);
        o.extend(n);
        o.extend((dir.len() as u32).to_le_bytes());
        o.extend(at.to_le_bytes());
        o.extend([0, 0]);
        o
    }
    fn png(w: u32, h: u32) -> Vec<u8> {
        [b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".as_slice(), &w.to_be_bytes(), &h.to_be_bytes(), &[8, 6, 0, 0, 0]].concat()
    }
    fn mesh(last: u16) -> Vec<u8> {
        [b"DLM1".as_slice(), &3u32.to_le_bytes(), &3u32.to_le_bytes(), &[0; 180], &0u16.to_le_bytes(), &1u16.to_le_bytes(), &last.to_le_bytes()].concat()
    }
    fn good() -> Value {
        json!({ "format": "deskloom-living", "version": 1, "id": "a", "name": "A", "group": "anime", "w": 640, "h": 360, "area": [0, 0, 1, 1], "view": { "focus": [0.5, 0.5], "zoom": 1.05 },
                "layers": [{ "name": "back", "img": "back.png", "mesh": "back.bin", "box": [0, 0, 1, 1], "body": -1 }] })
    }
    fn files(p: &Value, dir: &str) -> Vec<(String, Vec<u8>)> {
        [("pack.json", p.to_string().into_bytes()), ("back.png", png(640, 360)), ("back.bin", mesh(2)), ("thumb.jpg", vec![0xff, 0xd8, 0xff, 0xe0])].into_iter().map(|(n, b)| (format!("{dir}{n}"), b)).collect()
    }
    fn run(f: &[(String, Vec<u8>)], lie: Option<u32>) -> (Result<Vec<Value>, String>, Vec<String>) {
        let d = std::env::temp_dir().join(format!("deskloom-pack-{:x}", rand::random::<u64>()));
        fs::create_dir_all(d.join("lib")).unwrap();
        let list: Vec<(&str, Vec<u8>)> = f.iter().map(|(n, b)| (n.as_str(), b.clone())).collect();
        fs::write(d.join("x.zip"), zip(&list, lie)).unwrap();
        let r = import(&d.join("x.zip"), &d.join("lib"), None);
        let left = fs::read_dir(d.join("lib")).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
        let _ = fs::remove_dir_all(d);
        (r, left)
    }

    #[test]
    fn takes_one_or_many() {
        let (r, left) = run(&files(&good(), ""), None);
        assert_eq!((r.unwrap()[0]["name"].as_str(), left.len()), (Some("A"), 1));
        let two = [files(&good(), "a/"), files(&good(), "all/b/")].concat();
        assert_eq!(run(&two, None).0.unwrap().len(), 2);
        let d = std::env::temp_dir().join(format!("dl-look-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        fs::write(d.join("Two.ZIP"), zip(&two.iter().map(|(n, b)| (n.as_str(), b.clone())).collect::<Vec<_>>(), None)).unwrap();
        fs::write(d.join("other.zip"), b"not a zip").unwrap();
        let seen = look(&d);
        assert_eq!((seen.len(), seen[0]["inside"].as_array().unwrap().len()), (1, 2));
        assert!(look(&d.join("nowhere")).is_empty());
        let _ = fs::remove_dir_all(&d);
    }
    #[test]
    fn keeps_the_good_one() {
        let mut p = good();
        p["version"] = json!(2);
        let (r, left) = run(&[files(&good(), "a/"), files(&p, "b/")].concat(), None);
        let r = r.unwrap();
        assert!(r[1]["error"].as_str().unwrap().contains("newer version") && left.len() == 1);
    }
    #[test]
    fn refuses_bad_packs() {
        let no = |f: Vec<(String, Vec<u8>)>, lie, why: &str| {
            let (r, left) = run(&f, lie);
            let e = r.unwrap_err();
            assert!(e.contains(why), "{e}");
            assert!(left.is_empty(), "{left:?}");
        };
        let with = |k: &str, v: Value| {
            let mut p = good();
            p[k] = v;
            files(&p, "")
        };
        for n in ["../back.png", "/etc/x.png", "a/b.png", "..\\b.png", "back.exe", "con.png", ".png", "back.png.exe"] {
            no(with("maps", json!(n)), None, "does not accept");
        }
        no(with("w", json!(99999)), None, "picture size");
        no(with("area", json!([0, 0, 1, 1e9])), None, "impossible");
        no(with("fx", json!([{ "type": "snow", "count": 1e5 }])), None, "too large");
        no(with("fx", json!([{ "type": "script" }])), None, "unknown");
        no(with("layers", json!([])), None, "no layers");
        no(with("maps", json!("gone.png")), None, "missing");
        let swap = |i: usize, b: Vec<u8>| {
            let mut f = files(&good(), "");
            f[i].1 = b;
            f
        };
        no(swap(1, png(20000, 20)), None, "back.png");
        no(swap(1, b"MZ not a picture".to_vec()), None, "back.png");
        no(swap(2, mesh(7)), None, "back.bin");
        no(swap(0, b"{".to_vec()), None, "can't be read");
        // A file that unpacks to more, or less, than it says.
        no(files(&good(), ""), Some(10), "pack.json is damaged");
        no(files(&good(), ""), Some(u32::MAX), "too large");
        no(vec![("readme.txt".into(), vec![1])], None, "no DeskLoom wallpaper");
    }
    #[test]
    fn finds_newer_copies() {
        let d = std::env::temp_dir().join(format!("deskloom-fresh-{:x}", rand::random::<u64>()));
        let (home, dirs) = (d.join("lib"), [d.join("down")]);
        fs::create_dir_all(&home).unwrap();
        fs::create_dir_all(&dirs[0]).unwrap();
        let put = |name: &str, p: &Value, back: Vec<u8>| {
            let mut f = files(p, "a/");
            f[1].1 = back;
            let list: Vec<(&str, Vec<u8>)> = f.iter().map(|(n, b)| (n.as_str(), b.clone())).collect();
            fs::write(dirs[0].join(name), zip(&list, None)).unwrap();
        };
        let p = |made: Option<u64>| {
            let mut v = good();
            v["id"] = json!("snow");
            if let Some(m) = made {
                v["made"] = json!((1_798_185_000_000 + m).to_string());
            }
            v
        };
        let settle = |v: &Value| files(v, "").into_iter().for_each(|(n, b)| fs::write(home.join(n), b).unwrap());
        let have = [("snow".to_string(), home.clone())];
        let find = || fresher(&dirs, &have).iter().map(|f| f.zip.file_name().unwrap().to_string_lossy().into_owned()).collect::<Vec<_>>();
        settle(&p(None));
        put("same.zip", &p(None), png(640, 360));
        assert!(find().is_empty(), "the same pictures are no news");
        put("new.zip", &p(Some(20)), png(640, 361));
        assert_eq!(find(), ["new.zip"]);
        assert!(fresher(&dirs, &[("other".into(), home.clone())]).is_empty());
        settle(&p(Some(20)));
        put("new.zip", &p(Some(10)), png(640, 362));
        assert!(find().is_empty(), "never goes back");
        let got = import(&dirs[0].join("new.zip"), &d.join("lib2"), Some(&["snow".into()])).unwrap();
        assert_eq!(got.len(), 1);
        assert!(import(&dirs[0].join("new.zip"), &d.join("lib2"), Some(&["else".into()])).is_err());
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn opens_published_files() {
        let d = std::env::temp_dir().join(format!("deskloom-pub-{:x}", rand::random::<u64>()));
        let lib = d.join("lib");
        fs::create_dir_all(&lib).unwrap();
        let mp4 = || [b"\0\0\0\x18ftypisom".to_vec(), vec![7; 5000]].concat();
        let put = |n: &str, b: Vec<u8>| { let p = d.join(n); fs::write(&p, b).unwrap(); p };
        let (got, bad) = published(&put("a", mp4()), "night-city.wallpaper.mp4", &lib);
        assert!(bad.is_empty());
        assert_eq!((&got[0]["name"], &got[0]["key"], &got[0]["kind"]), (&json!("Night City"), &json!("night-city"), &json!("video")));
        assert_eq!(fs::read(got[0]["src"].as_str().unwrap()).unwrap(), mp4());
        let (got, bad) = published(&put("b", b"<html>".to_vec()), "x.wallpaper.mp4", &lib);
        assert!(got.is_empty() && bad[0].contains("not an MP4"));
        let mut p = good();
        p["id"] = json!("snow");
        let own = files(&p, "a/");
        let mut list: Vec<(&str, Vec<u8>)> = own.iter().map(|(n, b)| (n.as_str(), b.clone())).collect();
        list.extend([("v/sea.mp4", mp4()), ("v/bad.mp4", b"no".to_vec()), ("__MACOSX/v/._sea.mp4", mp4())]);
        let (got, bad) = published(&put("c", zip(&list, None)), "both.wallpaper.zip", &lib);
        assert_eq!(got.iter().map(|v| v["key"].as_str().unwrap()).collect::<Vec<_>>(), ["snow", "both/sea"]);
        assert_eq!(bad.len(), 1);
        let (got, bad) = published(&put("d", zip(&[("me.txt", b"hi".to_vec())], None)), "t.wallpaper.zip", &lib);
        assert!(got.is_empty() && bad[0].contains("no video"));
        assert_eq!(title("--"), "Video");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn removes_only_packs() {
        let d = std::env::temp_dir().join(format!("deskloom-pack-{:x}", rand::random::<u64>()));
        for n in ["pk-0123456789abcdef", "pk-..", "other"] {
            fs::create_dir_all(d.join(n)).unwrap();
        }
        for n in ["pk-0123456789abcdef", "pk-..", "other", "..", ""] {
            remove(&d, n);
        }
        assert_eq!(fs::read_dir(&d).unwrap().count(), 2);
        let _ = fs::remove_dir_all(d);
    }
}
