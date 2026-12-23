"""Turns bake.c's raw floats into the four picture maps in public/scenes/peaks."""
import sys, numpy as np, cv2
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb'); W, H = np.fromfile(b, 'i4', 2); d = np.fromfile(b, 'f4').reshape(H, W, 11)
z, cov = d[..., 6], d[..., 7]; land = cov > .02
# Bleed land outward so texture filtering never picks up empty pixels at the edges.
_, lab = cv2.distanceTransformWithLabels((~land).astype('u1'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.nonzero(land); idx = np.zeros(lab.max() + 1, 'i8'); idx[lab[ys, xs]] = ys * W + xs; near = idx[lab]
f = d.reshape(-1, 11)[near.ravel()].reshape(H, W, 11); z = f[..., 6]
far = cv2.distanceTransform((~land).astype('u1'), cv2.DIST_L2, 5) > 24
def soft(a): # flat colour far from land compresses to nothing
    return np.where(far[..., None], cv2.resize(cv2.resize(a, (64, 36), interpolation=cv2.INTER_AREA), (W, H), interpolation=cv2.INTER_CUBIC), a)
def save(name, a, q, flat=True): Image.fromarray((np.clip(soft(a.astype('f4')) if flat else a, 0, 1) * 255 + .5).astype('u1')).save(f'{out}/{name}.avif', quality=q, subsampling='4:4:4', speed=5)
save('color', np.sqrt(f[..., :3]), 84); save('normal', f[..., 3:6] * .5 + .5, 84)
save('light', np.dstack([f[..., 9] / 1.05, np.clip(f[..., 10], 0, 1.05) / 1.05, f[..., 8]]), 86)
# Snow blown off high ridges, dragged downwind (left to right).
hy = H * .7; F = W / 2 / np.tan(np.radians(31)); alt = 5.5 + (hy - np.arange(H)[:, None] - .5) / F * np.where(land, d[..., 6], 0)
zz = np.where(land, d[..., 6], 1e6); up = np.roll(zz, 3, 0); ridge = np.where((up - zz > 900) & (alt > 1150), np.clip((alt - 1150) / 900, 0, 1), 0).astype('f4')
gust = np.interp(np.arange(W), np.arange(0, W + 64, 64), np.random.default_rng(4).random(W // 64 + 1) ** 1.5).astype('f4'); ridge *= .25 + .75 * gust[None]
P = np.zeros((H, W), 'f4'); D = np.full((H, W), 1e7, 'f4'); k = W / 4096
for x in range(1, W):
    p = P[:, x - 1] * (1 - .0062 / k); s = .16; p = p * (1 - s) + np.roll(p, -1) * s; dd = np.minimum(D[:, x - 1], np.roll(D[:, x - 1], -1)); p = np.where(zz[:, x] > dd + 300, p, p * .5); r = ridge[:, x]
    P[:, x] = np.maximum(p, r); D[:, x] = np.where(r > p, zz[:, x], dd)
P = cv2.GaussianBlur(P, (0, 0), 3 * k)
save('depth', np.dstack([np.log(np.clip(z, 60, 14000) / 60) / np.log(14000 / 60), cov, P]), 86, False)
