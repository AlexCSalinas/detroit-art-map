// Screenshots of the interactive features, with motion on. Usage: node scripts/shots.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? '.smoke/new';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
for (const [name, viewport, mobile] of [['desktop', { width: 1366, height: 860 }, false], ['phone', { width: 390, height: 844 }, true]]) {
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${name}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] pageerror: ${e.message}`));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${name}-0-top.png` });
  const go = async (sel, wait = 2600) => { await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start' }), sel); await page.waitForTimeout(wait); };
  await go('.how', 1200); await page.screenshot({ path: `${out}/${name}-1-how.png` });
  await page.waitForTimeout(5500); await page.screenshot({ path: `${out}/${name}-1b-intro.png` });
  await go('#e-dabls-mbad'); await page.screenshot({ path: `${out}/${name}-2-entry.png` });
  if (!mobile) { await page.screenshot({ path: 'public/img/v2/map.png', clip: { x: 0, y: 0, width: 1366, height: 854 } }); }
  await go('#e-dabls-mbad .mine', 600); await page.screenshot({ path: `${out}/${name}-2b-entry-text.png` });
  await go('#finds', 1500); await page.screenshot({ path: `${out}/${name}-3-finds.png` });
  await go('#f-hocking-ziggurat'); await page.screenshot({ path: `${out}/${name}-4-find.png` });
  await go('#f-clerard-lost-map'); await page.screenshot({ path: `${out}/${name}-4b-find-nopin.png` });
  await go('#ethics', 600); await page.screenshot({ path: `${out}/${name}-5-ethics.png` });
  await go('#carry', 600); await page.screenshot({ path: `${out}/${name}-5b-carry.png` });
  await go('#changed', 600); await page.screenshot({ path: `${out}/${name}-6-changed.png` });
  await go('#credits', 600); await page.screenshot({ path: `${out}/${name}-7-credits.png` });
  await go('#works-cited', 600); await page.screenshot({ path: `${out}/${name}-8-cited.png` });
  // tour
  await page.evaluate(() => document.querySelector('#entries').scrollIntoView());
  await page.click('#tourPlay'); await page.waitForTimeout(3500);
  await page.screenshot({ path: `${out}/${name}-9-tour.png` });
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(2500);
  const where = await page.textContent('#tourWhere');
  console.log(`${name}: tour at "${where}"`);
  await page.close();
}
await browser.close();
console.log(errors.length ? `ERRORS (${errors.length}):\n` + [...new Set(errors)].join('\n') : 'No console errors.');
