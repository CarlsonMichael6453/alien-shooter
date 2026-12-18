/**
 * How smooth the end credits are, in a phone-sized window (CPU slowed 4x, like a mid phone)
 * and a desktop window, in real time. Report only: it prints numbers and never fails on them.
 *   npm run export:web && PORT=4176 node scripts/preview-web.js &
 *   CREDITS_URL=http://127.0.0.1:4176/alien-shooter/ node scripts/credits-perf.cjs
 *
 * For each window it reports:
 *   - frame times over the first 14 s of the roll (it covers a line change and a world change);
 *   - nodes the page added during that time (a world image that remounts shows up here);
 *   - how far the second ending line moved while on screen (it should sit still);
 *   - where the ship flies, against the credits' own box (it should stay inside).
 * Inside GitHub Actions the summary lines are also printed as ::notice annotations.
 */
const { chromium } = require('playwright-core');

const base = process.env.CREDITS_URL || 'http://127.0.0.1:4176/alien-shooter/';
const LINE = 'The sector map lights back up, one world at a time.';
const PROFILES = [
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, cpu: 4 },
  { name: 'desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, cpu: 1 },
];

function report(title, message) {
  console.log(`${title}: ${message}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=${title}::${message}`);
}

function stats(list) {
  const sorted = [...list].sort((a, b) => a - b);
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const avg = list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);
  return {
    fps: (1000 / avg).toFixed(1),
    p95: at(0.95).toFixed(1),
    max: sorted[sorted.length - 1].toFixed(0),
    long: list.filter((value) => value > 50).length,
    frames: list.length,
  };
}

async function openCredits(browser, profile) {
  const { cpu, name, ...options } = profile;
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await require('./local-qa.cjs')(page);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`${base}?debug=1&sector=credits`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ALIEN__);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.getByRole('button', { name: /campaign/i }).first().click();
  await page.waitForSelector('[data-credits]');
  return { context, page, errors, cdp };
}

async function busy(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const get = (name) => metrics.find((metric) => metric.name === name)?.value ?? 0;
  return { script: get('ScriptDuration'), task: get('TaskDuration'), layout: get('LayoutDuration'), style: get('RecalcStyleDuration') };
}

async function measure(browser, profile) {
  const { context, page, errors, cdp } = await openCredits(browser, profile);
  const before = await busy(cdp);
  const result = await page.evaluate(
    ({ seconds, line }) =>
      new Promise((resolve) => {
        const root = document.querySelector('[data-credits]');
        let added = 0;
        const observer = new MutationObserver((records) => {
          for (const record of records) added += record.addedNodes.length;
        });
        observer.observe(root, { childList: true, subtree: true });
        const times = [];
        const tops = [];
        let last = 0;
        const stop = performance.now() + seconds * 1000;
        const findLine = () => {
          for (const node of root.querySelectorAll('div, span')) {
            if (node.childElementCount === 0 && node.textContent === line) return node;
          }
          return null;
        };
        const tick = (now) => {
          if (last) times.push(now - last);
          last = now;
          const node = findLine();
          if (node) {
            const style = getComputedStyle(node);
            if (Number(style.opacity) > 0.05) tops.push(Math.round(node.getBoundingClientRect().top));
          }
          if (now < stop) requestAnimationFrame(tick);
          else {
            observer.disconnect();
            resolve({ times, added, tops });
          }
        };
        requestAnimationFrame(tick);
      }),
    { seconds: 14, line: LINE },
  );
  const after = await busy(cdp);
  const perSecond = (key) => (((after[key] - before[key]) * 1000) / 14).toFixed(0);
  const s = stats(result.times);
  const moved = result.tops.length ? Math.max(...result.tops) - Math.min(...result.tops) : -1;
  report(
    `Credits main thread ${profile.name}`,
    `busy ${perSecond('task')} ms per second (script ${perSecond('script')}, style ${perSecond('style')}, layout ${perSecond('layout')}).`,
  );
  report(
    `Credits ${profile.name}`,
    `${s.fps} fps, p95 ${s.p95} ms, worst ${s.max} ms, ${s.long} frames over 50 ms (${s.frames} frames). ` +
      `Nodes added during the roll: ${result.added}. Second ending line moved ${moved} px while visible.`,
  );

  // Speed the roll up and follow the ship against the credits' own box.
  await page.mouse.click(profile.viewport.width / 2, profile.viewport.height / 2);
  const ship = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const root = document.querySelector('[data-credits]');
        const box = root.getBoundingClientRect();
        let inside = 0;
        let outside = 0;
        let seen = 0;
        const stop = performance.now() + 9000;
        const tick = (now) => {
          for (const node of root.querySelectorAll('div')) {
            const r = node.getBoundingClientRect();
            const shipSized = Math.abs(node.offsetWidth - 134) < 1 && Math.abs(node.offsetHeight - 192) < 1;
            if (!shipSized || Number(getComputedStyle(node).opacity) < 0.05) continue;
            seen += 1;
            const cx = r.left + r.width / 2;
            if (cx >= box.left && cx <= box.right) inside += 1;
            else outside += 1;
          }
          if (now < stop) requestAnimationFrame(tick);
          else resolve({ inside, outside, seen, width: Math.round(box.width) });
        };
        requestAnimationFrame(tick);
      }),
  );
  report(
    `Credits ship ${profile.name}`,
    `credits box ${ship.width} px wide; ship seen in ${ship.seen} frames, centre inside the box ${ship.inside}, outside ${ship.outside}.`,
  );
  if (errors.length) report(`Credits errors ${profile.name}`, errors.join(' | ').slice(0, 400));
  await context.close();
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  for (const profile of PROFILES) {
    try {
      await measure(browser, profile);
    } catch (error) {
      report(`Credits ${profile.name} failed`, String(error).slice(0, 300));
    }
  }
  await browser.close();
}

main();
