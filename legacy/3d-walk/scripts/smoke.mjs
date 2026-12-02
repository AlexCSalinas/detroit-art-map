// Headless smoke test: boots the built/dev site in system Chrome, clicks Play, walks through
// scripted checkpoints via window.__game, collects console errors and saves screenshots.
// Usage: node scripts/smoke.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? '.smoke';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [];
async function run(name, viewport, mobile) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${name}] ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] pageerror: ${e.message}`));
  await page.goto(url);
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 60000 });
  await page.screenshot({ path: `${out}/${name}-0-title.png` });
  await page.click('#play');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${name}-1-start.png` });
  const steps = await page.evaluate(() => window.__smokeSteps?.() ?? []);
  for (const [i, step] of steps.entries()) {
    await page.evaluate((s) => window.__smokeRun(s), step);
    await page.waitForTimeout(step.wait ?? 2500);
    await page.screenshot({ path: `${out}/${name}-${i + 2}-${step.name}.png` });
  }
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => (++n, performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(n / 2)); requestAnimationFrame(f); }));
  const st = await page.evaluate(() => window.__game.state);
  const info = await page.evaluate(() => window.__game.info);
  console.log(`${name}: draw calls ${info.calls}, triangles ${info.tris}, pixelRatio ${info.pixelRatio}`);
  console.log(`${name}: final state ${JSON.stringify(st)}, ~${fps.toFixed(0)} fps headless`);
  await page.close();
}
await run('desktop', { width: 1280, height: 800 }, false);
if (!process.argv.includes('--desktop-only')) await run('phone', { width: 390, height: 844 }, true);
await browser.close();
console.log(errors.length ? `CONSOLE ISSUES (${errors.length}):\n` + [...new Set(errors)].join('\n') : 'No console errors or warnings.');
