"""Takes an eye apart (lid skin, white, iris, highlights, lashes) so it can blink and look around. Called by build.py for every eye() in a recipe.
Everything happens in the eye's own frame: u runs from the left corner (0) to the right corner (1), v upwards, both in eye widths."""
import numpy as np, cv2
from core import *
N = 96  # samples along each lid line

def line(p, us):
    """A lid line through hand-placed points as v(u), smooth, level outside its ends."""
    p = p[np.argsort(p[:, 0])]; c = curve(p, 400); o = np.argsort(c[:, 0], kind='stable'); return np.interp(us, np.maximum.accumulate(c[o, 0]), c[o, 1])

def make(s, e, rgb, b, L):
    P = lambda p: np.asarray(p, 'f4').reshape(-1, 2); up, lo = P(e['upper']), P(e['lower']); A, Z = P(e.get('corners', [up[0], up[-1]])); up, lo = up[np.argsort(up @ (Z - A))], lo[np.argsort(lo @ (Z - A))]
    ln = float(np.hypot(*(Z - A))); ex = (Z - A) / ln; ey = np.array([ex[1], -ex[0]]); room = e.get('room', (.42, .62, .42, .8))  # left, below, right, above
    u0, u1, v0, v1 = -room[0], 1 + room[2], -room[1], room[3]; to = lambda p: np.stack([(P(p) - A) @ ex, (P(p) - A) @ ey], 1) / ln
    D = min(420., max(120., ln * s.K * 1.3)); w, h = int((u1 - u0) * D), int((v1 - v0) * D); k = D / ln; U, V = np.meshgrid(u0 + (np.arange(w) + .5) / D, v1 - (np.arange(h) + .5) / D); pos = A + (U[..., None] * ex + V[..., None] * ey) * ln
    x0, y0, x1, y1 = b; img = cv2.remap(np.clip(rgb, 0, 255).astype('f4'), (pos[..., 0] * s.K - .5 - x0).astype('f4'), (pos[..., 1] * s.K - .5 - y0).astype('f4'), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); img = np.clip(img, 0, 255); lum = img @ LUM
    us = np.linspace(u0, u1, N); uu, ll = line(to(up), us), line(to(lo), us); ca, cb = max(to(up)[0, 0], to(lo)[0, 0]) , min(to(up)[-1, 0], to(lo)[-1, 0]); gate = ss(ca - .012, ca + .012, us) * ss(cb + .012, cb - .012, us)
    if 'shut' in e: cc = line(to(e['shut']), us)
    else: cc = ll + (uu - ll) * .13  # the lids meet just above the lower one
    out = np.minimum(ca - us, us - cb); far = ss(.0, .3, out); cc = cc * (1 - far) + (uu - .2 * (uu - cc)) * far; ll = np.where(out > 0, uu, np.minimum(ll, uu))
    shut0 = e.get('drawn') == 'shut'; dr = cc if shut0 else uu; at = lambda c: np.interp(U[0], us, c)[None].repeat(h, 0); vu, vl, vc, vd, g = at(uu), at(ll), at(cc), at(dr), at(gate)
    opened = (ss(-.6, .6, (V - vl) * D) * ss(-.6, .6, (vu - V) * D) * g).astype('f4'); px = lambda v: v * k  # source pixels to pixels here
    # ---- lashes: dark, close to the lid line and joined to it
    pts = [img[int(np.clip((v1 - q[1]) * D, 0, h - 1)), int(np.clip((q[0] - u0) * D, 0, w - 1))] for q in to(e['skin'])] if 'skin' in e else [np.median(img[(V > vu + .25) & (lum > np.median(lum) * .8)], 0)]
    pts = np.array(pts); tone = float((pts @ LUM).mean()); li, lout = e.get('lash', (1.5, 14)); d = (V - vd) * ln; cut_at = e.get('lash_tone', .52) * tone; la0, la1 = e.get('lash_span', (-.15, 1.15))
    band = (d > -li) & (d < lout) & (U > la0) & (U < la1); near = (np.abs(d - e.get('lash_mid', 2.)) < 2.5) & (U > min(ca, .02) - .05) & (U < max(cb, .98) + .05); dark = (lum < cut_at) & band
    for q in e.get('lash_cut', []): m = np.zeros((h, w), 'u1'); f = to(q); cv2.fillPoly(m, [np.stack([(f[:, 0] - u0) * D, (v1 - f[:, 1]) * D], 1).astype('i4')], 1); dark &= m == 0
    n, lab = cv2.connectedComponents(dark.astype('u1'), connectivity=8); keep = np.zeros(n, bool); keep[np.unique(lab[near & dark])] = True; keep[0] = False; lash = keep[lab].astype('f4'); ends = (ss(0, .07, np.minimum(U - la0, la1 - U)) * ss(0, 2.5, lout - d)).astype('f4')  # so a dark place next to the eye is never cut off in a straight line
    # ---- the lid: skin over the whole eye
    hole = np.maximum(cv2.dilate(lash, disc(px(1.8))), 0 if shut0 else cv2.dilate((opened > .5).astype('f4'), disc(px(.45)))); dist = np.min([np.abs((img - q) @ np.diag([.5, .8, .5])).sum(1 + 1) for q in pts], 0); good = ((dist < e.get('skin_far', 46)) & (hole < .5)).astype('f4'); good = cv2.erode(good, disc(px(.6)))
    seed = np.zeros((h, w), 'f4'); colour = img.copy()
    for q, c in zip(to(e['skin']) if 'skin' in e else [], pts): cv2.circle(seed, (int((q[0] - u0) * D), int((v1 - q[1]) * D)), max(2, int(px(1.2))), 1, -1)
    fillw = np.maximum(good, seed * (hole < .5)); lid = blur(pull(colour, fillw), px(1.2)); f = np.clip(blur(hole, px(.7)) * 1.3 - .1, 0, 1)[..., None] * (hole > 0)[..., None]; f = np.maximum(f, cv2.erode(hole, disc(px(.5)))[..., None]) * np.maximum(ends, 0 if shut0 else cv2.dilate((opened > .02).astype('f4'), disc(px(1.))))[..., None]; skin = img * (1 - f) + lid * f
    # ---- white and iris
    ic = e.get('iris'); clear = (opened > .97) & (cv2.dilate(lash, disc(px(.9))) < .5) & (V < vu - 1. / ln)
    if ic: cx, cy, rx, ry = ic[:4]; q = to([(cx, cy)])[0]; r = np.hypot((U - q[0]) * ln / rx, (V - q[1]) * ln / ry); inside = ss(1 + .5 / rx, 1 - .5 / rx, r).astype('f4')
    if shut0: ball, iris, glint = paint(e, U, V, r, inside, ln, tone)
    else:
        white = (clear & (r > 1 + e.get('iris_rim', 2.) / rx) & (lum > tone * e.get('white_tone', .45))).astype('f4'); ball = blur(pull(img, white), px(.8)); t = np.clip(blur(white, px(.6)), 0, 1)[..., None]; ball = img * t + ball * (1 - t)
        edge = np.sqrt(((img - ball) ** 2).sum(2)); full = ((r < 1 + e.get('iris_rim', 2.) / rx) & ((edge > 34) | (r < .8))).astype('f4'); seen = clear & (full > 0); _, a = cut(img, ball, full, 'edge', k, .6); a = np.where(clear, np.where(r < .8, 1, a), inside); core = (seen & (a > .9)).astype('f4'); fillc = pull(img, core); t = np.clip(blur(core, px(.4)), 0, 1)[..., None]; base = np.where(core[..., None] > 0, img, fillc)
        rim = np.median(img[seen & (np.abs(r - .95) < .05)], 0) if (seen & (np.abs(r - .95) < .05)).any() else np.array([20, 10, 20]); hid = (~clear & (r > .86) & (r < 1.05)).astype('f4'); base = base + (rim - base) * blur(hid, px(.6))[..., None]
        med = float(np.median(lum[seen])) if seen.any() else 60; th = e.get('glint_tone', min(225, med + 95)); g0 = ((lum > th) & clear & (r < 1.1)).astype('u1'); n, lab = cv2.connectedComponents(g0, connectivity=8); bad = np.unique(lab[(r > 1.) & (g0 > 0)]); g0 = (g0 * ~np.isin(lab, bad)).astype('f4'); under = pull(base, (1 - cv2.dilate(g0, disc(px(1.3)))) * (r < 1)); gr, ga = cut(base, under, cv2.dilate(g0, disc(px(.5))), 'light', k, .5) if g0.any() else (base, g0); ga = ga * (r < .99); iris = np.dstack([under * np.clip(ga * 1.3, 0, 1)[..., None] + base * (1 - np.clip(ga * 1.3, 0, 1)[..., None]), a * 255]); glint = np.dstack([gr, ga * 255])
    over = lambda x, y: x[..., :3] * (x[..., 3:] / 255) + y * (1 - x[..., 3:] / 255); inner = over(glint, over(iris, ball)) if ic else ball
    behind = skin * (1 - opened[..., None]) + inner * opened[..., None] if not shut0 else skin
    lr, la = cut(img, behind, cv2.dilate(lash, disc(px(.5))), 'dark', k, .8); la = la * cv2.dilate(lash, disc(px(1.1))) * ends; inkpx = img[(lash > 0) & (lum < np.percentile(lum[lash > 0], 40))] if (lash > 0).any() else np.array([[20, 12, 18]]); ink = np.array(e.get('ink', np.median(inkpx, 0)), 'f4')
    shut = strokes(e, us, cc, ink, U, V, D, u0, v1, w, h, ln, ca, cb)
    edge = np.minimum.reduce([U - u0, u1 - U, V - v0, v1 - V]); mask = ss(.01, .1, edge)
    cells = [np.dstack([skin, mask * 255]), np.dstack([ball, mask * 0 + 255]), iris if ic else np.zeros((h, w, 4)), glint if ic else np.zeros((h, w, 4)), np.dstack([lr, la * 255]), shut]
    rest = (np.dstack([lr, la * 255])[..., :3] * la[..., None] + behind * (1 - la[..., None])); err = float(np.abs(rest - img).mean(2)[mask > .9].mean())
    strip = np.vstack(cells); name = 'eye-' + e['name']; s.avif(name, strip, 90, key(strip[::3, ::3])); s.eyekey = 0
    # A small mesh that is carried along by the layer the eye belongs to.
    nx, ny = 12, 10; gu, gv = np.meshgrid(np.linspace(u0, u1, nx + 1), np.linspace(v1, v0, ny + 1)); s.write_mesh(name, s.skin(L, (A + (gu.ravel()[:, None] * ex + gv.ravel()[:, None] * ey) * ln).astype('f4')), np.ones((ny, nx), bool), nx, ny)
    sheet(s, e, img, rest, cells, us, uu, ll, cc, D, u0, v1, err, to, k)
    r4 = lambda v: [round(float(q), 4) for q in v]; f = lambda c: r4(np.array(c, 'f4') / 255); shade = e.get('shade', np.clip(pts.mean(0) * [.86, .68, .74], 0, 255)); o = to([(ic[0], ic[1])])[0] if ic else (.5, 0)
    return dict(name=e['name'], layer=L['name'], img=name + '.avif', mesh=name + '.bin', cells=len(cells), at=r4(s.u(A)), ex=r4(ex), len=round(ln * s.scale, 5), room=r4([u0, v0, u1, v1]), lids=[r4(q) for q in np.stack([uu, ll, cc, gate], 1)], iris=r4([o[0], o[1], (ic[2] if ic else 0) / ln, (ic[3] if ic else 0) / ln]), drawn=1 if shut0 else 0,
        shade=f(shade), fold=e.get('fold', .3), foldat=round(e.get('fold_at', 7) / ln, 4), crease=e.get('crease', .16), glance=r4(e.get('glance', (.055, .03))), wet=e.get('wet', 0), open=e.get('open', 1), tremble=e.get('tremble', 1))

def strokes(e, us, cc, ink, U, V, D, u0, v1, w, h, ln, ca, cb):
    """The lashes of a closed eye: fine hairs that hang from the lid line, longer towards the outer corner."""
    Q = 3; a = np.zeros((h * Q, w * Q), 'f4'); q = lambda u, v: ((u - u0) * D * Q, (v1 - v) * D * Q); side = 1 if e.get('outer', 'right') == 'right' else -1; n = e.get('shut_lashes', 7); size = e.get('shut_len', 7.) / ln; thick = e.get('shut_thick', 1.5) / ln
    t = np.linspace(ca - .01, cb + .01, 160); c = np.interp(t, us, cc); x = (t - ca) / (cb - ca); o = x if side > 0 else 1 - x; prof = thick * np.sin(np.pi * np.clip(x, .02, .98)) ** .6 * (.55 + .6 * o)
    top, bot = np.stack(q(t, c + prof * .5), 1), np.stack(q(t, c - prof), 1); cv2.fillPoly(a, [np.vstack([top, bot[::-1]]).astype('i4')], 1, cv2.LINE_AA); rnd = np.random.default_rng(5)
    for i in range(n):
        o = .34 + .62 * (i + .5) / n + rnd.uniform(-.02, .02); x = o if side > 0 else 1 - o; u = ca + (cb - ca) * x; v = np.interp(u, us, cc) - thick * .3; lean = side * (.25 + 1.0 * (o - .3)); ln2 = size * (.55 + .75 * o) * rnd.uniform(.8, 1.1); s = np.linspace(0, 1, 12); hx, hy = u + lean * ln2 * s + side * .18 * ln2 * s ** 2, v - ln2 * s * (1 - .25 * s); wd = thick * .55 * (1 - s) ** .8 + .0012; nx, ny = -np.gradient(hy), np.gradient(hx); m = np.hypot(nx, ny); nx, ny = nx / m * wd, ny / m * wd
        cv2.fillPoly(a, [np.vstack([np.stack(q(hx + nx, hy + ny), 1), np.stack(q(hx - nx, hy - ny), 1)[::-1]]).astype('i4')], 1, cv2.LINE_AA)
    a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA); return np.dstack([np.full((h, w, 3), ink), a * 255])

def paint(e, U, V, r, inside, ln, tone):
    """Draws an eye for a picture that shows it closed."""
    p = e.get('paint', {}); w = np.array(p.get('white', (214, 212, 222)), 'f4'); c = np.array(p.get('iris', (70, 78, 96)), 'f4'); dk = np.array(p.get('dark', (14, 12, 20)), 'f4'); gl = np.array(p.get('glow', (150, 160, 180)), 'f4'); cx, cy, rx, ry = e['iris'][:4]
    q0 = e['_q'] if '_q' in e else None; h, wd = r.shape; yy = np.gradient(V, axis=0); up = (V - V[inside > .5].mean()) * ln / ry; side = (U - U[inside > .5].mean()) * ln / rx; sh = ss(.1, 1.3, up)[..., None]
    ball = w * (1 - .34 * sh) * np.array([1, 1, 1 + .0], 'f4') + np.zeros((h, wd, 3), 'f4'); ang = np.arctan2(up, side); fib = .5 + .5 * np.sin(ang * 46 + 3 * np.sin(ang * 7)) * np.sin(ang * 19 + 1); col = c * (1.05 - .55 * ss(-.5, .9, up)[..., None]) + gl * (ss(.95, .25, np.hypot(side, (up + .62) * 1.25)) * .55)[..., None]; col = col * (.86 + .2 * fib[..., None] * ss(.3, .8, r)[..., None]); rim = ss(.8, .97, r)[..., None]; col = col * (1 - rim * .85) + dk * rim * .85; pup = ss(.42, .34, np.hypot(side, up * .92))[..., None]; col = col * (1 - pup) + dk * pup
    g = np.maximum.reduce([ss(1., .8, np.hypot((side + .32) / .27, (up - .42) / .22)), .85 * ss(1., .75, np.hypot((side - .36) / .13, (up + .4) / .11)), .5 * ss(1., .5, np.hypot(side / .5, (up + .74) / .09))]) * (r < 1)
    return ball, np.dstack([np.clip(col, 0, 255), inside * 255]), np.dstack([np.full((h, wd, 3), 248.), g * 255])

def sheet(s, e, img, rest, cells, us, uu, ll, cc, D, u0, v1, err, to, k):
    Z = max(1, 520 // img.shape[0] + 1) if img.shape[0] < 520 else 1; big = cv2.resize(np.clip(img, 0, 255).astype('u1'), None, fx=Z, fy=Z, interpolation=cv2.INTER_CUBIC); o = big.copy()
    for v, c in ((uu, (255, 255, 0)), (ll, (0, 255, 120)), (cc, (255, 80, 255))): cv2.polylines(o, [(np.stack([(us - u0) * D, (v1 - v) * D], 1) * Z * 16).astype('i4')], False, c, 1, cv2.LINE_AA, 4)
    if 'iris' in e: q = to([e['iris'][:2]])[0]; cv2.ellipse(o, (int((q[0] - u0) * D * Z), int((v1 - q[1]) * D * Z)), (int(e['iris'][2] * k * Z), int(e['iris'][3] * k * Z)), 0, 0, 360, (0, 200, 255), 1, cv2.LINE_AA)
    for q in to(e['skin']) if 'skin' in e else []: cv2.circle(o, (int((q[0] - u0) * D * Z), int((v1 - q[1]) * D * Z)), 4, (255, 255, 255), 2)
    f = lambda a: cv2.resize(np.clip(a, 0, 255).astype('u1'), (big.shape[1], big.shape[0]), interpolation=cv2.INTER_CUBIC); g = lambda c, bg=118.: c[..., :3] * (c[..., 3:] / 255) + bg * (1 - c[..., 3:] / 255)
    t = [(o, f'{e["name"]}: upper yellow, lower green, closed pink'), (f(rest), f'put together again, error {err:.2f} (good: under 2)'), (f(np.abs(rest - img) * 4), 'difference x4'), (f(cells[0][..., :3]), 'lid skin'), (f(cells[1][..., :3]), 'white'), (f(g(cells[2])), 'iris'), (f(g(cells[3])), 'highlights'), (f(g(cells[4], 170.)), 'lashes'), (f(g(cells[5], 170.)), 'closed lashes')]
    im = []
    for a, n in t: a = a.copy(); cv2.putText(a, n, (6, 18), 0, .5, (0, 0, 0), 3, cv2.LINE_AA); cv2.putText(a, n, (6, 18), 0, .5, (255, 255, 255), 1, cv2.LINE_AA); im.append(a)
    if not hasattr(s, 'eyesheets'): s.eyesheets = []
    r = np.vstack([np.hstack(im[i:i + 3]) for i in range(0, 9, 3)]); f = 1900 / r.shape[1]; s.eyesheets.append(cv2.resize(r, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)); print(f'      eye {e["name"]}: error {err:.2f}', flush=True)
