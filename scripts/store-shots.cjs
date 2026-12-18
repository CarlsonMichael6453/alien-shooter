// Run a preview of the web export first. Use a fresh browser context and the
// same controls as a player. Never seed scores, grant ships, or enable QA.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');

const base = process.env.STORE_URL || 'http://127.0.0.1:' + (process.env.PORT || 4173) + '/alien-shooter/';
const out = path.resolve(process.env.STORE_OUT || 'store-shots');
const width = Number(process.env.STORE_WIDTH || 1170);
const height = Number(process.env.STORE_HEIGHT || 2532);
const scale = [3, 2, 1].find((n) => width / n >= 320 && width % n === 0 && height % n === 0);

async function main() {
  if (!scale || height < width) throw Error('Choose a portrait image at least 320 pixels wide.');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: width / scale, height: height / scale },
      deviceScaleFactor: scale,
      isMobile: true,
      hasTouch: true,
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    const photo = async (name, visible) => {
      await button(visible).waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.screenshot({ path: path.join(out, name + '.png') });
    };
    await page.goto(base, { waitUntil: 'networkidle' });
    if (await page.evaluate(() => !!window.__ALIEN__)) throw Error('Expected a free release build.');
    await photo('menu', 'Endless');
    await button('Ships').tap();
    await photo('ships', 'Classic');
    await button('CLOSE').tap();
    await button('High scores').tap();
    await photo('scores', 'CLOSE');
    await button('CLOSE').tap();
    await button('Endless').tap();
    await page.getByText('Drag to move', { exact: true }).waitFor();
    await photo('tutorial', 'Pause');
    await button('Pause').tap();
    await photo('pause', 'Resume');
    console.log(out);
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
