// Capture the four dossier screenshots from the built dashboard (run main.ts into out/ first).
//   PLAYWRIGHT=<path to the playwright package> [CHROME=<browser path>] node tools/shoot.mjs [out]
// Each shot is a lossless PNG reduced to a 64-colour palette by tools/quantize.py (Pillow): text stays sharp
// and four shots plus the source keep the dossier near half a megabyte (a smaller dossier wins an exact tie).
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright');
const out = resolve(process.argv[2] ?? 'out');
const page0 = pathToFileURL(join(out, 'dashboard', 'index.html')).href;
const dest = resolve('screenshots');

// The detail shot sorts by net so its selected row (the best net plan, farm or not) is the first, visible
// with its Farm plan column; the filtered shot is the 180-day horizon by net, where the marginal plans surface; the last is the model.
const SHOTS = [
  ['1-board.png', '#/board', 1440, 1000], // the cover: stated formula, KPIs, self-checks, ledger, farm verdicts, then the ranked board
  ['2-detail.png', '#/board?sort=net&dir=desc&sel=__best', 1440, 1200],
  ['3-filtered.png', '#/board?hz=180&sort=net&dir=desc', 1440, 900],
  ['4-model.png', '#/model', 1440, 1100],
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); // CHROME=<path> uses an installed browser
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
mkdirSync(dest, { recursive: true });
for (const f of readdirSync(dest)) if (/\.(png|jpe?g)$/i.test(f)) rmSync(join(dest, f));

for (const [name, hash, w, h] of SHOTS) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(page0 + hash.replace(/[?&]sel=__\w+/, ''));
  await page.waitForSelector('body[data-checked]'); // the in-browser recompute has finished
  if (hash.includes('__best')) await page.click('.tbl tbody tr[data-slug]'); // sorted by net, so the first row is the best plan
  await page.waitForTimeout(150);
  await page.evaluate(() => scrollTo(0, 0)); // keep the header and self-check strip in frame
  const raw = join(tmpdir(), 'radar-shot.png');
  const fit = () => page.evaluate((h) => { // the frame height nearest h (800-1440) whose bottom edge cuts no row, step or line
    const r = [...document.querySelectorAll('tr, li, p, h3, .formula, .lead, svg')].map((e) => e.getBoundingClientRect()).filter((b) => b.height);
    const ok = (c) => !r.some((b) => b.top < c - 1 && b.bottom > c + 1);
    return [h, ...r.map((b) => Math.ceil(b.bottom))].filter((c) => c >= 800 && c <= 1440 && ok(c)).sort((a, b) => Math.abs(a - h) - Math.abs(b - h))[0];
  }, h);
  const cut = await fit();
  if (!cut) throw new Error(`${name}: no clean frame`);
  await page.setViewportSize({ width: w, height: cut });
  await page.waitForTimeout(100);
  if ((await fit()) !== cut) throw new Error(`${name}: frame moved`);
  await page.screenshot({ path: raw });
  execFileSync('python3', ['-I', resolve('tools/quantize.py'), raw, join(dest, name), '64']);
  rmSync(raw);
  console.log(`${name}: ${w}x${cut}, ${statSync(join(dest, name)).size} bytes`);
}
await browser.close();
