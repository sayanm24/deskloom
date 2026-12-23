# DeskLoom
## What it is
Windows live wallpaper + desktop extras app. One app to replace Wallpaper Engine, Wallpaper Animator, Wallpaper Play and WallpaperLab for daily use. New project, shares no code with FRAMEFLOW. "DeskLoom" is a working name.
Stack: Tauri 2 (Rust) + React/TS panel, plain TS wallpaper page (WebGL2).
## Run
- UI only, in a browser with fake Windows side: `npm i`, `npm run dev`
- Real app on Windows with live reload: `npm install`, `npx tauri dev`
- Windows installer: `npx tauri build`, output in src-tauri\target\release\bundle\nsis (needs Rust + VS C++ Build Tools)
- Release: raise `version` in tauri.conf.json, package.json and Cargo.toml, push to main. GitHub Actions (.github/workflows/build.yml) builds the installer and makes the release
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
- src/lib/petart.ts: 12 pets, moods, `PetView`. desk.ts: keyboard, laptop, gaming desk, mouse in perspective. clocks.ts, widgets.ts, places.ts (countries)
- src/panel: control panel. store.tsx holds `preview` (what is being looked at, not applied)
- src/lib/types.ts must match config.rs; mock.ts is the fake backend for the browser
## Rules
- Clicking a wallpaper only previews. Desktop / lock screen are explicit buttons. Lock screen is a still (Windows limit)
- Bundled art must be original, public domain or a licence that allows it, and be listed in CREDITS.md. Not David Revoy's: his pages say "AI derivation prohibited"
- petBox() in petart.ts and pet_box() in config.rs must give the same numbers
- In shaders that march through noise use textureLod, not texture (blurry clouds otherwise)
- Pet keys go only to the pet window, and to the OBS link as random keys unless allowed. Never stored
## Status
- [x] 0.1 runs on the PC (Windows 11 build 26300)
- [x] 0.2: 4 realistic + 5 anime wallpapers, 12 pets, 7 new widgets, 16 clocks, mouse-movement settings, choose desktop/lock, Ctrl+V and folder import
- [x] On GitHub (sayanm24/deskloom) with an automatic installer build
- [x] 0.3: mountains, sea (10 patterns), clouds, Earth rebuilt; 4 layered anime wallpapers; pets redrawn with moods, laptop and gaming desks, sizes, OBS link
- [ ] Check 0.3 on the PC: speed of the four realistic scenes, lock screen, pet keys and moods, OBS link, now playing
- [ ] AI depth model; AI generation with the user's own API key
- [ ] Layered scene editor; community gallery; Android app; RGB lighting
## Next
Fix what 0.3 shows on the PC, then AI depth and AI generation.
