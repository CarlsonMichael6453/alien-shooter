#!/usr/bin/env node
/**
 * Renders the game's own Web Audio synth (src/audio/arcade.ts) to compressed files for
 * the iOS and Android builds, which have no Web Audio. Nothing new is composed here:
 * every file is the web engine's output, captured offline in headless Chrome.
 *
 *   node scripts/render-native-audio.cjs   (needs Chrome and ffmpeg; CI does not run it)
 *
 * Writes assets/audio/*.m4a and src/audio/nativeAssets.ts.
 */
const { chromium } = require('playwright-core');
const esbuild = require('esbuild');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets/audio');
const SR = 44100;
const START = 0.5; // the engine's bus gains settle before anything plays
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';

const WORLDS = ['breakout', 'cinder', 'rose', 'tide', 'drift', 'shatter', 'rime', 'umbra', 'finale'];
const THEME_SHIPS = { default: 'classic', superpink: 'superpink', festive: 'festive', megadark: 'megadark' };
const POWERS = ['shield', 'warp', 'wingman', 'missiles', 'rapid', 'laser'];

const code = esbuild.buildSync({ entryPoints: [path.join(ROOT, 'src/audio/arcade.ts')], bundle: true, format: 'iife', globalName: 'AS', write: false, platform: 'browser', target: 'es2020' }).outputFiles[0].text;

/** Runs in the page: one fresh engine per sound, on an OfflineAudioContext with a virtual clock. */
async function renderInPage(spec) {
  const SR = spec.sr;
  let T = 0;
  let off = null;
  const starts = [];
  window.AudioContext = function () {
    off = new OfflineAudioContext(1, Math.ceil(SR * spec.len), SR);
    return new Proxy(off, {
      get(t, p) {
        if (p === 'currentTime') return T;
        if (p === 'state') return 'running';
        if (p === 'resume' || p === 'suspend' || p === 'close') return async () => {};
        const v = t[p];
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
  };
  const oscStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (w, ...r) { starts.push(w == null ? T : w); return oscStart.call(this, w == null ? T : w, ...r); };
  const AS = new Function(`${window.__code}; return AS;`)();
  if (spec.seed != null && AS.setRandom) {
    // mulberry32: the same noise and the same pitch wiggle on every render of a take.
    let seed = spec.seed >>> 0;
    AS.setRandom(() => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
  }
  const a = AS.audio;
  a.applySettings({ music: 1, sfx: 1, musicOn: true, sfxOn: true, vibrate: false });
  a.unlock();
  T = spec.start;
  if (spec.kind === 'call') {
    T = spec.at ?? spec.start;
    a[spec.fn](...(spec.args || []));
  } else if (spec.kind === 'laser') {
    a.syncLaser(true, false);
    if (spec.endAt) { T = spec.endAt; a.syncLaser(false, false); }
  } else if (spec.kind === 'music') {
    const dt = 1 / 1000;
    for (T = spec.start; T < spec.len - 0.6; T += dt) a.tickMusic(spec.ship, spec.boss, spec.world);
  }
  OscillatorNode.prototype.start = oscStart;
  const buf = await off.startRendering();
  const d = buf.getChannelData(0);
  const bytes = new Uint8Array(d.buffer.slice(0));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { pcm: btoa(bin), starts };
}

/**
 * AAC works in 1024-sample frames and many decoders keep the padding of the last frame,
 * which would put a gap in every loop. Stretch a periodic loop to a whole number of
 * frames (at most 512 samples, well under 0.2 % or 3 cents) with wrap-around cubic
 * interpolation, so the encoded loop is exactly its own length.
 */
function frameAlignLoop(x) {
  const n = x.length;
  const m = Math.max(1024, Math.round(n / 1024) * 1024);
  if (m === n) return x;
  const out = new Float32Array(m);
  const at = (i) => x[((i % n) + n) % n];
  for (let k = 0; k < m; k += 1) {
    const pos = (k * n) / m;
    const i = Math.floor(pos);
    const t = pos - i;
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    out[k] = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }
  return out;
}
function f32(b64) { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); }
function slice(x, t0, t1) { return x.slice(Math.round(t0 * SR), Math.round(t1 * SR)); }
function trimTail(x, floor = 0.0004) { let n = x.length; while (n > 1 && Math.abs(x[n - 1]) < floor) n -= 1; return x.slice(0, Math.min(x.length, n + Math.round(0.01 * SR))); }
function peak(x) { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return p; }
/** Equal-power crossfade so a non-periodic bed (the laser hum) loops without a click. */
function crossLoop(x, s, L, F) {
  const out = new Float32Array(L);
  for (let i = 0; i < L; i += 1) out[i] = x[s + F + i];
  for (let i = 0; i < F; i += 1) { const w = Math.sin((i / F) * Math.PI / 2); out[i] = x[s + F + i] * w + x[s + F + L + i] * Math.cos((i / F) * Math.PI / 2); }
  return out;
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage();
  await page.addInitScript(`window.__code = ${JSON.stringify(code)};`);
  await page.goto('about:blank');
  await page.evaluate(`window.__code = ${JSON.stringify(code)};`);
  const render = async (spec) => { const r = await page.evaluate(renderInPage, { sr: SR, start: START, ...spec }); return { x: f32(r.pcm), starts: r.starts }; };
  const sounds = []; // { name, cat, x, loop?, meta }

  // ---- data from the TypeScript sources: effect names and takes, song lengths ----
  const themes = JSON.parse(execFileSync(process.execPath, ['-e', `
    require('tsx/cjs');
    const w = require(${JSON.stringify(path.join(ROOT, 'src/audio/worldThemes.ts'))});
    const e = require(${JSON.stringify(path.join(ROOT, 'src/audio/effects.ts'))});
    const scores = require(${JSON.stringify(path.join(ROOT, 'src/audio/scores.ts'))});
    const c = require(${JSON.stringify(path.join(ROOT, 'src/audio/creditsTheme.ts'))});
    const out = { worlds: {}, effects: [] };
    for (const id of Object.keys(w.WORLD_THEMES)) {
      const t = w.WORLD_THEMES[id];
      out.worlds[id] = { steps: w.worldLoopSteps(t, false), bossSteps: w.worldLoopSteps(t, true), normal: w.worldStepSeconds(t, false), boss: w.worldStepSeconds(t, true) };
    }
    out.title = { steps: w.worldLoopSteps(scores.TITLE_SCORE, false), step: w.worldStepSeconds(scores.TITLE_SCORE, false) };
    out.credits = { steps: c.CREDITS_STEPS, step: c.CREDITS_STEP };
    for (const name of e.EFFECTS) for (let take = 0; take < e.EFFECT_TAKES[name]; take += 1) out.effects.push({ name, take, file: e.effectFile(name, take) });
    out.blasts = Array.from({ length: e.BOSS_BLAST_TAKES }, (_, take) => e.bossBlastFile(take));
    console.log(JSON.stringify(out));
  `], { cwd: ROOT }).toString());

  // ---- one-shot effects ----
  const calls = [['pickup', 'pickup'], ['boss-intro', 'bossIntro'], ['boss-attack', 'bossAttack'], ['boss-down', 'bossDown'], ['boss-win', 'bossWin']];
  for (const [name, fn] of calls) {
    const { x } = await render({ kind: 'call', fn, seed: 7, len: START + 2.8 });
    sounds.push({ name, cat: 'sfx', x: trimTail(slice(x, START, START + 2.2)) });
  }
  for (const [take, name] of themes.blasts.entries()) {
    const { x } = await render({ kind: 'call', fn: 'explosion', seed: 101 + take, len: START + 1.4 });
    sounds.push({ name, cat: 'sfx', x: trimTail(slice(x, START, START + 0.9)) });
  }
  for (const [i, effect] of themes.effects.entries()) {
    const { x } = await render({ kind: 'call', fn: 'effect', args: [effect.name, { variant: effect.take }], seed: 211 + i, len: START + 2.8 });
    sounds.push({ name: effect.file, cat: 'sfx', x: trimTail(slice(x, START, START + 2.2)) });
  }
  for (const [theme, ship] of Object.entries(THEME_SHIPS)) {
    const { x } = await render({ kind: 'call', fn: 'shoot', args: [ship], len: START + 1.2 });
    sounds.push({ name: `shot-${theme}`, cat: 'sfx', x: trimTail(slice(x, START, START + 0.7)) });
    for (const kind of POWERS) {
      const p = await render({ kind: 'call', fn: 'power', args: [kind, ship], len: START + 0.8 });
      sounds.push({ name: `power-${kind}-${theme}`, cat: 'sfx', x: trimTail(slice(p.x, START, START + 0.5)) });
    }
  }
  // typeBlip pitch follows the clock (7 steps); three of them are enough for a voice.
  for (const [k, ms] of [[0, 0], [1, 2], [2, 5]]) {
    const at = START + ms / 1000;
    const { x } = await render({ kind: 'call', fn: 'typeBlip', at, len: START + 0.4 });
    sounds.push({ name: `type-${k}`, cat: 'sfx', x: trimTail(slice(x, at, at + 0.1)) });
  }
  // ---- laser beam: charge, a crossfaded loop of the hum, and the power-down ----
  {
    const LC = 0.26, TAIL = 0.42;
    const { x } = await render({ kind: 'laser', len: START + 4.5 });
    const charge = slice(x, START, START + LC + 0.12);
    for (let i = 0; i < 0.06 * SR; i += 1) charge[charge.length - 1 - i] *= i / (0.06 * SR);
    sounds.push({ name: 'laser-charge', cat: 'sfx', x: charge });
    const L = 86 * 1024, F = Math.round(0.25 * SR); // about 2 s, a whole number of AAC frames
    sounds.push({ name: 'laser-loop', cat: 'sfx', x: crossLoop(x, Math.round((START + 1) * SR), L, F), loop: { seconds: L / SR } });
    const end = START + 1.5;
    const t = await render({ kind: 'laser', endAt: end, len: end + 1 });
    sounds.push({ name: 'laser-tail', cat: 'sfx', x: trimTail(slice(t.x, end, end + TAIL + 0.1)) });
  }
  // ---- music: the second pass of each song, so notes ringing over the seam are in the file ----
  for (const world of WORLDS) {
    for (const boss of [false, true]) {
      const step = boss ? themes.worlds[world].boss : themes.worlds[world].normal;
      const cycle = (boss ? themes.worlds[world].bossSteps : themes.worlds[world].steps) * step;
      const s = START + 0.05 + cycle - 0.006; // just before the second pass starts
      const { x } = await render({ kind: 'music', ship: 'classic', boss, world, seed: 5, len: s + cycle + 1.2 });
      sounds.push({ name: `music-${world}${boss ? '-boss' : ''}`, cat: 'music', x: slice(x, s, s + cycle), loop: { seconds: cycle, cycle } });
    }
  }
  {
    const { steps, step } = themes.title;
    const cycle = steps * step;
    const s = START + 0.05 + cycle - 0.006;
    const { x } = await render({ kind: 'music', ship: 'classic', boss: false, world: 'title', seed: 5, len: s + cycle + 1.2 });
    sounds.push({ name: 'music-title', cat: 'music', x: slice(x, s, s + cycle), loop: { seconds: cycle, cycle } });
  }
  {
    // The credits piece is one 20-bar loop. Pads and bells ring across the seam, so the second cycle is the steady state.
    const { steps, step } = themes.credits;
    const cycle = steps * step;
    const s = START + 0.05 + cycle - 0.006;
    const { x } = await render({ kind: 'music', ship: 'classic', boss: false, world: 'credits', len: s + cycle + 1.2 });
    sounds.push({ name: 'music-credits', cat: 'music', x: slice(x, s, s + cycle), loop: { seconds: cycle, cycle } });
  }
  await browser.close();

  // ---- level: one gain per category, so native volume = setting / gain matches the web mix ----
  const gains = {};
  for (const cat of ['sfx', 'music']) {
    const p = Math.max(...sounds.filter((s) => s.cat === cat).map((s) => peak(s.x)));
    gains[cat] = Math.min(8, 0.89 / p);
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.m4a')) fs.unlinkSync(path.join(OUT, f));
  const manifest = [];
  for (const s of sounds) {
    const g = gains[s.cat];
    if (s.loop) s.x = frameAlignLoop(s.x);
    const scaled = Float32Array.from(s.x, (v) => v * g);
    const raw = path.join(OUT, `${s.name}.f32`);
    fs.writeFileSync(raw, Buffer.from(scaled.buffer));
    const file = `${s.name}.m4a`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', raw, '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', path.join(OUT, file)]);
    fs.unlinkSync(raw);
    manifest.push({ name: s.name, file, cat: s.cat, seconds: +(s.x.length / SR).toFixed(4), loop: s.loop ? +s.loop.seconds.toFixed(4) : 0 });
  }
  const lines = manifest.map((m) => `  '${m.name}': { asset: require('../../assets/audio/${m.file}'), seconds: ${m.seconds}${m.loop ? `, loop: true` : ''} },`);
  const ts = `/**
 * Generated by scripts/render-native-audio.cjs. Do not edit by hand.
 * Every file is the web synth (arcade.ts) rendered offline, for the native builds.
 * Files are scaled up for a clean encode: play them at setting / FILE_GAIN to match the web mix.
 */
export const FILE_GAIN = { music: ${gains.music.toFixed(4)}, sfx: ${gains.sfx.toFixed(4)} } as const;

export interface NativeSound {
  asset: number;
  seconds: number;
  loop?: boolean;
}

export const NATIVE_SOUNDS = {
${lines.join('\n')}
} as const satisfies Record<string, NativeSound>;

export type NativeSoundName = keyof typeof NATIVE_SOUNDS;
`;
  fs.writeFileSync(path.join(ROOT, 'src/audio/nativeAssets.ts'), ts);
  const total = fs.readdirSync(OUT).filter((f) => f.endsWith('.m4a')).reduce((n, f) => n + fs.statSync(path.join(OUT, f)).size, 0);
  console.log(JSON.stringify({ files: manifest.length, bytes: total, gains }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
