# DeskLoom
## What it is
Windows live wallpaper + desktop extras app. One app to replace Wallpaper Engine, Wallpaper Animator, Wallpaper Play and WallpaperLab for daily use. New project, shares no code with FRAMEFLOW. "DeskLoom" is a working name.
Stack: Tauri 2 (Rust) + React/TS panel, plain TS wallpaper page (WebGL2).
## Run
- UI only, in a browser with fake Windows side: `npm i`, `npm run dev`
- Real app on Windows with live reload: `npm install`, `npx tauri dev`
- Windows installer: `npx tauri build`, output in src-tauri\target\release\bundle\nsis (needs Rust + VS C++ Build Tools)
- Repair a version that is out: put "[same version]" in the first line of the commit on main. The notes get `<!-- build N -->`, so apps with an older build of the same version are offered the repair
- Publish a wallpaper without a new version: attach NAME.wallpaper.mp4, .webm or .zip (videos and packs inside, 300 MB at most) to any release; "Update wallpapers" fetches it once (published.json remembers it). Only art we may share: fan pictures stay private and are updated from a zip in Downloads
- Release: raise `version` in tauri.conf.json, package.json, package-lock.json and Cargo.toml, write CHANGELOG.md, push a v* branch for the Windows test, then main. GitHub Actions (.github/workflows/build.yml) builds the installer and makes the release
- From Linux: `npx tauri build --target x86_64-pc-windows-gnu --bundles nsis`
- Settings live in %APPDATA%\app.deskloom.desktop\config.json
## Key files
- src-tauri/src/main.rs: windows, settings, rotation, tray, commands. desktop.rs: attach behind icons, auto-pause, cursors, lock screen
- src-tauri/src/input.rs: mouse, taskbar gestures, pet keys/clicks. audio.rs: sound bars. stats.rs: PC monitor + now playing. config.rs: settings, built-in list, upgrades
- src-tauri/src/stream.rs: the OBS link (127.0.0.1 only, random key, Host check). `cargo test` covers it
- src/lib/wallpaper.ts: every wallpaper type behind one `mount()`, lowers its own size if the GPU is slow. shaders.ts: abstract built-ins, depth scene, particles
- src/lib/live/*: many-pass scenes. core.ts (passes, real sky, 3D noise, film colour, sun position), peaks, sea (FFT, `WAVES`), clouds, earth, art (4 layered anime pictures, eye positions in `ART`)
- tools/bake: terrain.c + bake.c + pack.py make public/scenes/peaks; earth.py makes scenes/earth. tools/art.py makes the anime layers. tools/scenes.html + scenes.py paint the 5 older anime scenes
- tools/shot.py: draw any live scene to a JPEG without the app; tools/pets.html: all pets and moods on one page
- Pet emotions (one switch, `petMusic`, on by default): src-tauri/src/feel.rs hears tempo, beat and kind of song (rage, dance, chill, blue; tests in feel_test.rs), audio.rs `Meter` reads Windows' level meters (the microphone is never opened), `pet_music` in main.rs sends `music` and `voice`. petart.ts `groove` moves on the beat, petmane.ts is the headbanging hair, `glow` lights the pressed key. `gear` takes the headphones, the microphone or both from under the mouse and keyboard (one search, list in `fetch`), `slide` moves the gaming headset's microphone along the jaw, the paw next to a microphone stays down; long hair is `petHair`, off by default. Night: petmind.ts `late` (PC clock: 0 h asks, 1 h sleeps, 2-5 h scolds)
- src/lib/petart.ts: 12 pets, moods, `PetView`. desk.ts: keyboard, laptop, gaming desk, mouse in perspective. clocks.ts, widgets.ts, places.ts (countries)
- src/lib/live also has 8 space scenes (blackhole, wormhole, galaxy, nebula, saturn, jupiter, sun, pulsar). Their settings are lists in src/lib/live/opts/*, shown by SceneOptions.tsx
- src/lib/live/living.ts + src-tauri/src/pack.rs + tools/living (README there): living pictures = zip packs with layers, eyes, wind, VFX. The user's own nine pictures are other artists' work: never in the repo or a release. They live in his Downloads as "DeskLoom Anime.zip" (recipes in "DeskLoom Anime recipes.zip"). Each picture is its own wallpaper with its own main movement
- src-tauri/src/update.rs + Updates tab: checks GitHub releases, verifies SHA-256, installs. CHANGELOG.md is the release text and the in-app news
- src-tauri/src/pointer.rs, ani.rs, src/lib/cursorart.ts, trails.ts: 67 pointer sets, own picture, trails. petmind.ts (mood rules), petface.ts (faces)
- tools/smoke.ps1: Windows self-test in GitHub Actions on main and v* branches; pictures in the DeskLoom-self-test artifact
- tools/bake/galaxy.c + galaxy_pack.py, planets.py make the space maps
- Fast start: core.ts begin/later/settle build shaders in the background; wall.ts `prepare` gets the previewed wallpaper ready; Pace in wallpaper.ts adapts the size. Never read shader status or use a program between begin and settle, put it in later()
- tools/start-times.mjs + "Start times" workflow (push to a `speed*` branch): seconds until each scene moves, with the real Windows shader compiler
- src/panel: control panel. store.tsx holds `preview` (what is being looked at, not applied)
- src/lib/types.ts must match config.rs; mock.ts is the fake backend for the browser
## Rules
- Clicking a wallpaper only previews. Desktop / lock screen are explicit buttons. Lock screen is a still (Windows limit)
- Bundled art must be original, public domain or a licence that allows it, and be listed in CREDITS.md. Not David Revoy's: his pages say "AI derivation prohibited"
- petBox() in petart.ts and pet_box() in config.rs must give the same numbers
- In shaders that march through noise use textureLod, not texture (blurry clouds otherwise)
- Pet keys go only to the pet window, and to the OBS link as random keys unless allowed. Never stored
## Status
- [ ] Two Earths (live/incursion.ts + city.ts + tools/bake/city, not released): real Midtown from open city data, photographed materials, baked daylight, two cities face to face, no planet, no people, very slow. Waiting for Sayan's OK, then Taj Mahal and others. Speed on the RTX 3050 not checked, it is the heaviest scene
- [x] 0.1 runs on the PC (Windows 11 build 26300)
- [x] 0.2: 4 realistic + 5 anime wallpapers, 12 pets, 7 new widgets, 16 clocks, mouse-movement settings, choose desktop/lock, Ctrl+V and folder import
- [x] On GitHub (sayanm24/deskloom) with an automatic installer build
- [x] 0.3: mountains, sea (10 patterns), clouds, Earth rebuilt; 4 layered anime wallpapers; pets redrawn with moods, laptop and gaming desks, sizes, OBS link
- [x] 0.4: update tab, 8 space scenes, living picture packs, 30 pet feelings, laptop paws fixed, 67 pointers with trails
- [x] 0.4.2: packs named "DeskLoom*.zip" in Downloads/Desktop/Documents add themselves (once per path+size+date, `ours`/`added` in Wallpapers.tsx, `rev` in pack.rs)
- Every window must get its browser arguments from web_args() in main.rs
- [x] 0.4.1: wallpapers start at once, faster graphics card on two-card PCs, packs found in Downloads
- [ ] Check on the PC (RTX 3050): speed of realistic and space scenes (nebula is heaviest), lock screen, pet keys and moods, pointers and trails, pack import, OBS link, first in-app update
- [ ] AI depth model; AI generation with the user's own API key
- [ ] Layered scene editor; community gallery; Android app; RGB lighting
- [ ] Pet emotions + key glow released as 0.4.4 (26 Dec 2026): Sayan checks on his PC with real songs and a call
## Next
Fix what 0.4.2 shows on the PC (first in-app update, nine anime wallpapers), then AI depth and AI generation. Faster fixes: run the quick test of the changed part first, stop after the same failure twice.
- Pet moods after 0.4.4 (in the updated 0.4.4): feel.rs `kind` (title words), `triple` (dhak/dhol beat), `drop` (hype), sad needs 12 s of proof; petBedtime switch; `drowsy` in petmind.ts drives the woozy eyes in petart.ts/petface.ts; TRY holds when each feeling comes. Sneeze and hot are gone
