#!/usr/bin/env python3
"""Turns one picture and a short recipe into a living wallpaper pack for DeskLoom. The guide is in README.md.
build.py NAME                build NAME/recipe.py into NAME/pack, with check sheets in NAME/sheets
build.py NAME --look         only the grid, cut-out and depth sheets, before there is a recipe
build.py NAME --zoom x0,y0,x1,y1[,step]   one enlarged part with a grid (source pixels), sheets/zoom.png
build.py NAME --zip          build, then write packs/NAME.zip
NAME is a folder, or a name inside $LIVING (/home/claude/work/living)."""
import sys; sys.dont_write_bytecode = True
import os, json, struct, time, zipfile, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import *
import eyes as eyeart
ROOT = os.environ.get('LIVING', '/home/claude/work/living')
NODES = 12  # points per strand in the pack
f3 = lambda c: [round(float(v), 4) for v in c]

def label(im, t, x, y, s=.42, c=(255, 255, 255)): cv2.putText(im, t, (int(x), int(y)), 0, s, (0, 0, 0), 3, cv2.LINE_AA); cv2.putText(im, t, (int(x), int(y)), 0, s, c, 1, cv2.LINE_AA)
def grid(im, k, x0, y0, step):
    """Draws source pixel coordinates over an enlarged part."""
    h, w = im.shape[:2]; o = im.copy()
    for x in range(int(np.ceil(x0 / step)) * step, int(x0 + w / k) + 1, step): cv2.line(o, (int((x - x0) * k), 0), (int((x - x0) * k), h), (0, 255, 255), 1)
    for y in range(int(np.ceil(y0 / step)) * step, int(y0 + h / k) + 1, step): cv2.line(o, (0, int((y - y0) * k)), (w, int((y - y0) * k)), (0, 255, 255), 1)
    o = cv2.addWeighted(o, .38, im, .62, 0)
    for x in range(int(np.ceil(x0 / step)) * step, int(x0 + w / k) + 1, step): label(o, str(x), (x - x0) * k + 2, 12)
    for y in range(int(np.ceil(y0 / step)) * step, int(y0 + h / k) + 1, step): label(o, str(y), 2, (y - y0) * k - 3)
    return o

class Builder:
    def __init__(s, folder):
        s.dir = folder; s.src = cv2.imread(f'{folder}/src.png')[..., ::-1]; s.big = cv2.imread(f'{folder}/big.png')[..., ::-1].astype('f4')
        s.h, s.w = s.src.shape[:2]; s.H, s.W = s.big.shape[:2]; s.K = s.W / s.w; s.k = s.K / 2  # pixels of big and of the masks per source pixel
        s.mid = cv2.resize(s.big, (s.W // 2, s.H // 2), interpolation=cv2.INTER_AREA); s.ai = Models(f'{folder}/cache'); s.off = np.zeros(2, 'f4'); s.scale = 1. / s.h; s.ext = [0, 0, 0, 0]
        for d in ('pack', 'sheets'): os.makedirs(f'{folder}/{d}', exist_ok=True)
        s.pack = dict(format='deskloom-living', version=1, id=os.path.basename(folder), name=os.path.basename(folder).title(), group='anime', view=dict(focus=[.5, .5], zoom=1.05), bodies=[], strands=[], eyes=[], lights=[], fx=[], order=[], layers=[], grade={}, settings=[])
        s.todo, s.locks, s.parts, s.holds, s.eyes, s.fxs, s.own, s.off_keys = [], [], [], [], [], [], [], set(); s.maps = {}; s.bodies = {}; s.std = dict(wind=.5, effects=.5, depth=.5, glow=.5); s.plane = None
        s.keys = json.load(open(f'{folder}/cache/keys.json')) if os.path.exists(f'{folder}/cache/keys.json') else {}
    # ---- places. Recipes use source pixels; the pack uses picture heights, y down.
    def u(s, p): return (np.asarray(p, 'f4') + s.off) * s.scale
    def m(s, a): return Mask(a, s.k)
    def zeros(s): return np.zeros(s.mid.shape[:2], 'f4')
    def ptsm(s, p): return (np.asarray(p, 'f4') * s.k * 16).astype('i4')
    # ---- masks
    def poly(s, *p, soft=1.5):
        p = p[0] if len(p) == 1 else p; a = s.zeros(); cv2.fillPoly(a, [s.ptsm(p)], 1, cv2.LINE_AA, 4); return s.m(smear(a, soft * s.k))
    def smooth_poly(s, *p, soft=1.5): p = p[0] if len(p) == 1 else p; q = np.array(list(p) + [p[0], p[1]], 'f4'); c = curve(q, 0, 3); return s.poly(c, soft=soft)
    def box(s, x0, y0, x1, y1, soft=1.5): return s.poly((x0, y0), (x1, y0), (x1, y1), (x0, y1), soft=soft)
    def oval(s, cx, cy, rx, ry, turn=0, soft=1.5): a = s.zeros(); cv2.ellipse(a, tuple(int(v) for v in s.ptsm((cx, cy))), tuple(int(v) for v in s.ptsm((rx, ry))), turn, 0, 360, 1, -1, cv2.LINE_AA, 4); return s.m(smear(a, soft * s.k))
    def brush(s, *p, width=10, soft=1.5): a = s.zeros(); cv2.polylines(a, [s.ptsm(curve(p))], False, 1, max(1, int(width * s.k)), cv2.LINE_AA, 4); return s.m(smear(a, soft * s.k))
    def dark(s, t, soft=12): return s.m(1 - ss(t - soft, t + soft, s.mid @ LUM))
    def bright(s, t, soft=12): return s.m(ss(t - soft, t + soft, s.mid @ LUM))
    def near(s, rgb, far=40, soft=14):
        """Pixels whose colour is close to rgb."""
        return s.m(1 - ss(far - soft, far + soft, np.sqrt((((s.mid - np.array(rgb, 'f4')) * [.6, .9, .5]) ** 2).sum(2)) / .7))
    def where(s, f, soft=1.): """f(r, g, b, x, y) -> true or 0..1"""; y, x = np.mgrid[0:s.mid.shape[0], 0:s.mid.shape[1]].astype('f4') / s.k; return s.m(blur(np.asarray(f(s.mid[..., 0], s.mid[..., 1], s.mid[..., 2], x, y), 'f4'), soft * s.k))
    def figure(s, lo=.25, hi=.75):
        """The person, found by AI."""
        return s.m(ss(lo, hi, cv2.resize(s.ai.figure(s.big), (s.mid.shape[1], s.mid.shape[0]), interpolation=cv2.INTER_CUBIC)))
    def depth(s): """Depth 0 far .. 1 near, as an array."""; return cv2.resize(s.ai.depth(s.big), (s.mid.shape[1], s.mid.shape[0]), interpolation=cv2.INTER_CUBIC)
    def lines(s, dark=22, width=3.):
        """Thin dark lines, such as loose hairs. width: the thickest line that counts."""
        l = s.mid @ LUM; return s.m(ss(dark * .5, dark * 1.3, cv2.morphologyEx(l, cv2.MORPH_CLOSE, disc(width * s.k * .75)) - l))
    def specks(s, light=14, size=14.):
        """Small light spots, such as painted snow or dust."""
        l = s.mid @ LUM; return s.m(ss(light * .5, light * 1.2, l - cv2.morphologyEx(l, cv2.MORPH_OPEN, disc(size * s.k * .6))))
    def nearer(s, a, b): return s.m(ss(a, b, s.depth()))
    # ---- the picture
    def title(s, name): s.pack['name'] = name
    def group(s, g): s.pack['group'] = g
    def credit(s, t): s.pack['credit'] = t
    def view(s, focus=None, zoom=1.05): s.focus = focus; s.pack['view']['zoom'] = zoom
    def extend(s, left=0, right=0, top=0, bottom=0):
        """Makes the canvas larger than the picture (source pixels). The background is painted on; figures end where the picture ends."""
        s.ext = [left, top, right, bottom]; s.off = np.array([left, top], 'f4'); s.scale = 1. / (s.h + top + bottom)
    # ---- layers, from front to back
    def layer(s, name, mask, kind='edge', paint='lama', grow=2.2, z=0., relief=1., body=0, full=None, res=1., q=86, cell=11, shadow=0., rim=None, soft=1., sharp=False, hidden=0., **k):
        s.todo.append(dict(op='layer', name=name, mask=mask, kind=kind, paint=paint, grow=grow, z=z, relief=relief, body=body, full=full, res=res, q=q, cell=cell, shadow=shadow, rim=rim, soft=soft, sharp=sharp, hidden=hidden, more=k))
    def clean(s, mask, paint='lama', grow=2., sharp=False): """Paints something away for good."""; s.todo.append(dict(op='clean', mask=mask, paint=paint, grow=grow, sharp=sharp))
    def back(s, z=-1., relief=.35, res=.6, blur=0., q=82, cell=22, flow=None, body=None, **k): s.todo.append(dict(op='back', name='back', z=z, relief=relief, res=res, blur=blur, q=q, cell=cell, body=body, flow=flow, full=None, shadow=0., rim=None, more=k))
    def strip(s, name, box, speed, loops=2, blur=0., z=-1., q=74, tone=(1, 1, 1), image=None):
        """A picture strip that slides past for ever (a street behind a car window). box: where it is seen; image: a file, or the part of the picture in the box."""
        s.todo.append(dict(op='strip', name=name, box=box, speed=speed, loops=loops, blur=blur, z=z, q=q, tone=tone, image=image))
    # ---- movement
    def strand(s, layer, *p, width=22, tip=None, stiff=1., amp=1., wave=1., weight=1., parent=None):
        """One lock of hair or fold of cloth, drawn from where it is held to its free end."""
        p = p[0] if len(p) == 1 else p; s.locks.append(dict(layer=layer, pts=curve(p, NODES), width=width, tip=tip or width, stiff=stiff, amp=amp, wave=wave, weight=weight, parent=parent)); return len(s.locks) - 1
    def part(s, layer, mask, pivot, turn=2., seconds=5., shift=(0, 0), wind=0., phase=0.):
        """A stiff part that turns around its pivot: a finger, an ornament, a glass."""
        s.parts.append(dict(layer=layer, mask=mask, pivot=pivot, turn=turn, seconds=seconds, shift=shift, wind=wind, phase=phase))
    def hold(s, layer, mask): """These places stay still however hard the wind blows."""; s.holds.append((layer, mask))
    def head(s, pivot, mask, turn=1., shift=1., look=1., body=0): s.bodies.setdefault(body, {}).update(pivot=pivot, head=mask, turn=turn, shift=shift, look=look)
    def breath(s, center, mask, rise=1., seconds=4.2, body=0): s.bodies.setdefault(body, {}).update(chest=center, chestmask=mask, rise=rise, seconds=seconds)
    def eye(s, name, layer, **k): s.eyes.append(dict(name=name, layer=layer, **k))
    # ---- light and effects
    def light(s, at, color=(255, 170, 90), radius=120, power=.5, flicker='candle', halo=0., height=60, on=None, to=None, seconds=6., speed=1.):
        s.pack['lights'].append(dict(at=f3(s.u(at)), color=f3(np.array(color) / 255), r=round(radius * s.scale, 4), power=power, flicker=flicker, halo=halo, h=round(height * s.scale, 4), on=on, to=f3(s.u(to)) if to is not None else None, seconds=seconds, speed=speed))
    def fx(s, type, after=None, before=None, **k): s.fxs.append(dict(type=type, after=after, before=before, **k))
    def glow(s, mask): """Places that shine and flicker with the lights."""; s.maps['r'] = s.maps.get('r', s.zeros()) + mask.a
    def glint(s, mask): """Gold, metal or wet places that catch the light."""; s.maps['g'] = s.maps.get('g', s.zeros()) + mask.a
    def wind(s, dir=(1, -.05), steady=.42, gusts=.75, mean=.62): s.pack['wind'] = dict(dir=f3(dir), steady=steady, gusts=gusts, mean=mean)
    def blinks(s, every=(2.4, 6.2), slow=.14, double=.22, hold=.55, rest=0.): s.pack['blinks'] = dict(every=every, slow=slow, double=double, hold=hold, rest=rest)
    def haze(s, x0, y0, x1, y1, amount=.5): s.pack['haze'] = dict(area=f3([*s.u((x0, y0)), *s.u((x1, y1))]), amount=amount)
    def fxname(s, t): """What the effects slider is called, such as Snow."""; s.std_fx = t
    def grade(s, **k): s.pack['grade'].update(k)
    def standard(s, **k):
        """Starting values of the common settings (wind, effects, depth, glow), or None to leave one out."""
        s.std.update(k)
    def setting(s, k, label, d=.5, type='range', **m): s.own.append(dict(k=k, label=label, type=type, d=d, **m))

    # ================= building
    def cached(s, tag, k, f):
        """Remembers big pictures between builds."""
        p = [f'{s.dir}/cache/{tag}-{i}.png' for i in range(3)]
        if s.keys.get(tag) == k and os.path.exists(p[0]): return [None if not os.path.exists(x) else cv2.imread(x, -1) for x in p]
        o = [None if a is None else np.clip(a + .5, 0, 255).astype('u1') for a in f()]
        for x, a in zip(p, o + [None] * 3):
            if a is not None: cv2.imwrite(x, a, [cv2.IMWRITE_PNG_COMPRESSION, 1])
            elif os.path.exists(x): os.remove(x)
        s.keys[tag] = k; s.remember(); return (o + [None] * 3)[:3]
    def remember(s): json.dump(s.keys, open(f'{s.dir}/cache/keys.json', 'w'))
    def region(s, mask, pad):
        ys, xs = np.where(mask.a > .02)
        if not len(ys): raise SystemExit('A layer has an empty mask.')
        x0, x1, y0, y1 = xs.min() * 2 - pad, xs.max() * 2 + 2 + pad, ys.min() * 2 - pad, ys.max() * 2 + 2 + pad; return max(0, int(x0)), max(0, int(y0)), min(s.W, int(x1)), min(s.H, int(y1))
    def up(s, a, b): x0, y0, x1, y1 = b; return np.clip(cv2.warpAffine(a, np.array([[.5, 0, x0 * .5 - .25], [0, .5, y0 * .5 - .25]], 'f4'), (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE), 0, 1)
    def avif(s, name, a, q, k):
        """Saves a picture unless nothing changed."""
        name = name.lower(); p = f'{s.dir}/pack/{name}.avif'
        if s.keys.get('avif-' + name) != [k, q] or not os.path.exists(p): save_avif(p, a, q); s.keys['avif-' + name] = [k, q]
        s.used.add(name + '.avif')

    def build(s):
        t0 = time.time(); s.used = {'pack.json', 'thumb.jpg'}; say = lambda *a: print(f'{time.time() - t0:5.0f}s', *a, flush=True)
        exec(compile(open(f'{s.dir}/recipe.py').read(), f'{s.dir}/recipe.py', 'exec'), {n: getattr(s, n) for n in dir(s) if not n.startswith('_')} | dict(np=np, cv2=cv2, Mask=Mask, me=s)); say('recipe read')
        s.cw, s.ch = (s.w + s.ext[0] + s.ext[2]) * s.scale, 1.; s.pack['w'], s.pack['h'] = round((s.w + s.ext[0] + s.ext[2]) * s.K), round((s.h + s.ext[1] + s.ext[3]) * s.K)
        if getattr(s, 'focus', None): s.pack['view']['focus'] = f3(s.u(s.focus) / [s.cw, 1])
        s.dep = cv2.GaussianBlur(s.depth(), (0, 0), 5 * s.k); s.cur = s.big.copy(); chain = key(s.big[::9, ::9]); s.shown = []
        for i in range(max([0] + [b + 1 for b in s.bodies])): s.bodies.setdefault(i, {})
        if s.plane is None: h = s.bodies.get(0, {}).get('head'); s.plane = float((s.dep * h.a).sum() / h.a.sum()) if h is not None else .6
        for L in s.todo:
            if L['op'] in ('layer', 'clean'):
                b = s.region(L['mask'], int((L['grow'] + 14) * s.K)); chain = key(chain, L['mask'].a, L['paint'], L['grow'], L['op'], L.get('kind'), L.get('soft'), L['sharp'], 3)
                def make(L=L, b=b):
                    x0, y0, x1, y1 = b; C = s.cur[y0:y1, x0:x1]; m = s.up(L['mask'].a, b); hole = cv2.dilate((m > .1).astype('u1'), disc(L['grow'] * s.K)) > 0; B = s.behind(C, hole, b, L)
                    if L['op'] == 'clean': return [B[..., ::-1]]
                    rgb, a = cut(C, B, m, L['kind'], s.K, L['soft']); return [rgb[..., ::-1], a * 255, B[..., ::-1]]
                got = s.cached(L.get('name', 'clean') + str(s.todo.index(L)), chain, make); x0, y0, x1, y1 = b
                if L['op'] == 'clean': s.cur[y0:y1, x0:x1] = got[0][..., ::-1]; say('cleaned'); continue
                rgb, a, under = got[0][..., ::-1].astype('f4'), got[1].astype('f4') / 255, got[2][..., ::-1]
                s.finish(L, rgb, a, b, chain); s.cur[y0:y1, x0:x1] = under; say('layer', L['name'], f'{x1 - x0}x{y1 - y0}')
            elif L['op'] == 'strip': s.make_strip(L); say('strip', L['name'])
            else: s.make_back(L, chain); say('background')
        s.pack['layers'].reverse(); s.finish_all(say)

    def behind(s, C, hole, b, L):
        if isinstance(L['paint'], (tuple, list)): return np.where(hole[..., None], np.array(L['paint'], 'f4'), C)
        x0, y0, x1, y1 = b
        if L['paint'] == 'smooth': return fill(s.ai, C, hole, 'smooth')
        whole = np.zeros((s.H, s.W), bool); whole[y0:y1, x0:x1] = hole; return fill(s.ai, s.cur, whole, 'lama', L['sharp'])[y0:y1, x0:x1]

    def finish(s, L, rgb, a, b, k):
        """Adds eyes, then saves one layer: its picture and its mesh."""
        x0, y0, x1, y1 = b; mine = [e for e in s.eyes if e['layer'] == L['name']]
        if mine:
            rgb = rgb.copy()
            for e in mine: s.pack['eyes'].append(eyeart.make(s, e, rgb, b, L))
        r = L['res']; ys, xs = np.where(a > .01); cx0, cx1, cy0, cy1 = max(0, xs.min() - 6), min(a.shape[1], xs.max() + 7), max(0, ys.min() - 6), min(a.shape[0], ys.max() + 7); rgb, a = rgb[cy0:cy1, cx0:cx1], a[cy0:cy1, cx0:cx1]
        q = np.dstack([rgb, a * 255]); q = cv2.resize(q, (max(2, round(q.shape[1] * r)), max(2, round(q.shape[0] * r))), interpolation=cv2.INTER_AREA) if r != 1 else q
        s.avif(L['name'], q, L['q'], key(k, r, [{x: y for x, y in e.items()} for e in mine], s.eyekey if mine else 0)); box = [(x0 + cx0) / s.K, (y0 + cy0) / s.K, (x0 + cx1) / s.K, (y0 + cy1) / s.K]
        s.shown.append((L['name'], q[::3, ::3], box)); s.entry(L, box, a)

    def entry(s, L, box, a):
        u0, u1 = s.u(box[:2]), s.u(box[2:]); e = dict(name=L['name'], img=L['name'].lower() + '.avif', mesh=L['name'].lower() + '.bin', box=f3([*u0, *u1]), body=L['body'] if L['body'] is not None else -1, shadow=L['shadow'], **L['more'])
        if L['rim']: e['rim'] = L['rim']
        s.pack['layers'].append(e); s.mesh(L, box, a)

    def look(s, a, p):
        """Reads a mask at points given in source pixels."""
        x, y = np.clip(p[:, 0] * s.k, 0, a.shape[1] - 1.001), np.clip(p[:, 1] * s.k, 0, a.shape[0] - 1.001); i, j = x.astype(int), y.astype(int); f, g = x - i, y - j; return (a[j, i] * (1 - f) + a[j, i + 1] * f) * (1 - g) + (a[j + 1, i] * (1 - f) + a[j + 1, i + 1] * f) * g
    def skin(s, L, p):
        """Everything the engine needs to move the points p (source pixels): depth, head, breath and up to three strands."""
        n = len(p); o = np.zeros((n, 15), 'f4'); o[:, :2] = s.u(p); o[:, 2] = L['z'] + (s.look(s.dep, p) - s.plane) * L['relief']
        B = s.bodies.get(L['body'], {}) if L['body'] is not None else {}
        if 'head' in B: o[:, 3] = s.look(smear(B['head'].a, 6 * s.k), p)
        if 'chest' in B:
            c = np.array(B['chest'], 'f4'); w = s.look(smear(B['chestmask'].a, 10 * s.k), p); d = (p - c) * s.scale; o[:, 4] = d[:, 0] * w * .8; o[:, 5] = (d[:, 1] * .35 - .11) * w
        mine = [(i, x) for i, x in enumerate(s.locks) if x['layer'] == L['name']]; W, S = [], []
        for i, x in mine:
            c = curve(x['pts'], 48); t = np.linspace(0, 1, 48); d2 = ((p[:, None] - c[None]) ** 2).sum(2); j = d2.min(1); wd = x['width'] + (x['tip'] - x['width']) * t[d2.argmin(1)]; e = np.exp(-(d2 - j[:, None]) / (2 * (.3 * wd[:, None]) ** 2 + 1)); at = (e * t).sum(1) / e.sum(1); S.append(at); dd = np.sqrt(j) / wd
            W.append((1 / (dd + .35) ** 3.2 if L.get('full') else ss(1.6, .35, dd)) * x['weight'])
        if mine:
            W, S = np.array(W).T, np.array(S).T
            if L.get('full'): pass
            else: W = W / np.maximum(1, W.sum(1, keepdims=True))
            od = np.argsort(-W, 1); m = min(3, W.shape[1]); nxt = np.take_along_axis(W, od[:, 3:4], 1) if W.shape[1] > 3 else 0
            w = np.take_along_axis(W, od[:, :m], 1); total = w.sum(1, keepdims=True); w = np.maximum(0, w - nxt); w = w / np.maximum(w.sum(1, keepdims=True), 1e-6) * (1 if L.get('full') else np.minimum(1, total))
            for h in [m_ for l, m_ in s.holds if l == L['name']]: w = w * (1 - s.look(h.a, p))[:, None]
            for q in range(m): o[:, 6 + q * 3] = np.array([i for i, _ in mine])[od[:, q]]; o[:, 7 + q * 3] = np.take_along_axis(S, od[:, q:q + 1], 1)[:, 0]; o[:, 8 + q * 3] = w[:, q]
        # Stiff parts use the last strand place.
        for i, x in enumerate(s.parts):
            if x['layer'] != L['name']: continue
            w = s.look(x['mask'].a, p); t = w > .003; o[t, 12] = len(s.locks) + i; o[t, 13] = 1; o[t, 14] = w[t]; o[t, 8] *= 1 - w[t]; o[t, 11] *= 1 - w[t]
        return o
    def mesh(s, L, box, a):
        """A grid of triangles over the parts of the layer that hold anything."""
        x0, y0, x1, y1 = box; nx, ny = max(1, round((x1 - x0) / L['cell'])), max(1, round((y1 - y0) / L['cell'])); gx, gy = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1)); v = s.skin(L, np.stack([gx.ravel(), gy.ravel()], 1).astype('f4'))
        if a is None: cell = np.ones((ny, nx), bool)
        else: cell = cv2.resize(cv2.dilate((a > .008).astype('f4'), np.ones((3, 3))), (nx * 4, ny * 4), interpolation=cv2.INTER_AREA).reshape(ny, 4, nx, 4).max((1, 3)) > 0
        s.write_mesh(L['name'], v, cell, nx, ny)
    def write_mesh(s, name, v, cell, nx, ny):
        j, i = np.where(cell); a = j * (nx + 1) + i; t = np.stack([a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1], 1).ravel(); used, idx = np.unique(t, return_inverse=True); v = v[used]
        assert len(v) < 65536, 'too many points: use a larger cell'
        with open(f'{s.dir}/pack/{name.lower()}.bin', 'wb') as f: f.write(b'DLM1' + struct.pack('<II', len(v), len(idx)) + v.astype('<f4').tobytes() + idx.ravel().astype('<u2').tobytes())
        s.used.add(name.lower() + '.bin'); s.stats = getattr(s, 'stats', {}); s.stats[name] = (len(v), v)

    def make_back(s, L, chain):
        l, t, r, b = s.ext; W, H = round(s.pack['w'] * L['res']), round(s.pack['h'] * L['res']); q = cv2.resize(s.cur, (round(s.W * L['res']), round(s.H * L['res'])), interpolation=cv2.INTER_AREA)
        if any(s.ext):
            k = s.K * L['res']; full = np.zeros((H, W, 3), 'f4'); w = np.zeros((H, W), 'f4'); x, y = round(l * k), round(t * k); full[y:y + q.shape[0], x:x + q.shape[1]] = q[:H - y, :W - x]; w[y:y + q.shape[0], x:x + q.shape[1]] = 1; wide = pull(full, cv2.erode(w, disc(3))); e = smear(cv2.erode(w, disc(40 * k)), 14 * k)[..., None]; q = full * e + wide * (1 - e)
        if L['blur']: q = smear(q, L['blur'] * s.K * L['res'])
        s.avif('back', q, L['q'], key(chain, L['res'], L['blur'], s.ext)); box = [-l, -t, s.w + r, s.h + b]; s.shown.append(('back', np.dstack([q, q[..., 0] * 0 + 255])[::3, ::3], box))
        # The mesh reaches past the picture, so its edge can never come into view.
        m = 26; L['more'].setdefault('flow', None)
        if L['flow']: s.avif('flow', *s.flow(L['flow']), key(L['flow'][0].a, L['flow'][1:])); L['more']['flow'] = 'flow.avif'
        else: L['more'].pop('flow')
        s.entry(L, box, None); s.mesh(L, [box[0] - m, box[1] - m, box[2] + m, box[3] + m], None)
    def flow(s, f):
        """(mask, (dx, dy)) or (mask, points): the direction clouds, water or smoke drift in."""
        m, d = f[0], np.asarray(f[1], 'f4'); a = cv2.resize(m.a, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA); d = d / max(1e-6, np.hypot(*d)); return np.dstack([(a * d[0] * .5 + .5) * 255, (a * d[1] * .5 + .5) * 255, a * 255]), 88
    def make_strip(s, L):
        x0, y0, x1, y1 = L['box']; q = cv2.imread(L['image'])[..., ::-1].astype('f4') if L['image'] else s.cur[int(y0 * s.K):int(y1 * s.K), int(x0 * s.K):int(x1 * s.K)]; q = q * np.array(L['tone'], 'f4')
        n = q.shape[1] // 5; f = ss(0, 1, np.linspace(0, 1, n))[None, :, None]; q = np.hstack([q[:, -n:] * (1 - f) + q[:, :n] * f, q[:, n:-n]])  # ends melt into each other
        if L['blur']: r = int(L['blur'] * s.K) | 1; q = cv2.blur(np.hstack([q, q, q]), (r, 1))[:, q.shape[1]:2 * q.shape[1]]
        s.avif(L['name'], q, L['q'], key(q[::5, ::5])); u0, u1 = s.u((x0, y0)), s.u((x1, y1)); s.shown.append((L['name'], np.dstack([q, q[..., 0] * 0 + 255])[::3, ::3], [x0, y0, x1, y1]))
        s.pack['layers'].append(dict(name=L['name'], img=L['name'].lower() + '.avif', mesh=L['name'].lower() + '.bin', box=f3([*u0, *u1]), body=-1, shadow=0, strip=[round(L['speed'] * s.scale, 5), round(q.shape[1] / q.shape[0] * (u1[1] - u0[1]), 5)]))
        s.mesh(dict(name=L['name'], z=L['z'], relief=0, body=None, cell=40), [x0, y0, x1, y1], None)

    def finish_all(s, say):
        P = s.pack; depthless = lambda d: {k: v for k, v in d.items() if v is not None}
        for i in sorted(s.bodies):
            B = s.bodies[i]; P['bodies'].append(dict(pivot=f3(s.u(B.get('pivot', (0, 0)))), turn=B.get('turn', 0) if 'head' in B else 0, shift=B.get('shift', 0) if 'head' in B else 0, look=B.get('look', 0), rise=B.get('rise', 0) if 'chest' in B else 0, seconds=B.get('seconds', 4.2)))
        for x in s.locks: P['strands'].append(depthless(dict(pts=[f3(q) for q in s.u(x['pts'])], stiff=x['stiff'], amp=x['amp'], wave=x['wave'], parent=x['parent'])))
        for x in s.parts: P['strands'].append(dict(pivot=f3(s.u(x['pivot'])), turn=x['turn'], seconds=x['seconds'], shift=f3(np.array(x['shift']) * s.scale), wind=x['wind'], phase=x['phase']))
        names = [l['name'] for l in P['layers']]; order = [dict(layer=n) for n in names]
        for i, f in enumerate(s.fxs):
            e = {k: v for k, v in f.items() if k not in ('after', 'before')}
            for k in ('at', 'to', 'path', 'area', 'points'):  # places
                if k in e: v = np.asarray(e[k], 'f4'); e[k] = f3(s.u(v.reshape(-1, 2)).ravel()) if v.ndim == 1 else [f3(q) for q in s.u(v)]
            for k in ('size', 'width', 'radius'):
                if k in e: e[k] = f3(np.array(e[k], 'f4').ravel() * s.scale) if np.ndim(e[k]) else round(e[k] * s.scale, 5)
            for k in ('color', 'color2'):
                if k in e: e[k] = f3(np.array(e[k]) / 255)
            P['fx'].append(e); it = dict(fx=i)
            if f['before']: order.insert(order.index(dict(layer=f['before'])), it)
            elif f['after']:
                j = order.index(dict(layer=f['after'])) + 1
                while j < len(order) and 'fx' in order[j]: j += 1
                order.insert(j, it)
            else: order.append(it)
        P['order'] = order
        std = dict(wind=dict(label='Wind'), effects=dict(label=getattr(s, 'std_fx', 'Effects')), depth=dict(label='Depth'), glow=dict(label='Glow'))
        P['settings'] = [dict(k=k, type='range', d=s.std[k], **v) for k, v in std.items() if s.std.get(k) is not None] + s.own + ([dict(k='blink', label='Blinking', type='switch', d=True), dict(k='gaze', label='Eyes follow the mouse', type='switch', d=True)] if P['eyes'] else [])
        s.make_maps(); s.used |= {e['img'] for e in P['eyes']} | {e['mesh'] for e in P['eyes']}
        P['made'] = str(int(time.time() * 1000))  # so DeskLoom knows which copy is newer
        json.dump(P, open(f'{s.dir}/pack/pack.json', 'w'), separators=(',', ':'), default=lambda v: v.item() if hasattr(v, 'item') else list(v))
        for f in os.listdir(f'{s.dir}/pack'):
            if f not in s.used: os.remove(f'{s.dir}/pack/{f}')
        if not os.path.exists(f'{s.dir}/pack/thumb.jpg'): Image.fromarray(cv2.resize(s.src, (640, 360), interpolation=cv2.INTER_AREA)).save(f'{s.dir}/pack/thumb.jpg', quality=86)
        s.remember(); s.sheets(); size = sum(os.path.getsize(f'{s.dir}/pack/{f}') for f in os.listdir(f'{s.dir}/pack')); say(f'done: {len(names)} layers, {len(s.locks)} strands, {len(P["eyes"])} eyes, {len(P["fx"])} effects, {size / 1e6:.1f} MB')

    def make_maps(s):
        """maps: glow and glint. relief: which way each surface faces, so moving lights can shape the figure."""
        P = s.pack
        if s.maps:
            z = s.zeros(); r, g = [np.clip(s.maps.get(c, z), 0, 1) for c in 'rg']; s.avif('maps', np.dstack([r, g, np.clip(smear(r, 9 * s.k) * 2, 0, 1)]) * 255, 84, key(r, g)); P['maps'] = 'maps.avif'
        if P['lights']:
            d = blur(cv2.resize(s.ai.depth(s.big), (s.W // 4, s.H // 4), interpolation=cv2.INTER_AREA), 1.1 * s.K / 4); f = cv2.resize(s.figure().a, (s.W // 4, s.H // 4), interpolation=cv2.INTER_AREA); round_ = sum(np.sqrt(np.clip(smear(f, q * s.K / 4), 0, 1)) * v for q, v in ((4, .012), (12, .03), (30, .05))) * f; e = d * .42 + round_; k = s.h * s.W / 4 / s.w  # height map in picture heights
            nx, ny = -cv2.Sobel(e, -1, 1, 0) / 8 * k, -cv2.Sobel(e, -1, 0, 1) / 8 * k; l = np.sqrt(nx * nx + ny * ny + 1); s.avif('relief', np.dstack([(nx / l * .5 + .5) * 255, (ny / l * .5 + .5) * 255, f * 255]), 86, key(d[::3, ::3], 2)); P['relief'] = 'relief.avif'
        P['area'] = f3([*s.u((0, 0)), *s.u((s.w, s.h))])

    # ================= check sheets
    def save(s, name, im, q=90): cv2.imwrite(f'{s.dir}/sheets/{name}.jpg', np.clip(im, 0, 255).astype('u1')[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, q])
    def looks(s):
        k = 1800 / s.w; b = cv2.resize(s.big, None, fx=k * s.w / s.W, fy=k * s.w / s.W, interpolation=cv2.INTER_AREA); s.save('grid', grid(b.astype('u1'), k, 0, 0, 50))
        f = cv2.resize(s.figure().a, (b.shape[1], b.shape[0])); d = cv2.resize(s.ai.depth(s.big), (b.shape[1], b.shape[0])); s.save('ai', np.vstack([grid((b * (.25 + .75 * f[..., None])).astype('u1'), k, 0, 0, 100), grid((np.dstack([d] * 3) * 255).astype('u1'), k, 0, 0, 100)])); print('sheets/grid.jpg and sheets/ai.jpg (cut-out above, depth below)')
    def zoom(s, x0, y0, x1, y1, step=0):
        c = s.big[max(0, int(y0 * s.K)):int(y1 * s.K), max(0, int(x0 * s.K)):int(x1 * s.K)]; k = min(1700 / c.shape[1], 1300 / c.shape[0]); c = cv2.resize(c, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC if k > 1 else cv2.INTER_AREA); step = int(step) or next(v for v in (2, 5, 10, 20, 50, 100) if v * k * s.K > 55)
        cv2.imwrite(f'{s.dir}/sheets/zoom.png', grid(np.clip(c, 0, 255).astype('u1'), k * s.K, x0, y0, step)[..., ::-1])
    def sheets(s):
        k = 1500 / s.w; b = cv2.resize(s.big, None, fx=k * s.w / s.W, fy=k * s.w / s.W, interpolation=cv2.INTER_AREA).astype('u1'); o = (b * .55).astype('u1')
        for i, x in enumerate(s.locks):
            c = curve(x['pts'], 40); col = [int(v) for v in np.random.default_rng(i).integers(90, 255, 3)]
            for j in range(39): cv2.line(o, tuple((c[j] * k).astype(int)), tuple((c[j + 1] * k).astype(int)), col, 1 + int(4 * j / 39), cv2.LINE_AA)
            r = curve(x['pts'], 40); n = np.array([-(r[-1] - r[-4])[1], (r[-1] - r[-4])[0]]); n = n / max(1e-3, np.hypot(*n)) * x['tip']; cv2.line(o, tuple(((r[-1] - n) * k).astype(int)), tuple(((r[-1] + n) * k).astype(int)), col, 1, cv2.LINE_AA); cv2.circle(o, tuple((c[0] * k).astype(int)), 4, (255, 255, 255), -1); label(o, str(i), *(c[-1] * k + 3), .5, col)
        for x in s.parts: cv2.circle(o, tuple((np.array(x['pivot']) * k).astype(int)), 6, (0, 255, 0), 2)
        for B in s.bodies.values():
            for n, col in (('pivot', (0, 255, 0)), ('chest', (0, 160, 255))):
                if n in B: cv2.circle(o, tuple((np.array(B[n]) * k).astype(int)), 9, col, 2)
        # How far each place can move: red strands, green head, blue breath.
        h = np.zeros((o.shape[0], o.shape[1], 3), 'f4')
        for n, (_, v) in s.stats.items():
            if n in ('back',) or n.startswith('eye'): continue
            p = v[:, :2] / s.scale - s.off; val = np.stack([sum(v[:, 7 + q * 3] ** 1.5 * v[:, 8 + q * 3] for q in range(3)), v[:, 3], np.abs(v[:, 5]) * 9], 1)
            for (x, y), c in zip(p * k, val): cv2.circle(h, (int(x), int(y)), 6, tuple(float(q) for q in np.maximum(c, h[min(h.shape[0] - 1, max(0, int(y))), min(h.shape[1] - 1, max(0, int(x)))])), -1)
        s.save('motion', np.vstack([o, np.clip(b * .3 + h * 190, 0, 255)]))
        t = []
        for n, q, box in s.shown[::-1]: g = np.where((np.indices(q.shape[:2]).sum(0) // 12 % 2)[..., None], 118., 138.); im = q[..., :3] * (q[..., 3:] / 255) + g * (1 - q[..., 3:] / 255); f = min(740 / im.shape[1], 460 / im.shape[0]); im = cv2.resize(im.astype('f4'), None, fx=f, fy=f, interpolation=cv2.INTER_AREA); c = np.full((480, 750, 3), 40, 'f4'); c[18:18 + im.shape[0], :im.shape[1]] = im; c = c.astype('u1'); label(c, f'{n}  {q.shape[1] * 3}x{q.shape[0] * 3}', 4, 13); t.append(c)
        if len(t) % 2: t.append(t[0] * 0)
        s.save('layers', np.vstack([np.hstack(t[i:i + 2]) for i in range(0, len(t), 2)]))
        if s.eyes: s.save('eyes', np.vstack(s.eyesheets), 93)

def zip_pack(folder, out):
    """Stored, because AVIF is already small. Several folders make one file with several wallpapers."""
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in folder if isinstance(folder, list) else [folder]:
            n = os.path.basename(f.rstrip('/'))
            for x in sorted(os.listdir(f'{f}/pack')): z.write(f'{f}/pack/{x}', f'{n}/{x}', zipfile.ZIP_DEFLATED if x[-3:] in ('bin', 'son') else zipfile.ZIP_STORED)
    print(out, f'{os.path.getsize(out) / 1e6:.1f} MB')
def main():
    a = sys.argv[1:]
    if not a: print(__doc__); return
    n = a[0] if os.path.isdir(a[0]) and '/' in a[0] else f'{ROOT}/{a[0]}'; n = os.path.abspath(n); b = Builder(n)
    if '--look' in a: b.looks()
    elif '--zoom' in a: b.zoom(*[float(v) for v in a[a.index('--zoom') + 1].split(',')])
    else:
        b.build()
        if '--zip' in a: zip_pack(n, f'{ROOT}/packs/{os.path.basename(n)}.zip')
if __name__ == '__main__': main()
