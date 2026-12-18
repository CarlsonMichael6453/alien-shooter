# Purchases (RevenueCat)

**The free release is the default.** It has no purchases, ads, trials or restore actions. The purchase adapter stays unloaded. Native builds can still read cached ownership on the device. The browser never connects to the store. The catalog below describes a possible later cosmetic update.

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

These are proposed US reference prices. Only the localized price returned by the store can appear on a purchase action. If a price is missing, the game hides that offer.

## RevenueCat entitlements

Create four entitlements and attach products like this:

| Entitlement id | Attached products |
|---|---|
| `ship_superpink` | `...ship.superpink`, `...bundle.allships` |
| `ship_festive` | `...ship.festive`, `...bundle.allships` |
| `ship_megadark` | `...ship.megadark`, `...bundle.allships` |
| `ship_all` | `...bundle.allships` |

The game reads only `customerInfo.entitlements.active`. `ship_all` is a safety net: even if the bundle is attached to nothing else, it still counts as owning every ship. Offerings are not needed. The app fetches the products by id and buys them directly, so no "default" offering has to exist (you can add one later).

## Build mode

Put public SDK keys in the appropriate EAS environment or a git-ignored `.env.local` file. Each `EXPO_PUBLIC_` field is readable in the final bundle. Never put private keys in these fields.

| `EXPO_PUBLIC_AZHUREL_STORE` | Behavior |
| --- | --- |
| unset, `off` or unrecognized | No SDK configuration, offers or restore actions, even with keys present |
| `test` | Development only, with a `test_` public key in `EXPO_PUBLIC_REVENUECAT_TEST_KEY`. Separate receipt cache |
| `live` | Native only, with an `appl_` key in `EXPO_PUBLIC_REVENUECAT_IOS_KEY` or a `goog_` key in `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` |

A missing or mismatched key disables the store. Use the real platform configuration with sandbox accounts in signed internal builds to test platform billing. Expo Go and mocks cannot validate a real transaction.

## Ownership and offers

- A single verified purchase unlocks its theme. The bundle unlocks all three. All paid themes use Classic gameplay stats.
- A player with any theme gets no bundle offer. The service rechecks ownership and the price before dispatching a purchase. Existing owners can select their themes offline from the saved native cache.
- A successful restore reconciles the entitlement list, including revocations. A failed restore keeps existing ownership. Cancellation and pending approval grant nothing. Only an active entitlement unlocks a theme.
- The free release keeps both test unlock flags false. A URL cannot grant ownership. A previous test selection without a valid unlock falls back to Classic while retaining saved scores and progress.
- The browser path and existing save keys stay unchanged. The development receipt cache uses a separate suffix.

## Native build

- `react-native-purchases` autolinks. **It is not an Expo Go feature for real purchases:** Expo Go runs it in Preview API mode (simulated, needs the Test Store key). Real App Store / Play purchases need a **development build** (`eas build --profile development`) or a preview/production build. `expo-dev-client` is installed for the development profile.
- No RevenueCat config plugin exists or is needed. `plugins/withAndroidLaunchMode.js` is our own small plugin: Expo's Android default `launchMode` is `singleTask`, which RevenueCat warns can cancel a Play purchase while the player confirms payment in another app. The plugin sets `singleTop`. Verified with `expo prebuild`.
- iOS needs the In-App Purchase capability. Apple enables it on new app ids by default and EAS registers the id, so no extra step is expected. Confirm on the first build.
- RevenueCat SDK 12 installs on iOS through Swift Package Manager only (Expo SDK 58 supports that as a preview). The other native libraries in the project still use CocoaPods, which RevenueCat says can coexist. This has not been compiled yet (no Mac or Apple account). If the first iOS EAS build fails at the RevenueCat step, pin `react-native-purchases` to version 11, which still uses CocoaPods.
- `ITSAppUsesNonExemptEncryption=false` is set in `app.config.ts` so each upload skips the export-compliance question.

## Tests

`npm test` covers the service with a mock RevenueCat: buy single, buy bundle, restore, nothing to restore, no-keys and web fallback, cancel, pending, already-owned, double-tap, store updates and refunds, offline saved ownership, and key selection.
