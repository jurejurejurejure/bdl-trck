import { chromium } from 'playwright';
import fs from 'fs';

const shows = [
  { id: '2026-12-29-menges', url: 'https://spasteater.si/predstave/budale' },
  { id: '2026-12-31-ljubljana', url: 'https://www.eventim.si/artist/spas-teater/budale-3929213/' }
  // Add direct per-show seat-map URLs here once you have them
];

const browser = await chromium.launch({ headless: true });
const results = [];

for (const show of shows) {
  const page = await browser.newPage();
  try {
    await page.goto(show.url, { waitUntil: 'networkidle', timeout: 45000 });
    // Note: inspect the seat-map JSON response or DOM elements here
    results.push({ id: show.id, checkedAt: new Date().toISOString(), status: 'ok' });
  } catch (err) {
    results.push({ id: show.id, checkedAt: new Date().toISOString(), status: 'error', error: err.message });
  }
  await page.close();
}

await browser.close();
fs.writeFileSync('seats.json', JSON.stringify({ updatedAt: new Date().toISOString(), shows: results }, null, 2));
