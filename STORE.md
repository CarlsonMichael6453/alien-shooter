# Store prep

This game has no ads. Do not add an ad SDK, an ad placeholder, or a product that removes ads. Monetization is optional premium ships only: SuperPink, Festive, and MegaDark at $1.99 each, or all three for $3.99. Purchases are built on RevenueCat (`docs/PURCHASES.md`) and stay off until the API keys exist. The step-by-step launch list is `docs/LAUNCH_CHECKLIST.md`.



The native listing is not final. `eas.json` is a profile skeleton until `eas init` runs. The public site is published from `main`.

## Still needed before a store submit

- App display name: Azhurel (set). Publisher: KoiFlame Studios.
- Bundle id and Android application id: `com.koiflame.azhurel` (set in `app.config.ts`).
- Apple Team ID and an App Store Connect app.
- A Google Play Console app and a service account for EAS Submit.
- `eas init` so the project has an EAS project id. `eas.json` is only the build profile skeleton.
- Privacy policy and support pages are written (`public/privacy.html`, `public/support.html`; live at `/alien-shooter/privacy.html` and `/alien-shooter/support.html`). The contact email is set; no mailing address is listed.
- The feedback address in `src/config.ts` is the one Michael confirmed on December 7, 2026. The same address is the contact on the privacy and support pages and on the in-game Privacy screen.
- Age rating, category, and the store description.
- Approval of `assets/icon.png` (1024, original 2D ship on a glossy badge).

## Screenshots

`npm run store:shots` serves the web export and writes phone captures to `store-shots/`. Store listings usually want:

- iPhone 6.7 inch: 1290×2796
- iPhone 6.5 inch: 1284×2778
- Android phone: 1080×1920

Run the script with `STORE_WIDTH` and `STORE_HEIGHT` to match a listing. The script opens the menu, pause, tutorial, high scores, and ship select through the `?debug=1` hook.
