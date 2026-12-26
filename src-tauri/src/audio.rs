//! Listens to what the PC is playing and turns it into 48 bars for visualizers.
//! Nothing is recorded or stored. Runs only while something on screen uses it.
use crate::{
    feel::{hint, kind, Ear, Heard},
    stream, Shared,
};
use cpal::{
    traits::{DeviceTrait, HostTrait, StreamTrait},
    SampleFormat,
};
use rustfft::{num_complex::Complex, FftPlanner};
use std::{
    collections::VecDeque,
    sync::{
        atomic::{AtomicBool, Ordering::Relaxed},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager};
use windows::Win32::{
    Media::Audio::{eCapture, eCommunications, eConsole, eRender, Endpoints::IAudioMeterInformation, IMMDeviceEnumerator, MMDeviceEnumerator},
    System::Com::{CoCreateInstance, CLSCTX_ALL},
};

pub static WANT: AtomicBool = AtomicBool::new(false);
/// The pet wants to feel the music (only while something is playing).
pub static PET: AtomicBool = AtomicBool::new(false);
/// What the pet hears now. `SONG_ON` says whether it counts as a song.
pub static HEARD: Mutex<Option<Heard>> = Mutex::new(None);
pub static SONG_ON: AtomicBool = AtomicBool::new(false);
/// The playing song's title; a new one makes the pet listen afresh.
pub static TITLE: Mutex<String> = Mutex::new(String::new());
const N: usize = 2048;
pub const BANDS: usize = 48;

struct Ring {
    buf: VecDeque<f32>,
    /// What came in since the pet last listened.
    fresh: Vec<f32>,
    at: Instant,
}

fn push(r: &Mutex<Ring>, mono: impl Iterator<Item = f32>) {
    if let Ok(mut r) = r.lock() {
        if PET.load(Relaxed) && r.fresh.len() < 96_000 {
            let new: Vec<f32> = mono.collect();
            r.buf.extend(&new);
            r.fresh.extend(new);
        } else {
            r.buf.extend(mono);
        }
        let extra = r.buf.len().saturating_sub(N);
        r.buf.drain(..extra);
        r.at = Instant::now();
    }
}

pub fn bands(samples: &[f32], rate: f32, fft: &dyn rustfft::Fft<f32>) -> [f32; BANDS] {
    let mut b: Vec<Complex<f32>> = samples
        .iter()
        .enumerate()
        .map(|(i, s)| {
            let w = 0.5 - 0.5 * (std::f32::consts::TAU * i as f32 / N as f32).cos();
            Complex::new(s * w, 0.0)
        })
        .collect();
    fft.process(&mut b);
    let (lo, hi) = (40f32, 14000f32);
    let mut out = [0f32; BANDS];
    for (i, o) in out.iter_mut().enumerate() {
        let f0 = lo * (hi / lo).powf(i as f32 / BANDS as f32);
        let f1 = lo * (hi / lo).powf((i + 1) as f32 / BANDS as f32);
        let a = ((f0 * N as f32 / rate) as usize).clamp(1, N / 2 - 1);
        let z = ((f1 * N as f32 / rate).ceil() as usize).clamp(a + 1, N / 2);
        let peak = b[a..z].iter().map(|c| c.norm()).fold(0.0, f32::max) / (N as f32 / 4.0);
        // -60 dB..0 dB mapped to 0..1, with a gentle lift for highs.
        let db = 20.0 * peak.max(1e-6).log10() + i as f32 * 0.25;
        *o = ((db + 60.0) / 60.0).clamp(0.0, 1.0);
    }
    out
}

fn session(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let host = cpal::default_host();
    let dev = host.default_output_device().ok_or("no speakers")?;
    let name = dev.name()?;
    let cfg = dev.default_output_config()?;
    let (ch, rate) = (cfg.channels() as usize, cfg.sample_rate().0 as f32);
    let ring = Arc::new(Mutex::new(Ring { buf: VecDeque::from(vec![0.0; N]), fresh: vec![], at: Instant::now() }));
    let bad = Arc::new(AtomicBool::new(false));
    let (r, e) = (ring.clone(), bad.clone());
    let on_err = move |_| e.store(true, Relaxed);
    // An input stream on an output device is WASAPI loopback.
    let stream = match cfg.sample_format() {
        SampleFormat::F32 => dev.build_input_stream(
            &cfg.into(),
            move |d: &[f32], _: &_| push(&r, d.chunks(ch).map(|c| c.iter().sum::<f32>() / ch as f32)),
            on_err,
            None,
        )?,
        SampleFormat::I16 => dev.build_input_stream(
            &cfg.into(),
            move |d: &[i16], _: &_| push(&r, d.chunks(ch).map(|c| c.iter().map(|s| *s as f32 / 32768.0).sum::<f32>() / ch as f32)),
            on_err,
            None,
        )?,
        f => return Err(format!("unsupported sound format {f}").into()),
    };
    stream.play()?;
    let fft = FftPlanner::new().plan_fft_forward(N);
    let sh = app.state::<Shared>();
    let mut smooth = [0f32; BANDS];
    let mut check = Instant::now();
    let mut quiet = false;
    let (mut ear, mut title, mut turn) = (Ear::new(rate), String::new(), 0u32);
    let mut nth = 0u32;
    while (WANT.load(Relaxed) || PET.load(Relaxed)) && !bad.load(Relaxed) {
        thread::sleep(Duration::from_millis(33));
        if check.elapsed() > Duration::from_secs(3) {
            check = Instant::now();
            if host.default_output_device().and_then(|d| d.name().ok()).as_deref() != Some(&name) {
                break;
            }
        }
        if PET.load(Relaxed) {
            let new = std::mem::take(&mut ring.lock().unwrap().fresh);
            let t = TITLE.lock().unwrap().clone();
            if t != title {
                (ear.hint, ear.kind) = (hint(&t), kind(&t));
                ear.reset();
                title = t;
                nth += 1;
            }
            ear.feed(&new);
            let h = ear.now();
            *HEARD.lock().unwrap() = h;
            turn += 1;
            if let (true, true, Some(h)) = (turn % 2 == 0, SONG_ON.load(Relaxed), h) {
                tell_pet(app, "music", json!({ "on": true, "nth": nth, "feel": h.feel.name(), "force": h.force, "bpm": h.bpm, "phase": h.phase, "voice": h.voice }));
            }
        }
        if !WANT.load(Relaxed) {
            continue;
        }
        let now = {
            let r = ring.lock().unwrap();
            // Loopback goes silent (no callbacks at all) when nothing is playing.
            if r.at.elapsed() > Duration::from_millis(120) || r.buf.len() < N {
                [0.0; BANDS]
            } else {
                let s: Vec<f32> = r.buf.iter().copied().collect();
                bands(&s, rate, fft.as_ref())
            }
        };
        for (s, n) in smooth.iter_mut().zip(now) {
            *s = if n > *s { *s + (n - *s) * 0.65 } else { *s * 0.86 };
        }
        let silent = smooth.iter().all(|v| *v < 0.004);
        if silent && quiet {
            continue;
        }
        quiet = silent;
        let v: Vec<f32> = smooth.iter().map(|x| (x * 1000.0).round() / 1000.0).collect();
        for w in sh.walls.lock().unwrap().iter().filter(|w| !w.paused) {
            let _ = app.emit_to(w.label.as_str(), "audio", &v);
        }
    }
    Ok(())
}

/// To the pet on the desktop and to its copy in OBS.
pub fn tell_pet(app: &AppHandle, name: &str, v: serde_json::Value) {
    stream::send(name, &v.to_string());
    let _ = app.emit_to("pet", name, v);
}

/// How loud a device is right now, 0 to 1, read from Windows' own level meter.
/// The microphone is never opened: its meter only moves while another app (a call, a game, a recorder) is using it.
pub struct Meter {
    mic: bool,
    of: Vec<IAudioMeterInformation>,
    at: Option<Instant>,
}
impl Meter {
    pub fn new(mic: bool) -> Self {
        Meter { mic, of: vec![], at: None }
    }
    /// The thread must have COM started.
    pub fn read(&mut self) -> f32 {
        if self.at.map_or(true, |t| t.elapsed() > Duration::from_secs(3)) {
            self.at = Some(Instant::now()); // the default device may have changed
            let flow = if self.mic { eCapture } else { eRender };
            self.of = unsafe {
                CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map(|e| [eConsole, eCommunications].into_iter().filter_map(|r| e.GetDefaultAudioEndpoint(flow, r).ok()?.Activate(CLSCTX_ALL, None).ok()).collect())
                    .unwrap_or_default()
            };
        }
        self.of.iter().filter_map(|m| unsafe { m.GetPeakValue() }.ok()).fold(0.0, f32::max)
    }
}

pub fn spawn(app: AppHandle) {
    thread::spawn(move || loop {
        if WANT.load(Relaxed) || PET.load(Relaxed) {
            let _ = session(&app);
            *HEARD.lock().unwrap() = None;
        }
        thread::sleep(Duration::from_millis(300));
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tone_lands_in_the_right_bar() {
        let fft = FftPlanner::new().plan_fft_forward(N);
        let s: Vec<f32> = (0..N).map(|i| (std::f32::consts::TAU * 1000.0 * i as f32 / 48000.0).sin()).collect();
        let b = bands(&s, 48000.0, fft.as_ref());
        let top = (0..BANDS).max_by(|a, c| b[*a].total_cmp(&b[*c])).unwrap();
        let want = ((1000f32 / 40.0).ln() / (14000f32 / 40.0).ln() * BANDS as f32) as usize;
        assert!((top as i32 - want as i32).abs() <= 1, "{top} vs {want}");
    }
}
