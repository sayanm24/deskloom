"""python3 tools/shot.py scene WxH out.jpg '{"t":6,"opts":{}}' ['{...}' ...]  (needs `npm run dev`). Several frames are stacked."""
import sys, json, base64, urllib.parse
from io import BytesIO
from PIL import Image
from playwright.sync_api import sync_playwright
s, wh, out, *fr = sys.argv[1:]; w, h = map(int, wh.split('x'))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    g = b.new_page(viewport={'width': w, 'height': h}); g.set_default_timeout(280000); g.on('console', lambda m: m.type in ('error', 'warning') and print('page:', m.text[:300]))
    g.goto(f'http://localhost:1420/tools/shot.html?s={s}&w={w}&h={h}'); g.wait_for_function('window.ready')
    if (e := g.evaluate('window.fail')): print(e[:1500]); sys.exit(1)
    im = []
    for f in fr or ['{}']:
        u, err, ms, lab = g.evaluate('(o)=>window.shoot(o)', json.loads(f)); print(f[:80], 'glerr', err, ms, 'ms', lab); im.append(Image.open(BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'))
    n = 1 if len(im) < 4 else 2; rows = -(-len(im) // n); o = Image.new('RGB', (w * n, h * rows))
    for i, x in enumerate(im): o.paste(x, (i % n * w, i // n * h))
    o.save(out, quality=92)
