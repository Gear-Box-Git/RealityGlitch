# The Reality Glitch: design and working rules

A 2D pixel-art party platformer for 2 to 4 players on one screen, with bots in empty slots.
TypeScript, no runtime dependencies, one self-contained HTML file, wrapped in Electron for Windows.

## Rules of the game
- 5:00 matches. Grab glowing cores, bank them at the Save Point. Most cores banked wins.
- A new core comes every 5 s (3.5 s in the last minute) while fewer than five are about or in hand. A match banks about 60.
- First glitch lands at 20 s, then one every 20 s with a 3 s warning. Up to 1 at once in the first third, 2 until 60%, then 3. The oldest leaves when the stack is full.
- In the last 60 s the level breaks into islands and some fall ("REALITY FAILING").
- Each player has a Pin: a bubble where no glitch applies, for 5 s. It recharges in 25 s.
- Four buttons: move, jump, special, Pin.
- Vex: fastest, wall jump, light dash that knocks cores loose, carries 1. Brick: slow, heavy, big punch, throws crates, carries 3. Zip: never touches the ground, slippery, double jump, rides over liquid, carries 2. Null: floats while jump is held, blinks through walls and steals cores, carries 2.

## Look (non-negotiable; the source is the owner's concept artifact)
- Flat colour, hard pixels, no outlines, no gradients, no anti-aliasing. One bright 1px edge on the side the light hits.
- Natural human proportions, weight and a full running stride.
- Wide-screen framing: black letterbox bars; pips and a caption live in the lower bar.
- One colour mood per place: teal yard, orange street, blue harbour, violet warehouse.
- Lights are flat stepped halos (`Pix.glow`).
- **Magenta only for glitches.** Player, UI and scenery colours must never read as magenta or hot pink.

## Architecture
- `src/sim` is deterministic: fixed 60 Hz, seeded `Rng`, no DOM, no `Math.random`, no clock. Every rule reads glitches through `world.glitchAt(id, x, y)` so Pins work everywhere.
- `src/render` is a software renderer (`Pix`) producing a 640x316 stage and runs in Node too. It reads the sim and never writes to it. It may use its own randomness.
- The sim tells render and audio what happened through `world.events` (drained once per frame).
- `src/bots` turns a World into an `Input`; bots get no powers a player lacks.
- `src/ui`, `src/input`, `src/audio`, `src/main.ts` are the browser side.
- 1 world unit is 1 stage pixel. y grows downwards. Bodies are centred on x,y. A player is 14x44 at scale 1.
- Platform tiers are about 64 px apart: every rival can jump 66 px. The upper letterbox is solid, so reversed gravity always has a floor.

## Working rules
- `npm run typecheck`, `npm test` and `npm run build` must pass before a branch is offered.
- Look at what you make: `npm run shot -- level=yard glitch=gravity,echo at=2,4,6 out=shots/x.png scale=2`.
- Original or properly licensed assets only; everything is drawn or synthesised in code. No secrets.
- Keep comments to what the code cannot say. Keep modules small.
- Reduce-flashing must tame every flicker, strobe, shake and full-screen change you add.
