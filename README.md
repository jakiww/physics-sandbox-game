# Tumbleworks — Build, Drop, Smash

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/jakiww/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/jakiww/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game that plays offline in a desktop browser from
static files. Build towers, carts and bridges from crates, steel balls,
planks, wheels and blast orbs — then shake the yard, light a fuse, and watch
gravity do its work.

## Play

Serve `game/` with any static server and open it in desktop Chrome:

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` through any static host. No network requests,
no build step, no libraries — the physics engine, art and sounds are all
hand-written in this repository.

## Controls

| Key | Action |
| --- | --- |
| 1–5 | Pick a part: crate, ball, plank, wheel, blast orb |
| 6 | Grab and drag parts |
| 7 | Erase a part |
| Click | Place the picked part (Shift-click drops five) |
| Right-click | Delete a part |
| Drag | Move a part with the grab tool — fling it to throw |
| Scroll | Zoom the yard (0 resets) |
| Space | Pause / resume |
| S | Shake the world |
| C | Clear the yard |
| R | Rebuild the scene |
| H | Help |
| M | Mute |

## Modes

- **Sandbox** — free build in a pre-built yard. No rules, no budget.
- **Flag Tower** — build tall enough to touch the flag on the high ledge.
- **Star Drop** — knock the star off its perch with only 6 parts.
- **Gap Bridge** — span the pit so the steel ball rolls to the far cliff.

## How it works

The simulation is a small verlet point-and-stick engine (`game/src/physics.js`):
bodies are points joined by distance constraints, crates are braced squares,
wheels are hubs with rolling rims, and collisions are circle-vs-circle,
circle-vs-ground and circle-vs-segment. Settled bodies sleep: once per step
the engine flood-fills grounding from the floor and ramps through the
bodies' contacts, and a slow, grounded body freezes whole — which is what
lets a three-high crate wall stand indefinitely, while knocking the bottom
row out wakes the stack and it falls as one. Everything is deterministic for
a given seed. All art is drawn procedurally on canvas and all sounds are
synthesised with WebAudio — there are no image or audio files.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/index.html` — the page: canvas, toolbar, mode buttons, HUD.
- `game/src/physics.js` — verlet engine: points, sticks, collisions, blasts.
- `game/src/parts.js` — part blueprints: crate, ball, plank, wheel, blast orb.
- `game/src/scenes.js` — pre-built yards and challenge layouts.
- `game/src/render.js` — canvas drawing: sky, ground, parts, flags, particles.
- `game/src/audio.js` — synthesised sounds: thuds, pops, booms, win chimes.
- `game/src/input.js` — mouse, keyboard and wheel handling.
- `game/src/main.js` — game loop, modes, challenges, HUD, screenshots scenes.
- `game/src/random.js` — seeded random for reproducible demo scenes.
- `screenshots/` — real renders of the game running in headless Chromium.

## License

MIT — see [LICENSE](LICENSE).
