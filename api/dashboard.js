// Vercel serverless function: GET /api/dashboard?category=<key>
// Holds the GenRank API key server-side (GENRANK_API_KEY env var),
// caches each category for an hour, and never exposes the key.
import { CATEGORIES, fetchCategory } from '../lib/genrank.js';

const cache = new Map(); // key -> { at, data }
const TTL_MS = 60 * 60 * 1000;

export default async function handler(req, res) {
  const key = req.query?.category || 'products-food-coffee';
  if (!CATEGORIES.some((c) => c.key === key)) {
    res.status(400).json({ error: 'unknown category' });
    return;
  }
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    res.setHeader('x-genrank-source', 'cache');
    res.status(200).json(hit.data);
    return;
  }
  const apiKey = process.env.GENRANK_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: 'GENRANK_API_KEY not configured' });
    return;
  }
  try {
    const data = await fetchCategory(key, apiKey);
    cache.set(key, { at: Date.now(), data });
    res.setHeader('x-genrank-source', 'live');
    res.setHeader('cache-control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json(data);
  } catch (err) {
    if (hit) {
      res.setHeader('x-genrank-source', 'stale-cache');
      res.status(200).json(hit.data);
      return;
    }
    res.status(502).json({ error: String(err.message || err) });
  }
}
