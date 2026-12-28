// 画面：敷地図の編集、3Dの箱、落下の動き
{
const $ = id => document.getElementById(id), V = window.Volume, fmt = (n, d = 0) => n.toLocaleString('ja-JP', {maximumFractionDigits: d, minimumFractionDigits: d});
const RULE = {setback: ['壁面の後退', '#b4b4b4'], abs: ['絶対高さ', '#f0008c'], road: ['道路斜線', '#f00000'], side: ['隣地斜線', '#1a2fe0'], north: ['北側斜線', '#ffe000'], kodo: ['高度地区', '#ff8a00'],
  sky: ['天空率', '#00aeef'], shade: ['日影規制', '#7a1fd6'], bcr: ['建蔽率', '#9be000'], slim: ['塔状比 6', '#7d7d7d'], far: ['容積率', '#009a00']};
const R = (w, r = 0) => ({road: r ? 1 : 0, w: w || 6});
const SITES = {
  std: {pts: [[0, 0], [14, 0], [14, 14], [0, 14]], edges: [R(11, 1), R(), R(), R()]},
  corner: {pts: [[0, 0], [18, 0], [18, 20], [0, 20]], edges: [R(8, 1), R(6, 1), R(), R()]},
  skew: {pts: [[0, 0], [17, -3], [22, 14], [10, 24], [-3, 18]], edges: [R(8, 1), R(), R(), R(), R()]},
  flag: {pts: [[0, 0], [4, 0], [4, 12], [18, 12], [18, 28], [0, 28]], edges: [R(6, 1), R(), R(), R(), R(), R()]},
  wide: {pts: [[0, 0], [36, 0], [36, 28], [0, 28]], edges: [R(12, 1), R(), R(), R()]}
};
const copy = o => JSON.parse(JSON.stringify(o));
const DEF = {...copy(SITES.std), north: 15, zone: 'shogyo', far: 700, bcr: 80, abs: 0, kodo: '', shade: '', plane: 4, lat: 35.7, geo: null, px: 'auto', fh: 3.5, sbRoad: 0, sbSide: .5, plate: 60, shape: 'low', mode: 'sky', anim: 'cut', hour: 12};
let st = copy(DEF), sel = 0, selV = -1, undo = [], out = null, cage = false;
const NUM = {far: [50, 1300], bcr: [30, 100], abs: [0, 200], sbRoad: [0, 20], sbSide: [0, 20], fh: [2.5, 6], plate: [20, 1000], lat: [24, 46]};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- 敷地図 ----------
const svg = $('plan'), wrap = $('mapwrap'), site = $('site'), SH = window.Shape, map = createMap(() => paint());
let view = null, drag = null, tool = 'edit', draft = null, full = false, waiting = false;
const fingers = new Map(); let pinch = null;
const size = () => { view.w = wrap.clientWidth || 340; view.h = wrap.clientHeight || 320; };
function fit() {
  view = view || {}; size(); const xs = st.pts.map(p => p[0]), ys = st.pts.map(p => p[1]), m = full ? 14 : 9;
  const a = Math.min(...xs) - m, b = Math.max(...xs) + m, c = Math.min(...ys) - m, d = Math.max(...ys) + m; view.k = Math.min(view.w / (b - a), view.h / (d - c)); view.x = (a + b) / 2; view.y = (c + d) / 2;
}
const X = p => [view.w / 2 + (p[0] - view.x) * view.k, view.h / 2 - (p[1] - view.y) * view.k];
const orient = () => V.area(st.pts) > 0 ? 1 : -1, len = i => { const a = st.pts[i], b = st.pts[(i + 1) % st.pts.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
const name = i => String.fromCharCode(65 + i % 26) + (i > 25 ? Math.floor(i / 26) : '');
const outward = i => { const a = st.pts[i], b = st.pts[(i + 1) % st.pts.length], L = len(i) || 1, o = orient(); return [(b[1] - a[1]) / L * o, -(b[0] - a[0]) / L * o]; };
let pal = null, queued = 0;
function paint() { if (queued) return; queued = requestAnimationFrame(() => { queued = 0; if (!view) return; const q = k => '#' + css(k).getHexString(); if (!pal) { const bg = q('--bg'), dark = css('--bg').r < .5; pal = {bg, ink: q('--ink'), sub: q('--sub'), dark, bld: dark ? '#2c2c2c' : '#ececec', water: dark ? '#123b52' : '#bfe6f7'}; } map.draw($('mapc'), view, st.geo, pal); }); }
function limits() { // 見本の地図では範囲の外へ出さない
  if (!st.geo || map.online || !map.sample) return; const c = map.toLocal(st.geo, map.sample), h = map.sample.half; view.k = Math.max(view.k, .92); view.x = Math.min(c[0] + h, Math.max(c[0] - h, view.x)); view.y = Math.min(c[1] + h, Math.max(c[1] - h, view.y));
}
function drawPlan() {
  if (!view) fit(); size(); limits(); paint();
  svg.setAttribute('viewBox', `0 0 ${view.w} ${view.h}`);
  const n = st.pts.length, on = !!st.geo, tiny = Math.sqrt(Math.abs(V.area(st.pts))) * view.k < 60; let g = '', hit = '', lab = '';
  const txt = (p, t, s = '') => `<text x="${p[0]}" y="${p[1]}" ${s}>${t}</text>`;
  if (!tiny) st.edges.forEach((e, i) => {
    const a = st.pts[i], b = st.pts[(i + 1) % n], L = len(i) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, [ox, oy] = outward(i), A = X(a), B = X(b), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (e.road) {
      const z = on ? 0 : 5, q = [[a[0] - ux * z, a[1] - uy * z], [b[0] + ux * z, b[1] + uy * z]], r = q.map(p => [p[0] + ox * e.w, p[1] + oy * e.w]);
      g += `<path d="M${X(q[0])}L${X(q[1])}L${X(r[1])}L${X(r[0])}Z" fill="${on ? 'var(--hit)' : 'var(--line)'}" opacity="${on ? .22 : .7}"/>`;
      if (L * view.k > 60) lab += txt(X([mid[0] + ox * Math.min(e.w / 2, 5), mid[1] + oy * Math.min(e.w / 2, 5)]), `道路 ${Number(e.w)}m`);
    }
    if (L * view.k > 34) lab += txt(X([mid[0] + (e.road ? -ox * 20 : ox * (14 + 14 * Math.abs(ox))) / view.k, mid[1] + (e.road ? -oy * 20 : oy * (14 + 14 * Math.abs(ox))) / view.k]), `${name(i)} ${L.toFixed(1)}`);
    hit += `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${e.road ? 'var(--hit)' : 'var(--ink)'}" stroke-width="${i === sel ? 6 : 3}"/><line data-e="${i}" x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="transparent" stroke-width="24" style="cursor:pointer"/>`;
  });
  const vs = tiny ? '' : st.pts.map((p, i) => { const q = X(p), r = X([(p[0] + st.pts[(i + 1) % n][0]) / 2, (p[1] + st.pts[(i + 1) % n][1]) / 2]);
    return (len(i) * view.k > 60 ? `<circle cx="${r[0]}" cy="${r[1]}" r="4" fill="var(--ink)" pointer-events="none"/><circle data-m="${i}" cx="${r[0]}" cy="${r[1]}" r="11" fill="transparent" style="cursor:copy"/>` : '') + `<circle cx="${q[0]}" cy="${q[1]}" r="7" fill="${i === selV ? 'var(--hit)' : 'var(--bg)'}" stroke="var(--ink)" stroke-width="2" pointer-events="none"/><circle data-v="${i}" cx="${q[0]}" cy="${q[1]}" r="18" fill="transparent" tabindex="0" role="button" aria-label="頂点${i + 1}。矢印キーで動かす" style="cursor:move"/>`; }).join('');
  const N = st.north * Math.PI / 180, nx = view.w - 30, ny = 34, c = Math.sin(N) * 18, s = -Math.cos(N) * 18;
  const compass = `<path d="M${nx - c} ${ny - s}L${nx + c} ${ny + s}" stroke="var(--ink)" stroke-width="2"/><circle cx="${nx + c}" cy="${ny + s}" r="4" fill="var(--hit)"/>` + txt([nx + c * 1.7, ny + s * 1.5], 'N');
  const cc = X(SH.centre(st.pts)), body = `<path data-s="1" d="M${st.pts.map(p => X(p)).join('L')}Z" fill="${on ? 'var(--hit)' : 'var(--bg)'}" fill-opacity="${on ? tiny ? 1 : .12 : 1}" stroke="var(--hit)" stroke-width="${tiny ? 3 : 0}" style="cursor:move"/>`;
  let d = ''; if (draft && draft.length) { const q = draft.map(X); d = `<path d="M${q.join('L')}" fill="none" stroke="var(--hit)" stroke-width="4" stroke-linejoin="round"/>` + (tool === 'corner' ? q.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i ? 5 : 9}" fill="var(--bg)" stroke="var(--hit)" stroke-width="3"/>`).join('') : '');
    if (tool === 'corner') draft.forEach((p, i) => { if (i) { const o = draft[i - 1]; d += txt(X([(p[0] + o[0]) / 2, (p[1] + o[1]) / 2]), Math.hypot(p[0] - o[0], p[1] - o[1]).toFixed(1)); } }); }
  const bar = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1e3, 5e3, 2e4, 1e5, 5e5].find(m => m * view.k > 50) || 1e6, by = view.h - 14;
  const scale = `<path d="M12 ${by - 5}V${by}H${12 + bar * view.k}V${by - 5}" fill="none" stroke="var(--ink)" stroke-width="2"/>` + txt([12 + bar * view.k / 2, by - 13], bar >= 1e3 ? bar / 1e3 + 'km' : bar + 'm');
  svg.innerHTML = (draft && draft.length > 1 ? '' : g + body + (tool === 'edit' ? hit + lab : hit.replace(/data-e/g, 'data-x') + lab) + (tiny ? '' : txt(cc, fmt(Math.abs(V.area(st.pts)), 1) + '㎡', 'style="font-size:16px;font-weight:700"')) + (tool === 'edit' ? vs : '')) + d + scale + compass;
  svg.style.cursor = tool === 'edit' ? 'grab' : 'crosshair';
}
// 寸法と接道の表。入力中の欄を消さないよう、確定したときだけ描き直す
function dims() {
  $('dims').innerHTML = st.edges.map((e, i) => `<div class="${i === sel ? 'on' : ''}" data-r="${i}"><b>${name(i)}</b><input type="number" data-k="len" id="len${i}" aria-label="辺${name(i)}の長さ m" min="0.5" max="999" step="0.01" value="${len(i).toFixed(2)}"><button data-k="road" id="rd${i}" aria-pressed="${!!e.road}">${e.road ? '道路' : '隣地'}</button><input type="number" data-k="w" id="rw${i}" aria-label="辺${name(i)}の道路幅員 m" min="4" max="60" step="0.1" value="${e.road ? Number(e.w) : ''}" ${e.road ? '' : 'disabled'}></div>`).join('');
  $('areaIn').value = Math.abs(V.area(st.pts)).toFixed(2); const i = Math.max(0, sel), n = st.pts.length; $('rw').value = len(i).toFixed(2); $('rdp').value = len((i + 1) % n).toFixed(2);
}
const rowOf = ev => { const r = ev.target.closest('[data-r]'); return r ? +r.dataset.r : -1; };
$('dims').addEventListener('focusin', ev => { const i = rowOf(ev); if (i >= 0 && i !== sel) { sel = i; $('dims').querySelectorAll('[data-r]').forEach((d, k) => d.classList.toggle('on', k === i)); drawPlan(); } });
$('dims').addEventListener('change', ev => { const i = rowOf(ev), v = parseFloat(ev.target.value); if (i < 0) return; sel = i; if (!(v > 0)) return dims(); push();
  if (ev.target.dataset.k === 'len') st.pts = SH.setLength(st.pts, i, Math.min(999, Math.max(.5, v))); else { st.edges[i].w = Math.min(60, Math.max(4, v)); st.edges[i].est = 0; } change(); });
$('dims').addEventListener('click', ev => { if (ev.target.dataset.k === 'road') { sel = rowOf(ev); toggleRoad(sel); } });
function toggleRoad(i) {
  push(); const e = st.edges[i]; e.road = e.road ? 0 : 1; e.est = 0;
  if (e.road && st.geo) { const w = map.roadWidth(st.geo, st.pts[i], st.pts[(i + 1) % st.pts.length], outward(i)); if (w) { e.w = w; e.est = 1; } } change();
}
const reshape = p => { push(); st.pts = p; change(); };
$('areaIn').onchange = ev => { const v = parseFloat(ev.target.value), a = Math.abs(V.area(st.pts)); v > 0 ? reshape(SH.map(st.pts, Math.sqrt(Math.min(1e5, Math.max(10, v)) / a), 0)) : dims(); };
$('mkRect').onclick = () => { const w = parseFloat($('rw').value), d = parseFloat($('rdp').value); if (!(w > 0 && d > 0)) return; push(); const i = Math.max(0, sel), e = st.edges[i]; st.pts = SH.rect(st.pts, i, Math.min(300, w), Math.min(300, d)); st.edges = [{...e}, R(), R(), R()]; sel = 0; selV = -1; change(); };
for (const [i, d] of [['rotL', 1], ['rotR', -1]]) $(i).onclick = () => reshape(SH.map(st.pts, 1, d * (+$('rotStep').value || 1)));
$('sq').onclick = () => { const r = SH.square(st.pts, st.edges); if (!r || V.selfCross(r.pts)) return; push(); Object.assign(st, r); sel = 0; selV = -1; change(); };

function newSite(p) {
  if (!p || V.selfCross(p) || Math.abs(V.area(p)) < 10) { $('err').textContent = '形を読み取れませんでした。線が交差しないように囲んでください'; draft = null; return drawPlan(); }
  if (V.area(p) < 0) p.reverse();
  push(); st.pts = p; st.edges = p.map(() => R()); sel = 0; selV = -1; draft = null;
  if (st.geo) { // 道路は、向かいの道路縁が見つかり、敷地側の縁にも近い辺だけを候補にする
    const o = p.map((_, i) => ({i, l: len(i), w: map.roadWidth(st.geo, st.pts[i], st.pts[(i + 1) % p.length], outward(i))})).filter(q => q.w && q.l > 2 && q.w < 45 && map.nearEdge(st.geo, st.pts[q.i], st.pts[(q.i + 1) % p.length]) < 2.5);
    o.forEach(q => { st.edges[q.i] = {road: 1, w: q.w, est: 1}; }); if (o.length) sel = o[0].i;
  }
  setTool('edit'); change();
}
const raw = ev => { const r = svg.getBoundingClientRect(); return [(ev.clientX - r.left - view.w / 2) / view.k + view.x, -(ev.clientY - r.top - view.h / 2) / view.k + view.y]; };
const at = ev => raw(ev).map(v => Math.round(v * 10) / 10);
function zoomAt(f, px, py) { const x = (px - view.w / 2) / view.k + view.x, y = -(py - view.h / 2) / view.k + view.y; view.k = Math.min(60, Math.max(st.geo ? 6e-4 : 1, view.k * f)); view.x = x - (px - view.w / 2) / view.k; view.y = y + (py - view.h / 2) / view.k; drawPlan(); }
svg.addEventListener('pointerdown', ev => {
  if (ev.pointerType === 'mouse' && ev.button) return; const r = svg.getBoundingClientRect(); fingers.set(ev.pointerId, [ev.clientX - r.left, ev.clientY - r.top]); svg.setPointerCapture(ev.pointerId);
  if (fingers.size === 2) { if (drag && drag.undo) { st = undo.pop(); } drag = null; if (tool === 'free') draft = null; const [a, b] = [...fingers.values()]; pinch = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]}; return drawPlan(); }
  if (fingers.size > 2) return;
  if (tool === 'free') { draft = [raw(ev)]; drag = {free: 1}; $('err').textContent = ''; return; }
  if (tool === 'corner') { drag = {tap: 1, x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y}; return; }
  const d = ev.target.dataset || {};
  if (d.v !== undefined || d.m !== undefined) {
    push(); let i; if (d.m !== undefined) { i = +d.m + 1; st.pts.splice(i, 0, at(ev)); st.edges.splice(i, 0, {...st.edges[i - 1]}); if (sel >= i) sel++; } else i = +d.v; selV = i; drag = {i, undo: 1, moved: d.m !== undefined}; drawPlan();
  } else if (d.e !== undefined) { drag = {edge: +d.e, x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y}; }
  else if (d.s) { push(); drag = {all: st.pts.map(p => p.slice()), from: raw(ev), undo: 1}; }
  else drag = {x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y};
  ev.preventDefault();
});
svg.addEventListener('pointermove', ev => {
  if (!fingers.has(ev.pointerId)) return; const r = svg.getBoundingClientRect(); fingers.set(ev.pointerId, [ev.clientX - r.left, ev.clientY - r.top]);
  if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; view.x -= (c[0] - pinch.c[0]) / view.k; view.y += (c[1] - pinch.c[1]) / view.k; const f = d / pinch.d; pinch = {d, c}; return zoomAt(f, c[0], c[1]); }
  if (!drag) return;
  if (drag.free) { const p = raw(ev), q = draft[draft.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) * view.k > 3) { draft.push(p); drawPlan(); } return; }
  if (drag.i !== undefined) { const p = at(ev), n = st.pts.length; if ([st.pts[(drag.i + 1) % n], st.pts[(drag.i + n - 1) % n]].some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < .5)) return; st.pts[drag.i] = p; drag.moved = true; return drawPlan(); }
  if (drag.all) { const p = raw(ev), dx = p[0] - drag.from[0], dy = p[1] - drag.from[1]; if (!drag.moved && Math.hypot(dx, dy) * view.k < 4) return; drag.moved = true; st.pts = drag.all.map(q => [q[0] + dx, q[1] + dy]); return drawPlan(); }
  if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 6) drag.pan = true; if (drag.pan) { view.x = drag.vx - (ev.clientX - drag.x) / view.k; view.y = drag.vy + (ev.clientY - drag.y) / view.k; drawPlan(); }
});
const drop = ev => {
  if (!fingers.delete(ev.pointerId)) return; if (pinch) { if (!fingers.size) pinch = null; drag = null; return; } const d = drag; drag = null; if (!d) return;
  if (ev.type === 'pointercancel') { if (d.undo) st = undo.pop(); if (d.free) draft = null; return sync(); }
  if (d.free) return newSite(SH.fromStroke(draft, Math.max(.4, 8 / view.k)));
  if (d.tap) { if (d.pan) return; const p = at(ev); draft = draft || []; if (draft.length > 2 && Math.hypot(p[0] - draft[0][0], p[1] - draft[0][1]) * view.k < 20) return newSite(draft); draft.push(p); sync(); return; }
  if (d.edge !== undefined && !d.pan) { sel = d.edge; selV = -1; return sync(); }
  if (d.undo) { if (d.moved) change(); else { undo.pop(); sync(); } }
};
svg.addEventListener('pointerup', drop); svg.addEventListener('pointercancel', drop);
svg.addEventListener('wheel', ev => { if (!full && !ev.ctrlKey) return; ev.preventDefault(); const r = svg.getBoundingClientRect(); zoomAt(Math.exp(-ev.deltaY * .002), ev.clientX - r.left, ev.clientY - r.top); }, {passive: false});
svg.addEventListener('keydown', ev => {
  const v = ev.target.dataset && ev.target.dataset.v, m = {ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1]}[ev.key];
  if (v === undefined || !m) return; ev.preventDefault(); push(); selV = +v; st.pts[v] = [st.pts[v][0] + m[0], st.pts[v][1] + m[1]]; change(); svg.querySelector(`[data-v="${v}"]`).focus();
});
addEventListener('keydown', ev => { if (ev.key === 'Escape' && full) { if (draft) { draft = null; drawPlan(); } else setFull(false); } });
$('mzi').onclick = () => zoomAt(1.5, view.w / 2, view.h / 2); $('mzo').onclick = () => zoomAt(1 / 1.5, view.w / 2, view.h / 2);
function setTool(t) { tool = t; draft = null; for (const k of ['edit', 'free', 'corner']) $('t_' + k).setAttribute('aria-pressed', k === t); $('hint').textContent = {edit: '丸を引くと角が動き、辺の点を引くと角が増えます。敷地の中を引くと全体が動きます。', free: '敷地をひと筆で囲んでください。離すと多角形になります。二本指で地図を動かせます。', corner: '角を順に押し、最初の丸を押すと閉じます。引くと地図が動きます。'}[t]; drawPlan(); }
for (const k of ['edit', 'free', 'corner']) $('t_' + k).onclick = () => { $('err').textContent = ''; setTool(k); };
$('photo').onclick = () => { map.layer = map.layer === 'map' ? 'photo' : 'map'; $('photo').setAttribute('aria-pressed', map.layer === 'photo'); drawPlan(); };

function setFull(v) { full = v; site.classList.toggle('full', v); document.documentElement.style.overflow = v ? 'hidden' : ''; if (!v) { setTool('edit'); } fit(); sync(); (v ? $('done') : $('pick')).focus({preventScroll: true}); }
// 地図を開く。まだ場所がなければ、見本の街に今の敷地を置く
async function openMap() {
  setFull(true); $('mapMsg').textContent = '地図を読み込んでいます'; const on = await map.open();
  $('q').disabled = $('go').disabled = $('photo').disabled = !on; $('mapMsg').textContent = on ? '' : map.sample ? 'ここでは見本の地図（神田・約1km四方）だけ使えます。全国の地図と地名の検索は、1ファイル版で使えます。' : '地図を読み込めませんでした。';
  if (!on && !map.sample) return drawPlan();
  const g = map.sample || {lat: 35.693, lon: 139.7681}, away = st.geo && map.sample && Math.hypot(...map.toLocal(g, st.geo)) > 700;
  if (!st.geo || away) { push(); moveTo(map.sample ? map.toGeo(g, [128, 62]) : g); view.k = Math.min(view.w, view.h) / 260; } sync();
}
function moveTo(g) { const c = SH.centre(st.pts); st.geo = {lat: g.lat, lon: g.lon}; st.pts = st.pts.map(p => [p[0] - c[0], p[1] - c[1]]); st.north = 0; st.lat = Math.round(g.lat * 10) / 10; view.x = view.y = 0; }
// 原点から離れた場所に描いたら、原点を敷地へ移す
function rebase() { if (!st.geo) return; const c = SH.centre(st.pts); if (Math.hypot(c[0], c[1]) < 40) return; const g = map.toGeo(st.geo, c); st.geo = g; st.pts = st.pts.map(p => [p[0] - c[0], p[1] - c[1]]); view.x -= c[0]; view.y -= c[1]; st.north = 0; st.lat = Math.round(g.lat * 10) / 10; }
$('pick').onclick = $('pick2').onclick = openMap; $('done').onclick = () => setFull(false);
$('here').onclick = () => { if (!st.geo) return; push(); const c = SH.centre(st.pts); st.pts = st.pts.map(p => [p[0] - c[0] + view.x, p[1] - c[1] + view.y]); if (view.k < 6) view.k = 10; change(); };
$('off').onclick = () => { push(); st.geo = null; fit(); change(); };
$('find').onsubmit = async ev => { ev.preventDefault(); const q = $('q').value.trim(); if (!q) return; $('mapMsg').textContent = '探しています'; $('hits').textContent = '';
  try { const r = await map.search(q); $('mapMsg').textContent = r.length ? '' : '見つかりませんでした。町名までで試してください。'; r.forEach(h => { const b = document.createElement('button'); b.type = 'button'; b.textContent = h.name; b.onclick = () => { $('hits').textContent = ''; const c = map.toLocal(st.geo, h); view.x = c[0]; view.y = c[1]; view.k = 3; drawPlan(); }; $('hits').append(b); }); if (r.length === 1) $('hits').firstChild.click(); }
  catch (e) { $('mapMsg').textContent = '検索につながりませんでした。緯度,経度の入力か、地図を動かして探してください。'; } };
$('delV').onclick = () => { if (selV < 0 || st.pts.length < 4) return; push(); st.pts.splice(selV, 1); st.edges.splice(selV, 1); selV = -1; sel = 0; change(); };
function push() { undo.push(copy(st)); if (undo.length > 60) undo.shift(); }
$('undo').onclick = () => { if (draft && draft.length) { draft.pop(); return drawPlan(); } if (undo.length) { const g = JSON.stringify(st.geo); st = undo.pop(); sel = 0; selV = -1; if (JSON.stringify(st.geo) !== g) fit(); change(); } };
$('preset').onchange = ev => { if (!ev.target.value) return; push(); const s = copy(SITES[ev.target.value]), c = SH.centre(s.pts); if (st.geo) s.pts = s.pts.map(p => [p[0] - c[0] + view.x, p[1] - c[1] + view.y]); Object.assign(st, s); sel = 0; selV = -1; ev.target.value = ''; if (!st.geo || view.k < 6) fit(); change(); };

// ---------- 入力 ----------
$('zone').innerHTML = Object.entries(V.ZONES).map(([k, z]) => `<option value="${k}">${z.name}</option>`).join('');
$('zone').onchange = ev => { push(); const z = V.ZONES[ev.target.value]; Object.assign(st, {zone: ev.target.value, far: z.far, bcr: z.bcr, abs: z.abs, shade: z.shade, plane: z.plane, kodo: ''}); change(); };
for (const [k, [a, b]] of Object.entries(NUM)) $(k).onchange = ev => { push(); const v = parseFloat(ev.target.value); st[k] = isFinite(v) ? Math.min(b, Math.max(a, v)) : st[k]; change(); };
for (const k of ['kodo', 'shade']) $(k).onchange = ev => { push(); st[k] = ev.target.value; change(); };
for (const k of ['plane']) $(k).onchange = ev => { push(); st[k] = +ev.target.value; change(); };
$('px').onchange = ev => { st.px = ev.target.value; save(); show(); };
$('north').oninput = ev => { st.north = +ev.target.value; drawPlan(); $('northO').textContent = st.north + '°'; };
$('north').onpointerdown = push; $('north').onchange = () => change();
$('hour').oninput = ev => { st.hour = +ev.target.value; light(); save(); };
const pick = (id, k, v, re) => $(id).onclick = () => { st[k] = v; re ? change() : (sync(), save(), show()); };
pick('mSlant', 'mode', 'slant'); pick('mSky', 'mode', 'sky'); pick('aCut', 'anim', 'cut'); pick('aPile', 'anim', 'pile'); pick('sLow', 'shape', 'low', 1); pick('sTall', 'shape', 'tall', 1);
for (const [i, f] of [['zi', 1.25], ['zo', .8]]) $(i).onclick = () => { zoom = Math.min(5, Math.max(.4, zoom * f)); const h = cam.top / f; if (h < 1) return; cam.top = h; cam.bottom = -h; cam.right = h * asp; cam.left = -h * asp; cam.updateProjectionMatrix(); draw(); };
$('play').onclick = () => show(); $('cage').onclick = () => { cage = !cage; sync(); if (cageObj) cageObj.visible = cage; draw(); };
function sync() {
  for (const k of [...Object.keys(NUM), 'zone', 'kodo', 'shade', 'plane', 'px', 'north', 'hour']) $(k).value = st[k];
  $('northO').textContent = st.north + '°';
  for (const [i, k, v] of [['mSlant', 'mode', 'slant'], ['mSky', 'mode', 'sky'], ['aCut', 'anim', 'cut'], ['aPile', 'anim', 'pile'], ['sLow', 'shape', 'low'], ['sTall', 'shape', 'tall']]) $(i).setAttribute('aria-pressed', st[k] === v);
  $('cage').setAttribute('aria-pressed', cage); $('undo').disabled = !undo.length; $('delV').disabled = selV < 0 || st.pts.length < 4;
  const g = !!st.geo; $('north').disabled = $('lat').disabled = g; $('northO').textContent = g ? '地図に合わせています' : st.north + '°'; site.classList.toggle('geo', g); $('off').hidden = $('here').hidden = !g;
  $('est').textContent = st.edges.some(e => e.road && e.est) ? '道路の幅員は地図の道路縁から測った目安です。実際の幅員は自治体の道路台帳で確かめてください。' : '';
  if (draft && draft.length) $('undo').disabled = false;
  drawPlan(); dims();
}
const save = () => { try { localStorage.setItem('volume1', JSON.stringify(st)); } catch (e) {} };
// 計算は別スレッドで。新しい入力が来たら古い計算は捨てる
let timer = 0, job = null, turn = 0;
function change() { rebase(); sync(); save(); clearTimeout(timer); $('say').textContent = '計算しています'; timer = setTimeout(run, 60); }
const input = () => ({...copy(st), cell: V.autoCell(Math.abs(V.area(st.pts)))});
function run() {
  $('err').textContent = ''; const id = ++turn, inp = input(); if (job) { job.terminate(); job = null; }
  const done = r => { if (id !== turn) return; job = null; if (r.error) fail(r.error); else { out = r; for (const m of ['slant', 'sky']) if (out[m]) { const w = out[m]; w.reason = (k, f) => f > 90 ? 'far' : V.WHY[w.why[k * 90 + f - 1]]; } if (!out.slant && !out.sky) fail('後退や高さの条件が厳しく、建てられる箱がありません'); else show(); } };
  if (!inp.edges.some(e => e.road)) return fail('道路に接する辺を選び、「隣地」を押して「道路」に変えてください');
  const local = () => { try { done(V.plain(inp)); } catch (e) { done({error: e.message}); } };
  try {
    const u = URL.createObjectURL(new Blob([`(${VolumeEngine})(self);onmessage=e=>{let r;try{r=self.Volume.plain(e.data)}catch(x){r={error:x.message}}postMessage(r)}`], {type: 'text/javascript'})); job = new Worker(u); URL.revokeObjectURL(u);
    job.onmessage = e => { const w = job; done(e.data); if (w) w.terminate(); }; job.onerror = () => { job = null; if (id === turn) local(); }; job.postMessage(inp);
  } catch (e) { job = null; local(); }
}
function fail(t) { out = null; $('err').textContent = t; $('say').textContent = ''; $('gfa').textContent = '–'; $('sum').textContent = t; for (const i of ['pair', 'cut', 'fl', 'verdict', 'tight']) $(i).textContent = ''; clear(); draw(); }

// ---------- 3D ----------
let ren, scene, cam, ctl, group, sunL, mesh, cageObj, frame = 0, anim = null, okGL = true;
const css = k => { const d = document.createElement('i'); d.style.color = `var(${k})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); const m = c.match(/[\d.]+/g).map(Number); return new THREE.Color(m[0] / 255, m[1] / 255, m[2] / 255); };
try {
  ren = new THREE.WebGLRenderer({antialias: true, alpha: true}); ren.setPixelRatio(Math.min(2, devicePixelRatio)); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
  $('stage').prepend(ren.domElement); scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  ctl = new THREE.OrbitControls(cam, ren.domElement); ctl.enableZoom = false; ctl.enablePan = false; ren.domElement.style.touchAction = 'pan-y'; ctl.maxPolarAngle = 1.5; ctl.addEventListener('change', draw);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, .78)); sunL = new THREE.DirectionalLight(0xffffff, .34); sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048); sunL.shadow.bias = -.0008; sunL.shadow.normalBias = .05; scene.add(sunL, sunL.target);
} catch (e) { okGL = false; $('say').textContent = 'この端末では3Dを表示できません。数値は下に出ます'; }
function draw() { if (okGL && !frame) frame = requestAnimationFrame(tick); }
function resize() { if (!okGL) return; const s = $('stage'); ren.setSize(s.clientWidth, s.clientHeight); asp = s.clientWidth / s.clientHeight; if (asp > 1) cam.setViewOffset(s.clientWidth, s.clientHeight, -s.clientWidth * .13, 0, s.clientWidth, s.clientHeight); else cam.setViewOffset(s.clientWidth, s.clientHeight, 0, -10, s.clientWidth, s.clientHeight); aim(); draw(); }
function clear() { anim = null; if (group) { scene.remove(group); group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } group = mesh = cageObj = null; }
function light() {
  $('hourO').textContent = `${Math.floor(st.hour)}時${st.hour % 1 ? st.hour % 1 * 60 + '分' : ''}`;
  if (!okGL || !out) return;
  const r = st.north * Math.PI / 180, s = V.sun(st.hour, st.lat, [Math.sin(r), Math.cos(r)]), d = reach * 2.2, c = centre;
  sunL.target.position.copy(c); sunL.target.updateMatrixWorld(); sunL.position.set(c.x + s.dir[0] * d, c.y + s.tan * d, c.z - s.dir[1] * d);
  const q = sunL.shadow.camera, w = reach * 1.7; q.left = q.bottom = -w; q.right = q.top = w; q.near = 1; q.far = d * 3; q.updateProjectionMatrix(); draw();
}
let reach = 30, centre = new THREE.Vector3(), aimed = '', asp = 1, zoom = 1;
function aim() {
  if (!out || !okGL) return;
  const half = reach * 1.12 * (asp < 1 ? 1.1 / asp : 1) / zoom, dist = reach * 6;
  cam.top = half; cam.bottom = -half; cam.right = half * asp; cam.left = -half * asp;
  const e = out.S.E[out.S.main], th = out.S.th, ox = e.out[0] * Math.cos(th) - e.out[1] * Math.sin(th), oy = e.out[0] * Math.sin(th) + e.out[1] * Math.cos(th);
  const v = new THREE.Vector3(ox - oy, 1.05, -(oy + ox)).normalize().multiplyScalar(dist);
  ctl.target.copy(centre); cam.position.copy(centre).add(v); cam.near = 1; cam.far = dist * 3; cam.updateProjectionMatrix(); ctl.update();
}
const poly = (p, y, mat) => { const g = new THREE.ShapeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(q[0], q[1])))); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; };
const line = (p, y, color, loop) => new (loop ? THREE.LineLoop : THREE.Line)(new THREE.BufferGeometry().setFromPoints(p.map(q => new THREE.Vector3(q[0], y, -q[1]))), new THREE.LineBasicMaterial({color}));

const ORDER = ['setback', 'abs', 'road', 'side', 'north', 'kodo', 'sky', 'shade', 'bcr', 'slim', 'far'];
function show() {
  if (!out) return;
  const S = out.S, r = out[st.mode], fh = st.fh, u = S.u;
  clear(); if (!r) { $('say').textContent = 'この方法では建てられる箱がありません'; return draw(); }
  // 落とし始めの塊：高さは答えより一回り大きく、箱が多すぎない範囲で
  const other = out[st.mode === 'sky' ? 'slant' : 'sky'], topF = Math.max(r.floors, Math.min(other ? other.floors : 0, r.floors * 1.6)), N = Math.max(r.floors, Math.min(88, Math.ceil(topF * 1.12) + 2));
  const cnt = {}; S.cells.forEach((c, k) => { for (let f = r.H[k] + 1; f <= N; f++) { const w = r.reason(k, f); cnt[w] = (cnt[w] || 0) + 1; } });
  const phases = ORDER.filter(k => cnt[k]);
  panels(r, cnt, phases, N);
  if (okGL) {
    const P = S.P, xs = P.map(p => p[0]), ys = P.map(p => p[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, ct = Math.cos(S.th), sn = Math.sin(S.th);
    reach = Math.max(Math.hypot(Math.max(...xs) - mx, Math.max(...ys) - my) * 1.25, N * fh * .66) + 3; centre.set(mx * ct - my * sn, N * fh * .43, -(mx * sn + my * ct));
    group = new THREE.Group(); group.rotation.y = S.th; scene.add(group);
    const ink = css('--ink'), bg = css('--bg'), ln = css('--line'), mat = c => new THREE.MeshLambertMaterial({color: c, side: THREE.DoubleSide});
    const G = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({opacity: .13})); G.position.set(mx, -.06, -my); G.receiveShadow = true; group.add(G);
    S.E.forEach(e => { if (!e.road) return; const x = [(e.b[0] - e.a[0]) / e.L, (e.b[1] - e.a[1]) / e.L], z = 14, q = [[e.a[0] - x[0] * z, e.a[1] - x[1] * z], [e.b[0] + x[0] * z, e.b[1] + x[1] * z]];
      group.add(poly([q[0], q[1], [q[1][0] + e.out[0] * e.w, q[1][1] + e.out[1] * e.w], [q[0][0] + e.out[0] * e.w, q[0][1] + e.out[1] * e.w]], -.04, mat(ln))); });
    group.add(poly(P, 0, mat(bg)), line(P, .04, ink, true));
    // 5m の升目と十字。縮尺の目安を兼ねる
    const T = 5, pl = [], gr = [], o = S.E[S.main].a, seen = {}, far = 11;
    const a0 = Math.floor((Math.min(...xs) - far - o[0]) / T), a1 = Math.ceil((Math.max(...xs) + far - o[0]) / T), b0 = Math.floor((Math.min(...ys) - far - o[1]) / T), b1 = Math.ceil((Math.max(...ys) + far - o[1]) / T);
    for (let a = a0; a < a1; a++) for (let b = b0; b < b1; b++) {
      const x = o[0] + (a + .5) * T, y = o[1] + (b + .5) * T; if (V.inside(P, x, y) || Math.min(...S.E.map(e => V.segDist(e.a, e.b, x, y))) > far) continue;
      const q = .5; pl.push(x - q, .02, -y, x + q, .02, -y, x, .02, -y - q, x, .02, -y + q);
      for (const [p, z, d, e] of [[a, b, 1, 0], [a, b + 1, 1, 0], [a, b, 0, 1], [a + 1, b, 0, 1]]) { const id = [p, z, d]; if (seen[id]) continue; seen[id] = 1; for (let t = 0; t < 8; t++) { const u0 = (t + .3) / 8 * T, u1 = u0 + .22; gr.push(o[0] + p * T + d * u0, .01, -(o[1] + z * T + e * u0), o[0] + p * T + d * u1, .01, -(o[1] + z * T + e * u1)); } }
    }
    const seg = (v, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return new THREE.LineSegments(g, new THREE.LineBasicMaterial({color: c})); };
    group.add(seg(pl, ink), seg(gr, css('--sub')));
    const dots = (ps, color, y) => { if (ps.length) group.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(ps.map(p => new THREE.Vector3(p.x, y, -p.y))), new THREE.PointsMaterial({color, size: 5, sizeAttenuation: false}))); };
    if (r.sky) dots(r.sky, RULE.sky[1], .1); if (r.shade) { dots(r.shade.filter(p => p.line === 0), RULE.shade[1], .1); dots(r.shade.filter(p => p.line === 1), '#a99bd6', .1); }
    const made = boxes(S, r, N, phases); mesh = made.mesh; group.add(mesh);
    $('pxO').textContent = `いまは ${fmt(made.px, 2)}m 角・約${fmt(made.count / 1e4, made.count < 1e5 ? 1 : 0)}万個${st.px !== 'auto' && made.px > st.px * 1.2 ? '。箱が多すぎるため、描ける細かさに抑えています' : ''}`;
    cageObj = makeCage(S, N * fh); cageObj.visible = cage; group.add(cageObj);
    const key = JSON.stringify([st.pts, N, st.fh, S.th]); if (key !== aimed) { aimed = key; aim(); }
    light(); start(phases, cnt, {u, r, uni: made.uni, end: made.end});
  }
}
// 斜線の面（後退・絶対高さを除く、高さの上限）を網で描く
function makeCage(S, top) {
  const v = [], c = [], at = (i, j) => i < 0 || j < 0 || i >= S.nx || j >= S.ny || S.idx[j * S.nx + i] < 0 ? null : S.cells[S.idx[j * S.nx + i]];
  const h = q => { let m = top, k = null; for (const [n, x] of [['road', q.hRoad], ['side', q.hSide], ['north', q.hNorth], ['kodo', q.hKodo]]) if (x < m) { m = x; k = n; } return [m, k]; };
  S.cells.forEach(q => [[1, 0], [0, 1]].forEach(d => { const p = at(q.i + d[0], q.j + d[1]); if (!p) return; const a = h(q), b = h(p), k = a[1] || b[1]; if (!k) return; const w = new THREE.Color(RULE[k][1]); v.push(q.x, a[0], -q.y, p.x, b[0], -p.y); c.push(w.r, w.g, w.b, w.r, w.g, w.b); }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({vertexColors: true}));
}
// 規定で決まる一階分の箱を、さらに細かい立方体に割る。動きは頂点シェーダーで計算する
const PH = 1.5, SP = 1.25, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], coarse = matchMedia('(pointer: coarse)').matches;
function boxes(S, r, N, phases) {
  const cut = st.anim === 'cut', u = S.u, fh = st.fh, at = (i, j, f) => { const k = i < 0 || j < 0 || i >= S.nx || j >= S.ny ? -1 : S.idx[j * S.nx + i]; return k >= 0 && r.H[k] >= f; };
  let floors = 0; S.cells.forEach((c, k) => { for (let f = 1; f <= (cut ? N : r.H[k]); f++) if (!(cut && buried(c, k, f))) floors++; });
  function buried(c, k, f) { return r.H[k] > f && at(c.i - 1, c.j, f) && at(c.i + 1, c.j, f) && at(c.i, c.j - 1, f) && at(c.i, c.j + 1, f); }
  const budget = st.px === 'auto' ? coarse ? 9e4 : 26e4 : coarse ? 25e4 : 9e5, want = st.px === 'auto' ? .25 : +st.px, total = n => floors * n * n * Math.max(1, Math.round(fh / u * n));
  let n = Math.max(1, Math.round(u / want)); while (n > 1 && total(n) > budget) n--;
  const m = Math.max(1, Math.round(fh / u * n)), px = u / n, ph = fh / m, count = floors * n * n * m, pos = new Float32Array(count * 3), mot = new Float32Array(count * 4), col = new Uint8Array(count * 3);
  const any = Object.fromEntries(ORDER.map(k => [k, [1, 3, 5].map(q => parseInt(RULE[k][1].substr(q, 2), 16))])), per = Math.min(.42, 5 / r.floors), xs = S.P.map(p => p[0]), ys = S.P.map(p => p[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  let q = 0;
  S.cells.forEach((c, k) => { const H = r.H[k], stop = r.reason(k, H + 1);
    for (let f = 1; f <= (cut ? N : H); f++) { if (cut && buried(c, k, f)) continue; const why = f > H ? r.reason(k, f) : '', p = phases.indexOf(why);
      for (let l = 0; l < m; l++) for (let b = 0; b < n; b++) for (let a = 0; a < n; a++, q++) {
        const x = c.x - u / 2 + (a + .5) * px, y = c.y - u / 2 + (b + .5) * px, z = (f - 1) * fh + (l + .5) * ph, I = c.i * n + a, J = c.j * n + b, L = (f - 1) * m + l, r1 = Math.random(), r2 = Math.random();
        pos.set([x, z, -y], q * 3);
        const dx = x - mx, dz = my - y, d = Math.hypot(dx, dz) || 1, v = 2 + 4 * r2;
        if (why) mot.set([.7 + p * PH + (1 - z / (N * fh)) * SP * .55 + r1 * SP * .6, dx / d * v + (r1 - .5) * 2, dz / d * v + (r2 - .5) * 2, 1 + 2 * r1], q * 4);
        else mot.set([cut ? 1e6 : .2 + (f - 1) * per + l / m * .2 + r1 * .5, 0, 0, r2], q * 4);
        const tone = Math.pow(((f - 1) * m + l + .5) / (Math.max(1, H) * m), 1.5) * 17, w = any[why || stop], on = why || BAYER[((I - J) & 3) * 4 + (L & 3)] < tone, g = (l === 0 ? .8 : 1) * (.86 + .14 * r1);
        col.set(on ? w.map(e => e * g) : [255 * g, 255 * g, 255 * g], q * 3);
      } } });
  const base = new THREE.BoxGeometry(px * .97, ph * .97, px * .97), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.normal = base.attributes.normal; g.instanceCount = count;
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3)); g.setAttribute('aMot', new THREE.InstancedBufferAttribute(mot, 4)); g.setAttribute('color', new THREE.InstancedBufferAttribute(col, 3, true));
  const uni = {uT: {value: 0}, uCut: {value: cut ? 1 : 0}, uRest: {value: ph / 2}};
  const head = `attribute vec3 aPos; attribute vec4 aMot; uniform float uT, uCut, uRest;
mat3 turn(vec3 a, float t) { a = normalize(a); float s = sin(t), c = cos(t), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
void fall(out vec3 p, out mat3 m, out float s) {
  p = aPos; m = mat3(1.); s = 1.; float d = uT - aMot.x;
  if (uCut > .5) { if (d > 0.) { float G = 26., v = aMot.w, h = max(0., aPos.y - uRest), T = (v + sqrt(v*v + 2.*G*h)) / G, b = (G*T - v) * .32, T2 = 2.*b / G, e = min(d, T + T2);
    p.y = d < T ? aPos.y + v*d - G*d*d*.5 : d < T + T2 ? uRest + b*(d-T) - G*(d-T)*(d-T)*.5 : uRest; p.xz += aMot.yz * e; m = turn(vec3(aMot.y, .3, aMot.z), e * 4.); s = clamp(1. - (d - T - T2 - .25) / .5, 0., 1.); } }
  else { float h = 34., T = sqrt(h / 20.); if (d < 0.) s = 0.; else if (d < T) p.y += h - 20.*d*d; else { float e = d - T; if (e < .25) p.y += 5.*e - 20.*e*e; } } }
`;
  const patch = M => { M.onBeforeCompile = sh => { Object.assign(sh.uniforms, uni); sh.vertexShader = head + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 fp; mat3 fm; float fs; fall(fp, fm, fs); vec3 objectNormal = fm * normal;').replace('#include <begin_vertex>', (M.isMeshDepthMaterial ? 'vec3 fp; mat3 fm; float fs; fall(fp, fm, fs);' : '') + 'vec3 transformed = fp + fm * position * fs;'); }; return M; };
  const mesh = new THREE.Mesh(g, patch(new THREE.MeshLambertMaterial({vertexColors: true}))); mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking})); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  return {mesh, uni, px, count, end: cut ? .7 + phases.length * PH + 3.6 : .2 + r.floors * per + 2.4};
}
function start(phases, cnt, g) { anim = {phases, cnt, g, cut: st.anim === 'cut', end: g.end, t: calm.matches ? 1e3 : 0, last: 0, said: -2}; draw(); }
function step(A) {
  const {g, t} = A; g.uni.uT.value = t;
  const p = A.cut ? t < .7 ? -1 : Math.min(A.phases.length, Math.floor((t - .7) / PH)) : t < A.end - 1 ? -1 : A.phases.length;
  if (p !== A.said) { A.said = p; const k = A.phases[p]; $('say').textContent = p < 0 ? A.cut ? '敷地いっぱいの箱から' : '下の階から積む' : k ? `${RULE[k][0]}で ${fmt(A.cnt[k] * g.u * g.u)}㎡ 落ちる` : `${g.r.floors}階建て${A.cut ? 'が残る' : 'で止まる'}`; }
}
function tick(now) {
  frame = 0;
  if (anim) { const d = anim.last ? Math.min(.05, (now - anim.last) / 1000) : 0; anim.last = now; anim.t += d; step(anim); if (anim.t >= anim.end) anim = null; else draw(); }
  ren.render(scene, cam);
}

// ---------- 数値 ----------
function panels(r, cnt, phases, N) {
  const S = out.S, ca = S.u * S.u, pc = v => fmt(v / S.A * 100) + '%';
  $('gfa').textContent = fmt(r.gfa); $('sum').textContent = `容積率 ${pc(r.gfa)}（上限 ${fmt(S.far)}%）　${r.floors}階・${fmt(r.floors * st.fh, 1)}m　建蔽率 ${pc(r.foot)}`;
  const a = out.slant, b = out.sky, card = (t, q, w) => `<div class="${w ? 'win' : ''}"><p>${t}</p><b>${q ? pc(q.gfa) : 'なし'}</b><span>${q ? `${fmt(q.gfa)}㎡・${q.floors}階・${fmt(q.floors * st.fh, 1)}m` : '建てられません'}</span></div>`;
  const ga = a ? a.gfa : 0, gb = b ? b.gfa : 0, tie = Math.abs(ga - gb) < S.A * .02;
  $('pair').innerHTML = card('斜線制限で建てる', a, ga > gb && !tie) + card('天空率で建てる', b, gb > ga && !tie);
  $('verdict').textContent = tie ? `どちらでも延床はほぼ同じです。${S.A * S.far / 100 - Math.max(ga, gb) < S.A * .05 ? '容積率を使い切れているので、違いは建物の形に出ます。' : ''}` : gb > ga ? `天空率を使うと、延床が ${fmt(gb - ga)}㎡ 増えます。` : `この敷地では斜線制限のまま建てる方が ${fmt(ga - gb)}㎡ 有利です。`;
  const max = Math.max(1, ...phases.map(k => cnt[k]));
  $('cut').innerHTML = phases.map(k => `<div><span>${RULE[k][0]}</span><i style="width:${Math.max(.5, cnt[k] / max * 100)}%;background:${RULE[k][1]}"></i><b>${fmt(cnt[k] * ca)}㎡</b></div>`).join('') + `<p class="note" style="margin-top:8px">敷地いっぱいに${N}階まで積んだ箱を、上の行から順にふるい落とした床面積です。残った箱の色は、そこから上を止めた規定を表します。</p>`;
  const fl = []; for (let f = r.floors; f > 0; f--) { let n = 0; r.H.forEach(v => { if (v >= f) n++; }); fl.push([f, n * ca]); } const fm = Math.max(...fl.map(q => q[1]));
  $('fl').innerHTML = fl.map(([f, v]) => `<div><span>${f}階</span><i style="width:${v / fm * 100}%"></i><b>${fmt(v)}㎡</b></div>`).join('');
  const s = [`敷地 ${fmt(S.A, 1)}㎡、容積率の上限は ${fmt(S.far)}%${S.farRoad < st.far ? `（前面道路 ${S.W}m で決まる）` : '（指定容積率で決まる）'}、道路斜線の適用距離は ${S.L}m。`];
  if (r.sky && r.sky.length) { const m = r.sky.slice().sort((p, q) => p.plan - p.conf - q.plan + q.conf)[0]; s.push(`天空率が最も厳しい点は${m.road ? '道路の反対側' : '隣地側'}で、計画 ${fmt(m.plan * 100, 2)}% に対し適合建築物 ${fmt(m.conf * 100, 2)}%。`); }
  if (r.shade && r.shade.length) [0, 1].forEach(l => { const q = r.shade.filter(p => p.line === l).sort((p, q) => q.hours - p.hours)[0]; if (q) s.push(`${l ? 10 : 5}mラインの日影は最長 ${fmt(q.hours, 1)}時間（制限 ${q.lim}時間）。`); });
  if (r.noShade) s.push('日影規制の対象にならない高さに抑えた方が大きく建ちます。');
  $('tight').textContent = s.join('');
}

// ---------- 起動 ----------
function boot(d) {
  let s = d && d.st; if (!s) try { s = JSON.parse(localStorage.getItem('volume1')); } catch (e) {}
  if (s && Array.isArray(s.pts) && s.edges && s.pts.length === s.edges.length && V.ZONES[s.zone]) st = {...DEF, ...s};
  if (st.geo) map.open().then(on => { if (!on && !map.sample) st.geo = null; sync(); });
  sync(); resize(); run(); light();
}
const ro = new ResizeObserver(() => { resize(); if (view) drawPlan(); }); ro.observe($('stage')); ro.observe(wrap);
const theme = () => { pal = null; drawPlan(); if (out) show(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme); const mo = new MutationObserver(theme); mo.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({st}));
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
