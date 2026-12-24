# DeskLoom

Live wallpapers, widgets and a desk pet for Windows 11, in one app. It should also run on Windows 10, but that has not been tested.

![Choosing a wallpaper in DeskLoom](docs/wallpapers.jpg)

## Install

1. Open [Releases](https://github.com/sayanm24/deskloom/releases) and download the file ending in `-setup.exe`.
2. Run it. It installs for your account only, so it needs no admin password.
3. The installer is not code-signed yet, so Windows may show a blue "Windows protected your PC" box. If you got the file from this page, choose **More info**, then **Run anyway**.

This is an early version. If something breaks, [open an issue](https://github.com/sayanm24/deskloom/issues).

## What it does

- **Realistic wallpapers:** a snowy mountain lake whose light really moves across the peaks, a sea with ten wave patterns that flow into each other, a flight above the clouds, and the Earth lit exactly as it is right now, with each country's local time.
- **Anime wallpapers:** nine scenes. In the four newest, hair, cloth and lanterns move, eyes blink, and it rains or petals fall.
- **Space wallpapers:** a black hole, a wormhole, a spiral galaxy, a star nursery, Saturn, Jupiter, the Sun and a pulsar.
- **Living pictures:** import a picture pack (one in your Downloads folder is found by itself) in which hair and cloth move, eyes close and open, and snow or petals drift. `tools/living` has the tool and the guide for making your own.
- **Your own:** add pictures, videos and websites. Click any wallpaper to preview it, then set it as the desktop, the lock screen or both. Windows only allows a still picture on the lock screen.
- **Create:** turn a flat picture into a moving one with depth, camera movement, and snow, rain, petals or fireflies.
- **Widgets:** 16 clock designs, now playing, calendar, countdown, sticky note, photo, PC monitor, weather, to-do list, headlines, music bars and a greeting.
- **Desk pet:** 12 pets with a keyboard, laptop or gaming desk that follow your keys and mouse. Each has 30 feelings: stroke its head and it shows hearts, type for too long and it asks for a break, wake it with typing and it gets cross. Scroll over it to resize it.
- **Mouse pointers:** 67 designs, most of them animated, or your own picture, with trails and click effects.
- **Updates:** see what is new and install it from inside the app.
- **For streamers:** a private link shows the pet in OBS with a see-through background.
- **Mouse movement:** choose how strongly wallpapers follow the mouse, in which direction, or turn it off.
- **Performance:** pauses when an app covers the screen or the laptop is on battery. Frame rate and sharpness can be lowered.

![Eight space wallpapers](docs/space.jpg)

![Snowy peaks, sea, clouds and Earth](docs/realistic.jpg)

![Four animated anime wallpapers](docs/anime.jpg)

![The desk pets and their feelings](docs/pets.jpg)

![Mouse pointer designs](docs/pointers.jpg)

![Mouse movement and performance settings](docs/settings.jpg)

## Privacy

DeskLoom has no account and no tracking. The pet reacts to the keys you press; they are never saved or sent anywhere. Turn off **Light up the exact keys** before you share your screen or type a password. The OBS link works only on your own PC, needs a random key in its address, and shows random keys unless you allow the real ones. It goes online only for the weather, headlines and websites you add, and to ask GitHub once a day whether there is a new version. You can turn that check off.

## Build it yourself

You need [Node.js](https://nodejs.org), [Rust](https://rustup.rs) and the Visual Studio C++ Build Tools. `run-deskloom.bat` checks for them, builds the app and starts it.

```
npm install
npx tauri dev                    # run with live reload
npx tauri build --bundles nsis   # make the installer
npm run dev                      # the interface only, in a browser
```

Built with Tauri 2 (Rust), React, TypeScript and WebGL2. Pictures by others are listed in [CREDITS.md](CREDITS.md).
