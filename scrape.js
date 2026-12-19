/**
 * bdl-trck — Self-contained spasteater.si scraper (scrape.js)
 *
 * Usage (requires Node.js 18+ and Playwright):
 *   npm install playwright
 *   npx playwright install chromium
 *   node scrape.js
 *
 * Outputs:
 *   seats.json — snapshot with page text, captured JSON payloads, and parsed status hints
 */

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const TARGET_URLS = [
  'https://spasteater.si/predstave/budale',
  'https://spasteater.si/spored'
];

const OUTPUT_FILE = path.resolve(process.cwd(), 'seats.json');
const NAV_TIMEOUT_MS = 45000;

async function run() {
  const checkedAt = new Date().toISOString();
  const capturedJson = [];
  const pages = [];
  const errors = [];

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      locale: 'sl-SI',
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    });
    const page = await context.newPage();

    page.on('response', async (res) => {
      try {
        const contentType = res.headers()['content-type'] || '';
        const url = res.url();
        if (
          contentType.includes('application/json') &&
          /budale|spored|termin|seat|predstav|dogod/i.test(url)
        ) {
          const body = await res.json();
          capturedJson.push({ url, body });
        }
      } catch {
        // Ignore unparseable or already-closed response bodies
      }
    });

    for (const url of TARGET_URLS) {
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: NAV_TIMEOUT_MS });
        const title = await page.title();
        const text = await page.evaluate(() =>
          (document.body?.innerText || '').replace(/\s+/g, ' ').trim()
        );
        const links = await page.evaluate(() =>
          Array.from(document.querySelectorAll('a[href]'))
            .map((a) => ({
              text: (a.textContent || '').replace(/\s+/g, ' ').trim(),
              href: a.href
            }))
            .filter((l) => /budale|vstopnic|nakup|termin/i.test(l.text + ' ' + l.href))
            .slice(0, 50)
        );

        pages.push({
          url,
          title,
          textSample: text.slice(0, 5000),
          availabilityHints: extractHints(text),
          relevantLinks: links
        });
      } catch (err) {
        errors.push({ url, message: err?.message || String(err) });
      }
    }
  } catch (err) {
    errors.push({ stage: 'browser', message: err?.message || String(err) });
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }

  const output = {
    source: 'spasteater.si',
    updatedAt: checkedAt,
    ok: errors.length === 0,
    capturedJsonCount: capturedJson.length,
    capturedJson,
    pages,
    errors,
    shows: []
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2), 'utf-8');
  console.log(
    `[bdl-trck] Wrote ${OUTPUT_FILE} | pages: ${pages.length} | json: ${capturedJson.length} | errors: ${errors.length}`
  );
  if (errors.length > 0) {
    console.warn('[bdl-trck] Errors:', errors);
  }
}

function extractHints(text) {
  const patterns = [
    /razprodan[oa]?/gi,
    /na voljo/gi,
    /zadnj[ea]\s+vstopnic[ea]/gi,
    /\d{1,2}\.\s*\d{1,2}\.\s*\d{4}/g
  ];
  const found = new Set();
  for (const re of patterns) {
    const matches = text.match(re);
    if (matches) {
      for (const m of matches.slice(0, 20)) found.add(m.trim());
    }
  }
  return Array.from(found);
}

run();
