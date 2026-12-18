# Croc-o-Dinks

A cute 3D pickleball game for the browser. Crocs take on gators on a dock in the bayou, cheered on by a crowd of frogs and turtles.

Plays on phones (touch and swipe) and on desktop (keyboard and mouse). Add it to your home screen to play full screen, even offline.

## Play

- **Singles vs the computer**, with three levels: Rookie, Pro and Swamp King.
- **Five players**, each with their own style, stats and power:
  - **Chompy** (croc): the all-rounder, quick on his feet
  - **Snapjaw Sal** (croc): the big hitter
  - **Gabby** (gator): the dink queen, all soft touch and control
  - **Big Boudreaux** (gator): the wall, slow but with huge reach
  - **Tatho Hangol** (croc): the wild card, googly eyes, propeller beanie and a ball that wiggles
- Pick a croc and you face a gator, and the other way round.
- Games to 7 (quick) or 11.

### Controls

You move your player, then pick and time the shot. On a touch screen, drag anywhere on the left side to steer with an on-screen stick, and tap or swipe on the right to hit. If you'd rather not steer, turn on **Auto-follow** in Settings.

| Touch or mouse | Keyboard | Shot |
| --- | --- | --- |
| Tap / click as the ball arrives | `Space` | Smart shot (the game picks a dink, drop or drive) |
| Gentle swipe up | `J` | Dink (soft, into the kitchen) |
| Fast swipe up | `K` | Drive (hard and deep) |
| Swipe down | `L` | Lob |
| Swipe left or right | Hold `Q` / `E` while hitting | Aim |
| Power button | `F` | Fire your power when the energy bar is full |

On desktop you move with `W A S D` or the arrow keys, and aim with `Q` / `E`, so you can run one way and hit the other. `T` opens trash talk (then `1`-`6` to pick a line), `Esc` pauses and `M` mutes.

The ring around your feet turns green when the ball is in reach. A yellow timing ring closes in on it as the ball arrives: swing when they meet for a **Perfect** shot. Swinging a little early still works (your player holds the backswing), but the shot gets wobblier the earlier or later you are.

**Smash:** when the ring turns orange the ball is high enough to put away. Tap, drive or press `Space` and your player jumps into an overhead smash. Smashing from the back of the court is a gamble.

### Energy and powers

Every shot fills your energy bar (under your name on the scoreboard), perfect shots fill it faster, and losing a point gives you a little back. Long rallies set off **rally fever**, charging both players in big bursts. When the bar is full, hit the power button or `F`:

| Player | Power |
| --- | --- |
| Chompy | **Zoomies**: runs super fast for a few seconds |
| Snapjaw Sal | **Croc Rocket**: one blistering, dead-on drive |
| Gabby | **Kitchen Magic**: a perfect dink that barely bounces |
| Big Boudreaux | **The Wall**: huge reach for a few seconds |
| Tatho Hangol | **Wiggle Ball**: a shot that wobbles all over the place |

The computer uses its power too, more often on harder levels.

### Trash talk

Tap the chat button (or press `T`) for quick-chat taunts like "See you later, alligator!". Your opponent always answers back in their own voice, and chimes in after some points too. All lines are family-friendly, and you can turn it off in Settings.

### Settings

Volume, crowd sounds, an umpire voice that calls the score, how lively the crowd is, manual or auto-follow movement, opponent level, trash talk, the landing guide, camera shake and vibration. Settings are saved in your browser. If your system asks for reduced motion, camera shake starts off and menu animations are toned down.

### Performance

Phones and tablets render at a lower resolution cap with a smaller shadow map. If the frame rate still drops for a couple of seconds, the game lowers its resolution step by step and, as a last step, turns off shadows. Every shader is compiled while loading (hidden effects included), so nothing compiles mid-rally, and the picture stops redrawing while the game is paused.

The umpire voice uses your device's built-in speech and only on-device voices, so nothing is sent anywhere.

### Real pickleball rules

- Underhand serve, diagonally into the opposite service court, past the kitchen line.
- **Two-bounce rule:** the serve and the return must both bounce before anyone volleys.
- **Kitchen:** no volleys while standing in the non-volley zone next to the net.
- **Side-out scoring:** only the server scores. The server stands on the right when their score is even.
- First to 11 (or 7), win by 2.

## Develop

Needs Node.js 20 or newer.

```bash
npm install
npm run dev      # local dev server
npm test         # rules, physics and full AI-vs-AI games
npm run build    # static site in dist/
```

Built with [Three.js](https://threejs.org) and [Vite](https://vite.dev). Every model is built from code and every sound is synthesized with Web Audio, so there are no image, model or audio files to load besides the app icons and two fonts. No trackers, ads or network calls; a strict Content Security Policy only allows the game's own files.

### Project layout

```
src/game/      rules.js (scoring and faults), physics.js (ball flight), match.js (players, AI, rally flow), powers.js (energy and powers)
src/scene/     world (bayou, court, net), characters, crowd, ball, portraits
src/ui/        menus, character select, HUD, results
src/input.js   touch, mouse and keyboard
src/audio.js   synthesized sound effects
public/        PWA manifest, service worker (stamped with a per-build cache version), icons
```

## Deploy

The included GitHub Actions workflow tests and builds every push and pull request, and publishes `main` to GitHub Pages. Turn it on once under **Settings > Pages > Source: GitHub Actions**.

## License

MIT
