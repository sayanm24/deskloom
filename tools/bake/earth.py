"""Packs the NASA (Blue Marble, GEBCO elevation) and Solar System Scope maps into public/scenes/earth. Usage: earth.py <downloads folder> <out folder>
day:   NASA Blue Marble, December, with relief and sea floor
mix:   r city lights, g cloud, b water     relief: r east slope, g north slope
moon, stars: Solar System Scope (CC BY 4.0)"""
import sys, numpy as np, cv2
from PIL import Image
Image.MAX_IMAGE_PIXELS = None; a, o = sys.argv[1:3]
S = (8192, 4096)
def load(f, s=S): return np.asarray(Image.open(f'{a}/{f}').convert('RGB').resize(s, Image.LANCZOS))
def save(n, x, q, sub='4:2:0'): Image.fromarray(x.astype('u1')).save(f'{o}/{n}.avif', quality=q, subsampling=sub, speed=6)
day = load('nasa.jpg'); save('day', day, 66)
d = day.astype('f4'); water = np.clip((d[..., 2] - d[..., 0] - 6) / 16, 0, 1); water[int(S[1] * .86):] = 0
hi = np.clip(cv2.resize(cv2.cvtColor(load('elev.img'), cv2.COLOR_RGB2GRAY), S), 0, 255); water *= (hi < 40); water = cv2.GaussianBlur(water, (0, 0), .7)
night = load('8k_earth_nightmap.jpg').astype('f4'); lum = np.clip(night[..., 0] * .6 + night[..., 1] * .5 - night[..., 2] * .35 - 14, 0, 255) * 1.45
cloud = load('8k_earth_clouds.jpg')[..., 1]
save('mix', np.dstack([np.clip(lum, 0, 255), cloud, water * 255]), 68, '4:4:4')
h = np.asarray(Image.open(f'{a}/elev.img').convert('L').resize((10800, 5400), Image.BOX)).astype('f4'); h = cv2.GaussianBlur(h, (0, 0), 1.6); h = cv2.resize(h, (4096, 2048), interpolation=cv2.INTER_AREA)
gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, 1, 0) - np.roll(h, -1, 0); save('relief', np.dstack([np.clip(gx * 9 + 128, 0, 255), np.clip(gy * 9 + 128, 0, 255), h]), 72, '4:4:4')
save('moon', load('8k_moon.jpg', (1024, 512)), 74); save('stars', load('8k_stars_milky_way.jpg', (4096, 2048)), 84)
