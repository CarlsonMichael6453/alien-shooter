# Store prep

Ship the free build with no ads, prices, checkout or purchase promotions. Keep the current public path and application identifiers. See the [launch checklist](docs/LAUNCH_CHECKLIST.md) for free release checks and the separate [cosmetic upgrade plan](docs/PURCHASES.md).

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

Run `npm run export:web` and `npm run preview:web`. In a second terminal set `CHROME_PATH` to the Chrome executable and run `npm run store:shots`. This captures the free web build using ordinary controls, starting with a fresh browser profile. `STORE_WIDTH` and `STORE_HEIGHT` set the desired output dimensions in pixels, e.g. 1290 × 2796 or 1080 × 1920. Review the images in `store-shots/`. Confirm required device sizes in each store and use the matching signed build for final native listing screenshots.
