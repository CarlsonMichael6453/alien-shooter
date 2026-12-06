# Purchases (RevenueCat)

Azhurel sells three optional looks-only ships and a bundle. There are no ads and no product that removes ads. Premium ships change looks only (hull, shots, power-up styling). Handling and stats are identical.

## Where the code is

| File | Role |
|---|---|
| `src/game/premium.ts` | Product ids, entitlement ids, ownership rules (`hasEntitlement`, `bundleOffered`) |
| `src/purchases/service.ts` | The purchases service: buy, restore, prices, saved ownership. Pure TypeScript, unit tested with a mock |
| `src/purchases/sdk.native.ts` | RevenueCat adapter (`react-native-purchases`). Only bundled on iOS and Android |
| `src/purchases/sdk.ts` | Web stand-in. No store, so purchases stay off |
| `src/purchases/config.ts` | Reads the API keys from `EXPO_PUBLIC_REVENUECAT_*` |
| `src/purchases/index.ts` | The app's single service instance |
| `src/ui/Menus.tsx` (`ShipSelect`) | Buy sheet, bundle button, **Restore purchases** button |
| `plugins/withAndroidLaunchMode.js` | Expo config plugin, see "Native build" |

## Product ids (create these exactly, in all three places)

| What | Store product id | Type | Price |
|---|---|---|---|
| SuperPink | `com.koiflame.azhurel.ship.superpink` | Non-consumable (Apple) / One-time in-app product (Google) | $1.99 |
| Festive | `com.koiflame.azhurel.ship.festive` | same | $1.99 |
| MegaDark | `com.koiflame.azhurel.ship.megadark` | same | $1.99 |
| All three | `com.koiflame.azhurel.bundle.allships` | same | $3.99 |

The code asks the store for these ids. The price shown on a button is the store's own localized price. The game falls back to `$1.99` / `$3.99` only until the store answers.

## RevenueCat entitlements

Create four entitlements and attach products like this:

| Entitlement id | Attached products |
|---|---|
| `ship_superpink` | `...ship.superpink`, `...bundle.allships` |
| `ship_festive` | `...ship.festive`, `...bundle.allships` |
| `ship_megadark` | `...ship.megadark`, `...bundle.allships` |
| `ship_all` | `...bundle.allships` |

The game reads only `customerInfo.entitlements.active`. `ship_all` is a safety net: even if the bundle is attached to nothing else, it still counts as owning every ship. Offerings are not needed. The app fetches the products by id and buys them directly, so no "default" offering has to exist (you can add one later).

## Keys

- `EXPO_PUBLIC_REVENUECAT_IOS_KEY`: Apple app public key (`appl_...`)
- `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`: Google app public key (`goog_...`)
- `EXPO_PUBLIC_REVENUECAT_TEST_KEY`: optional Test Store key (`test_...`), used on both platforms when no platform key is set. Needed in Expo Go, where Apple and Google keys are refused.

Local builds: put them in `.env.local` (git-ignored; template in `.env.example`). Store builds: create the same names as EAS environment variables (`eas env:create`); `eas.json` profiles already point at the matching EAS environments. Expo inlines `EXPO_PUBLIC_*` values at bundle time. They are RevenueCat public keys, so they are visible inside the shipped app by design, but they are never committed.

No key, or web: the service is "off". Buy and Restore answer "Coming soon", nothing is granted, and the native store module is not even created. The GitHub Pages site always behaves this way (RevenueCat's web billing is not used).

## Behaviour

- **Buy single ship:** grants that ship, closes the sheet, selects the ship, shows "Unlocked. Thank you!".
- **Buy bundle:** one purchase, unlocks all three.
- **Owning some ships:** the bundle is only offered while the player owns **no** premium ship. Stores have no upgrade price for a non-consumable bundle, so a player with one ship would pay $3.99 for two new ships when buying them singly costs $3.98 (and with two owned, one costs $1.99). Hiding the bundle avoids a bad deal and any refund requests. Owning the bundle owns every ship, and the Buy buttons never appear for owned ships.
- **Restore purchases:** on iOS and Android the ship screen has a "Restore purchases" button (Apple requires it). It calls RevenueCat `restorePurchases`, then reports "Restored N ships." or "No purchases to restore.".
- **Cancel:** closing the store sheet shows nothing. **Pending** (Google "slow card", Apple Ask to Buy): "waiting for approval", and the ship unlocks when RevenueCat reports it. **Already owned** at purchase time turns into a restore.
- **Offline / refunds:** the owned list is saved on the device (`alien-shooter:purchases-owned`) so ships stay unlocked offline. Every time RevenueCat answers, its answer replaces the saved list, so a refund removes the ship. If the player's selected ship is no longer owned, the game switches back to Classic.
- **Saves:** existing storage keys and the web path `/alien-shooter/` are unchanged.
- **Test flags:** `TEST_BUILD_UNLOCK_SHIPS` and `TEST_BUILD_UNLOCK_CAMPAIGN` in `src/game/testBuild.ts` are untouched. While `TEST_BUILD_UNLOCK_SHIPS` is true every ship is selectable, so the Buy sheet never shows. Flip both to false only right before submission (see `docs/LAUNCH_CHECKLIST.md`).

## Native build

- `react-native-purchases` autolinks. **It is not an Expo Go feature for real purchases:** Expo Go runs it in Preview API mode (simulated, needs the Test Store key). Real App Store / Play purchases need a **development build** (`eas build --profile development`) or a preview/production build. `expo-dev-client` is installed for the development profile.
- No RevenueCat config plugin exists or is needed. `plugins/withAndroidLaunchMode.js` is our own small plugin: Expo's Android default `launchMode` is `singleTask`, which RevenueCat warns can cancel a Play purchase while the player confirms payment in another app. The plugin sets `singleTop`. Verified with `expo prebuild`.
- iOS needs the In-App Purchase capability. Apple enables it on new app ids by default and EAS registers the id, so no extra step is expected. Confirm on the first build.
- RevenueCat SDK 12 installs on iOS through Swift Package Manager only (Expo SDK 58 supports that as a preview). The other native libraries in the project still use CocoaPods, which RevenueCat says can coexist. This has not been compiled yet (no Mac or Apple account). If the first iOS EAS build fails at the RevenueCat step, pin `react-native-purchases` to version 11, which still uses CocoaPods.
- `ITSAppUsesNonExemptEncryption=false` is set in `app.config.ts` so each upload skips the export-compliance question.

## Tests

`npm test` covers the service with a mock RevenueCat: buy single, buy bundle, restore, nothing to restore, no-keys and web fallback, cancel, pending, already-owned, double-tap, store updates and refunds, offline saved ownership, and key selection.
