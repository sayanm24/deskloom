use super::*;
const R: f32 = 48000.0;
struct Rng(u32);
impl Rng {
    fn n(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        self.0 as f32 / u32::MAX as f32 * 2.0 - 1.0
    }
}
fn hz(m: f32) -> f32 {
    440.0 * 2f32.powf((m - 69.0) / 12.0)
}
/// Decaying note with overtones.
fn pluck(o: &mut [f32], at: f32, m: f32, len: f32, amp: f32, over: i32) {
    let a = (at * R) as usize;
    for i in 0..(len * R) as usize {
        let Some(s) = o.get_mut(a + i) else { break };
        let t = i as f32 / R;
        let e = (t / 0.008).min(1.0) * (-3.2 * t / len).exp();
        for h in 1..=over {
            *s += amp * e / (h * h) as f32 * (TAU * hz(m) * h as f32 * t).sin();
        }
    }
}
fn drum(o: &mut [f32], r: &mut Rng, at: f32, kind: u8, amp: f32) {
    let a = (at * R) as usize;
    let len = [0.22, 0.16, 0.05][kind as usize];
    for i in 0..(len * R) as usize {
        let Some(s) = o.get_mut(a + i) else { break };
        let t = i as f32 / R;
        *s += amp * match kind {
            0 => (TAU * (50.0 * t + 4.0 * (1.0 - (-30.0 * t).exp()))).sin() * (-14.0 * t).exp(),
            1 => (r.n() * 0.7 + (TAU * 190.0 * t).sin() * 0.4) * (-20.0 * t).exp(),
            _ => r.n() * 0.5 * (-70.0 * t).exp(),
        };
    }
}
/// chords: root and the third (4 major, 3 minor), one per bar.
fn song(kind: &str, bpm: f32, chords: &[(f32, f32)], secs: f32) -> Vec<f32> {
    let mut o = vec![0f32; (secs * R) as usize];
    let mut r = Rng(77);
    let b = 60.0 / bpm;
    let mut n = 0;
    while (n as f32) * b < secs {
        let t = n as f32 * b;
        let (root, third) = chords[(n / 4) % chords.len()];
        match kind {
            "metal" => {
                for k in 0..4 {
                    let p = t + k as f32 * b / 4.0;
                    for m in [root - 24.0, root - 17.0, root - 12.0] {
                        pluck(&mut o, p, m, b / 4.0, 0.5, 6);
                    }
                    drum(&mut o, &mut r, p, 2, 0.3);
                }
            }
            "pop" => {
                for m in [root, root + third, root + 7.0] {
                    pluck(&mut o, t + b / 2.0, m, b * 0.6, 0.12, 5);
                }
                pluck(&mut o, t, root - 24.0, b * 0.9, 0.35, 3);
                pluck(&mut o, t, root + 12.0 + [0.0, third, 7.0, third][n % 4], b, 0.12, 6);
                drum(&mut o, &mut r, t + b / 2.0, 2, 0.4);
            }
            _ => {
                if n % 4 == 0 {
                    for m in [root - 12.0, root, root + third, root + 7.0] {
                        pluck(&mut o, t, m, b * 4.0, 0.16, 3);
                    }
                }
                pluck(&mut o, t, root + 12.0 + [0.0, third, 7.0, third][n % 4], b * 1.6, 0.14, 3);
            }
        }
        if kind == "metal" || kind == "pop" {
            drum(&mut o, &mut r, t, if n % 2 == 0 || kind == "pop" { 0 } else { 1 }, 0.9);
            if n % 2 == 1 {
                drum(&mut o, &mut r, t, 1, 0.5);
            }
        }
        n += 1;
    }
    if kind == "metal" {
        let mut y = 0.0;
        for s in &mut o {
            // Distorted guitars, a rough voice and a wall of cymbals.
            y += ((*s * 9.0).tanh() * 0.5 + r.n() * 0.10 - y) * 0.6;
            *s = y;
        }
    }
    o
}
/// Bursts of a buzzing voice with pauses at uneven moments.
fn speech(secs: f32) -> Vec<f32> {
    let mut o = vec![0f32; (secs * R) as usize];
    let mut r = Rng(5);
    let mut t = 0.1;
    while t < secs {
        let len = 0.12 + 0.12 * (r.n() + 1.0);
        pluck(&mut o, t, 45.0 + 4.0 * r.n(), len, 0.3, 12);
        t += len + if r.n() > 0.4 { 0.45 + 0.4 * (r.n() + 1.0) } else { 0.04 + 0.05 * (r.n() + 1.0) };
    }
    o
}
fn hear(s: &[f32], vol: f32) -> (Heard, Traits, f32) {
    let mut e = Ear::new(R);
    for c in s.chunks(1600) {
        e.feed(&c.iter().map(|v| v * vol).collect::<Vec<_>>());
    }
    (e.now().unwrap(), e.traits, e.arousal)
}
const AM: &[(f32, f32)] = &[(57.0, 3.0), (53.0, 4.0), (50.0, 3.0), (52.0, 3.0)];
const C: &[(f32, f32)] = &[(60.0, 4.0), (53.0, 4.0), (55.0, 4.0), (60.0, 4.0)];

#[test]
fn feels_the_song_at_any_volume() {
    for vol in [0.5, 0.05] {
        for (kind, bpm, ch, want) in [("metal", 150.0, AM, Feel::Rage), ("pop", 120.0, C, Feel::Dance), ("soft", 76.0, C, Feel::Chill), ("soft", 68.0, AM, Feel::Blue)] {
            let (h, t, a) = hear(&song(kind, bpm, ch, 20.0), vol);
            println!("{kind} {bpm} x{vol}: {h:?} {t:?} arousal {a:.2}");
            assert_eq!(h.feel, want);
            assert!(!h.speech);
        }
    }
}
#[test]
fn finds_the_beat() {
    for (kind, bpm) in [("pop", 100.0), ("pop", 128.0), ("metal", 140.0)] {
        let s = 20.0;
        let (h, ..) = hear(&song(kind, bpm, C, s), 0.4);
        let real = (s * bpm / 60.0).fract();
        let d = h.phase - real;
        println!("{kind} {bpm}: {:.1} phase off {:.2} sure {:.2}", h.bpm, d - d.round(), h.sure);
        assert!((h.bpm / bpm - 1.0).abs() < 0.02);
        assert!((d - d.round()).abs() < 0.13);
    }
}
#[test]
fn talking_is_not_a_song() {
    let (h, t, _) = hear(&speech(20.0), 0.4);
    println!("{h:?} {t:?}");
    assert!(h.speech);
}
#[test]
fn titles_help() {
    assert!(hint("Memory Reboot (Phonk)").0 > 0.0);
    assert!(hint("Tera Dard - sad version").1 > 0.0);
    assert_eq!(hint("Umbrage"), (0.0, 0.0));
}
/// A dhak: three quick strokes in every beat, over a minor folk tune. It starts with the tune alone.
fn dhak(secs: f32, soft: f32) -> Vec<f32> {
    let mut o = vec![0f32; (secs * R) as usize];
    let mut r = Rng(9);
    let b = 60.0 / 112.0;
    let mut n = 0;
    while (n as f32) * b < secs {
        let t = n as f32 * b;
        pluck(&mut o, t, 69.0 + [0.0, 3.0, 7.0, 3.0, 5.0, 3.0, 2.0, 0.0][n % 8], b, 0.16, 4);
        if t >= soft {
            drum(&mut o, &mut r, t, 0, 0.8);
            for k in 0..3 {
                drum(&mut o, &mut r, t + k as f32 * b / 3.0, 1, [0.6, 0.35, 0.45][k]);
            }
        }
        n += 1;
    }
    o
}
#[test]
fn a_festival_is_not_sad() {
    let (h, t, a) = hear(&dhak(24.0, 0.0), 0.4);
    println!("dhak {h:?} {t:?} {a:.2}");
    assert_eq!(h.feel, Feel::Festive);
    // While the soft opening plays it must never look sad, with or without a title.
    for k in [None, kind("Gouri Elo | someone")] {
        let mut e = Ear::new(R);
        e.kind = k;
        for c in dhak(24.0, 10.0).chunks(1600) {
            e.feed(c);
            if let Some(h) = e.now() {
                assert_ne!(h.feel, Feel::Blue);
                assert!(k.is_none() || matches!(h.feel, Feel::Festive | Feel::Hype | Feel::Dance), "{h:?}");
            }
        }
    }
    let (h, t, _) = hear(&song("pop", 120.0, AM, 20.0), 0.4);
    println!("pop {t:?}");
    assert_eq!(h.feel, Feel::Dance);
}
#[test]
fn hears_the_drop() {
    let (mut s, soft) = (song("pop", 126.0, C, 12.0), song("soft", 126.0, C, 6.0));
    s.extend(soft);
    s.extend(song("pop", 126.0, C, 12.0));
    let mut e = Ear::new(R);
    let mut at = vec![];
    for (i, c) in s.chunks(1600).enumerate() {
        e.feed(c);
        if e.now().is_some_and(|h| h.feel == Feel::Hype) {
            at.push(i as f32 / 30.0);
        }
    }
    println!("hype {:?} to {:?}", at.first(), at.last());
    assert!((17.9..20.0).contains(at.first().unwrap()) && *at.last().unwrap() < 28.5);
}
#[test]
fn titles_tell_the_kind() {
    assert_eq!((kind("Durga Aarti"), kind("Tum Se Pyaar"), kind("Dard-e-Ishq"), kind("Love Phonk"), kind("Hello | Gauri")), (Some(Feel::Devotion), Some(Feel::Romance), None, None, None));
}
