# Alien Shooter

Expo SDK 58 game. One screen, no router. Read the versioned Expo docs before changing Expo APIs.

- Game simulation is pure TypeScript in `src/game/` and is covered by `npm test`.
- Web draws with a canvas (`src/render/GameCanvas.web.tsx`) and listens to real touch events so two fingers work. Scroll and pinch-zoom are disabled.
- iOS and Android draw with `@shopify/react-native-skia`, which ships in Expo Go for this SDK.
- Web export uses `experiments.baseUrl` `/alien-shooter` for GitHub Pages. Do not drop that when changing `app.config.ts`.
- `npx expo install` for SDK packages. `npm test` and `npm run typecheck` before finishing.
- Sound: web synthesizes with WebAudio (`src/audio/arcade.ts`). iOS and Android have no WebAudio, so `src/audio/engine.native.ts` plays the same sounds rendered to `assets/audio/*.m4a` with expo-audio. After changing any sound or theme in `src/audio`, run `node scripts/render-native-audio.cjs` (needs Chrome and ffmpeg) and commit the regenerated files and `src/audio/nativeAssets.ts`. Game code imports `audio` from `src/audio/engine`.
- Sound layout: the simulation only counts sound moments (`GameState.cues`); `src/ui/syncAudio.ts` turns them into sounds on every platform. Effect voices are in `src/audio/sfx.ts` (names and spacing in `effects.ts`); music is composed in `src/audio/scores.ts` (notation in `songs.ts`). Levels are set by measurement: everything meets a master gain, limiter and -1.5 dBFS ceiling in `arcade.ts`.
- Text on screen: text typed between two tags is shown exactly as typed, so a line break or any other escape goes in braces (`{'GAME\nOVER'}`). `src/ui/screenText.test.ts` checks the source for this, and `scripts/screen-text-check.cjs` reads the words on every screen of the web build on each pull request.
- Daily challenge: every date of the year has its own run in `src/game/dailyCalendarData.ts` (366 entries: a name, a start world and a few rules from `src/game/runRules.ts`). That file is generated: edit the tables in `scripts/build-daily-calendar.ts` (fixed dates, season events, the signature rules for ordinary days) and run `npx tsx scripts/build-daily-calendar.ts`. Regular Endless plays by `PLAIN_RULES`, so a rule hook must do nothing there. The date still seeds ships, drops and upgrade cards.
