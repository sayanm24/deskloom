"""Packs the maps for Saturn and Jupiter into public/scenes. Usage: planets.py <downloads folder> <public/scenes> saturn|jupiter|detail
Downloads: 8k_saturn.jpg, 8k_saturn_ring_alpha.png, 8k_jupiter.jpg (Solar System Scope, CC BY 4.0); PIA11142.jpg, PIA08389.jpg (NASA/JPL-Caltech/Space Science
Institute, Cassini scans of the lit and unlit side of the rings); PIA18434, 35, 37, 38 and 39.jpg (NASA/JPL-Caltech/SSI/LPI, Saturn's moons); io, europa, ganymede and
callisto.tif (NASA/JPL/USGS mosaics)."""
import sys, os, cv2, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None; a, o, what = sys.argv[1:4]
def load(f, mode='RGB'): return np.asarray(Image.open(f'{a}/{f}').convert(mode)).astype('f4')
def save(n, x, q, sub='4:2:0'): Image.fromarray(np.clip(x + .5, 0, 255).astype('u1')).save(f'{o}/{what}/{n}.avif', quality=q, subsampling=sub, speed=4)
def ease(x, l, h): t = np.clip((x - l) / (h - l), 0, 1); return t * t * (3 - 2 * t)

def rings():
    # Known edges in km: C ring, Titan and Maxwell ringlets, B ring, Laplace gap, Encke gap, A ring, F ring. They tie each scan to true distance from Saturn.
    km = np.array([74658, 77871, 87530, 91975, 117507, 120000, 133589, 136770, 140180.])
    at = dict(lit=[1130, 1703, 3311, 4096, 8104, 8481, 10582.5, 11064, 11635], dark=[428, 964, 2473, 3209, 7254, 7647, 9798.5, 10306, 10900], al=[630, 963, 2062, 2578, 5505, 5786, 7339, 7706, 8116])
    R = np.linspace(66300, 141300, 8192)
    def pull(p, k):
        c = np.polyfit((km - 1e5) / 4e4, at[k], 4); print(k, 'edge error, pixels', np.round(np.polyval(c, (km - 1e5) / 4e4) - at[k], 1)); x = np.polyval(c, (R - 1e5) / 4e4) + np.interp(R, km, at[k] - np.polyval(c, (km - 1e5) / 4e4))
        return np.stack([np.interp(x, np.arange(len(p)), p[:, i], 0, 0) for i in range(p.shape[1])], 1)
    # Both scans are widest along one row, so a thin strip around it holds the full radial detail.
    lit, dark, al = pull(load('PIA11142.jpg')[753:778].mean(0), 'lit'), pull(load('PIA08389.jpg')[548:573].mean(0), 'dark'), pull(load('8k_saturn_ring_alpha.png', 'RGBA').mean(0), 'al')[:, 3] / 255
    # Optical depth: the map's opacity in the thin rings, what the unlit scan lets through in the B ring, scaled to the depths Cassini measured.
    d = dark.mean(1) / 255; thin = .085 * np.exp((al - .4) * 8.) * ease(al, .02, .12); b = np.clip(4.3 - (d - .26) / .36 * 3.3, .85, 4.6); A = .52 * np.exp((al - .7) * 3.) * ease(al, .05, .4)
    inB = ease(R, 91900, 92050) * ease(-R, -117560, -117480); inA = ease(R, 121900, 122500) * ease(-R, -136900, -136790); tau = thin * (1 - inB - inA) + b * inB + A * inA
    tau *= 1 - ease(R, 136790, 136900) * .8; tau[R < 74400] = 0; dust = .0006 * ease(R, 66900, 69000) * (R < 74658) * (1 + 2 * np.exp(-((R - 71710) / 120) ** 2) + 2.5 * np.exp(-((R - 67580) / 60) ** 2)); tau += dust
    row = lambda x: np.repeat(np.clip(x + .5, 0, 255).astype('u1')[None], 8, 0)
    for n, x in (('ring-lit', lit), ('ring-dark', dark), ('ring-depth', np.sqrt(np.clip(tau / 5, 0, 1)) * 255)): Image.fromarray(row(x)).save(f'{o}/saturn/{n}.png', optimize=True)
    return R, lit, dark, tau
def moons(fs, gain):
    # Three grey maps in one picture: even brightness first, so each keeps its craters and markings.
    c = []
    for f, g in zip(fs, gain):
        x = np.asarray(Image.open(f'{a}/{f}').convert('L').resize((2048, 1024), Image.BOX)).astype('f4'); x[x < 6] = np.median(x); x = (x - x.mean()) / x.std() * g + 150; c.append(np.asarray(Image.fromarray(x).resize((1024, 512), Image.LANCZOS)))
    return np.dstack(c)
def turbulence(N=1024):
    # Small cloud detail that really curls: swirling 2D flow solved step by step, carrying two dyes. About an hour. Returns both dyes, the spin and the flow.
    import scipy.fft as F
    if os.path.exists(f'{a}/sim.npz'): z = np.load(f'{a}/sim.npz'); return [z[k] for k in 'abwuv']
    k = np.fft.fftfreq(N, 1 / N).astype('f4')[:, None]; kx = np.arange(N // 2 + 1, dtype='f4')[None]; k2 = kx * kx + k * k; ik2 = np.where(k2 > 0, 1 / np.maximum(k2, 1), 0).astype('f4'); r = lambda x: F.irfft2(x, s=(N, N)); f = F.rfft2
    keep = ((np.abs(k) < N / 3) & (kx < N / 3)).astype('f4'); fade = np.exp(-((k2 / (N / 3) ** 2) ** 4) * .35).astype('f4'); vel = lambda W: (r(-1j * k * W * ik2), r(1j * kx * W * ik2))
    def field(k0, w, seed): x = r(f(np.random.default_rng(seed).standard_normal((N, N)).astype('f4')) * np.exp(-((np.sqrt(k2) - k0) / w) ** 2)); return x / x.std()
    w = field(9, 4, 1) + .7 * field(22, 8, 2); w /= np.sqrt((vel(f(w))[0] ** 2).mean()) * 1.4; S = [f(x) * keep for x in (w, field(5, 4, 3), field(9, 6, 4))]; T = 0
    def rate(S): u, v = vel(S[0]); return [-keep * f(u * r(1j * kx * q) + v * r(1j * k * q)) for q in S], max(np.abs(u).max(), np.abs(v).max())
    while T < 4.2:
        d, m = rate(S); dt = min(.45 * 2 * np.pi / N / m, .02); d, _ = rate([q + dt / 2 * e for q, e in zip(S, d)]); S = [(q + dt * e) * fade for q, e in zip(S, d)]; T += dt
    out = [r(S[1]), r(S[2]), r(S[0]), *vel(S[0])]; np.savez(f'{a}/sim.npz', **dict(zip('abwuv', out))); return out
os.makedirs(f'{o}/{what}', exist_ok=True)
if what == 'saturn':
    rings(); m = load('8k_saturn.jpg'); s = cv2.copyMakeBorder(m, 0, 0, 200, 200, cv2.BORDER_WRAP)
    # The painted specks go, the bands stay. Live turbulence is added in the scene.
    s = cv2.GaussianBlur(np.clip(s, 0, cv2.GaussianBlur(s, (0, 0), 24, sigmaY=1.2) + 3), (0, 0), 9, sigmaY=.8)[:, 200:-200]; k = ease(np.arange(2048.)[:, None, None], 120, 170); save('planet', m * (1 - k) + s * k, 84, '4:4:4')
    save('moons', moons(['PIA18435.jpg', 'PIA18438.jpg', 'PIA18437.jpg'], [26, 30, 34]), 74, '4:4:4')
if what == 'jupiter':
    # tiles/: the 4096 map enlarged four times in 256 px squares with Real-ESRGAN, which keeps the edges of the swirls sharp.
    big = np.vstack([np.hstack([np.asarray(Image.open(f'{a}/tiles/{j}_{i}.png')) for i in range(16)]) for j in range(8)]); m = cv2.resize(big, (8192, 4096), interpolation=cv2.INTER_AREA).astype('f4')
    m = m * .8 + cv2.resize(load('8k_jupiter.jpg'), (8192, 4096), interpolation=cv2.INTER_CUBIC) * .2
    # The source has a few dotted seams, one pixel wide.
    b = cv2.medianBlur(m.astype('u1'), 9).astype('f4'); bad = cv2.dilate(((b - m).max(2) > 26).astype('u1'), np.ones((3, 3), 'u1')); print('seam pixels', int(bad.sum())); m = np.where(cv2.GaussianBlur(bad.astype('f4'), (0, 0), 1)[..., None] > .2, b, m)
    def grade(x):
        # The source is pushed towards blue and orange. This brings back cream zones and brown belts.
        x = x / 255; g = x @ np.array([.3, .55, .15], 'f4'); cool = np.clip((x[..., 2] - x[..., 0]) * 5, 0, 1)[..., None]; x = g[..., None] + (x - g[..., None]) * (1.05 - .75 * cool); return np.clip(x * np.array([1.045, .985, .90], 'f4'), 0, 1) * 255
    cx, cy = 3010, 2498; W, H = 364, 205
    save('spot', grade(cv2.resize(big[cy * 2 - H * 2:cy * 2 + H * 2, cx * 2 - W * 2:cx * 2 + W * 2].astype('f4'), (1024, 576), interpolation=cv2.INTER_AREA)), 84, '4:4:4')
    # The Great Red Spot is drawn on its own, so the map gets plain belt in its place, taken from further along the same latitudes.
    x0, x1, y0, y1 = cx - 560, cx + 470, cy - 300, cy + 200; mask = np.zeros((y1 - y0, x1 - x0), 'u1'); cv2.ellipse(mask, (550, 292), (440, 170), 0, 0, 360, 255, -1); src = m[y0:y1, x0 + 1330:x1 + 1330]
    m = cv2.seamlessClone(src.astype('u1'), m.astype('u1'), mask, (cx - 45, cy - 50), cv2.NORMAL_CLONE).astype('f4'); save('clouds', grade(m), 74, '4:4:4')
    c = [np.asarray(Image.open(f'{a}/{n}.tif').convert('L').resize((2048, 1024), Image.BOX)).astype('f4') for n in ('europa', 'ganymede', 'callisto')]
    for i, x in enumerate(c): x[x < 12] = np.median(x[x >= 12]); c[i] = cv2.resize((x - x.mean()) / x.std() * (24, 34, 32)[i] + 140, (1024, 512), interpolation=cv2.INTER_AREA)
    save('moons', np.dstack(c), 76, '4:4:4'); io = Image.open(f'{a}/io.tif').convert('RGB').resize((1024, 512), Image.BOX); save('io', np.asarray(io).astype('f4'), 78, '4:4:4')
    d = turbulence(); q = lambda x: (x - x.mean()) / x.std() * 45 + 128; save('turb', np.dstack([q(x) for x in d[:3]]), 86, '4:4:4')
    save('flow', np.dstack([cv2.resize(x, (256, 256), interpolation=cv2.INTER_AREA) * 50 + 128 for x in d[3:]] + [np.full((256, 256), 128.)]), 95, '4:4:4')
