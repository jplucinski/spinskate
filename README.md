# Spinskate

A browser skateboarding game for phones. The phone is the board: you ride by moving it, without touching the screen.

It installs to the home screen and works offline. Built with TypeScript and Vite, drawn on a 2D canvas, with no runtime libraries.

## Playing

Open the page on a phone in Safari or Chrome. Motion sensors only work over HTTPS, for example on GitHub Pages. Safari on iPhone asks for the sensor when you press Play.

1. In the menu, pick a spot and your stance, regular or goofy. The game remembers both and keeps your best score for each spot.
2. Press Play, then hold the phone upright or sideways to pick the layout.
3. Lay it flat and keep it still. The countdown starts by itself, and from there you play without touching the screen.

Stand the phone up to pause. The pause and result screens have a button back to the menu.

It helps to turn on rotation lock on the phone.

## Controls

The table is for regular, left foot forward. Goofy is the mirror image: swap left and right for flips and shuvits. Steering, grinds and slides stay the same.

| Phone movement                                                    | Result                                                      |
| ----------------------------------------------------------------- | ----------------------------------------------------------- |
| Tip back onto the tail, then flick forward                        | Ollie                                                       |
| The same, sliding the phone left / right with the flick           | Kickflip / heelflip                                         |
| Tap the tail while spinning the phone flat, right / left          | Pop shuvit / FS shuvit                                      |
| Tap and spin, plus a slide left or right                          | Varial kickflip, hardflip, varial heelflip, inward heelflip |
| Spin further                                                      | 360 tricks                                                  |
| Tap and spin far, then slide left about a tenth of a second later | 360 flip                                                    |
| Tip forward, then flick back                                      | Nollie                                                      |
| Hold a tilt on an obstacle                                        | Grind                                                       |
| Turn it flat on an obstacle, left or right                        | Slide, or an angled grind with an end pressed               |
| Hold a tilt while rolling                                         | Manual                                                      |
| Lean it left or right while rolling, or turn it flat, or slide it | Steer                                                       |
| Back to flat                                                      | Land                                                        |
| Quick down-up, or a knock on the phone                            | Stomp the landing, required off big stairs                  |
| Phone upright                                                     | Pause                                                       |

Small gaps can be rolled over, and stairs can be rolled down as a firecracker. Both are quick ways past that do not count as done.

After a slam you get up in front of the same obstacle and try it again.

The board turns as fast as you flick or spin. A slow flick lands sketchy, and one that is too slow is a slam.

### Ledges and rails on the sides

Between the main obstacles, a ledge and a rail stand along the sides of the pavement. Steer to one and ollie onto it: any grind or slide there gives the bonus. Roll past in the middle and nothing happens.

### Grinds and slides

The name follows from how the board lies. Press one end to choose the truck, turn the phone flat to choose where the nose points: over the obstacle or away from it. The board turns the same way as the phone. A phone without a gyroscope leans instead.

| Pressed | Straight  | Nose over the obstacle          | Nose away from it             |
| ------- | --------- | ------------------------------- | ----------------------------- |
| Nose    | Nosegrind | Crooked                         | Overcrook                     |
| Tail    | 5-0       | Salad                           | Suski                         |
| Neither | 50-50     | Noseslide, on a rail boardslide | Tailslide, on a rail lipslide |

### Curbs

Low curbs take slappies: turn into one, without an ollie, and the trucks slap up onto it. Press or turn for any grind or slide, lean away to drop off, or ollie out. A turn that is too weak only bumps the wheels.

### Picnic tables

The LA spots have picnic tables with three lanes. Steer to one before you pop; red arrows show where the trick asked for works.

- Middle: only a manual or a nose manual.
- Left and right edge: any grind or slide. Every table is asked for one of them, but both edges work.

## Sensitivity

People move their phones with different strength. Under Sensitivity in the menu, press Calibrate and make each movement three times: an ollie, a slide, a spin and a stomp. One phone on the screen shows the movement, the other copies yours. The game sets itself to your hands. You can also change each of the four by hand, in five steps. The phone remembers the result.

## Spots

Flat with a trick trainer, then LA, Philly and SF with stairs, gaps, ledges and rails. Two of the SF spots are downhill streets.

## Limits

- Safari on iPhone does not let web pages vibrate the phone. A low speaker thump stands in for it.
- Without motion data the game says why and can ask for the sensor again. A browser that remembers a No does not show the question any more, so the screen also says where to turn motion back on.
- On phones that report movement and gravity separately, tilt is read from gravity alone, so pushes and jolts do not look like tilts. Other phones get a slower estimate.
- Every spot is printed in tones of one colour plus red: drawing code picks ordinary colours and `src/render/ink.ts` turns them into those tones.
- Shuvits use the phone's orientation sensor. Without it, slide the phone sideways on the tail instead.
- Gesture thresholds were tuned on a simulated sensor, not on a real phone.

## Development

Needs Node 22.12 or newer and pnpm.

```sh
pnpm install
pnpm dev        # development server
pnpm check      # everything CI runs: lint, types, unit tests, build, browser tests
```

| Command             | What it does                                                     |
| ------------------- | ---------------------------------------------------------------- |
| `pnpm format`       | Format and fix with Biome                                        |
| `pnpm test`         | Unit tests: tricks, spots, and full rides with a simulated phone |
| `pnpm test:e2e`     | Browser tests of the production build; run `pnpm build` first    |
| `pnpm build`        | Website in `dist/`                                               |
| `pnpm build:single` | The whole game in one HTML file, `dist-single/index.html`        |

The browser tests need Chromium once: `pnpm exec playwright install chromium`. To use one you already have, set `CHROMIUM_PATH`.

`pnpm dev` serves plain HTTP, where phones do not give out motion data. To try a change on a phone, use the deployed site or put an HTTPS tunnel in front of the server.

### Code

| Folder         | Contents                                                             |
| -------------- | -------------------------------------------------------------------- |
| `src/game`     | Rules: tricks, spots, physics, score, coach, demo rider. No DOM      |
| `src/input`    | Turning sensor data into presses, flicks, slides and spins           |
| `src/render`   | Drawing: camera, city, obstacles, skateboard                         |
| `src/audio`    | Sound and haptics                                                    |
| `src/ui`       | Menu, HUD, screens, layout                                           |
| `src/platform` | Browser features: sensor permission, storage, full screen, wake lock |
| `src/core`     | Math, vectors, colours, events                                       |
| `src/flow.ts`  | The way through the game: menu, pause, countdown, ride, results      |

The rules talk to the rest through typed events in `src/core/events.ts`, so the unit tests ride whole spots without a browser.

Where to change things: spots and colours in `src/game/spots.ts`, gesture thresholds in `LIMITS` in `src/input/motion.ts`, `SLIDE` in `src/input/slide.ts` and `TWIST` in `src/input/sensor.ts`, how clear a movement must be to change the trick in `src/input/intent.ts`, the player's levels in `src/input/sensitivity.ts` and the calibration in `src/input/tuning.ts`. Adding `#test` to the address exposes `spinskate` in the console.

### Deployment

`.github/workflows/ci.yml` checks every push and deploys `main` to GitHub Pages. This needs one setting in the repository: Settings, Pages, Source: GitHub Actions.

### Versions

The number in `package.json` is the version of the game. Raise it with a change players will notice: `pnpm version patch`, `minor` or `major`. The build puts it, with the commit, on the How to play screen and in the names of the script files.

File names also carry a hash of their contents, so a browser never mixes old and new files. An installed game fetches a new version in the background and switches to it in the menu, never during a ride.
