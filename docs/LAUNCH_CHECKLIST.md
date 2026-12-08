# Azhurel launch checklist

Publisher: KoiFlame Studios (koiflame.com). App id (iOS and Android): `com.koiflame.azhurel`. Display name: Azhurel.
Items marked **Michael** need his accounts, money, or sign-off. Everything else is already in the repo or is a code change an agent can make once the account exists.

## 1. Accounts (Michael)

- [ ] **Apple Developer Program**: enroll as KoiFlame Studios (an organization needs a D-U-N-S number and can take days; an individual account is faster but shows his personal name as the seller). $99 / year.
- [ ] **Google Play Console**: $25 one-time. Choose an **organization** account if possible: a new *personal* account must run a closed test with at least 12 testers for 14 days in a row before it can publish publicly. Start that clock early if personal.
- [ ] **RevenueCat**: free account at revenuecat.com, create a project named Azhurel.
- [ ] **Expo / EAS**: `eas login`, then `eas init` in the repo so the project gets an EAS project id (`eas.json` is only a profile skeleton).
- [ ] Apple **Paid Applications Agreement**, bank account, and tax forms (App Store Connect > Business). In-app purchases do not work until these are active. Google Play needs a payments profile (merchant account) the same way.

## 2. Create the products (Michael, or an agent given access)

Exact ids, entitlement mapping, and behaviour are in `docs/PURCHASES.md`.

### App Store Connect
- [ ] Create the app with bundle id `com.koiflame.azhurel` (register the id first if EAS has not).
- [ ] Monetization > In-App Purchases: four **Non-Consumable** products:
  `com.koiflame.azhurel.ship.superpink` ($1.99), `com.koiflame.azhurel.ship.festive` ($1.99), `com.koiflame.azhurel.ship.megadark` ($1.99), `com.koiflame.azhurel.bundle.allships` ($3.99).
- [ ] For each: display name, description, price tier, and a review screenshot (the ship screen). Each must reach "Ready to Submit". The first purchases go to review together with the first app version.
- [ ] Create an **In-App Purchase key** (Users and Access > Integrations > In-App Purchase) and keep the `.p8`, Key ID, and Issuer ID for RevenueCat.
- [ ] Optional: join the App Store Small Business Program (15% instead of 30%).

### Google Play Console
- [ ] Create the app with package `com.koiflame.azhurel`.
- [ ] Upload a first build to the internal testing track (Play only lets you create products once a build with the billing permission is uploaded; the RevenueCat SDK adds that permission).
- [ ] Monetize > Products > In-app products: the same four ids, each active, with the same prices.
- [ ] Create a service account with Play access and give RevenueCat its JSON key (RevenueCat's Google setup guide lists the exact permissions).
- [ ] Add testers' Gmail addresses under License testing so test purchases are free.

### RevenueCat
- [ ] Add the iOS app (bundle id + the `.p8` key) and the Android app (package + service-account JSON).
- [ ] Add the four products to each app, matching the ids above.
- [ ] Create four entitlements and attach products as in `docs/PURCHASES.md` (the bundle is attached to all four).
- [ ] Copy the two **public SDK keys** (`appl_...`, `goog_...`).
- [ ] Optional: a Test Store key lets you test before the Apple/Google products are approved.

## 3. Put the keys in the build (never commit them)

- [ ] Local dev: copy `.env.example` to `.env.local` and fill the keys.
- [ ] EAS: `eas env:create --environment production --name EXPO_PUBLIC_REVENUECAT_IOS_KEY --value appl_...` and the same for `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (repeat for `preview` and `development`).
- [ ] Without keys the app still builds and Buy shows "Coming soon". A store build that shows "Coming soon" means the key is missing from that EAS environment.

## 4. Flip the test flags (right before submission, not earlier)

In `src/game/testBuild.ts`:

- [ ] `TEST_BUILD_UNLOCK_SHIPS = false`: paid ships are locked until bought, Buy sheet appears.
- [ ] `TEST_BUILD_UNLOCK_CAMPAIGN = false`: campaign sectors lock behind progress again.
- [ ] Update the assertions in `src/game/premium.test.ts` that expect `true`, then run `npm test`.
- [ ] Rebuild and re-test purchases on a real device with flags off (with them on you can never reach the Buy sheet).

## 5. Test purchases on real phones

- [ ] Build a development or preview build: `eas build --profile preview --platform ios` / `android` (Expo Go cannot make real purchases).
- [ ] iOS: sign in to a **Sandbox** Apple account (Settings > Developer), buy each ship and the bundle.
- [ ] Android: install from the internal testing track on a license-tester account, buy each ship and the bundle.
- [ ] Check: single ship unlocks and selects itself; bundle unlocks all three; bundle button disappears once any ship is owned; Buy sheet shows the real localized price; cancelling the sheet shows nothing.
- [ ] Delete and reinstall the app, tap **Restore purchases**: ships come back. Test on a second device with the same store account.
- [ ] Airplane mode: owned ships still selectable offline.
- [ ] Refund one sandbox purchase in RevenueCat and confirm the ship locks again after the next launch.

## 6. Store listing (Michael approves)

- [x] Privacy policy and support pages are written (`public/privacy.html`, `public/support.html`, live under `/alien-shooter/`) with the contact email. The in-game Privacy screen names the publisher, the policy address and the contact email (`src/config.ts`).
- [ ] Decide whether to host copies of the privacy and support pages on koiflame.com. If the address changes, update `PRIVACY_URL` in `src/config.ts`.
- [x] Support email: `FEEDBACK_EMAIL` in `src/config.ts` is the address Michael confirmed (December 7, 2026). It is also on both pages.
- [ ] Age rating questionnaires (Apple and Google), category, description, keywords.
- [ ] Screenshots (iPhone 6.7" 1290x2796, 6.5" 1284x2778, Android 1080x1920): `npm run store:shots`.
- [ ] App Store preview video, 15-30 seconds, cut from the trailer.
- [ ] Approve the app icon (`assets/icon.png`).
- [ ] App Privacy ("nutrition label") on Apple and Data safety on Google: purchase history is handled by RevenueCat (not linked to identity, no accounts, no ads, no analytics).

## 7. Other launch blockers (tracked elsewhere)

- [x] Sound in the phone apps: iOS and Android play the game's own sounds from rendered files (`src/audio/engine.native.ts`).
- [ ] Real-phone play-through before public release.

## 8. Submit

- [ ] `eas build --profile production --platform all`, then `eas submit` (needs the Apple Team ID / App Store Connect app, and the Play service-account key for EAS Submit).
- [ ] Apple: attach the four in-app purchases to the version before "Submit for Review".
- [ ] Release only after both stores approve, or stage the rollout.
