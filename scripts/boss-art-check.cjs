/**
 * Painted boss check. Export the web build, then
 * `PORT=4173 node scripts/preview-web.js` and `node scripts/boss-art-check.cjs`.
 * Freezes each campaign boss and each sector mini-boss in each frame and saves
 * a screenshot to boss-shots/. Fails if any boss or mini-boss frame image does not load.
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const base = process.env.BOSS_URL || 'http://127.0.0.1:4173/alien-shooter/?debug=1';
const out = path.resolve(process.env.BOSS_OUT || 'boss-shots');

const CASES = [
  { name: 'hangar', setup: { breakout: true } },
  { name: 'forgewarden', sector: 0 },
  { name: 'bloom', sector: 1 },
  { name: 'deepmaw', sector: 2 },
  { name: 'rig', sector: 3 },
  { name: 'rime', sector: 4 },
  { name: 'bastion', sector: 5 },
  { name: 'prism', setup: { finale: true } },
];
const MINIS = ['ember', 'thornbow', 'lure', 'borehound', 'chime', 'spire'];
MINIS.forEach((name, sector) => CASES.push({ name, sector, mini: true }));
const FRAMES = ['idle', 'attack', 'hurt'];

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    headless: true,
    args: ['--use-gl=angle', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await require('./local-qa.cjs')(page);
  const errors = [];
  const loaded = new Set();
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('response', (response) => {
    const match = /(?:bosses|minibosses)\/([a-z]+-(idle|attack|hurt))\./.exec(response.url());
    if (match && response.ok()) loaded.add(match[1]);
  });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ALIEN__);
  await page.waitForTimeout(800);
  for (const item of CASES) {
    for (const frame of FRAMES) {
      await page.evaluate(
        ({ item, frame }) => {
          window.__ALIEN__.closeUi();
          window.__ALIEN__.apply((state) => {
            state.mode = 'playing';
            state.runKind = 'campaign';
            state.commsText = '';
            state.commsQueue = [];
            state.introTimer = 0;
            state.sectorBanner = 0;
            state.enemies = [];
            state.enemyBullets = [];
            state.tripwires = [];
            state.vera = false;
            state.finaleDark = false;
            state.breakoutBoss = !!(item.setup && item.setup.breakout);
            state.campaignStage = item.mini ? 'miniboss' : item.setup && item.setup.breakout ? 'boss' : item.setup && item.setup.finale ? 'finale' : 'boss';
            state.campaignSector = item.sector ?? 0;
            state.sector = state.campaignSector;
            const door = state.breakoutBoss;
            state.boss = {
              hp: 100,
              maxHp: 100,
              x: state.width / 2,
              y: door ? 60 : 150,
              dir: 1,
              age: 5,
              pattern: 0,
              patternTime: 0,
              cooldown: 1,
              beam: 0,
              beamDir: 1,
              burned: false,
              tell: frame === 'attack' ? 0.3 : 0,
              pose: 0,
            };
            if (item.setup && item.setup.finale) {
              state.finalePhase = frame === 'idle' ? 1 : frame === 'attack' ? 2 : 3;
              state.finalePower = frame === 'attack' ? 2 : -1;
              state.finalePowerTime = frame === 'attack' ? 1.5 : 0;
            }
            if (frame === 'hurt') state.boss.hp = 20;
            if (frame === 'attack' && door) {
              state.boss.aimY = state.shipY;
              state.boss.side = 0;
            }
            state.hold = true;
          });
        },
        { item, frame },
      );
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(out, `${item.name}-${frame}.png`) });
    }
  }
  await browser.close();
  const missing = CASES.flatMap((item) => FRAMES.map((frame) => `${item.name}-${frame}`)).filter((key) => !loaded.has(key));
  if (errors.length) throw new Error(`Page errors: ${errors.join('\n')}`);
  if (missing.length) throw new Error(`Boss or mini-boss frames not loaded: ${missing.join(', ')}`);
  console.log(`${loaded.size} boss and mini-boss frames loaded. Screenshots in ${out}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
