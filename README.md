# Spinskate

A browser skateboarding game for phones. The phone is the board: you play by moving it, without touching the screen.

The whole game is one file, `index.html`, with no dependencies and no build step. The only thing it loads is the Archivo font.

## Running it

Open the page on a phone in Safari or Chrome. Motion sensors only work over HTTPS, for example on GitHub Pages. Safari on iPhone needs one tap to allow the sensor.

1. Hold the phone upright or sideways to pick the layout.
2. Lay it flat and keep it still. The run starts by itself.
3. During the countdown, tilt the phone left for regular or right for goofy, then level it. The game remembers your stance.

It helps to turn on rotation lock on the phone.

## Controls

The table is for regular, left foot forward. Goofy is the mirror image: swap left and right for flips, shuvits, grinds and slides. Steering stays the same.

| Phone movement | Result |
|---|---|
| Tip back onto the tail, then flick forward | Ollie |
| The same, sliding the phone left / right with the flick | Kickflip / heelflip |
| Tap the tail while spinning the phone flat, right / left | Pop shuvit / FS shuvit |
| Tap and spin, plus a slide left or right | Varial kickflip, hardflip, varial heelflip, inward heelflip |
| Spin further | 360 tricks |
| Tap and spin far, then slide left about a tenth of a second later | 360 flip |
| Tip forward, then flick back | Nollie |
| Hold a tilt on an obstacle | Grind or slide, depending on the pose |
| Hold a tilt while rolling | Manual |
| Slide sideways while rolling | Steer |
| Back to flat | Land |
| Quick down-up, or a knock on the phone | Stomp the landing, required off stairs |
| Phone upright | Pause |
| Shake in the menu or on pause | Switch between flat and street |

The board turns as fast as you flick or spin. A slow flick lands sketchy, and one that is too slow is a slam.

## Spots

Flat with a trick trainer, then LA, Philly and SF with stairs, gaps, ledges and rails. Two of the SF spots are downhill streets.

## Limits

- Safari on iPhone does not let web pages vibrate the phone. A low speaker thump stands in for it.
- Shuvits use the phone's orientation sensor. Without it, slide the phone sideways on the tail instead.
- Gesture thresholds were tuned on a simulated sensor. They are the `TH` and `TW` constants in `index.html`.
- Adding `#test` to the address exposes a `T` object in the console for testing.
