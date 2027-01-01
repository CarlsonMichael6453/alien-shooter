/**
 * Production-path checks. Unlike the input harness these pages intentionally
 * have no QA marker, even with a test URL and session left over from a beta.
 * Run npm run export:web, npm run preview:web, then npm run test:release.
 */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit } = require('playwright-core');
const root = process.env.RELEASE_URL || 'http://127.0.0.1:' + (process.env.PORT || 4173) + '/alien-shooter/';
const url = root + '?debug=1&debugTouch=1&unlockAll=1&unlockCampaign=1&startScore=20000&sector=finale';
const key = 'alien-shooter:profile';

async function check(browser, engine, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const tap = (name) => button(name).tap();
  const visible = (name) => button(name).waitFor({ state: 'visible' });
  const text = () => page.locator('body').innerText();
  const shot = async (name) => {
    if (process.env.ARTIFACTS_DIR) await page.screenshot({ path: path.join(process.env.ARTIFACTS_DIR, engine + '-' + height + '-' + name + '.png') });
  };
  async function fixed(name) {
    await visible(name);
    const box = await button(name).boundingBox();
    assert.ok(box && box.y >= 12 && box.y + box.height <= height - 12, name + ' is outside the safe area ' + JSON.stringify(box));
    assert.ok(await button(name).evaluate((node) => {
      const r = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), name + ' is obscured');
  }

  try {
    await page.addInitScript(() => sessionStorage.setItem('alien-shooter:test-mode', '1'));
    await page.goto(url, { waitUntil: 'networkidle' });
    await visible('Endless');
    assert.equal(await page.evaluate(() => !!window.__ALIEN__ || !!document.querySelector('#alien-touch-debug')), false);
    assert.doesNotMatch(await text(), /TEST MODE|Boss practice/);
    await fixed('Settings');
    await fixed('Privacy');
    await shot('title');
    await tap('Ships');
    await visible('Classic');
    assert.doesNotMatch(await text(), /SuperPink|Festive|MegaDark|All three|Restore purchases|Coming soon|\$\d/i);
    assert.match(await text(), /Score 2,500 or wave 4/);
    await fixed('CLOSE');
    await shot('hangar');
    await tap('Gold');
    assert.equal(await button('Classic').getAttribute('aria-selected'), 'true');
    await fixed('CLOSE');
    await tap('CLOSE');
    await tap('Campaign');
    await page.getByRole('button',{name:/^(Reveal full text|Continue to transmission)$/}).waitFor();
    await shot('intro');
    if (height === 568) {
      if (await button('Reveal full text').isVisible()) await tap('Reveal full text');
      await tap('Continue to transmission');
      await page.getByRole('button',{name:/^(Reveal full message|Continue|To the ship)$/}).waitFor();
      for (let i = 0; i < 24; i++) {
        const next = page.getByRole('button',{name:/^(Reveal full message|Continue|To the ship)$/});
        if (!(await next.isVisible())) break;
        await next.tap();
      }
      await visible('Pause');
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('alien-shooter:campaign-checkpoint') || '{}').kind === 'breakout');
      await shot('breakout');
      // Relaunch while still inside the first escape, before any world has been earned.
      await page.reload({ waitUntil: 'networkidle' });
      await tap('Campaign');
      await visible('Continue');
      assert.match(await text(), /Cinder Reach locked/);
      await tap('New Campaign');
      await visible('Start over');
      await tap('Start over');
      await page.getByRole('button',{name:/^(Reveal full text|Continue to transmission)$/}).waitFor();
      await page.waitForFunction(() => !localStorage.getItem('alien-shooter:campaign-checkpoint'));
    }
    await page.keyboard.press('Escape');
    await visible('Endless');

    await tap('Settings');
    await fixed('Close');
    await shot('settings');
    await tap('Edit HUD');
    await visible('Done');
    await tap('Done');
    await fixed('Close');
    await tap('Edit button layout');
    await tap('Done');
    await fixed('Close');
    await tap('Close');
    await tap('Endless');
    await visible('Pause');
    assert.doesNotMatch(await text(), /20,000|20000|TEST MODE/);
    await shot('first-run');
    await tap('Pause');
    await visible('Resume');
    await tap('Settings');
    await fixed('Back');
    await tap('Back');
    await tap('Resume');
    await tap('Pause');
    await tap('Quit to menu');
    await visible('Endless');

    // Simulate an update from a test pilot who selected a premium ship.
    await page.evaluate((key) => {
      localStorage.setItem(key, JSON.stringify({ shipId: 'megadark', bestScore: 2500, bestWave: 4, lastBossWave: 3 }));
      localStorage.setItem('alien-shooter:campaign-checkpoint', JSON.stringify({ kind: 'breakout', sector: 0, score: 100, wave: 1, lives: 3, shieldHits: 0, ammo: 200 }));
    }, key);
    await page.reload({ waitUntil: 'networkidle' });
    await visible('Boss practice');
    const migrated = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    assert.equal(migrated.shipId, 'classic');
    assert.equal(migrated.bestScore, 2500);
    await tap('Ships');
    await tap('Ember');
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).shipId === 'ember', key);
    if (await button('CLOSE').isVisible()) await tap('CLOSE');
    await tap('Campaign');
    await visible('Continue');
    assert.match(await text(), /Cinder Reach locked/);
    await shot('checkpoint');
    await tap('Continue');
    await visible('Pause');
    await tap('Pause');
    await tap('Quit to menu');
    await visible('Boss practice');
    const saved = await page.evaluate(() => Object.entries(localStorage).sort());
    await tap('Boss practice');
    await visible('Pause');
    assert.match(await text(), /EMBER SMITH/i);
    await shot('practice');
    await tap('Pause');
    await tap('Quit to menu');
    await visible('Boss practice');
    assert.deepEqual(await page.evaluate(() => Object.entries(localStorage).sort()), saved);
    assert.deepEqual(errors, []);
    console.log(engine, width, height, 'release, settings, input, campaign, update and practice passed');
  } catch (error) {
    await shot('error');
    console.error(engine, width, height, (await text()).slice(0, 640), errors);
    throw error;
  } finally {
    await page.close();
  }
}

async function main() {
  for (const engine of (process.env.ENGINES || 'chromium webkit').split(' ')) {
    const options = engine === 'chromium' ? { executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome' } : {};
    const browser = await (engine === 'chromium' ? chromium : webkit).launch({ headless: true, ...options });
    try {
      await check(browser, engine, 390, 664);
      await check(browser, engine, 320, 568);
    } finally {
      await browser.close();
    }
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
