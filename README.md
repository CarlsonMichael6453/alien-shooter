# Azhurel

A portrait arcade shooter with a story campaign, six looping worlds in Endless and a new seeded challenge each local day. The free build has no ads, checkout, player account or gameplay analytics. [Play the published web version](https://carlsonmichael6453.github.io/alien-shooter/). Changes on branches reach the site only after a merge and Pages deployment.

## Original soundtrack

This build contains 14 user-provided original tracks, including the quiet opening transmission and an alternate regular boss theme. The existing music slider controls them independently of sound effects. On the web, browser autoplay policy may require a tap or keypress. Tap anywhere on the title, or use the temporary Tap to enable sound action; no menu selection is needed. Saved mute and volume settings are respected.

| Scene | Track |
| --- | --- |
| Title and hangar | Cosmic Frontier |
| Opening archive, incoming transmission and Vera briefing | Mysterious Transmission (quiet mix) |
| Breakout | Neon Breach |
| Cinder Reach | Alien Forge |
| Rosefall | Neon Bloom |
| Tidehollow | Abyssal Current |
| The Shatter Belt | Asteroid Drift |
| Hollow Drift | Hollow Drift |
| Rime Expanse | Frozen Velocity |
| Umbral Deep | Sector Breach |
| Breakout, Cinder Reach, Tidehollow and Rime Expanse bosses and mini-bosses | Abyssal Core |
| Rosefall, Hollow Drift and Umbral Deep bosses and mini-bosses | Nebula Overlord |
| All seven stages of the Azhurel fight | Final Confrontation |
| Closing credits | Quiet Horizons |

The six sector tracks also follow their worlds in Endless and Daily. The final fight uses one continuous recording through its phase changes. Quiet Horizons plays once and may finish after the Main Menu button appears.

The 14 active, owner-supplied Flow Music WAVs were converted to stereo AAC at 48 kHz and 192 kbps, matched to about −16 LUFS. Thirteen looping cues skip low-level intros/outros and use a short circular overlap; most of each original recording remains intact. The credits track retains its ending. The web player fades between cue changes, keeping the finale continuous across phases. See docs/soundtrack-manifest.json for source/asset hashes, edit points and decode measurements. The game reads them from `assets/soundtrack`. The offline synth renderer still owns `assets/audio` and the generated effects manifest. Regenerating those files leaves the new tracks intact.

The source WAVs are not checked in. The original generated recordings (and provider generation/license records) remain with the owner. To reproducibly re-edit the 12 base scene recordings, compile scripts/encode-soundtrack-windows.cpp with MSVC C++17 and the Windows SDK Media Foundation libraries (mfplat, mfreadwrite, mfuuid, ole32); run scripts/prepare-soundtrack.cjs with the WAV master directory, a separate scratch directory, and the encoder executable. The two added cues and the replacement Hollow Drift recording were edited with the same 216 ms circular overlap and encoded using FFmpeg AAC; their source hashes, edit points, decoded measurements and output hashes are recorded in the manifest. Preserve the two added cue entries and the retired Search and Seize provenance when using the Windows preparation script. Search and Seize is no longer bundled in this review; its original recording remains unchanged in the repository assets and Git history, and the attribution is preserved in the manifest. The manifest records the exact edit and output bytes. The actual browser checks run on an Expo web export with npm run test:soundtrack and Chrome (CHROME_PATH), in addition to unit tests. Physical phone playback and a by-ear musical review remain separate checks.

## Play

- Drag to move. Hold the fire button to shoot and lift to stop. A second finger can hold fire while you steer. Use Settings to swap sides, use a joystick, edit the HUD or move the buttons. Press Pause to take a break. On a computer use WASD or arrow keys, Space to fire, and 1–3 for power-ups. Menus also support keyboard and controller navigation.
- Regular Endless starts with 200 rounds. Collect boxes worth 50, 100 or 200 rounds. Once doubled, those refills give 100, 200 or 400. At 30 rounds or fewer a halo marks the nearest visible refill in regular Endless and boss practice. Daily has its own rules.
- Collect a power-up, then tap the stored icon when you need it. The first playable run in any mode walks through steering, lining up a shot, firing, refilling (when required) and using a power-up. It does not repeat on later runs; Settings offers controls and explicit Replay tutorial.
- Each Endless world has a mini-boss on the third wave and a boss on the sixth. The next loop starts after wave 36. Boss practice becomes available when you encounter a boss in ordinary Endless. Practice starts with a fresh loadout, ends after the fight and saves no score, streak or unlock.
- Daily gives every pilot the same seed, rule set, opening world, drop stream and upgrade choices for a given date. Ship perks and injected tutorial pickups are disabled; first-run guidance observes normal activity. The attempt stays on the date it started. A retry after local midnight uses the new challenge.
- Campaign opens with the story and Breakout on a fresh save. Continue resumes the last checkpoint. Each of six sectors saves at the start, after the mini-boss and before the boss. The asteroid belt and all seven finale stages have checkpoints too. A loss at a sector boss or finale stage eases that encounter. Starting over replaces the checkpoint and keeps unlocked destinations.

| Ship | Earn with either mark | Endless perk |
| --- | --- | --- |
| Classic | Available at launch | Standard |
| Ember | 2,500 points or wave 4 | Fires 10% faster |
| Violet | 8,000 points or wave 7 | Pulls nearby pickups |
| Gold | 15,000 points or wave 10 | Starts with a shield |

Scores, unlocks, streaks and settings stay on this device. Clearing browser data or removing the app can lose them. Feedback drafts a private email that you can review and choose to send.

## Run it on the web

```bash
npm install
npx expo start --web
```

The dev server ignores the GitHub Pages base path, so open the URL Expo prints (usually `http://localhost:8081`).

To preview the production export the way GitHub Pages serves it:

```bash
npm run export:web
npm run preview:web
```

Then open `http://127.0.0.1:4173/alien-shooter/`.

## Run it in Expo Go

This project is Expo SDK 58. Install Expo Go that matches SDK 58, then:

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go on the same Wi-Fi. The phone stays in portrait. Controls are the same two-finger scheme as the website.

`@shopify/react-native-skia` draws the native game and is included in the Expo Go build for this SDK, so you do not need a custom dev client for the demo.

## GitHub Pages

Pushes to `main` run `.github/workflows/pages.yml`. The workflow typechecks, runs the unit tests, exports the web build, and publishes `dist/` to GitHub Pages.

The site is hosted under `/alien-shooter/`. `experiments.baseUrl` in `app.config.ts` is `/alien-shooter`, and `scripts/patch-web-export.js` locks the viewport so the mobile browser does not scroll or pinch-zoom over the game.

Pages has to use **GitHub Actions** as its source (Settings → Pages → Build and deployment → Source). The deploy job only runs from `main`.

## Verify the free build

Use Node 22.13 or newer. The lockfile pins the browser runner. Fetch its matching WebKit revision with `./node_modules/.bin/playwright-core install webkit`. Set `CHROME_PATH` to a local Chrome or Chromium executable. After `npm ci`, run the first four commands, leave the preview listening, then run the remaining checks in another terminal.

```bash
npm test
npm run typecheck
npm run export:web
PORT=4176 npm run preview:web

export PORT=4176
export POWER_URL='http://127.0.0.1:4176/alien-shooter/?debug=1'
export PAD_URL="$POWER_URL"
npm run test:release
npm run test:practice
npm run test:gear
npm run test:touch
npm run test:webkit
npm run test:power
npm run test:pad
npm run test:credits
node scripts/screen-text-check.cjs
node scripts/credits-perf.cjs
```

`test:release` uses a normal build with no test marker at 320 × 568 and 390 × 664 in Chromium and WebKit. It checks the title, settings, editors, hangar, campaign gates and saved progress. `test:practice` uses a local-only driver to accelerate boss encounters, cross midnight and check the saved results. Query parameters alone do not turn on QA commands or unlock content. See [release checks](docs/LAUNCH_CHECKLIST.md) and [the optional store plan](docs/PURCHASES.md).
