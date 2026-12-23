"""Paints the anime scenes into public/scenes. Run: python3 tools/scenes.py [name ...]"""
import asyncio, base64, pathlib, sys
from playwright.async_api import async_playwright
here = pathlib.Path(__file__).parent; out = here.parent / "public" / "scenes"; out.mkdir(parents=True, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); pg.on("pageerror", lambda e: print(e)); await pg.goto((here / "scenes.html").as_uri())
        for n in sys.argv[1:] or await pg.evaluate("names"):
            pic, dep = await pg.evaluate("n=>paint(n)", n)
            for f, d in ((n, pic), (n + "-depth", dep)): (out / f"{f}.jpg").write_bytes(base64.b64decode(d.split(",")[1]))
            print(n, (out / f"{n}.jpg").stat().st_size // 1024, "KB")
        await b.close()
asyncio.run(main())
