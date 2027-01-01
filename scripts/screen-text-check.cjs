/**
 * Reads the words on every screen of the real web build and fails on text that is shown
 * as typed instead of as meant: a stray backslash ("GAME\nOVER" sat on the game-over card
 * for weeks), "undefined", "NaN", "[object Object]", a brace or an HTML code.
 *   npm run export:web && PORT=4176 node scripts/preview-web.js &
 *   SCREENS_URL=http://127.0.0.1:4176/alien-shooter/ node scripts/screen-text-check.cjs
 * It prints what each screen says, so the log doubles as a proofreading sheet.
 */
const { chromium, devices } = require('playwright-core');

const root = process.env.SCREENS_URL || process.env.CREDITS_URL || 'http://127.0.0.1:4176/alien-shooter/';
const url = `${root}${root.includes('?') ? '&' : '?'}debug=1`;

const BAD = [
  [/\\/, 'a backslash'],
  [/\bundefined\b/, '"undefined"'],
  [/\bNaN\b/, '"NaN"'],
  [/\[object /, '"[object ...]"'],
  [/\bnull\b/, '"null"'],
  [/[{}]/, 'a brace'],
  [/&(amp|lt|gt|quot|nbsp|#\d+);/, 'an HTML code'],
];

const seen = [];
const problems = [];

function clean(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

async function read(page, name) {
  await page.waitForTimeout(250);
  const text = clean(await page.evaluate(() => document.body.innerText));
  seen.push({ name, text });
  if (!text) problems.push(`${name}: no text on screen`);
  for (const [pattern, what] of BAD) {
    const hit = text.split('\n').find((line) => pattern.test(line));
    if (hit) problems.push(`${name}: shows ${what} in "${hit}"`);
  }
  return text;
}

/** Wait until the screen shows the marker (or any one of several). */
async function has(page, marker, timeout = 5000) {
  const needles = Array.isArray(marker) ? marker : [marker];
  try {
    await page.waitForFunction((list) => list.some((needle) => document.body.innerText.includes(needle)), needles, { timeout });
    return true;
  } catch {
    return false;
  }
}

/** Open a screen, read it, close it. A screen that does not open is a problem of its own. */
async function screen(page, name, open, marker, close) {
  try {
    await open();
    if (!(await has(page, marker))) {
      problems.push(`${name}: did not open (no "${[].concat(marker).join('" or "')}" on screen)`);
      await read(page, `${name} (did not open)`);
    } else {
      await read(page, name);
    }
  } catch (error) {
    problems.push(`${name}: ${String(error && error.message ? error.message : error).split('\n')[0]}`);
  }
  try {
    if (close) await close();
  } catch (error) {
    problems.push(`${name}: could not close (${String(error && error.message ? error.message : error).split('\n')[0]})`);
  }
  await page.waitForTimeout(150);
}

async function fresh(page) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'alien-shooter:profile',
      JSON.stringify({
        scores: [
          { score: 12840, wave: 9, at: 1 },
          { score: 6420, wave: 6, at: 2 },
        ],
        bestScore: 12840,
        bestWave: 9,
        shipId: 'classic',
      }),
    );
    // The first-run prompts are checked by other scripts; here they would sit over the screens.
    localStorage.setItem('alien-shooter:tutorial', JSON.stringify({ moved: true, fired: true, power: true }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ALIEN__);
  await page.waitForTimeout(400);
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    headless: true,
    args: ['--use-gl=angle', '--ignore-gpu-blocklist'],
  });
  const viewport = devices['iPhone 13'].viewport;
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await require('./local-qa.cjs')(page);
  // An error thrown while a screen is open is a bug whatever the screen says.
  page.on('pageerror', (error) => problems.push(`script error: ${String(error).split('\n')[0]}`));
  const hook = (call) => page.evaluate(call);
  const closeUi = () => hook(() => window.__ALIEN__.closeUi());

  await fresh(page);
  await screen(page, 'Main menu', async () => {}, 'AZHUREL');
  await screen(page, 'Ships', () => hook(() => window.__ALIEN__.openShips()), 'HANGAR', closeUi);
  await screen(page, 'High scores', () => hook(() => window.__ALIEN__.openScores()), 'HIGH SCORES', closeUi);
  await screen(page, 'Settings', () => hook(() => window.__ALIEN__.openSettings()), 'SETTINGS', closeUi);
  await screen(page, 'HUD editor', () => hook(() => window.__ALIEN__.openEditor()), 'Opacity', closeUi);
  await screen(page, 'Privacy', () => page.getByRole('button', { name: 'Privacy', exact: true }).tap(), 'PRIVACY', closeUi);
  await screen(page, 'Daily challenge', () => page.getByRole('button', { name: /^Daily challenge/ }).tap(), 'PLAY DAILY', closeUi);

  // A run: the HUD, the pause menu, the upgrade cards, then the game-over card.
  await page.getByRole('button', { name: 'Endless', exact: true }).tap();
  await page.waitForFunction(() => window.__ALIEN__.snapshot().mode === 'playing', null, { timeout: 8000 });
  await screen(page, 'In a run', async () => {}, 'SCORE');
  await screen(page, 'Pause', () => hook(() => window.__ALIEN__.openPause()), 'PAUSED', closeUi);
  await screen(
    page,
    'Upgrade cards',
    () =>
      hook(() =>
        window.__ALIEN__.apply((state) => {
          state.run.offer = ['wide', 'slot', 'magnet'];
        }),
      ),
    'CHOOSE AN UPGRADE',
    () =>
      hook(() =>
        window.__ALIEN__.apply((state) => {
          state.run.offer = null;
        }),
      ),
  );
  await hook(() =>
    window.__ALIEN__.apply((state) => {
      state.mode = 'over';
    }),
  );
  if (await has(page, 'END OF RUN')) {
    const over = await read(page, 'Game over');
    const lines = over.split('\n');
    const at = lines.indexOf('GAME');
    if (at < 0 || lines[at + 1] !== 'OVER') problems.push('Game over: the title should read GAME on one line and OVER on the next');
  } else {
    problems.push('Game over: the card did not appear');
    await read(page, 'Game over (did not open)');
  }
  await screen(page, 'Rating prompt', () => hook(() => window.__ALIEN__.offerRating()), 'Give feedback');

  // Check the visible intro copy. The control’s accessibility label is checked separately.
  await fresh(page);
  await screen(page, 'Campaign', () => page.getByRole('button', { name: /campaign/i }).first().tap(), 'FLIGHT ARCHIVE');
  await page.getByRole('button', { name: /^(Reveal full text|Continue to transmission)$/ }).waitFor({ state: 'visible' });

  await browser.close();

  for (const { name, text } of seen) console.log(`\n=== ${name}\n${text}`);
  // Notices that carry every screen's words, so they can be read from the checks page.
  // GitHub cuts a notice off near 4,000 characters and keeps ten a step, so screens share notices.
  const sheets = [];
  for (const { name, text } of seen) {
    const line = `[${name}] ${text.replace(/\n/g, ' / ')}`.slice(0, 3400);
    const last = sheets.length - 1;
    if (last >= 0 && sheets[last].length + line.length + 1 <= 3400) sheets[last] += `\n${line}`;
    else sheets.push(line);
  }
  sheets.slice(0, 9).forEach((sheet, index) => {
    const escaped = sheet.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    console.log(`::notice title=What the screens say (${index + 1} of ${Math.min(sheets.length, 9)})::${escaped}`);
  });
  if (problems.length > 0) {
    for (const problem of problems) console.log(`::error title=Screen text::${problem.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
    throw new Error(`${problems.length} problem(s) in the text on screen:\n${problems.join('\n')}`);
  }
  console.log(`\nRead ${seen.length} screens: nothing shown as typed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
