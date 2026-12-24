# Living pictures: guide for artists

You take one still picture apart into layers, say how each part hangs, moves and shines, and get a pack (`.zip`) that DeskLoom plays as a live wallpaper. You write one small file, `recipe.py`. Fan pictures and their packs stay outside the repo.

## Quick start
```
cd /home/claude/deskloom-repo
python3 tools/living/build.py NAME --look                  # sheets/grid.jpg (coordinates) and sheets/ai.jpg (cut-out, depth)
python3 tools/living/build.py NAME --zoom 565,250,670,345  # sheets/zoom.png: one part, large, with a grid. Add ,5 for the grid step
# write /home/claude/work/living/NAME/recipe.py
python3 tools/living/build.py NAME                         # builds NAME/pack and the check sheets in NAME/sheets
python3 tools/living/build.py NAME --zip                   # also writes packs/NAME.zip
P=pack:/home/claude/work/living/NAME/pack
python3 tools/shot.py $P 960x540 a.jpg '{"t":6,"steps":2,"opts":{"eyes":0}}' '{"t":9,"steps":2,"opts":{"eyes":1}}'
python3 tools/film.py $P 640x360 5 6 '{}' a.mp4            # film from second 5, 6 seconds long
```
`NAME` is a folder with `src.png` (small, your coordinates) and `big.png` (3840 wide, what is used). The first build is slow (AI, and a queue shared by everyone). After that only what changed is done again: movement, eyes, light and effects take seconds, a changed layer also redoes the layers behind it.

Options for `shot.py` and `film.py` go in `opts`: `eyes` 0 open .. 1 closed (leave out for natural blinking), `wind`, `effects`, `depth`, `glow` 0..1, and `view` `[x0,y0,x1,y1]` to enlarge one part. **`view` is in picture heights**: source pixels divided by the height of `src.png` (keep it 16:9). Always add `"steps":2`; without it you get the lock screen still, which never shows a blink.

## How a recipe works
All numbers are source pixels, x to the right, y down. **Layers are taken off from front to back**: each `layer()` cuts something out, and the hole is painted over, so the next layer is whole. So peel in this order: things in front of the face, front hair, props and hands, the figure, then `back()`. They are drawn in the opposite order by themselves.

A layer put back over what is behind it gives the original picture exactly, so nothing changes until it moves.

### Masks
| Word | Finds |
|---|---|
| `poly((x,y),...)`, `smooth_poly(...)`, `box(x0,y0,x1,y1)`, `oval(cx,cy,rx,ry,turn=0)` | shapes; `soft=` edge in pixels |
| `brush((x,y),..., width=10)` | a stroke along a curve, best for single hairs |
| `dark(60)`, `bright(200)`, `near((r,g,b), 40)` | by brightness or colour |
| `where(lambda r,g,b,x,y: (r>70) & (r-g>9))` | any rule on colour and place |
| `lines(16, 3)` | thin dark lines (loose hairs) up to 3 px wide |
| `specks(8, 42)` | light spots up to 42 px (painted snow, dust) |
| `figure()` | the person, found by AI. `figure(.35,.75)` tighter, `figure(.1,.2)` wider |
| `nearer(.5,.6)`, `depth()` | by AI depth (1 is near) |

Join with `|`, overlap with `&`, cut away with `-`, turn around with `~`. Then `.grow(px)`, `.shrink(px)`, `.soft(px)`, `.close(px)` (closes gaps), `.filled(area)` (fills holes), `.big(area)` (drops crumbs), `.touching(mask)`.

The best hair mask is a colour rule inside a rough polygon: `(dark(58) & poly(...)).close(1.4).filled(90).big(14)`.

### Layers
`layer('hair', mask, kind='dark', full=True, z=.02)`
- `kind`: `'dark'` for dark hair on something lighter (keeps single strands clean), `'light'` for light things on something darker, `'edge'` for everything else.
- `full=True` for hair: every point follows its nearest strands. Leave it out for the figure and cloth, where only places close to a strand move.
- `z`: how near, -1 (far background) .. 0 (the face) .. 1. Keep parts of one body within 0..0.06, or they slide apart. `relief=1`: how much of the AI depth is used inside the layer.
- `paint`: `'lama'` (AI), `'smooth'` (soft colours, instant; best behind blurred backgrounds and on plain skin) or a colour `(r,g,b)`. `grow`: how far the hole reaches past the mask.
- `cell`: mesh size in pixels (7 to 9 for hair, 11 or more for the rest). `body=1` for a second person. `res=.5` saves memory for blurred things.
- `shadow=.3`: a soft shadow on the figure behind. `rim=dict(dir=(1,-1), color=(1,.8,.6), amount=.4)`: light on the edges that face `dir`.

`clean(mask, paint=...)` removes something for good, such as painted snow that would hang still in the air. Before `back()`, always clean what is left of the figure: `clean(figure(.08,.2).grow(7), paint='smooth')`.

`back(z=-1, res=.6)` is the background. `blur=2` softens it. `flow=(mask,(1,.1)), speed=.05` lets clouds, water or haze drift. Strands on `'back'` make branches and grass sway.

`strip('street', (x0,y0,x1,y1), speed=90, blur=12)`: a strip of the picture (or `image='file.png'`) that slides past for ever, for a view out of a car. A positive `speed` (source pixels a second) moves it to the left, a negative one to the right. Call it after the layers that frame it and before `back()`; it lies on top of the background.

`extend(left=300, right=300)` widens the canvas; the background is painted on. Figures end where the picture ends, so never extend a side that cuts through someone.

### Hair and cloth: strands
`strand('hair', (560,170), (545,260), (535,360), (530,640), width=26)`: from where it is **held** to its **free end**, along the middle of the lock.
- `width`: half the lock's width, `tip=` if the end is different. `amp=1`: how far it swings, `wave=1`: ripples that run along it, `stiff=1`: quicker and smaller, `parent=(strand, .5)`: hangs on another strand (`strand()` returns its number).
- 6 to 16 strands for a head of hair. One for each lock you can see. Neighbours should start close together, or the hair between them shears.
- Short stiff hair: `stiff=2, amp=.6`. Long loose hair: `amp=1.2`. Coats and scarves: `amp=.5, wave=.6`, with widths that touch.
- `hold('figure', mask)` keeps places still. `part('figure', mask, pivot, turn=3, seconds=5, wind=0)` turns a stiff part: a finger, an earring, glasses. Give its mask `soft=8` or more where it joins.

`head(pivot, mask)`: pivot in the neck, mask over the whole head with `soft=26`, so the neck bends instead of breaking. The hair layers need no mask of their own. `breath(center, mask, rise=1, seconds=4.6)`: a big soft mask over chest and shoulders.
`wind(dir=(1,-.05), steady=.42, gusts=.75)`. `blinks(every=(2.4,6.2), slow=.14, double=.22, hold=.55, rest=0)`; `rest=.1` for sleepy eyes.

### Eyes
Zoom in until one grid step is 5 pixels, and place every curve by eye. This is where most of the care goes.
```
eye('left', 'figure',
    upper=[...],  # 8 to 10 points along the LOWER edge of the upper lash line, about 1 px inside the black
    lower=[...],  # along the edge of the white just above the lower lash line. Same two end points as upper
    shut=[...],   # where the lids meet when closed: a soft curve, about 1/8 above the lowest point
    iris=(cx, cy, rx, ry),            # outer edge of the dark rim
    skin=[(x,y),...],                 # 3 to 6 clean skin spots around the eye, no lines, no blush lines
    lash=(1.5, 14),                   # how far the lashes reach below and above `upper`
    outer='left')                     # the side of the outer corner; the closed lashes are longer there
```
- Read `sheets/eyes.jpg`: "put together again" must look like the original (error under 2), "lid skin" must be clean skin without dark smears, "lashes" must hold only lashes. If hair or a crease is in there: `lash_cut=[[(x,y),...]]` cuts an area away, `lash_span=(-.07,1.15)` limits it sideways, `lash_tone=.4` takes only darker pixels.
- Hair that crosses the eye must be its own layer, peeled before the figure.
- Fine tuning: `glint_tone=170` (how bright a highlight is), `iris_rim=2`, `white_tone=.45`, `shade=(r,g,b)` (lid shadow), `fold=.3`, `shut_lashes=7`, `shut_len=7`, `shut_thick=1.5`, `glance=(.055,.03)` (smaller for narrow eyes), `wet=.6` (tears glisten), `open=.9`, `tremble=1`.
- **A picture with closed eyes** can open them: `drawn='shut'`, `shut` along the painted lash line, `upper` and `lower` where the open eye should be, `lash=(12,5)`, and `paint=dict(iris=(84,78,92), glow=(170,160,170), white=(205,200,205))`. Pick `white` darker than you think, to match the light on the face.

### Light
`light((x,y), (255,190,90), radius=60, power=.7, flicker='candle', halo=.2, height=60)`, at most 8. It brightens and dims what is there and shapes it by the surface. `flicker`: `candle`, `fire`, `lamp`, `sun` (slow clouds), `pulse`, `pass` (with `to=(x,y), seconds=6`: a light that drives past). `on=['figure']` limits it to some layers.
`glow(mask)`: places that shine and flicker with the lights. `glint(mask)`: gold, metal and wet places that sparkle and catch a slow sweep of light.
`grade(exposure=1, contrast=1, color=1, tint=(1,1,1), shadows=(0,0,0), vignette=.25, bloom=.5, over=.88, drift=.5, seconds=40)`. `over`: how bright a place must be to bloom. `haze(x0,y0,x1,y1, amount=.5)`: hot shimmering air.

### Effects
`fx('snow', after='back', count=400, z=(-1,-.35), size=(1.3,3.2), speed=.1)`. `after=` or `before=` a layer; without them it lies in front of everything. Use the same type two or three times: far behind, around, and a few large blurred ones in front (`z=(1.1,1.75), count=15`).

| Type | Notes |
|---|---|
| `snow`, `rain`, `petals`, `leaves`, `dust` | fall through the whole view; `color`, `color2`, `alpha`, `sway`, `blur` (more is blurrier away from `focus=0`) |
| `settle` | flakes that land on `points=[...]`, rest and melt |
| `embers` | rise everywhere, or from `points=[...]` with `spread` |
| `sparks` | bursts from `points` towards `to=(x,y)`, `every=3` seconds |
| `bokeh` | soft discs of light, `area=(x0,y0,x1,y1)` |
| `mist` | breath or smoke from `points` towards `to`; `sync=True` follows the breathing |
| `glint` | star sparkles at `points` |
| `tear` | rolls along `points` (from the lower lid down the cheek), `every=9`, `size=2.5` |
| `rays` | light shafts from `at=(x,y)` towards `to`, `spread=.4` (radians) |
| `fog`, `flames` | fill `area=(x0,y0,x1,y1)`; for flames `spread` is how many tongues |

Sizes are source pixels, colours 0..255, `speed` picture heights a second. `set='petals'` ties an effect to your own setting. `body=1` for the second person's breath.

### Settings and the rest
Wind, Effects, Depth, Glow, Blinking and "Eyes follow the mouse" are always there. `standard(wind=.6)` changes a starting value, `fxname('Snow')` renames Effects, `setting('petals','Petals',d=.5)` adds one. 4 to 7 in all.
`title('Snowfall')`, `group('anime')`, `credit('...')`, `view(focus=(690,300), zoom=1.035)`: `focus` stays in view on other screen shapes, `zoom` hides the edges (1.03 to 1.06). `me`, `np` and `cv2` are there for anything else.
`pack/thumb.jpg` is your best frame at 640x360. Replace the first one yourself; the builder never overwrites it.

## Worked example
`/home/claude/work/living/snowfall/recipe.py` is a complete one: bow, loose hairs, hair with brown ends, figure with two eyes, cleaned background, snow in four depths, breath, lanterns. In short:
```
title('Example'); view(focus=(690,300)); fxname('Snow')
head((690,470), oval(690,230,200,220,soft=26)); breath((690,640), box(330,470,1015,760,soft=60))
hair = (dark(58) & (poly((585,120),(470,150),(405,330),(462,600),(600,650),(598,400),(578,170)) | poly((800,130),(930,200),(985,520),(850,650),(780,650),(808,220)))).close(1.4).filled(90).big(14)
layer('hair', hair, kind='dark', full=True, z=.02, cell=9)
layer('figure', figure(.35,.75))
eye('left', 'figure', upper=[...], lower=[...], shut=[...], iris=(620,304,21,24), skin=[(612,258),(662,300),(647,338)], outer='left')
clean((figure(.08,.2) | hair).grow(7), paint='smooth'); back(z=-1, res=.6)
strand('hair', (560,170), (545,260), (525,460), (530,640), width=26); strand('hair', (830,200), (835,400), (790,690), width=26)
light((1162,337), (255,190,90), radius=60, power=.7, halo=.2)
fx('snow', after='back', count=420, z=(-1,-.35)); fx('snow', count=90, z=(.2,.8)); fx('mist', after='figure', points=[(700,384)], to=(700,352), sync=True)
```

## What makes it look good, and what gives it away
Look at `sheets/layers.jpg` first, then frames at full size, then the film. Check each of these:
- [ ] **Layers**: no piece of kimono in the hair, no hair left in the figure or background, no crumbs. Dark smears on a face come from a hole that touches hair: use a tighter mask or `paint='smooth'`.
- [ ] **Hair**: roots stand still, tips lead a curve, locks move one after another. If it looks like rubber: fewer pixels per strand, smaller `amp`, larger `stiff`. If line art bends sharply: wider strands.
- [ ] **Gaps**: at `"wind":1` nothing odd shows behind a lock.
- [ ] **Eyes** at 0, .3, .65 and 1 with a `view` that fills the frame with one eye. No old lash, no edge of a patch, no jump when open.
- [ ] **Edges**: move the mouse in the film (it does by itself): no background colour around the figure, no border of the picture.
- [ ] **Still things that should move**: painted flakes, petals or sparks that hang in the air. `clean()` them and let `fx` take over.
- [ ] **Effects**: at least three depths, large ones few and soft, colours taken from the picture. If you notice the effect before the face, halve it.
- [ ] **Light**: something in it changes slowly all the time. Nothing flashes.
- [ ] **Calm**: it is a desktop. You should be able to read an icon over it.
- [ ] Also look at 1280x800 and 1280x540, where the crop is different.
- [ ] Leave the maker's mark in the picture as it is.

## The pack
`NAME.zip` holds `NAME/pack.json`, `thumb.jpg`, AVIF layers and `.bin` meshes. One zip can hold many: `python3 -c "import sys; sys.path.insert(0,'tools/living'); import build as b; b.zip_pack([b.ROOT+'/'+n for n in ('a','b')], b.ROOT+'/packs/all.zip')"`. The app checks everything on import (`src-tauri/src/pack.rs`): 24 layers, 200 strands, 8 eyes, 8 lights, 32 effects of at most 3000 pieces, pictures up to 8192 pixels. Importing a pack again updates it and keeps the settings.
The engine is `src/lib/live/living.ts` with `living/` (motion, shaders, effects). Don't edit it while others build; report what you miss.
