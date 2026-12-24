"""Shared parts of the living picture builder: masks, AI models with a cache, filling holes and cutting layers out. See README.md."""
import hashlib, fcntl, os, time, numpy as np, cv2
from PIL import Image
MODELS = os.environ.get('LIVING_MODELS', '/home/claude/work/models')
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
LUM = np.array([.299, .587, .114], 'f4')
def blur(a, s): return a if s < .15 else cv2.GaussianBlur(a, (0, 0), float(s))
def smear(a, s):
    """Gaussian blur that stays fast for a large radius."""
    if s < 12: return blur(a, s)
    k = s / 6; h, w = a.shape[:2]; q = cv2.resize(a, (max(8, int(w / k)), max(8, int(h / k))), interpolation=cv2.INTER_AREA); return cv2.resize(blur(q, 6), (w, h), interpolation=cv2.INTER_CUBIC)
def disc(r): r = max(1, int(round(r))); return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
def key(*v):
    h = hashlib.sha1()
    for x in v: h.update(np.ascontiguousarray(x).data if isinstance(x, np.ndarray) else repr(x).encode())
    return h.hexdigest()[:16]

class Mask:
    """A soft mask over the picture. & keeps the overlap, | joins, - cuts away, ~ turns inside out, * scales."""
    def __init__(s, a, k): s.a, s.k = np.clip(a, 0, 1).astype('f4'), k
    def __and__(s, o): return Mask(s.a * o.a, s.k)
    def __or__(s, o): return Mask(np.maximum(s.a, o.a), s.k)
    def __sub__(s, o): return Mask(s.a * (1 - o.a), s.k)
    def __invert__(s): return Mask(1 - s.a, s.k)
    def __mul__(s, v): return Mask(s.a * v, s.k)
    __rmul__ = __mul__
    def soft(s, px): return Mask(smear(s.a, px * s.k), s.k)
    def grow(s, px): return Mask(cv2.dilate(s.a, disc(px * s.k)) if px > 0 else cv2.erode(s.a, disc(-px * s.k)), s.k)
    def shrink(s, px): return s.grow(-px)
    def close(s, px): return s.grow(px).shrink(px)
    def open(s, px): return s.shrink(px).grow(px)
    def big(s, px):
        """Keeps only pieces larger than px square pixels."""
        n, lab, st, _ = cv2.connectedComponentsWithStats((s.a > .4).astype('u1'), connectivity=8); keep = st[:, 4] > px * s.k ** 2; keep[0] = False; return Mask(s.a * cv2.dilate(keep[lab].astype('f4'), disc(1.5)), s.k)
    def touching(s, o):
        """Keeps only pieces that touch the mask o."""
        n, lab = cv2.connectedComponents((s.a > .4).astype('u1'), connectivity=8); keep = np.zeros(n, bool); keep[np.unique(lab[o.a > .4])] = True; keep[0] = False; return Mask(s.a * cv2.dilate(keep[lab].astype('f4'), disc(1.5)), s.k)
    def filled(s, px=1e9):
        """Fills holes smaller than px square pixels."""
        n, lab, st, _ = cv2.connectedComponentsWithStats((s.a < .5).astype('u1'), connectivity=4); h, w = s.a.shape; hole = (st[:, 4] < px * s.k ** 2) & (st[:, 0] > 0) & (st[:, 1] > 0) & (st[:, 0] + st[:, 2] < w) & (st[:, 1] + st[:, 3] < h); hole[0] = False; return Mask(np.maximum(s.a, hole[lab]), s.k)

class Models:
    """Runs one AI model at a time and remembers every answer in the cache folder."""
    def __init__(s, cache): s.cache = cache; os.makedirs(cache, exist_ok=True); s.name = s.ses = s.f = None; s.keep = False
    def lock(s): # only one heavy job runs on this PC at a time
        if not s.f: s.f = open('/tmp/deskloom-render.lock', 'w'); fcntl.flock(s.f, fcntl.LOCK_EX)
    def free(s):
        if s.f: s.f.close(); s.f = None
    def run(s, name, feed):
        import onnxruntime as ort
        s.lock()
        try:
            if s.name != name: s.ses = None; o = ort.SessionOptions(); o.intra_op_num_threads = 2; o.enable_cpu_mem_arena = False; s.ses = ort.InferenceSession(f'{MODELS}/{name}.onnx', o); s.name = name
            return s.ses.run(None, dict(zip([i.name for i in s.ses.get_inputs()], feed)))[0]
        finally:
            if not s.keep: s.free()
    def drop(s): s.name = s.ses = None
    def figure(s, rgb):
        p = f'{s.cache}/figure-{key(rgb[::7, ::7])}.png'
        if not os.path.exists(p):
            h, w = rgb.shape[:2]; k = 1024 / max(h, w); hh, ww = int(h * k), int(w * k); q = np.zeros((1024, 1024, 3), 'f4'); y, x = (1024 - hh) // 2, (1024 - ww) // 2; q[y:y + hh, x:x + ww] = cv2.resize(rgb, (ww, hh), interpolation=cv2.INTER_AREA) / 255.
            m = s.run('isnet-anime', [q.transpose(2, 0, 1)[None]])[0, 0][y:y + hh, x:x + ww]; cv2.imwrite(p, np.clip(m * 65535, 0, 65535).astype('u2'))
        return cv2.imread(p, -1).astype('f4') / 65535
    def depth(s, rgb):
        p = f'{s.cache}/depth-{key(rgb[::7, ::7])}.png'
        if not os.path.exists(p):
            h, w = rgb.shape[:2]; k = 574 / min(h, w); hh, ww = int(round(h * k / 14)) * 14, int(round(w * k / 14)) * 14; q = (cv2.resize(rgb, (ww, hh), interpolation=cv2.INTER_AREA) / 255. - [.485, .456, .406]) / [.229, .224, .225]
            d = s.run('dav2', [q.transpose(2, 0, 1)[None].astype('f4')])[0]; d = (d - d.min()) / (d.max() - d.min()); cv2.imwrite(p, (d * 65535).astype('u2'))
        return cv2.imread(p, -1).astype('f4') / 65535
    def lama(s, rgb, hole):
        """rgb 0..255 and hole 0/1, both 512 x 512."""
        p = f'{s.cache}/fill-{key(rgb, hole)}.png'
        if not os.path.exists(p):
            o = s.run('lama', [(rgb / 255.).transpose(2, 0, 1)[None].astype('f4'), hole[None, None].astype('f4')])[0].transpose(1, 2, 0); cv2.imwrite(p, np.clip(o if o.max() > 2 else o * 255, 0, 255).astype('u1')[..., ::-1])
        return cv2.imread(p)[..., ::-1].astype('f4')
    def enlarge(s, rgb):
        p = f'{s.cache}/up-{key(rgb)}.png'
        if not os.path.exists(p):
            h, w = rgb.shape[:2]; T, O = 128, 12; b = cv2.copyMakeBorder(rgb, O, O + T, O, O + T, cv2.BORDER_REFLECT); o = np.zeros((h * 4 + T * 4, w * 4 + T * 4, 3), 'u1')
            for y in range(0, h, T):
                for x in range(0, w, T): z = s.run('up', [(b[y:y + T + 2 * O, x:x + T + 2 * O] / 255.).transpose(2, 0, 1)[None].astype('f4')])[0].transpose(1, 2, 0); o[y * 4:(y + T) * 4, x * 4:(x + T) * 4] = np.clip(z * 255 + .5, 0, 255).astype('u1')[O * 4:-O * 4, O * 4:-O * 4]
            cv2.imwrite(p, o[:h * 4, :w * 4, ::-1])
        return cv2.imread(p)[..., ::-1].astype('f4')

def pull(rgb, w, steps=12):
    """Fills everything where the weight w is low with smooth colour from where it is high."""
    a, b = [rgb * w[..., None]], [w]
    for _ in range(steps):
        if min(a[-1].shape[:2]) < 3: break
        a.append(cv2.pyrDown(a[-1])); b.append(cv2.pyrDown(b[-1]))
    c = a[-1] / np.maximum(b[-1], 1e-5)[..., None]
    for x, y in zip(a[-2::-1], b[-2::-1]): u = cv2.pyrUp(c, dstsize=(x.shape[1], x.shape[0])); t = np.clip(y * 1.6, 0, 1)[..., None]; c = np.where(t > 0, x / np.maximum(y, 1e-5)[..., None], 0) * t + u * (1 - t)
    return c

def fill(models, C, hole, how='lama', sharp=False):
    """Paints over the hole (bool, full size). Each hole is looked at with its surroundings, so small ones stay sharp."""
    if not hole.any(): return C
    if how == 'smooth': return np.where(hole[..., None], pull(C, 1 - cv2.dilate(hole.astype('f4'), disc(3))), C)
    H, W = hole.shape; out = C.copy(); small = cv2.resize(hole.astype('u1'), None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA); small = cv2.resize(cv2.dilate((cv2.resize(hole.astype('f4'), (small.shape[1], small.shape[0]), interpolation=cv2.INTER_AREA) > 0).astype('u1'), disc(5)), (small.shape[1], small.shape[0]))
    n, lab, st, _ = cv2.connectedComponentsWithStats(small, connectivity=8); spots = [[v * 8 for v in q[:4]] for q in st[1:]]
    if n > 9: T = 640; spots = [[x, y, T, T] for y in range(0, H, T) for x in range(0, W, T) if hole[y:y + T, x:x + T].any()]
    models.keep = True  # all parts of one fill in a single turn
    for x, y, w, h in spots:
        cw, ch = int(min(W, max(512, w * 1.7))), int(min(H, max(512, h * 1.7))); cw, ch = (max(cw, int(ch * .8)), max(ch, int(cw * .8))); cw, ch = min(W, cw), min(H, ch); x0 = int(np.clip(x + w / 2 - cw / 2, 0, W - cw)); y0 = int(np.clip(y + h / 2 - ch / 2, 0, H - ch)); sl = np.s_[y0:y0 + ch, x0:x0 + cw]
        q = cv2.resize(out[sl], (512, 512), interpolation=cv2.INTER_AREA); m = (cv2.resize(hole[sl].astype('f4'), (512, 512), interpolation=cv2.INTER_AREA) > .02).astype('f4'); o = models.lama(q, m)
        if sharp and cw > 700: o = models.enlarge(np.clip(o, 0, 255).astype('u1').astype('f4'))
        o = cv2.resize(o.astype('f4'), (cw, ch), interpolation=cv2.INTER_CUBIC if cw >= o.shape[1] else cv2.INTER_AREA); f = np.clip(blur(cv2.dilate(hole[sl].astype('f4'), disc(3)), 2.5), 0, 1)[..., None]; out[sl] = out[sl] * (1 - f) + np.clip(o, 0, 255) * f
    models.keep = False; models.free(); return out

def cut(C, B, m, kind, k, soft=1.):
    """Works out how much of each pixel belongs to the layer (alpha) and its own colour, so that layer over B gives back C exactly.
    C: picture, B: what is behind it, m: rough mask 0..1, kind: dark | light | edge, k: pixels here per source pixel."""
    lum = C @ LUM; hard = (m > .5).astype('u1'); near = cv2.dilate(hard, disc(1.6 * k)).astype('f4'); near = blur(near, .5 * k)
    core = cv2.erode(hard, disc(1.3 * k * soft)).astype('f4')
    w = m ** 2 * (np.exp(-lum / 14.) if kind == 'dark' else np.exp((lum - 255) / 18.) if kind == 'light' else core + 1e-3) + 1e-6 * m
    F = np.zeros_like(C); got = np.zeros_like(m)
    for s in (1.6 * k, 4 * k, 12 * k, 40 * k):
        b = smear(w, s); g = (b > 1e-7) & (got == 0)
        if g.any(): F[g] = (smear(C * w[..., None], s)[g] / b[g][:, None]); got[g] = 1
    d = F - B; q = (d * d).sum(2); a = np.clip(((C - B) * d).sum(2) / np.maximum(q, 1), 0, 1); a = ss(.04, .96, a); sure = q / (q + 900.); a = (a * sure + blur(m, .6 * k * soft) * (1 - sure)) * near; a = np.maximum(a, blur(core, .35 * k)); a[a < .012] = 0
    rgb = np.where((a > .985)[..., None], C, np.clip((C - (1 - a[..., None]) * B) / np.maximum(a, .22)[..., None], 0, 255)); t = ss(.1, .45, a)[..., None]; rgb = rgb * t + F * (1 - t)
    return np.clip(rgb, 0, 255), a

def guided(I, p, r, eps):
    bx = lambda q: cv2.boxFilter(q, -1, (2 * r + 1, 2 * r + 1)); mi, mp = bx(I), bx(p); a = (bx(I * p) - mi * mp) / (bx(I * I) - mi * mi + eps); return np.clip(bx(a) * I + bx(mp - a * mi), 0, 1)

def curve(p, n=0, step=2.):
    """A smooth line through the points (Catmull-Rom)."""
    p = np.asarray(p, 'f4')
    if len(p) > 2:
        q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
        for i in range(1, len(q) - 2): t = np.linspace(0, 1, 24, endpoint=False)[:, None]; a, b, c, d = q[i - 1:i + 3]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        p = np.vstack(o + [p[-1:]])
    l = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = n or max(2, int(l[-1] / step)); s = np.linspace(0, l[-1], n); return np.stack([np.interp(s, l, p[:, 0]), np.interp(s, l, p[:, 1])], 1).astype('f4')
def save_avif(path, a, q): Image.fromarray(np.clip(a + .5, 0, 255).astype('u1')).save(path, quality=q, subsampling='4:4:4', speed=6)
