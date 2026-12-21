# Azhurel release checks

The first release is free. Keep `EXPO_PUBLIC_AZHUREL_STORE=off` and both test flags false. The app identifiers remain `com.koiflame.azhurel` and the web path remains `/alien-shooter/`.

## Free build

- [ ] Confirm the publisher, signing accounts, app records, Expo project, supported devices, age rating, artwork and music rights. Check the applicable Play testing requirements for this account.
- [ ] Save the commit, build identifiers and test results. Use `npm ci`, `npm test`, `npm run typecheck` and the exported-browser checks in [README](../README.md). Check that URL switches, an old test session and keys alone cannot enable the store or skip progression.
- [ ] Fresh install shows Classic, three earned ships and Campaign with the intro. Check both unlock paths for each ship. Upgrade a beta save and keep scores, streaks, layout and earned ships. Confirm the selected ship falls back safely if unavailable.
- [ ] On signed iOS and Android builds, use a small phone and a larger notched phone. Check both handedness settings, steering plus fire plus a third tap, the laser, joystick, controller, HUD editors, settings, system back, pause, background, audio, vibration, orientation, reduced motion and safe areas.
- [ ] From a fresh save play the intro, Breakout, six sectors, asteroid belt, seven Vera stages, ending and credits. Verify Retry, force-close and Continue at each checkpoint. Test replay and cancel or accept New Campaign. Confirm unlocked routes stay open. Automated encounter tests intentionally clear regular enemies and cannot establish human difficulty.
- [ ] Check the daily title, attempt count, unlocks, medals, cosmetic trails, a session crossing local midnight and the next retry. Compare the same date across different ships. Practice must leave the profile, boards and feedback prompt unchanged.
- [ ] Watch ten first-time players for three runs each, with consent. Record the first voluntary refill, seconds without ammo, first boss, retries and whether they understand their loss. Adjust supply or damage only after reviewing this evidence.
- [ ] Verify local-only saves, opt-in feedback drafts and network traffic. Compare device behavior with the published support and privacy pages, SDK disclosures and store forms. Test the support inbox independently.
- [ ] Approve the icon, description, screenshots, age ratings and review notes. Use the actual release on the listed devices. Stage an internal release first and repeat the upgrade checks. Review crashes, saves and player feedback before widening distribution.

## Optional cosmetic update

The following tasks apply only to a future paid release. Leave them out of the free submission.

- [ ] Confirm the paid boundary and pricing, store contracts, merchant setup, bank and tax information. Create the RevenueCat project and update the privacy policy, in-game privacy text, support information and store disclosures before enabling any store traffic.
- [ ] Read [PURCHASES.md](PURCHASES.md) for the entitlement mapping, key selection and store modes. Set the platform-specific public keys only in the appropriate build environment.
- [ ] Use store sandbox accounts on both operating systems. Test each theme, the bundle, single then bundle suppression, repeated taps, pending approval, cancellation, interrupted payment, offline use, restore, account changes, reinstall, refund and revocation. Verify that only appearance changes.
- [ ] Review localized prices on-device and attach the correct products and screenshots to the paid update for store review.

### Apple products
- [ ] Create the app with bundle id `com.koiflame.azhurel` (register the id first if EAS has not).
- [ ] Monetization > In-App Purchases: four **Non-Consumable** products:
  `com.koiflame.azhurel.ship.superpink` ($1.99), `com.koiflame.azhurel.ship.festive` ($1.99), `com.koiflame.azhurel.ship.megadark` ($1.99), `com.koiflame.azhurel.bundle.allships` ($3.99).
- [ ] For each: display name, description, price tier, and a review screenshot (the ship screen). Each must reach "Ready to Submit". The first purchases go to review together with the first app version.
- [ ] Create an **In-App Purchase key** (Users and Access > Integrations > In-App Purchase) and keep the `.p8`, Key ID, and Issuer ID for RevenueCat.
- [ ] Optional: join the App Store Small Business Program (15% instead of 30%).

### Google products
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
