# Spinskate

A browser skateboarding game for phones. The phone is the board: you ride by moving it, without touching the screen.

The whole game is one file, `index.html`, with no dependencies and no build step. The only thing it loads is the Archivo font.

## Running it

Open the page on a phone in Safari or Chrome. Motion sensors only work over HTTPS, for example on GitHub Pages. Safari on iPhone asks for the sensor when you press Play.

1. In the menu, pick a spot and your stance, regular or goofy. The game remembers both and keeps your best score for each spot.
2. Press Play, then hold the phone upright or sideways to pick the layout.
3. Lay it flat and keep it still. The countdown starts by itself, and from there you play without touching the screen.

Stand the phone up to pause. The pause and result screens have a button back to the menu.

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

The board turns as fast as you flick or spin. A slow flick lands sketchy, and one that is too slow is a slam.

## Spots

Flat with a trick trainer, then LA, Philly and SF with stairs, gaps, ledges and rails. Two of the SF spots are downhill streets.

## Limits

- Safari on iPhone does not let web pages vibrate the phone. A low speaker thump stands in for it.
- Shuvits use the phone's orientation sensor. Without it, slide the phone sideways on the tail instead.
- Gesture thresholds were tuned on a simulated sensor. They are the `TH` and `TW` constants in `index.html`.
- Adding `#test` to the address exposes a `T` object in the console for testing.
