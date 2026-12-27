const CATEGORIES = [
  ['products-food-coffee', '☕ 커피'],
  ['services-financial-banks', '🏦 은행'],
  ['software-entertainment-musicstreaming', '🎧 음악 스트리밍'],
  ['software-entertainment-videostreaming', '🎬 영상 스트리밍'],
  ['products-electronics-phones', '📱 스마트폰'],
  ['products-electronics-computers', '💻 노트북'],
  ['products-food-beer', '🍺 맥주'],
  ['products-food-frozen', '🍦 아이스크림'],
];
const COLORS = ['#ffb340', '#5ee1a0', '#6cb8ff', '#ff7ad9', '#c792ff'];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let snapshot = null;
let currentKey = CATEGORIES[0][0];
let current = null;
const quiz = { score: 0, streak: 0, asked: 0, pool: [], idx: 0 };

async function loadSnapshot() {
  try {
    const res = await fetch('snapshot.json');
    if (res.ok) snapshot = await res.json();
  } catch { /* live only */ }
}

async function loadCategory(key) {
  currentKey = key;
  document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.key === key));
  $('modelGrid').innerHTML = '<div class="loading">불러오는 중…</div>';
  let data = null, source = '';
  try {
    const res = await fetch(`/api/dashboard?category=${encodeURIComponent(key)}`);
    if (res.ok) { data = await res.json(); source = '실시간 API'; }
  } catch { /* fall through to snapshot */ }
  if (!data && snapshot?.categories?.[key]) {
    data = snapshot.categories[key];
    source = '저장된 스냅샷';
  }
  if (!data) {
    $('modelGrid').innerHTML = '<div class="loading">데이터를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.</div>';
    return;
  }
  current = data;
  render(data, source);
}

function render(d, source) {
  $('heroMeta').innerHTML =
    `<b>${esc(d.name_ko)}</b> · 측정 주 ${esc(d.week_start)} · 방법론 v${esc(d.methodology_version)} · ${esc(source)}`;
  $('modelHint').textContent = `질문 ${d.picks.length}개 기준`;
  $('rankHint').textContent = `${d.week_start} 주`;

  // Model #1 cards; highlight when several models agree on the same brand.
  const brandCounts = {};
  d.modelCards.forEach((m) => { brandCounts[m.brand] = (brandCounts[m.brand] || 0) + 1; });
  $('modelGrid').innerHTML = d.modelCards.map((m) => `
    <div class="model-card ${brandCounts[m.brand] > 1 ? 'same' : ''}">
      <div class="model">${esc(m.model)}</div>
      <div class="brand">${esc(m.brand || '—')}</div>
      <div class="stat">질문 ${m.total}개 중 ${m.count}번 1위 · 서로 다른 1위 ${m.distinct}종</div>
    </div>`).join('') || '<div class="loading">데이터 없음</div>';

  const maxScore = Math.max(...d.rankings.map((r) => r.score || 0), 1);
  $('rankList').innerHTML = d.rankings.map((r) => {
    let delta = '<span class="delta">–</span>';
    if (r.previous_rank != null) {
      const diff = r.previous_rank - r.rank;
      if (diff > 0) delta = `<span class="delta up">▲ ${diff}</span>`;
      else if (diff < 0) delta = `<span class="delta down">▼ ${-diff}</span>`;
      else delta = '<span class="delta">— 유지</span>';
    } else delta = '<span class="delta">NEW</span>';
    return `<div class="rank-row">
      <div class="no">${r.rank}</div>
      <div><div class="name">${esc(r.name)}</div>
      <div class="bar"><i style="width:${Math.round((r.score / maxScore) * 100)}%"></i></div></div>
      ${delta}</div>`;
  }).join('');

  const surfaces = d.matrix.surfaces;
  $('heatmap').innerHTML =
    `<tr><th>브랜드</th>${surfaces.map((s) => `<th>${esc(s.name)}</th>`).join('')}</tr>` +
    d.matrix.rows.map((r) => `<tr><td class="brand">${r.rank}. ${esc(r.name)}</td>${
      r.cells.map((c) => {
        const pct = c.trials ? Math.round((c.mentions / c.trials) * 100) : 0;
        return `<td style="background:rgba(255,179,64,${(pct / 100) * 0.85})" title="${c.mentions}/${c.trials}">${pct}%</td>`;
      }).join('')}</tr>`).join('');

  renderHistory(d);
  renderPicks(d);
  resetQuiz(d);
}

function renderHistory(d) {
  const { weeks, series } = d.history;
  if (!weeks.length || !series.length) { $('historyChart').innerHTML = '<div class="loading">히스토리 없음</div>'; return; }
  const W = 960, H = 300, padL = 44, padR = 130, padT = 16, padB = 34;
  const maxRank = Math.max(10, ...series.flatMap((s) => s.ranks.filter(Boolean)));
  const x = (i) => padL + (i / Math.max(weeks.length - 1, 1)) * (W - padL - padR);
  const y = (rank) => padT + ((rank - 1) / (maxRank - 1)) * (H - padT - padB);
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="순위 변동 그래프">`;
  for (const r of [1, 3, 5, 10]) {
    if (r > maxRank) continue;
    svg += `<line x1="${padL}" x2="${W - padR}" y1="${y(r)}" y2="${y(r)}" stroke="#26305a"/>` +
      `<text x="${padL - 8}" y="${y(r) + 4}" fill="#9aa5c7" font-size="12" text-anchor="end">${r}위</text>`;
  }
  weeks.forEach((w, i) => {
    if (i % 2 && i !== weeks.length - 1) return;
    svg += `<text x="${x(i)}" y="${H - 10}" fill="#9aa5c7" font-size="11" text-anchor="middle">${w.slice(5)}</text>`;
  });
  series.forEach((s, si) => {
    const pts = s.ranks.map((r, i) => (r ? `${x(i)},${y(r)}` : null)).filter(Boolean);
    svg += `<polyline points="${pts.join(' ')}" fill="none" stroke="${COLORS[si % COLORS.length]}" stroke-width="3" stroke-linejoin="round"/>`;
    s.ranks.forEach((r, i) => { if (r) svg += `<circle cx="${x(i)}" cy="${y(r)}" r="3.5" fill="${COLORS[si % COLORS.length]}"/>`; });
    const lastI = s.ranks.map((r, i) => (r ? i : -1)).filter((i) => i >= 0).pop();
    if (lastI != null) {
      svg += `<text x="${x(lastI) + 10}" y="${y(s.ranks[lastI]) + 4}" fill="${COLORS[si % COLORS.length]}" font-size="13" font-weight="700">${esc(s.name)}</text>`;
    }
  });
  svg += '</svg>';
  $('historyChart').innerHTML = svg;
  $('historyLegend').innerHTML = series.map((s, i) =>
    `<span><i style="background:${COLORS[i % COLORS.length]}"></i>${esc(s.name)} (현재 ${s.current_rank}위)</span>`).join('');
}

function renderPicks(d) {
  $('pickList').innerHTML = d.picks.map((p) => `
    <div class="pick">
      <div class="q">“${esc(p.text)}”</div>
      <div class="firsts">${p.firsts.map((f) =>
        `<span class="tag">${esc(f.model)} → <b>${esc(f.brand)}</b></span>`).join('')}</div>
    </div>`).join('') || '<div class="loading">질문 데이터 없음</div>';
}

// ---- Quiz -------------------------------------------------------------
function shuffle(a) {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuizPool(d) {
  const pool = [];
  for (const p of d.picks) {
    const brands = [...new Set(p.firsts.map((f) => f.brand))];
    if (brands.length < 3) continue; // need distractors
    for (const f of p.firsts) {
      const options = shuffle([f.brand, ...shuffle(brands.filter((b) => b !== f.brand)).slice(0, 3)]);
      pool.push({ question: p.text, model: f.model, answer: f.brand, options, firsts: p.firsts });
    }
  }
  return shuffle(pool);
}

function resetQuiz(d) {
  quiz.pool = buildQuizPool(d);
  quiz.idx = 0;
  nextQuiz();
}

function nextQuiz() {
  const body = $('quizBody');
  $('quizScore').textContent = quiz.asked
    ? `점수 ${quiz.score} / ${quiz.asked} · 연속 정답 ${quiz.streak}`
    : 'AI의 취향을 맞혀보세요.';
  if (!quiz.pool.length) {
    body.innerHTML = '<p class="quiz-sub">이 카테고리는 퀴즈를 만들 만큼 AI들의 답이 갈리지 않았어요. 다른 카테고리를 골라보세요.</p>';
    return;
  }
  if (quiz.idx >= quiz.pool.length) quiz.idx = 0;
  const q = quiz.pool[quiz.idx++];
  body.innerHTML = `
    <p class="quiz-q">“${esc(q.question)}”</p>
    <p class="quiz-sub"><b>${esc(q.model)}</b>이(가) 1위로 꼽은 브랜드는?</p>
    <div class="quiz-options">${q.options.map((o) =>
      `<button data-brand="${esc(o)}">${esc(o)}</button>`).join('')}</div>
    <div class="quiz-explain"></div>`;
  body.querySelectorAll('button[data-brand]').forEach((btn) => {
    btn.addEventListener('click', () => {
      quiz.asked += 1;
      const correct = btn.dataset.brand === q.answer;
      if (correct) { quiz.score += 1; quiz.streak += 1; } else quiz.streak = 0;
      body.querySelectorAll('button[data-brand]').forEach((b) => {
        b.disabled = true;
        if (b.dataset.brand === q.answer) b.classList.add('correct');
        else if (b === btn) b.classList.add('wrong');
      });
      $('quizScore').textContent = `점수 ${quiz.score} / ${quiz.asked} · 연속 정답 ${quiz.streak}`;
      body.querySelector('.quiz-explain').innerHTML =
        `${correct ? '🎉 정답!' : `아쉬워요. 정답은 <b>${esc(q.answer)}</b>입니다.`}
         이 질문에서 AI들의 1위: ${q.firsts.map((f) => `${esc(f.model)} → <b>${esc(f.brand)}</b>`).join(' · ')}
         <br><button class="quiz-next">다음 문제 →</button>`;
      body.querySelector('.quiz-next').addEventListener('click', nextQuiz);
    });
  });
}

// ---- Init -------------------------------------------------------------
$('chips').innerHTML = CATEGORIES.map(([key, label]) =>
  `<button class="chip" data-key="${key}">${label}</button>`).join('');
$('chips').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip');
  if (btn) loadCategory(btn.dataset.key);
});
loadSnapshot().then(() => loadCategory(currentKey));
