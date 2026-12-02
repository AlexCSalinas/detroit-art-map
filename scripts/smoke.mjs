// Headless check: load the page in system Chrome, scroll through every entry, toggle a filter,
// save screenshots and report console errors. Usage: node scripts/smoke.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? '.smoke/page';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
for (const [name, viewport, mobile] of [['desktop', { width: 1366, height: 860 }, false], ['phone', { width: 390, height: 844 }, true]]) {
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1, reducedMotion: 'reduce' });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${name}] ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] pageerror: ${e.message}`));
  page.on('requestfailed', (r) => { if (!r.url().includes('tile.openstreetmap.org') && r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`[${name}] request failed: ${r.url()}`); });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${out}/${name}-0-top.png` });
  const ids = await page.$$eval('.entry', (els) => els.map((e) => e.id));
  for (const [i, id] of ids.entries()) {
    await page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: 'start' }), id);
    await page.waitForTimeout(2200);
    if (i < 3 || i === ids.length - 1) await page.screenshot({ path: `${out}/${name}-${i + 1}-${id}.png` });
  }
  if (ids.length) {
    await page.evaluate(() => document.getElementById('entries').scrollIntoView());
    await page.click('#filters button[data-geo=social]');
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${name}-filter-social.png` });
  }
  for (const s of ['ethics', 'changed', 'works-cited']) {
    await page.evaluate((s) => document.getElementById(s).scrollIntoView(), s);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${name}-${s}.png` });
  }
  console.log(`${name}: ${ids.length} entries rendered`);
  await page.close();
}
await browser.close();
console.log(errors.length ? `CONSOLE ISSUES (${errors.length}):\n` + [...new Set(errors)].join('\n') : 'No console errors or warnings.');
