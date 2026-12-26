# The Reality Glitch

A party platformer for 2 to 4 players on one screen, with bots for any empty seat. Grab glowing cores, bank them at the Save Point, and cope with a world whose rules keep breaking: every 20 seconds gravity, size, water or something else goes wrong.

![Four rivals in a match](docs/screenshots/match.png)

## Play it

There is no published download yet. If someone has given you the game, you have one of these files:

- **Windows, one file:** double-click `TheRealityGlitch-<version>.exe`. Nothing is installed. The first start takes a few seconds while it unpacks.
- **Windows, folder:** extract all of `TheRealityGlitch-<version>-windows.zip`, then open `The Reality Glitch.exe` inside it.
- **Any browser:** open `index.html`. The whole game is that one file and it works offline.

The Windows app is not signed, so Windows may say "Windows protected your PC". If you trust where your copy came from, choose **More info**, then **Run anyway**.

If you have none of these, [build it yourself](#for-developers). It takes two commands.

The game never goes online: no accounts, no updates, no tracking.

## Controls

Up to three people can share one keyboard, and up to four can use controllers. Mix them as you like.

| | Left keys | Arrow keys | Middle keys | Controller |
|---|---|---|---|---|
| Move | `A` `D` `W` `S` | `←` `→` `↑` `↓` | `J` `L` `I` `K` | Stick or d-pad |
| Jump (hold to go higher) | `Space` or `W` | `Enter` or `↑` | `M` or `I` | A |
| Special | `E` | `/` or `Num 1` | `O` | X or B |
| Pin | `Q` | `.` or `Num 2` | `U` | Y or RB |

`Esc` or Start pauses. `F11` switches fullscreen; in the Windows app `Alt+Enter` does too. Press down on a thin platform to drop through it. The names above are for an Xbox controller; the game shows the right ones for PlayStation and Nintendo controllers. Every key and button can be changed under Settings, Controls.

Many keyboards cannot report every combination of keys at once. If presses go missing with three people on one keyboard, use a controller.

## Rules

1. A match lasts five minutes. **Most cores banked wins.**
2. Touch a core to pick it up, then stand on the Save Point to bank what you carry. Cores you only carry do not count.
3. A hit knocks a core loose, and anyone can grab it.
4. The first glitch lands after 20 seconds, then a new one every 20 seconds, each with a three-second warning. Later in the match two, then three, are in force at once.
5. Your **Pin** makes a bubble where no glitch applies. It lasts five seconds, helps anyone inside, and takes 25 seconds to come back.
6. In the last minute the place breaks into islands, and some of them fall.

## Rivals

| Rival | Special | Carries | Good at |
|---|---|---|---|
| Vex | Light dash: knocks a core out of whoever it hits | 1 | Fastest runner. Jumps off walls |
| Brick | Machine punch: sends rivals flying and throws crates | 3 | Slow, heavy and hard to push |
| Zip | Rocket flip: one more lift in the air | 2 | Double jump. Rides over water, but slides |
| Null | Blink: goes through walls and rivals, stealing a core | 2 | Floats while jump is held |

There are six places: Yard 9, Market Street, Old Harbour, Warehouse 4, Rooftops and Signal Hill.

## Every glitch

| Glitch | What it means |
|---|---|
| **Gravity reversed** | The ceiling is the floor |
| **Scale error** | Some grow, some shrink. Mind the pigeon |
| **Solid / liquid swapped** | Stone is water, water is stone |
| **Echoes solid** | Every jump leaves a step |
| **Gravity leaking** | Everything falls slowly |
| **Friction lost** | Nothing stops sliding |
| **Floor elastic** | Jump as you land to fly, hold down to stay |
| **Edges joined** | Leave left, arrive right |
| **Controls mirrored** | Left is right, right is left |
| **World tilted** | Everything slides downhill |
| **Time uneven** | Some places run slow, some fast |
| **Rivals magnetic** | Pulled together, then pushed apart |
| **Bodies swapped** | Soon you stand where they stood |
| **Rewind loop** | You snap back. Cores and scores do not |
| **Copy error** | Your mirror double grabs cores too |
| **Ownership lost** | Touch a rival to take a core |
| **Heads sprung** | Land on a rival to knock a core loose |
| **Impact error** | Every landing throws the others |
| **Cores awake** | The cores run away. Corner them |
| **Save Point lost** | It keeps moving. A Pin holds it |
| **Map not loaded** | Platforms drop out. Keep moving |

![A glitch in force, with a Pin holding it off](docs/screenshots/pin.png)

## Options

- Main, music and effects volume
- **Reduce flashing** calms flicker, shaking and sudden full-screen changes. It starts on if your system asks for less motion
- Screen shake and camera zoom, each on or off
- How strong bots start: easy, normal or hard. Each bot can also be set on the "Who is playing?" screen
- Fullscreen, and every key and button

## For developers

You need [Node.js](https://nodejs.org) 22.18 or newer.

```
npm install
npm run build        # writes dist/index.html, the whole game
```

| Command | What it does |
|---|---|
| `npm run dev` | Rebuilds on change and serves http://localhost:5173 |
| `npm run typecheck` | Checks types |
| `npm test` | Runs the tests |
| `npm run desktop` | Builds, then opens the desktop app |
| `npm run dist` | Builds the Windows `.exe` and `.zip` into `release/`. Run it on Windows; other systems may need Wine |
| `npm run shot -- level=yard glitch=gravity at=2,4 out=shots/x.png` | Draws moments of a match to a picture, without a browser |

Add `?play=1&level=harbour&chars=vex,brick&bots=2&seconds=70&speed=8` to the page address to start a match at once.

It is TypeScript with no runtime dependencies. `src/sim` holds the rules and never touches the browser, `src/bots` plays, `src/render` draws every pixel in software, `src/audio` plays the music and sounds, and `src/ui` and `src/input` are the menus and controls. `desktop` is a small Electron window around the same page. Read [docs/DESIGN.md](docs/DESIGN.md) before changing how it looks or plays.

## Credits and licences

The game is under the [MIT licence](LICENSE). All pictures, lettering, music and sounds are original and are drawn or synthesised by the code; there are no outside assets.

The Windows app contains [Electron](https://www.electronjs.org) (MIT), which includes Chromium and Node.js. Their licences come with the app, as `LICENSE.electron.txt` and `LICENSES.chromium.html`.
