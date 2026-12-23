//! Numbers for the system widget and the song for the music widget.
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::sync::Mutex;
use windows::{
    Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager as Sessions,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    },
    Storage::Streams::DataReader,
    Win32::{
        Foundation::FILETIME,
        System::{
            Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
            SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX},
            Threading::GetSystemTimes,
        },
    },
};

/// idle and total CPU time at the last reading
static LAST: Mutex<(u64, u64, f64)> = Mutex::new((0, 0, 0.0));

#[tauri::command]
pub async fn system_stats() -> Value {
    let n = |f: FILETIME| (f.dwHighDateTime as u64) << 32 | f.dwLowDateTime as u64;
    let (mut i, mut k, mut u) = (FILETIME::default(), FILETIME::default(), FILETIME::default());
    let mut m = MEMORYSTATUSEX { dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    let mut p = SYSTEM_POWER_STATUS::default();
    unsafe {
        let _ = GetSystemTimes(Some(&mut i), Some(&mut k), Some(&mut u));
        let _ = GlobalMemoryStatusEx(&mut m);
        let _ = GetSystemPowerStatus(&mut p);
    }
    let (idle, total) = (n(i), n(k) + n(u)); // kernel time already includes idle
    let mut l = LAST.lock().unwrap();
    // Several monitors may ask at once; too short a gap would give noise.
    if total.saturating_sub(l.1) > 3_000_000 {
        let cpu = 100.0 * (1.0 - idle.saturating_sub(l.0) as f64 / (total - l.1) as f64);
        *l = (idle, total, cpu.clamp(0.0, 100.0));
    }
    json!({ "cpu": l.2.round(), "mem": m.dwMemoryLoad,
            "battery": if p.BatteryLifePercent <= 100 && p.BatteryFlag & 128 == 0 { Some(p.BatteryLifePercent) } else { None },
            "charging": p.ACLineStatus == 1 })
}

/// `known` is the song the widget already shows; the cover is only sent when it changes.
#[tauri::command]
pub async fn now_playing(known: String) -> Option<Value> {
    let get = || -> windows::core::Result<Value> {
        let s = Sessions::RequestAsync()?.get()?.GetCurrentSession()?;
        let p = s.TryGetMediaPropertiesAsync()?.get()?;
        let (title, artist) = (p.Title()?.to_string(), p.Artist()?.to_string());
        let playing = s.GetPlaybackInfo()?.PlaybackStatus()? == Status::Playing;
        let art = if format!("{title}|{artist}") == known {
            None
        } else {
            (|| -> windows::core::Result<String> {
                let st = p.Thumbnail()?.OpenReadAsync()?.get()?;
                let n = st.Size()?.min(3_000_000) as u32;
                let r = DataReader::CreateDataReader(&st)?;
                r.LoadAsync(n)?.get()?;
                let mut b = vec![0u8; n as usize];
                r.ReadBytes(&mut b)?;
                let kind = if b.starts_with(&[0x89, b'P']) { "png" } else { "jpeg" };
                Ok(format!("data:image/{kind};base64,{}", B64.encode(b)))
            })()
            .ok()
        };
        Ok(json!({ "title": title, "artist": artist, "playing": playing, "art": art }))
    };
    get().ok()
}
