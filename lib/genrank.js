// GenRank.com API v2 client (server-side only).
// The API key is read from the GENRANK_API_KEY environment variable and
// never reaches the browser.
const BASE = 'https://www.genrank.com/api/v2';

export const CATEGORIES = [
  { key: 'products-food-coffee', label: '커피', emoji: '☕' },
  { key: 'services-financial-banks', label: '은행', emoji: '🏦' },
  { key: 'software-entertainment-musicstreaming', label: '음악 스트리밍', emoji: '🎧' },
  { key: 'software-entertainment-videostreaming', label: '영상 스트리밍', emoji: '🎬' },
  { key: 'products-electronics-phones', label: '스마트폰', emoji: '📱' },
  { key: 'products-electronics-computers', label: '노트북', emoji: '💻' },
  { key: 'products-food-beer', label: '맥주', emoji: '🍺' },
  { key: 'products-food-frozen', label: '아이스크림', emoji: '🍦' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastCallAt = 0;
// The read API allows 10 requests/minute; stay comfortably under it.
const MIN_GAP_MS = 6500;

export async function genrank(path, apiKey) {
  const wait = lastCallAt + MIN_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastCallAt = Date.now();
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GenRank API ${res.status} for ${path}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

// Build the trimmed dashboard payload for one category from 5 API calls:
// rankings, matrix, history, questions, and one bulk results call.
export async function fetchCategory(key, apiKey) {
  const rankings = await genrank(`/categories/${key}/rankings?language=ko&limit=15`, apiKey);
  const matrix = await genrank(`/categories/${key}/matrix?language=ko&limit=10`, apiKey);
  const history = await genrank(`/categories/${key}/history?language=ko&weeks=12&top=5`, apiKey);
  const questions = await genrank(`/categories/${key}/questions?language=ko&limit=12`, apiKey);
  const slugs = (questions.questions || [])
    .filter((q) => q.status === 'active')
    .slice(0, 8)
    .map((q) => q.slug);
  let results = { results: [] };
  if (slugs.length) {
    results = await genrank(
      `/questions/results?slugs=${encodeURIComponent(slugs.join(','))}&language=ko`,
      apiKey,
    );
  }
  return shape(key, { rankings, matrix, history, questions, results });
}

export function shape(key, raw) {
  const { rankings, matrix, history, results } = raw;
  const modelNames = {};
  for (const s of matrix.surfaces || []) modelNames[s.model_id] = s.name;

  // Per-question first picks per model (the quiz + "model #1" cards).
  const picks = [];
  for (const res of results.results || []) {
    const firsts = [];
    for (const resp of res.responses || []) {
      const top = (resp.entities || []).find((e) => e.rank === 1);
      if (top) {
        firsts.push({
          model_id: resp.model_id,
          model: modelNames[resp.model_id] || resp.model_id,
          brand: top.name,
        });
      }
    }
    if (firsts.length >= 2) {
      picks.push({
        slug: res.question.slug,
        text: res.question.text,
        week_start: res.week_start,
        firsts,
      });
    }
  }

  // Each model's most frequent #1 pick across the category's questions.
  const byModel = {};
  for (const p of picks) {
    for (const f of p.firsts) {
      byModel[f.model_id] ??= { model_id: f.model_id, model: f.model, counts: {}, total: 0 };
      byModel[f.model_id].counts[f.brand] = (byModel[f.model_id].counts[f.brand] || 0) + 1;
      byModel[f.model_id].total += 1;
    }
  }
  const modelCards = Object.values(byModel).map((m) => {
    const [brand, count] = Object.entries(m.counts).sort((a, b) => b[1] - a[1])[0] || [null, 0];
    const distinct = Object.keys(m.counts).length;
    return { model_id: m.model_id, model: m.model, brand, count, total: m.total, distinct };
  });

  // History: top entities' rank per week.
  const weekList = (history.weeks || []).map((w) => w.week_start);
  const pointMap = {};
  for (const p of history.points || []) {
    pointMap[p.entity_id] ??= {};
    pointMap[p.entity_id][p.week_start] = p.rank;
  }
  const series = (history.entities || [])
    .filter((e) => e.current_rank != null && e.current_rank <= 5)
    .slice(0, 5)
    .map((e) => ({
      name: e.name,
      current_rank: e.current_rank,
      ranks: weekList.map((w) => pointMap[e.id]?.[w] ?? null),
    }));

  return {
    key,
    name_ko: rankings.category?.name_ko || key,
    week_start: rankings.week_start,
    previous_week: rankings.previous_week,
    methodology_version: rankings.methodology_version,
    rankings: (rankings.rankings || []).map((r) => ({
      rank: r.rank,
      name: r.name,
      score: r.score,
      previous_rank: r.previous_rank,
    })),
    matrix: {
      window: matrix.window,
      surfaces: (matrix.surfaces || []).map((s) => ({ model_id: s.model_id, name: s.name, weight: s.weight })),
      rows: (matrix.rows || []).map((r) => ({
        rank: r.rank,
        name: r.name,
        cells: (r.cells || []).map((c) => ({ mentions: c.mentions, trials: c.trials })),
        total: r.total,
      })),
    },
    history: { weeks: weekList, series },
    picks,
    modelCards,
    fetched_at: new Date().toISOString(),
  };
}
