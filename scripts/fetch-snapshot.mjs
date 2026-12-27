// Fetch a trimmed snapshot of every curated category into
// public/snapshot.json so the site works even without a live API key
// (static hosting, quota exhaustion, demo recording).
// Usage: GENRANK_API_KEY=grk_... node scripts/fetch-snapshot.mjs
//    or: GENRANK_KEY_FILE=/path/to/key.txt node scripts/fetch-snapshot.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { CATEGORIES, fetchCategory } from '../lib/genrank.js';

let apiKey = process.env.GENRANK_API_KEY;
if (!apiKey && process.env.GENRANK_KEY_FILE) {
  const raw = await readFile(process.env.GENRANK_KEY_FILE, 'utf8');
  apiKey = raw.match(/grk_[A-Za-z0-9_-]+/)?.[0] || raw.trim();
}
if (!apiKey) {
  console.error('Set GENRANK_API_KEY or GENRANK_KEY_FILE');
  process.exit(1);
}

const only = process.argv[2];
const targets = only ? CATEGORIES.filter((c) => c.key === only) : CATEGORIES;
const out = { generated_at: new Date().toISOString(), categories: {} };
try {
  const prev = JSON.parse(await readFile(new URL('../public/snapshot.json', import.meta.url), 'utf8'));
  out.categories = prev.categories || {};
} catch { /* first run */ }

for (const c of targets) {
  process.stdout.write(`${c.key} ... `);
  try {
    out.categories[c.key] = await fetchCategory(c.key, apiKey);
    out.generated_at = new Date().toISOString();
    await writeFile(
      new URL('../public/snapshot.json', import.meta.url),
      JSON.stringify(out),
    );
    console.log('ok');
  } catch (err) {
    console.log(`FAILED: ${err.message}`);
  }
}
console.log('done');
