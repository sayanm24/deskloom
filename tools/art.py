"""Splits the four anime pictures into layers and motion maps for src/lib/live/art.ts.
Pictures: "Anime with caption CC-0" by alfredplpl on Hugging Face (public domain). See CREDITS.md.
Usage: art.py <work folder with NAME.png (4096x2304), NAME_seg.png, NAME_dep.png> <lama.onnx> <out folder>"""
import sys, os, numpy as np, cv2, onnxruntime as ort
from PIL import Image
src, lama, out = sys.argv[1:4]; W, H = 1024, 576; Y, X = np.mgrid[0:H, 0:W].astype('f4')
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
blur = lambda a, s: cv2.GaussianBlur(a.astype('f4'), (0, 0), s)
dist = lambda x, y: np.hypot(X - x, Y - y)
def poly(*p, s=6): m = np.zeros((H, W), 'f4'); cv2.fillPoly(m, [np.array(p, 'i4')], 1); return blur(m, s)
def box(x0, y0, x1, y1, s=6): return poly((x0, y0), (x1, y0), (x1, y1), (x0, y1), s=s)
def hang(x0, y0, x1, y1, s=5): return box(x0, y0, x1, y1, s) * ss(y0, y1, Y) # moves more towards its lower end

def lantern(c, a, d):
    v = c.max(2); warm = ((c[..., 0] > 165) & (c[..., 0] - c[..., 2] > 70)) * (1 - a)
    sway = hang(205, 345, 270, 445) + hang(770, 445, 805, 560) + hang(835, 410, 870, 505) + hang(868, 365, 900, 485) + 1.5 * poly((310, 400), (280, 400), (90, 470), (90, 576), (260, 576), (310, 450), s=12) * ss(20, 230, dist(300, 405)) + .3 * box(370, 200, 460, 262, 8) + .3 * hang(545, 215, 625, 300) + .22 * box(330, 430, 420, 576, 20) + .22 * box(640, 430, 720, 576, 20)
    return dict(a=a, sway=sway, turn=ss(170, 420, dist(560, 260)), back=hang(15, 215, 175, 480, 14) + hang(890, 215, 1024, 490, 14), glow=blur(warm, 2.5) + ss(85, 60, dist(20, -5)), flow=box(-20, -20, 130, 330, 30) * .5)
def moonhair(c, a, d):
    hair = ss(.17, .27, d) * (1 - poly((845, 428), (900, 396), (1024, 312), (1024, 576), (820, 576), (830, 500), s=3)) * (1 - poly((0, 200), (90, 230), (190, 340), (215, 420), (150, 470), (60, 455), (0, 420), s=3))
    a = np.maximum(ss(.12, .6, a) * (1 - box(850, 430, 1024, 576, 4)) * (Y > 150), hair); a[:, 1000:] *= .0; low = ((X < 175) & (Y > 455)); a = np.where(low, np.maximum(a, 0), a)
    skin = poly((440, 300), (615, 300), (640, 440), (700, 576), (370, 576), (420, 440), s=18); sway = ss(70, 420, dist(520, 235)) * (1 - .85 * skin) * 1.5 + .35 * skin * ss(430, 576, Y); sway *= 1 - box(-20, 450, 130, 600, 14)
    pink = blur(((c[..., 0] > 190) & (c[..., 0] - c[..., 1] > 40)) * ((X < 260) | (X > 780)) * (Y < 300), 9); g = c.min(2)
    return dict(a=a, sway=sway, turn=0 * X, back=np.clip(pink * 2.2, 0, 1) * ss(-60, 260, Y), glow=blur((g > 205) * (1 - a), 1.6) + blur(((c[..., 0] > 215) & (c[..., 2] < 190) & (Y > 250) & ((X < 190) | (X > 930))) * (1 - a), 1.5), flow=0 * X)
def citynight(c, a, d):
    hair = box(492, 190, 545, 300, 9) + box(655, 190, 740, 300, 9); sway = hair * ss(190, 300, Y) * 1.1 + .16 * box(520, 440, 690, 576, 20) * ss(440, 576, Y)
    moon = ss(82, 70, dist(285, 137)); lights = ((c[..., 0] > 195) & (c[..., 1] > 165) & (Y > 295) & (Y < 490)) * (1 - a)
    return dict(a=a, sway=sway, turn=0 * X, back=0 * X, glow=blur(lights, 1.3) + moon * .6, flow=ss(285, 215, Y) * (1 - ss(155, 112, dist(292, 137))))
def rainwalk(c, a, d):
    sway = .7 * box(545, 190, 575, 290, 7) * ss(190, 290, Y) + .8 * box(700, 200, 752, 285, 9) * ss(190, 285, Y) + .25 * box(500, 430, 600, 576, 24) * ss(420, 576, Y)
    return dict(a=a, sway=sway, turn=ss(40, 330, dist(555, 230)) * ss(320, 260, Y), back=.55 * ((X < 330) + (X > 760)) * ss(330, 60, Y) + .35 * box(100, 260, 480, 520, 40) + .3 * box(800, 290, 1024, 540, 40), glow=blur((c.min(2) > 215) * (1 - a) * (dist(905, 405) < 22), 2) + blur((c.min(2) > 225) * (1 - a) * ((X < 330) | (X > 950)) * (Y < 160), 1.6), flow=0 * X)

so = ort.SessionOptions(); so.intra_op_num_threads = 2; so.enable_cpu_mem_arena = False; fill = ort.InferenceSession(lama, so)
for f in (lantern, moonhair, citynight, rainwalk):
    n = f.__name__; big = cv2.imread(f'{src}/{n}.png')[..., ::-1]; c = cv2.resize(big, (W, H), interpolation=cv2.INTER_AREA).astype('f4')
    seg = cv2.imread(f'{src}/{n}_seg.png', 0) / 255.; dep = cv2.imread(f'{src}/{n}_dep.png', -1).astype('f4') / 65535; m = f(c, seg.astype('f4'), dep); a = np.clip(m['a'], 0, 1).astype('f4')
    # Sharpen the cut-out against the full-size picture.
    g = cv2.cvtColor(big, cv2.COLOR_RGB2GRAY).astype('f4') / 255; A = cv2.resize(a, (4096, 2304), interpolation=cv2.INTER_CUBIC); r = (33, 33); bx = lambda q: cv2.boxFilter(q, -1, r); mg, ma = bx(g), bx(A); k = (bx(g * A) - mg * ma) / (bx(g * g) - mg * mg + 4e-4); A = np.clip(bx(k) * g + bx(ma - k * mg), 0, 1); A = ss(.12, .88, A); del k, mg, ma
    # Paint what is behind the figure, so it can move without tearing.
    hole = cv2.dilate((a > .04).astype('u1'), np.ones((13, 13), 'u1')); q = cv2.resize(c, (512, 512), interpolation=cv2.INTER_AREA) / 255; h = (cv2.resize(hole, (512, 512), interpolation=cv2.INTER_NEAREST) > 0).astype('f4'); o = fill.run(None, {fill.get_inputs()[0].name: q.transpose(2, 0, 1)[None].astype('f4'), fill.get_inputs()[1].name: h[None, None]})[0][0].transpose(1, 2, 0); o = np.clip(o if o.max() > 2 else o * 255, 0, 255)
    B = cv2.resize(o.astype('f4'), (4096, 2304), interpolation=cv2.INTER_CUBIC); hs = cv2.GaussianBlur(cv2.resize(hole.astype('f4'), (4096, 2304)), (0, 0), 6)[..., None]; back = np.clip(big * (1 - hs) + B * hs, 0, 255); del B, hs
    # Bleed the figure's colours outward so its soft edge never shows the old background.
    s = big.astype('f4'); w = (A > .93).astype('f4'); num, den = s * w[..., None], w.copy(); acc = num.copy(); d0 = den.copy()
    for sg in (3, 8, 20): b1, b2 = cv2.GaussianBlur(num, (0, 0), sg), cv2.GaussianBlur(den, (0, 0), sg); t = (d0 < .02) & (b2 > .004); acc[t] = b1[t] / b2[t][:, None]; d0[t] = 1
    front = np.where((w > 0)[..., None], s, np.where((d0 >= .02)[..., None], acc, s))
    p = f'{out}/{n}'; os.makedirs(p, exist_ok=True); sv = lambda nm, im, q, sub='4:4:4': Image.fromarray(np.clip(im, 0, 255).astype('u1')).save(f'{p}/{nm}.avif', quality=q, subsampling=sub, speed=6)
    sv('back', back, 72); sv('front', front, 74); D = cv2.resize(cv2.GaussianBlur(dep, (0, 0), 2), (4096, 2304)); sv('cut', np.dstack([A * 255, D * 255, D * 0]), 86)
    cl = lambda z: np.clip(blur(z, 2), 0, 1.5) / 1.5 * 255; sv('move', np.dstack([cl(m['sway']), cl(m['turn']), cl(m['back'])]), 90); sv('light', np.dstack([np.clip(m['glow'], 0, 1) * 255, np.clip(m['flow'], 0, 1) * 255, np.clip(blur(m['glow'], 14) * 2, 0, 1) * 255]), 88)
    cv2.imwrite(f'{src}/chk_{n}.jpg', np.vstack([np.hstack([cv2.resize(z.astype('u1'), (680, 382))[..., ::-1] for z in (back, front * A[..., None] + 90 * (1 - A[..., None]))]), np.hstack([cv2.resize(np.asarray(Image.open(f'{p}/{z}.avif')), (680, 382))[..., ::-1] for z in ('move', 'light')])])); print(n, flush=True)
