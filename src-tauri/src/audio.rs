//! Listens to what the PC is playing and turns it into 48 bars for visualizers.
//! Nothing is recorded or stored. Runs only while something on screen uses it.
use crate::Shared;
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
use tauri::{AppHandle, Emitter, Manager};

pub static WANT: AtomicBool = AtomicBool::new(false);
const N: usize = 2048;
pub const BANDS: usize = 48;

struct Ring {
    buf: VecDeque<f32>,
    at: Instant,
}

fn push(r: &Mutex<Ring>, mono: impl Iterator<Item = f32>) {
    if let Ok(mut r) = r.lock() {
        r.buf.extend(mono);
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
    let ring = Arc::new(Mutex::new(Ring { buf: VecDeque::from(vec![0.0; N]), at: Instant::now() }));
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
    while WANT.load(Relaxed) && !bad.load(Relaxed) {
        thread::sleep(Duration::from_millis(33));
        if check.elapsed() > Duration::from_secs(3) {
            check = Instant::now();
            if host.default_output_device().and_then(|d| d.name().ok()).as_deref() != Some(&name) {
                break;
            }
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

pub fn spawn(app: AppHandle) {
    thread::spawn(move || loop {
        if WANT.load(Relaxed) {
            let _ = session(&app);
        }
        thread::sleep(Duration::from_millis(1000));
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
