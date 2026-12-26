//! Hears what kind of music is playing: its beat, how hard it hits and whether it is bright or sad.
//! Only plain numbers come out. No sound is kept beyond the last few seconds, in memory.
use rustfft::{num_complex::Complex, Fft, FftPlanner};
use std::{collections::VecDeque, f32::consts::TAU, sync::Arc};

const HOP: usize = 1024;
const SHORT: usize = 2048;
const LONG: usize = 8192;
const BANDS: usize = 24;
/// Seconds of beat history.
const PAST: f32 = 8.0;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Feel {
    Rage,
    Dance,
    Chill,
    Blue,
    /// Dhak, dhol and folk beats: a happy festival, never a sad song.
    Festive,
    Romance,
    Devotion,
    /// The beat just dropped.
    Hype,
}
impl Feel {
    pub fn name(self) -> &'static str {
        match self {
            Feel::Rage => "rage",
            Feel::Dance => "dance",
            Feel::Chill => "chill",
            Feel::Blue => "blue",
            Feel::Festive => "festive",
            Feel::Romance => "romance",
            Feel::Devotion => "devotion",
            Feel::Hype => "hype",
        }
    }
}

/// What the title already says: how much wilder (+) or calmer (-), and how much sadder (+) it probably is.
pub fn hint(title: &str) -> (f32, f32) {
    let t = title.to_lowercase();
    let words: Vec<&str> = t.split(|c: char| !c.is_alphanumeric()).collect();
    let has = |l: &[&str]| l.iter().any(|w| words.contains(w));
    let (mut wild, mut sad) = (0.0, 0.0);
    if has(&["rage", "phonk", "metal", "hardcore", "hardstyle", "metalcore", "deathcore", "dubstep", "drill", "punk", "thrash"]) {
        wild += 0.22;
    }
    if has(&["lofi", "acoustic", "unplugged", "piano", "sleep", "relax", "relaxing", "calm", "ambient", "lullaby", "slowed", "chill", "study"]) || t.contains("lo-fi") {
        wild -= 0.2;
    }
    if has(&["sad", "heartbreak", "heartbroken", "breakup", "alone", "lonely", "tears", "crying", "goodbye", "judaai", "bewafa", "dard", "tanha", "tanhai", "alvida"]) {
        sad += 0.45;
        wild -= 0.12;
    }
    (wild, sad)
}

/// Some kinds are known by their name better than by their sound. Only the title counts, not the artist.
pub fn kind(title: &str) -> Option<Feel> {
    let t = title.split('|').next().unwrap_or("").to_lowercase();
    let words: Vec<&str> = t.split(|c: char| !c.is_alphanumeric()).collect();
    let has = |l: &[&str]| l.iter().any(|w| words.contains(w));
    let part = |l: &[&str]| l.iter().any(|w| t.contains(w));
    let (wild, sad) = hint(&t);
    if wild > 0.0 {
        None
    } else if has(&["aarti", "arti", "bhajan", "bhajans", "mantra", "chalisa", "stotram", "stotra", "kirtan", "shlok", "namah", "namaha", "mahalaya", "gayatri", "gurbani", "shabad", "hymn", "worship"]) || part(&["মহালয়া", "ভজন", "आरती", "भजन", "मंत्र", "चालीसा"]) {
        Some(Feel::Devotion)
    } else if has(&["durga", "durgapuja", "pujo", "puja", "pooja", "gouri", "gauri", "dhak", "dhaak", "dhaker", "dhunuchi", "agomoni", "bijoya", "navratri", "garba", "dandiya", "holi", "dhol", "bhangra", "ganpati", "bihu", "diwali", "baraat", "festival"])
        || part(&["দুর্গা", "পুজো", "পূজা", "গৌরী", "আগমনী", "ঢাকের", "दुर्गा", "नवरात्रि", "होली", "ढोल"])
    {
        Some(Feel::Festive)
    } else if sad <= 0.0 && (has(&["love", "romantic", "romance", "pyaar", "pyar", "ishq", "ishk", "mohabbat", "bhalobasa", "bhalobashi", "prem", "premer", "sanam", "valentine"]) || part(&["ভালোবাসা", "ভালোবাসি", "প্রেম", "प्यार", "इश्क", "मोहब्बत"])) {
        Some(Feel::Romance)
    } else {
        None
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Heard {
    pub feel: Feel,
    /// 0 to 1: how strongly it moves.
    pub force: f32,
    pub bpm: f32,
    /// Where we are between two beats, 0 to 1.
    pub phase: f32,
    /// How sure the beat is.
    pub sure: f32,
    /// How loud the singing range is right now, 0 to 1.
    pub voice: f32,
    /// Speech has gaps and no steady beat.
    pub speech: bool,
}

/// The numbers behind a decision, slowly averaged.
#[derive(Clone, Copy, Default, Debug)]
pub struct Traits {
    pub rough: f32,
    pub busy: f32,
    pub dense: f32,
    pub bright: f32,
    pub minor: f32,
    pub gaps: f32,
    /// Three small steps in a beat instead of two, like dhak and folk drums.
    pub triple: f32,
}

pub struct Ear {
    rate: f32,
    wait: Vec<f32>,
    hist: VecDeque<f32>,
    short: Arc<dyn Fft<f32>>,
    long: Arc<dyn Fft<f32>>,
    prev: [f32; BANDS],
    flux: VecDeque<f32>,
    level: VecDeque<f32>,
    chroma: [f32; 12],
    n: usize,
    bpm: f32,
    phase: f32,
    sure: f32,
    voice: f32,
    top: f32,
    pub traits: Traits,
    arousal: f32,
    feel: Feel,
    rival: Option<(Feel, usize)>,
    pub hint: (f32, f32),
    pub kind: Option<Feel>,
    /// Bass: right now, over the last seconds, and the most this song has.
    bass: (f32, f32, f32),
    /// How wild this song has been lately.
    high: f32,
    /// The last drop, in steps.
    drop: Option<usize>,
}

fn slide(v: &mut f32, to: f32, k: f32) {
    *v += (to - *v) * k;
}
fn unit(v: f32, lo: f32, hi: f32) -> f32 {
    ((v - lo) / (hi - lo)).clamp(0.0, 1.0)
}

impl Ear {
    pub fn new(rate: f32) -> Self {
        let mut p = FftPlanner::new();
        Ear {
            rate,
            wait: vec![],
            hist: VecDeque::from(vec![0.0; LONG]),
            short: p.plan_fft_forward(SHORT),
            long: p.plan_fft_forward(LONG),
            prev: [0.0; BANDS],
            flux: VecDeque::new(),
            level: VecDeque::new(),
            chroma: [0.0; 12],
            n: 0,
            bpm: 0.0,
            phase: 0.0,
            sure: 0.0,
            voice: 0.0,
            top: 1e-4,
            traits: Traits::default(),
            arousal: 0.4,
            feel: Feel::Dance,
            rival: None,
            hint: (0.0, 0.0),
            kind: None,
            bass: (0.0, 0.0, 1e-4),
            high: 0.0,
            drop: None,
        }
    }
    /// A new song: forget the old one's beat and mood.
    pub fn reset(&mut self) {
        let (rate, hint, kind) = (self.rate, self.hint, self.kind);
        *self = Ear::new(rate);
        (self.hint, self.kind) = (hint, kind);
    }
    fn fps(&self) -> f32 {
        self.rate / HOP as f32
    }

    pub fn feed(&mut self, s: &[f32]) {
        self.wait.extend_from_slice(s);
        let mut at = 0;
        while self.wait.len() - at >= HOP {
            self.hist.drain(..HOP);
            self.hist.extend(&self.wait[at..at + HOP]);
            at += HOP;
            self.hop();
        }
        self.wait.drain(..at);
    }

    fn spectrum(&self, n: usize, fft: &Arc<dyn Fft<f32>>) -> Vec<f32> {
        let mut b: Vec<Complex<f32>> = self
            .hist
            .iter()
            .skip(LONG - n)
            .enumerate()
            .map(|(i, s)| Complex::new(s * (0.5 - 0.5 * (TAU * i as f32 / n as f32).cos()), 0.0))
            .collect();
        fft.process(&mut b);
        b[..n / 2].iter().map(|c| c.norm() / (n as f32 / 4.0)).collect()
    }

    fn hop(&mut self) {
        self.n += 1;
        let fps = self.fps();
        let hop: Vec<f32> = self.hist.iter().skip(LONG - HOP).copied().collect();
        let rms = (hop.iter().map(|s| s * s).sum::<f32>() / HOP as f32).sqrt();
        // Everything is measured against the song's own loudness, so the volume knob changes nothing.
        self.top = if rms > self.top { self.top + (rms - self.top) * 0.2 } else { (self.top * 0.9992).max(1e-4) };
        let gain = 1.0 / self.top;
        let m = self.spectrum(SHORT, &self.short);
        let bin = |f: f32| ((f * SHORT as f32 / self.rate) as usize).clamp(1, SHORT / 2 - 1);

        // Sudden rises, band by band: the drums and the notes.
        let mut flux = 0.0;
        for i in 0..BANDS {
            let f = |k: usize| 45.0 * (12000f32 / 45.0).powf(k as f32 / BANDS as f32);
            let (a, z) = (bin(f(i)), bin(f(i + 1)).max(bin(f(i)) + 1));
            let e = (1.0 + 60.0 * gain * m[a..z].iter().map(|v| v * v).sum::<f32>().sqrt()).ln();
            flux += (e - self.prev[i]).max(0.0) * if i < 6 { 1.6 } else { 1.0 };
            self.prev[i] = e;
        }
        flux /= BANDS as f32;
        self.flux.push_back(flux);
        self.level.push_back(rms * gain);
        let keep = (PAST * fps) as usize;
        if self.flux.len() > keep {
            self.flux.pop_front();
            self.level.pop_front();
        }

        let sum = |a: f32, z: f32| m[bin(a)..bin(z).max(bin(a) + 1)].iter().map(|v| v * v).sum::<f32>();
        let v = (sum(300.0, 3400.0).sqrt() * gain * 1.1 - 0.12).clamp(0.0, 1.0);
        let quick = if v > self.voice { 0.6 } else { 0.3 };
        slide(&mut self.voice, v, quick);

        // A drop: the bass was gone for some seconds and now it is back in full.
        let b = sum(35.0, 110.0).sqrt() * gain;
        slide(&mut self.bass.0, b, 1.0 - (-1.0 / (0.3 * fps)).exp());
        let (now, past, most) = self.bass;
        if self.n as f32 > 10.0 * fps && past < 0.32 * most && now > 0.55 * most && self.high > 0.36 && self.drop.is_none_or(|d| (self.n - d) as f32 > 20.0 * fps) {
            self.drop = Some(self.n);
        }
        slide(&mut self.bass.1, b, 1.0 - (-1.0 / (2.5 * fps)).exp());
        self.bass.2 = if self.n as f32 > 2.0 * fps { (most * 0.9995).max(self.bass.0) } else { self.bass.0 };

        // Rough: noise and distortion fill the space between the notes.
        if rms > 0.0015 {
            let part = &m[bin(400.0)..bin(6000.0)];
            let n = part.len() as f32;
            let flat = (part.iter().map(|v| (v * v + 1e-14).ln()).sum::<f32>() / n).exp() / (part.iter().map(|v| v * v).sum::<f32>() / n + 1e-14);
            let all = sum(30.0, 14000.0) + 1e-12;
            let bright = (sum(2500.0, 14000.0) / all).sqrt();
            let k = 1.0 / (4.0 * fps).min(self.n as f32 + 1.0);
            slide(&mut self.traits.rough, flat.powf(0.5), k);
            slide(&mut self.traits.bright, bright, k);
            slide(&mut self.traits.busy, flux, k);
        }
        self.phase = (self.phase + self.bpm / 60.0 / fps).fract();
        if self.n % 8 == 0 {
            self.notes();
        }
        if self.n % 20 == 0 && self.flux.len() as f32 > fps * 2.2 {
            self.beat();
            self.decide();
        }
    }

    /// Which of the twelve notes sound, to tell major from minor.
    fn notes(&mut self) {
        let m = self.spectrum(LONG, &self.long);
        let mut c = [0f32; 12];
        for (i, v) in m.iter().enumerate().skip(1) {
            let f = i as f32 * self.rate / LONG as f32;
            if !(110.0..2100.0).contains(&f) || *v < m[i - 1] || m.get(i + 1).is_some_and(|n| v < n) {
                continue; // only peaks
            }
            let p = 12.0 * (f / 440.0).log2() + 69.0;
            c[(p.round() as i32).rem_euclid(12) as usize] += v.sqrt() * (1.0 - 1.4 * (p - p.round()).abs());
        }
        let s: f32 = c.iter().sum::<f32>() + 1e-9;
        let k = 8.0 / (12.0 * self.fps());
        for i in 0..12 {
            slide(&mut self.chroma[i], c[i] / s, k.max(1.0 / (self.n as f32 / 8.0)));
        }
        const MAJ: [f32; 12] = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
        const MIN: [f32; 12] = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
        let fit = |w: &[f32; 12]| {
            (0..12)
                .map(|k| {
                    let (mw, mc) = (w.iter().sum::<f32>() / 12.0, self.chroma.iter().sum::<f32>() / 12.0);
                    let (mut a, mut b, mut d) = (0.0, 0.0, 0.0);
                    for i in 0..12 {
                        let (x, y) = (w[i] - mw, self.chroma[(i + k) % 12] - mc);
                        a += x * y;
                        b += x * x;
                        d += y * y;
                    }
                    a / (b * d + 1e-12).sqrt()
                })
                .fold(-1.0, f32::max)
        };
        self.traits.minor = fit(&MIN) - fit(&MAJ);
    }

    /// Finds the tempo and where the beat falls, from the last seconds of rises.
    fn beat(&mut self) {
        let fps = self.fps();
        let n = self.flux.len();
        let raw: Vec<f32> = self.flux.iter().copied().collect();
        let near = (fps * 0.35) as usize;
        let x: Vec<f32> = (0..n)
            .map(|i| {
                let w = &raw[i.saturating_sub(near)..(i + near).min(n)];
                (raw[i] - w.iter().sum::<f32>() / w.len() as f32).max(0.0)
            })
            .collect();
        let zero = x.iter().map(|v| v * v).sum::<f32>() / n as f32 + 1e-9;
        // Smoothed a little, because a beat is rarely a whole number of steps long.
        let ac = |lag: f32| {
            let (a, f) = (lag as usize, lag.fract());
            let at = |l: usize| if l >= n { 0.0 } else { x[l..].iter().zip(&x).map(|(p, q)| p * q).sum::<f32>() / (n - l) as f32 };
            at(a) * (1.0 - f) + at(a + 1) * f
        };
        let (mut best, mut score, mut sure) = (0.0, 0.0, 0.0);
        let mut bpm = 62.0;
        while bpm < 186.0 {
            let lag = 60.0 / bpm * fps;
            let r = (ac(lag) + 0.5 * ac(lag * 2.0) + 0.25 * ac(lag * 4.0)) / 1.75 / zero;
            let like = (-0.5 * ((bpm / 118f32).log2() / 0.85).powi(2)).exp();
            // Staying with the same tempo is easier than changing it.
            let same = if self.bpm > 0.0 && (bpm / self.bpm - 1.0).abs() < 0.03 { 1.15 } else { 1.0 };
            if r * like * same > score {
                (best, score, sure) = (bpm, r * like * same, r);
            }
            bpm *= 1.006;
        }
        slide(&mut self.sure, sure.clamp(0.0, 1.0), 0.35);
        if best == 0.0 {
            return;
        }
        self.bpm = if self.bpm > 0.0 && (best / self.bpm - 1.0).abs() < 0.04 { self.bpm + (best - self.bpm) * 0.3 } else { best };
        // Lay a comb over the past: the offset that catches the most is the beat.
        let lag = 60.0 / self.bpm * fps;
        let steps = 48;
        let (mut top, mut off) = (-1.0, 0.0);
        for s in 0..steps {
            let o = s as f32 / steps as f32 * lag;
            let (mut t, mut e, mut w) = (o, 0.0, 1.0);
            while (t as usize) + 1 < n {
                let i = n - 1 - t as usize;
                e += w * (x[i] + 0.5 * x[i.saturating_sub(1)] + 0.5 * x[(i + 1).min(n - 1)]);
                w *= 0.93;
                t += lag;
            }
            if e > top {
                (top, off) = (e, o);
            }
        }
        // A rise is seen when it fills the window, about half a window after it sounded.
        let want = ((off + 0.6) / lag).fract();
        let d = want - self.phase;
        let d = d - d.round();
        self.phase = (self.phase + if d.abs() > 0.25 { d } else { d * 0.5 }).rem_euclid(1.0);
        let three = (ac(lag / 3.0) + ac(lag * 2.0 / 3.0)) * 0.5 - ac(lag / 2.0).max(ac(lag / 4.0));
        slide(&mut self.traits.triple, (three / zero).clamp(-1.0, 1.0), 0.25);
        // Notes and drum hits per second.
        let mean = x.iter().sum::<f32>() / n as f32;
        let hits = (1..n - 1).filter(|&i| x[i] > x[i - 1] && x[i] >= x[i + 1] && x[i] > mean * 1.6 && x[i] > 0.05).count();
        self.traits.dense = hits as f32 / n as f32 * fps;
        let lm = self.level.iter().sum::<f32>() / n as f32;
        self.traits.gaps = self.level.iter().filter(|l| **l < lm * 0.35).count() as f32 / n as f32;
    }

    fn decide(&mut self) {
        let t = self.traits;
        // A steady, hitting beat makes it danceable; only roughness on top of that makes it rage.
        let drive = unit(self.sure, 0.2, 0.7) * unit(t.busy, 0.05, 0.18);
        let a = 0.34 * unit(t.rough, 0.10, 0.50) + 0.18 * unit(t.dense, 1.0, 7.0) + 0.12 * unit(t.bright, 0.06, 0.5) + 0.14 * unit(t.busy, 0.03, 0.2) + 0.22 * drive + self.hint.0;
        slide(&mut self.arousal, a.clamp(0.0, 1.0), if self.n < 400 { 0.6 } else { 0.18 });
        let a = self.arousal;
        self.high = (self.high * 0.99).max(a);
        let sad = unit(t.minor, -0.12, 0.2) + self.hint.1;
        // Each border is a little further away from the side we are on.
        let on = |f: Feel| if self.feel == f { 0.035 } else { -0.035 };
        // Many happy folk songs use minor notes, and many songs begin softly. So sad needs time and clear proof, unless the title says it.
        let told = self.hint.1 > 0.0;
        let proof = if told { 0.55 } else { 0.72 };
        let early = !told && (self.n as f32) < 12.0 * self.fps();
        let now = if a > 0.63 - on(Feel::Rage) {
            Feel::Rage
        } else if a > 0.33 - on(Feel::Dance) - on(Feel::Rage).max(0.0) {
            Feel::Dance
        } else if !early && sad > proof - on(Feel::Blue) * 2.0 {
            Feel::Blue
        } else {
            Feel::Chill
        };
        let now = match self.kind {
            Some(Feel::Festive) => Feel::Festive,
            Some(Feel::Devotion) if now != Feel::Rage => Feel::Devotion,
            Some(Feel::Romance) if a < 0.52 => Feel::Romance,
            _ if (now == Feel::Dance || now == Feel::Rage && self.hint.0 <= 0.0) && t.dense > 3.5 && self.sure > 0.3 && t.triple > if self.feel == Feel::Festive { 0.1 } else if now == Feel::Rage { 0.3 } else { 0.18 } => Feel::Festive,
            _ => now,
        };
        if now == self.feel {
            self.rival = None;
            return;
        }
        let since = match self.rival {
            Some((f, s)) if f == now => s,
            _ => {
                self.rival = Some((now, self.n));
                self.n
            }
        };
        // At the start decide quickly, later only when the change stays.
        let hold = if (self.n as f32) < self.fps() * 9.0 {
            0.0
        } else if now == Feel::Blue {
            5.0
        } else {
            2.5
        };
        if (self.n - since) as f32 >= hold * self.fps() {
            self.feel = now;
            self.rival = None;
        }
    }

    /// Nothing until there is enough to tell.
    pub fn now(&self) -> Option<Heard> {
        if self.bpm == 0.0 {
            return None;
        }
        Some(Heard {
            feel: if self.feel != Feel::Blue && self.feel != Feel::Devotion && self.drop.is_some_and(|d| ((self.n - d) as f32) < 8.0 * self.fps()) { Feel::Hype } else { self.feel },
            force: unit(self.arousal, 0.05, 0.85).max(0.25),
            bpm: self.bpm,
            phase: self.phase,
            sure: self.sure,
            voice: self.voice,
            speech: self.sure < 0.22 && self.traits.gaps > 0.22,
        })
    }
}

#[cfg(test)]
#[path = "feel_test.rs"]
mod tests;
