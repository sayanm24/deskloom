//! Windows pointer files: writes .cur and .ani, reads both. Standard library only, so it can be tested on any PC:
//! `rustc --test --edition 2021 src/ani.rs -o ani-test && ./ani-test`

pub struct Frame {
    pub w: u32,
    pub h: u32,
    pub hx: u32,
    pub hy: u32,
    /// straight-alpha RGBA, top row first; or a whole PNG file, which some .cur files contain
    pub data: Vec<u8>,
    pub png: bool,
}
/// Frames in the order they play, with the time each one stays.
pub struct Anim {
    pub frames: Vec<Frame>,
    pub ms: Vec<u32>,
}

/// One still pointer. `rgba` holds size x size pixels.
pub fn cur(size: u32, hx: u32, hy: u32, rgba: &[u8]) -> Vec<u8> {
    let (n, stride) = (size as usize, (size as usize).div_ceil(32) * 4);
    let body = 40 + n * n * 4 + stride * n;
    let mut o = Vec::with_capacity(22 + body);
    o.extend([0, 0, 2, 0, 1, 0]);
    // 256 is written as 0.
    o.extend([size as u8, size as u8, 0, 0]);
    o.extend((hx as u16).to_le_bytes());
    o.extend((hy as u16).to_le_bytes());
    o.extend((body as u32).to_le_bytes());
    o.extend(22u32.to_le_bytes());
    // The height counts the colours and the mask below them.
    for v in [40, size, size * 2, 1 | 32 << 16, 0, (n * n * 4 + stride * n) as u32, 0, 0, 0, 0] {
        o.extend(v.to_le_bytes());
    }
    for row in rgba.chunks_exact(n * 4).rev() {
        for p in row.chunks_exact(4) {
            o.extend([p[2], p[1], p[0], p[3]]);
        }
    }
    for row in rgba.chunks_exact(n * 4).rev() {
        let at = o.len();
        o.resize(at + stride, 0);
        for (x, p) in row.chunks_exact(4).enumerate() {
            if p[3] == 0 {
                o[at + x / 8] |= 0x80 >> (x % 8);
            }
        }
    }
    o
}

fn chunk(o: &mut Vec<u8>, id: &[u8; 4], body: &[u8]) {
    o.extend(id);
    o.extend((body.len() as u32).to_le_bytes());
    o.extend(body);
    if body.len() % 2 == 1 {
        o.push(0);
    }
}

/// An animated pointer. `ticks` is how long each frame stays, in 1/60 s.
pub fn ani(size: u32, hx: u32, hy: u32, frames: &[&[u8]], ticks: &[u32]) -> Vec<u8> {
    let n = frames.len() as u32;
    let mut head = vec![];
    for v in [36, n, n, size, size, 32, 1, ticks.first().copied().unwrap_or(2), 1] {
        head.extend(v.to_le_bytes());
    }
    let mut list = b"fram".to_vec();
    for f in frames {
        chunk(&mut list, b"icon", &cur(size, hx, hy, f));
    }
    let mut body = b"ACON".to_vec();
    chunk(&mut body, b"anih", &head);
    chunk(&mut body, b"rate", &ticks.iter().flat_map(|t| t.to_le_bytes()).collect::<Vec<_>>());
    chunk(&mut body, b"LIST", &list);
    let mut o = vec![];
    chunk(&mut o, b"RIFF", &body);
    o
}

/// Picture size of a file written by `cur` or `ani`.
pub fn size(b: &[u8]) -> Option<u32> {
    if b.starts_with(b"RIFF") {
        return u32_at(b, 32);
    }
    b.get(6).map(|w| if *w == 0 { 256 } else { *w as u32 })
}

fn u16_at(b: &[u8], at: usize) -> Option<u32> {
    Some(u16::from_le_bytes(b.get(at..at.checked_add(2)?)?.try_into().ok()?) as u32)
}
fn u32_at(b: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(b.get(at..at.checked_add(4)?)?.try_into().ok()?))
}

/// Reads any .cur or .ani file. The biggest and most colourful picture wins when a file holds several.
pub fn read(b: &[u8]) -> Result<Anim, String> {
    if !b.starts_with(b"RIFF") {
        return picture(b).map(|f| Anim { frames: vec![f], ms: vec![0] }).ok_or("This is not a pointer file DeskLoom can read".into());
    }
    let bad = || "This animated pointer is damaged".to_string();
    if b.get(8..12) != Some(b"ACON") {
        return Err(bad());
    }
    let (mut head, mut rate, mut seq, mut icons) = (None, vec![], vec![], vec![]);
    let words = |c: &[u8]| c.chunks_exact(4).map(|w| u32::from_le_bytes(w.try_into().unwrap())).collect::<Vec<_>>();
    // Chunks may sit side by side or inside lists.
    let mut todo = vec![(12, b.len())];
    while let Some((mut at, end)) = todo.pop() {
        while let (Some(id), Some(len)) = (b.get(at..at + 4), u32_at(b, at + 4)) {
            let (from, to) = (at + 8, (at + 8).saturating_add(len as usize).min(end));
            if from > to {
                break;
            }
            match id {
                b"anih" => head = Some(words(&b[from..to])),
                b"rate" => rate = words(&b[from..to]),
                b"seq " => seq = words(&b[from..to]),
                b"LIST" if b.get(from..from + 4) == Some(b"fram") => todo.push((from + 4, to)),
                b"icon" if icons.len() < 400 => icons.push(&b[from..to]),
                _ => {}
            }
            at = to + (len as usize & 1);
            if at + 8 > end {
                break;
            }
        }
    }
    let head = head.filter(|h| h.len() >= 9).ok_or_else(bad)?;
    let order: Vec<usize> = if seq.is_empty() { (0..icons.len()).collect() } else { seq.iter().take(400).map(|i| *i as usize).collect() };
    let mut out = Anim { frames: vec![], ms: vec![] };
    for (step, i) in order.into_iter().enumerate() {
        let f = icons.get(i).and_then(|c| picture(c)).ok_or_else(bad)?;
        let t = rate.get(step).copied().unwrap_or(head[7]).clamp(1, 3600);
        out.frames.push(f);
        out.ms.push((t * 1000 + 30) / 60);
    }
    if out.frames.is_empty() { Err(bad()) } else { Ok(out) }
}

fn picture(b: &[u8]) -> Option<Frame> {
    let kind = u16_at(b, 2)?;
    if u16_at(b, 0)? != 0 || !(1..=2).contains(&kind) {
        return None;
    }
    let mut best: Option<(u32, usize)> = None;
    for i in 0..u16_at(b, 4)? as usize {
        let e = 6 + i * 16;
        let at = u32_at(b, e + 12)? as usize;
        let w = *b.get(e)? as u32;
        let depth = if b.get(at..at.checked_add(4)?)? == b"\x89PNG" { 32 } else { u16_at(b, at + 14)? };
        let score = (if w == 0 { 256 } else { w }) * 64 + depth;
        if best.is_none_or(|(s, _)| score > s) {
            best = Some((score, e));
        }
    }
    let e = best?.1;
    let at = u32_at(b, e + 12)? as usize;
    let d = b.get(at..at.checked_add(u32_at(b, e + 8)? as usize)?.min(b.len()))?;
    // An icon has no click point; the corner is the usual one.
    let (hx, hy) = if kind == 2 { (u16_at(b, e + 4)?, u16_at(b, e + 6)?) } else { (0, 0) };
    if d.starts_with(b"\x89PNG") {
        let big = |at| Some(u32::from_be_bytes(d.get(at..at + 4)?.try_into().ok()?));
        return Some(Frame { w: big(16)?, h: big(20)?, hx, hy, data: d.to_vec(), png: true });
    }
    let (skip, w, h, bits) = (u32_at(d, 0)? as usize, u32_at(d, 4)?, u32_at(d, 8)? / 2, u16_at(d, 14)? as usize);
    if skip < 40 || !(1..=256).contains(&w) || !(1..=256).contains(&h) || ![1, 4, 8, 24, 32].contains(&bits) {
        return None;
    }
    let (w, h) = (w as usize, h as usize);
    let used = match u32_at(d, 32)? as usize {
        0 if bits <= 8 => 1 << bits,
        n => n.min(256),
    };
    let pal = skip + if u32_at(d, 16)? == 3 && skip == 40 { 12 } else { 0 };
    let px = d.get(pal + used * 4..)?;
    let (row, mrow) = ((w * bits).div_ceil(32) * 4, w.div_ceil(32) * 4);
    let mask = px.get(row * h..);
    let mut out = vec![0u8; w * h * 4];
    let mut any = false;
    for y in 0..h {
        let line = px.get(row * (h - 1 - y)..row * (h - y))?;
        for x in 0..w {
            let c = match bits {
                32 => [line[x * 4], line[x * 4 + 1], line[x * 4 + 2], line[x * 4 + 3]],
                24 => [line[x * 3], line[x * 3 + 1], line[x * 3 + 2], 255],
                _ => {
                    let i = line[x * bits / 8] as usize >> (8 - bits - (x * bits) % 8) & ((1 << bits) - 1);
                    let p = d.get(pal + i * 4..pal + i * 4 + 4).filter(|_| i < used)?;
                    [p[0], p[1], p[2], 255]
                }
            };
            any |= bits == 32 && c[3] > 0;
            out[(y * w + x) * 4..][..4].copy_from_slice(&[c[2], c[1], c[0], c[3]]);
        }
    }
    // Without real transparency the mask decides: set and black is see-through, set and light would invert the screen, so it becomes black.
    if !any {
        for y in 0..h {
            for x in 0..w {
                let hole = mask.and_then(|m| m.get(mrow * (h - 1 - y) + x / 8)).is_some_and(|m| m & (0x80 >> (x % 8)) != 0);
                let p = &mut out[(y * w + x) * 4..][..4];
                let light = p[0] as u32 + p[1] as u32 + p[2] as u32 > 0;
                p.copy_from_slice(&if hole { [0, 0, 0, if light { 255 } else { 0 }] } else { [p[0], p[1], p[2], 255] });
            }
        }
    }
    Some(Frame { w: w as u32, h: h as u32, hx, hy, data: out, png: false })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_picture(n: u32, seed: u32) -> Vec<u8> {
        (0..n * n).flat_map(|i| [(i * 7 + seed) as u8, (i / n * 5) as u8, (i % n * 3) as u8, if i % 5 == 0 { 0 } else { (i * 11 + 1) as u8 | 1 }]).collect()
    }

    #[test]
    fn still_pointer_comes_back_the_same() {
        for n in [16, 32, 33, 48, 64, 96, 144, 256] {
            let p = test_picture(n, 3);
            let b = cur(n, 5, 7, &p);
            assert_eq!(size(&b), Some(n));
            let a = read(&b).unwrap();
            let f = &a.frames[0];
            assert_eq!((f.w, f.h, f.hx, f.hy, a.frames.len()), (n, n, 5, 7, 1));
            assert!(f.data == p, "pixels changed at {n}");
        }
    }

    #[test]
    fn header_is_what_windows_expects() {
        let b = cur(32, 1, 2, &test_picture(32, 0));
        assert_eq!(&b[..14], &[0, 0, 2, 0, 1, 0, 32, 32, 0, 0, 1, 0, 2, 0]);
        assert_eq!(b.len(), 22 + 40 + 32 * 32 * 4 + 32 * 4);
        assert_eq!(u32_at(&b, 14), Some(b.len() as u32 - 22));
        assert_eq!((u32_at(&b, 26), u32_at(&b, 30)), (Some(32), Some(64)));
    }

    #[test]
    fn animated_pointer_comes_back_the_same() {
        let p: Vec<_> = (0..12).map(|i| test_picture(48, i * 31)).collect();
        let t: Vec<u32> = (0..12).map(|i| 2 + i % 3).collect();
        let b = ani(48, 9, 4, &p.iter().map(|x| &x[..]).collect::<Vec<_>>(), &t);
        assert_eq!((&b[..4], &b[8..12]), (&b"RIFF"[..], &b"ACON"[..]));
        assert_eq!(u32_at(&b, 4), Some(b.len() as u32 - 8));
        assert_eq!(size(&b), Some(48));
        let a = read(&b).unwrap();
        assert_eq!(a.frames.len(), 12);
        assert!(a.frames.iter().zip(&p).all(|(f, p)| f.data == *p && (f.hx, f.hy) == (9, 4)));
        assert_eq!(&a.ms[..3], &[33, 50, 67]);
    }

    #[test]
    fn play_order_is_followed() {
        let (x, y) = (test_picture(16, 0), test_picture(16, 99));
        let mut b = ani(16, 0, 0, &[&x, &y], &[6, 6]);
        chunk(&mut b, b"seq ", &[1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]);
        let a = read(&b).unwrap();
        assert_eq!(a.frames.len(), 3);
        assert!(a.frames[0].data == y && a.frames[1].data == x && a.frames[2].data == y);
        assert_eq!(a.ms, [100, 100, 100]);
    }

    /// Old pointers: few colours and a mask instead of transparency.
    #[test]
    fn old_colour_depths() {
        for bits in [1u16, 4, 8, 24] {
            let used = if bits <= 8 { 1usize << bits } else { 0 };
            let row = (32 * bits as usize).div_ceil(32) * 4;
            let mut d = vec![];
            for v in [40u32, 32, 64, 1 | (bits as u32) << 16, 0, 0, 0, 0, 0, 0] {
                d.extend(v.to_le_bytes());
            }
            for i in 0..used {
                d.extend(if i == 1 { [10, 20, 30, 0] } else { [0, 0, 0, 0] });
            }
            let mut px = vec![0u8; row * 32];
            // Top left pixel gets colour 1.
            match bits {
                24 => px[row * 31..][..3].copy_from_slice(&[10, 20, 30]),
                _ => px[row * 31] = 1 << (8 - bits),
            }
            d.extend(px);
            let mut mask = vec![0xffu8; 4 * 32];
            mask[4 * 31] = 0x3f;
            d.extend(mask);
            let mut b = vec![0, 0, 2, 0, 1, 0, 32, 32, 0, 0, 3, 0, 4, 0];
            b.extend((d.len() as u32).to_le_bytes());
            b.extend(22u32.to_le_bytes());
            b.extend(d);
            let f = &read(&b).unwrap().frames[0];
            assert_eq!(&f.data[..12], &[30, 20, 10, 255, 0, 0, 0, 255, 0, 0, 0, 0], "{bits} bits");
        }
    }

    #[test]
    fn damaged_files_never_crash() {
        let p = test_picture(16, 1);
        let good = [cur(16, 0, 0, &p), ani(16, 0, 0, &[&p, &p], &[2, 2])];
        for g in &good {
            for n in 0..g.len() {
                let _ = read(&g[..n]);
            }
            let mut r = 12345u32;
            for _ in 0..20000 {
                let mut b = g.clone();
                for _ in 0..3 {
                    r = r.wrapping_mul(1664525).wrapping_add(1013904223);
                    let at = (r >> 8) as usize % b.len().min(220);
                    b[at] = (r >> 24) as u8;
                }
                let _ = read(&b);
            }
        }
        assert!(read(b"hello").is_err() && read(b"").is_err());
    }
}
