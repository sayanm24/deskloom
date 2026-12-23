# DeskLoom

Live wallpapers, widgets and a desk pet for Windows 11, in one app. It should also run on Windows 10, but that has not been tested.

![Choosing a wallpaper in DeskLoom](docs/wallpapers.jpg)

## Install

1. Open [Releases](https://github.com/sayanm24/deskloom/releases) and download the file ending in `-setup.exe`.
2. Run it. It installs for your account only, so it needs no admin password.
3. The installer is not code-signed yet, so Windows may show a blue "Windows protected your PC" box. If you got the file from this page, choose **More info**, then **Run anyway**.

This is an early version. If something breaks, [open an issue](https://github.com/sayanm24/deskloom/issues).

## What it does

- **Wallpapers:** realistic, anime and abstract scenes that move, plus your own pictures, videos and websites. Click one to preview it, then set it as the desktop, the lock screen or both. Windows only allows a still picture on the lock screen.
- **Create:** turn a flat picture into a moving one with depth, camera movement, and snow, rain, petals or fireflies.
- **Widgets:** 16 clock designs, now playing, calendar, countdown, sticky note, photo, PC monitor, weather, to-do list, headlines, music bars and a greeting.
- **Desk pet:** 12 pets with a keyboard and mouse that follow yours. You can change the name, the colour and the words shown on each click.
- **Mouse movement:** choose how strongly wallpapers follow the mouse, in which direction, or turn it off.
- **Performance:** pauses when an app covers the screen or the laptop is on battery. Frame rate and sharpness can be lowered.

![The desk pet settings](docs/pets.jpg)

![Mouse movement and performance settings](docs/settings.jpg)

## Privacy

DeskLoom has no account and no tracking. The pet reacts to the keys you press; they are never saved or sent. Turn off **Light up the exact keys** before you share your screen or type a password. It goes online only for the weather, headlines and websites you add.

## Build it yourself

You need [Node.js](https://nodejs.org), [Rust](https://rustup.rs) and the Visual Studio C++ Build Tools. `run-deskloom.bat` checks for them, builds the app and starts it.

```
npm install
npx tauri dev                    # run with live reload
npx tauri build --bundles nsis   # make the installer
npm run dev                      # the interface only, in a browser
```

Built with Tauri 2 (Rust), React, TypeScript and WebGL2.
