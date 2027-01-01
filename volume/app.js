// 画面：敷地図の編集、3Dの箱、落下の動き
{
const $ = id => document.getElementById(id), V = window.Volume, fmt = (n, d = 0) => n.toLocaleString('ja-JP', {maximumFractionDigits: d, minimumFractionDigits: d});
const RULE = {setback: ['壁面の後退', '#b4b4b4'], abs: ['絶対高さ', '#f0008c'], road: ['道路斜線', '#f00000'], side: ['隣地斜線', '#1a2fe0'], north: ['北側斜線', '#ffe000'], kodo: ['高度地区', '#ff8a00'],
  sky: ['天空率', '#00aeef'], shade: ['日影規制', '#7a1fd6'], bcr: ['建蔽率', '#9be000'], slim: ['塔状比 6', '#7d7d7d'], far: ['容積率', '#009a00'], op: ['形の操作', '#c8b48c'], void: ['足元の抜け', '#9fc4c4']};
// 形の操作：名前と、何をして何が得られるか
const OPS = {'': ['自由に積む', '規定に触れない所まで、箱を一つずつ積みます。いちばん入りますが、階ごとに形が変わります。'], plate: ['基準階を積む', '全部の階を同じ平面にします。オフィスや住宅の基準階向きです。'], podium: ['低層＋基準階', '足元を敷地いっぱいに広げ、上に基準階を積みます。店やロビーを下に置く形です。'], high: ['細くして高く', '平面を絞って空を空け、階数をいちばん伸ばします。'], step: ['途中で一度絞る', '上の方だけ道路や隣から引いて、もう少し上へ伸ばします。'], jog: ['出入りを限度まで', '基準階のまわりに、決めた幅まで床の出っぱりと引っ込みを許します。'], twin: ['二棟に割る', '間を空けて二棟にし、隙間から空を見せます。'], shift: ['層をずらす', 'ほぼ同じ大きさの層を、決めた幅まで横にずらして積みます。張り出しの下は空きます。'], lift: ['足元を抜く（ピロティ）', '平面の約4分の1のコアだけを地面に下ろし、足元を抜いて建物を持ち上げます。抜けた所から空が見えます。']};
const R = (w, r = 0) => ({road: r ? 1 : 0, w: w || 6});
const SITES = {
  std: {pts: [[0, 0], [14, 0], [14, 14], [0, 14]], edges: [R(11, 1), R(), R(), R()]},
  corner: {pts: [[0, 0], [18, 0], [18, 20], [0, 20]], edges: [R(8, 1), R(6, 1), R(), R()]},
  skew: {pts: [[0, 0], [17, -3], [22, 14], [10, 24], [-3, 18]], edges: [R(8, 1), R(), R(), R(), R()]},
  flag: {pts: [[0, 0], [4, 0], [4, 12], [18, 12], [18, 28], [0, 28]], edges: [R(6, 1), R(), R(), R(), R(), R()]},
  wide: {pts: [[0, 0], [36, 0], [36, 28], [0, 28]], edges: [R(12, 1), R(), R(), R()]}
};
const copy = o => JSON.parse(JSON.stringify(o));
const DEF = {...copy(SITES.std), north: 15, zone: 'shogyo', far: 700, bcr: 80, abs: 0, kodo: '', shade: '', plane: 4, lat: 35.7, geo: null, px: 'auto', fh: 3.5, sbRoad: 0, sbSide: .5, plate: 60, shape: 'low', op: '', opP: 0, opJ: 1, opL: 0, mode: 'sky', anim: 'cut', hour: 12, view: 'box', cut: null, cutY: null, cutDir: 'y', quest: ''};
let st = copy(DEF), sel = 0, selV = -1, undo = [], out = null, cage = false;
const NUM = {far: [50, 1300], bcr: [30, 100], abs: [0, 200], sbRoad: [0, 20], sbSide: [0, 20], fh: [2.5, 6], plate: [20, 1000], lat: [24, 46], opJ: [.5, 6]};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- 敷地図 ----------
const svg = $('plan'), wrap = $('mapwrap'), site = $('site'), SH = window.Shape, map = createMap(() => { paint(); clearTimeout(tt); tt = setTimeout(() => { if (out && ['city', 'shade', 'sky', 'cut'].includes(st.view)) { vw.VIEW[st.view].prep(); vw.go(); } }, 120); });
let tt = 0, view = null, drag = null, tool = 'edit', draft = null, full = false, waiting = false;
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

// 略検討なので、道路の際まで正確に描かなくてよい。近い辺は地図の道路縁へ合わせる
function fitRoads(tol) {
  $('snap').textContent = ''; if (!st.geo) return []; const q = map.fitRoad(st.geo, st.pts, tol || Math.min(4, Math.max(2, 14 / view.k))); if (!q || V.selfCross(q.pts) || V.area(q.pts) * V.area(st.pts) <= 0) return [];
  st.pts = q.pts; if (q.by > .05) $('snap').textContent = `辺 ${q.on.map(i => String.fromCharCode(65 + i)).join('・')} を、地図の道路の際に合わせました（最大 ${fmt(q.by, 1)}m）。「元に戻す」で戻せます。`; return q.on;
}
// 道路は、向かいの道路縁が見つかり、敷地側の縁にも近い辺だけを候補にする
function findRoads(near) {
  const n = st.pts.length, o = st.pts.map((_, i) => ({i, l: len(i), w: map.roadWidth(st.geo, st.pts[i], st.pts[(i + 1) % n], outward(i))})).filter(q => q.w && q.l > 2 && q.w < 45 && (near.includes(q.i) || map.nearEdge(st.geo, st.pts[q.i], st.pts[(q.i + 1) % n]) < 2.5));
  o.forEach(q => { if (!st.edges[q.i].road || st.edges[q.i].est) st.edges[q.i] = {road: 1, w: q.w, est: 1}; }); if (o.length) sel = o[0].i; return o.length;
}
function newSite(p) {
  if (!p || V.selfCross(p) || Math.abs(V.area(p)) < 10) { $('err').textContent = '形を読み取れませんでした。線が交差しないように囲んでください'; draft = null; return drawPlan(); }
  if (V.area(p) < 0) p.reverse();
  push(); st.zoneAuto = 1; st.pts = p; st.edges = p.map(() => R()); sel = 0; selV = -1; draft = null;
  if (st.geo) { const near = fitRoads(); findRoads(near); }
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
  if (d.undo) { if (d.moved) { if (st.geo) { const near = fitRoads(); if (near.length) findRoads(near); } change(); } else { undo.pop(); sync(); } }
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
$('here').onclick = () => { if (!st.geo) return; push(); st.zoneAuto = 1; const c = SH.centre(st.pts); st.pts = st.pts.map(p => [p[0] - c[0] + view.x, p[1] - c[1] + view.y]); if (view.k < 6) view.k = 10; change(); };
$('off').onclick = () => { push(); st.geo = null; fit(); change(); };
$('find').onsubmit = async ev => { ev.preventDefault(); const q = $('q').value.trim(); if (!q) return; $('mapMsg').textContent = '探しています'; $('hits').textContent = '';
  try { const r = await map.search(q); $('mapMsg').textContent = r.length ? '' : '見つかりませんでした。町名までで試してください。'; r.forEach(h => { const b = document.createElement('button'); b.type = 'button'; b.textContent = h.name; b.onclick = () => { $('hits').textContent = ''; const c = map.toLocal(st.geo, h); view.x = c[0]; view.y = c[1]; view.k = 3; drawPlan(); }; $('hits').append(b); }); if (r.length === 1) $('hits').firstChild.click(); }
  catch (e) { $('mapMsg').textContent = '検索につながりませんでした。緯度,経度の入力か、地図を動かして探してください。'; } };
$('toRoad').onclick = () => { if (!st.geo) return; push(); const near = fitRoads(6), n = findRoads(near); if (!near.length && !n) { undo.pop(); $('snap').textContent = '近くに道路の際が見つかりませんでした。辺を道路から6m以内に置いてください。'; return; } if (!$('snap').textContent) $('snap').textContent = '辺はすでに道路の際に合っています。'; change(); };
$('delV').onclick = () => { if (selV < 0 || st.pts.length < 4) return; push(); st.pts.splice(selV, 1); st.edges.splice(selV, 1); selV = -1; sel = 0; change(); };
function push() { undo.push(copy(st)); if (undo.length > 60) undo.shift(); }
$('undo').onclick = () => { if (draft && draft.length) { draft.pop(); return drawPlan(); } if (undo.length) { const g = JSON.stringify(st.geo); st = undo.pop(); sel = 0; selV = -1; if (JSON.stringify(st.geo) !== g) fit(); change(); } };
$('preset').onchange = ev => { if (!ev.target.value) return; push(); const s = copy(SITES[ev.target.value]), c = SH.centre(s.pts); if (st.geo) s.pts = s.pts.map(p => [p[0] - c[0] + view.x, p[1] - c[1] + view.y]); Object.assign(st, s); sel = 0; selV = -1; ev.target.value = ''; if (!st.geo || view.k < 6) fit(); change(); };

// ---------- 入力 ----------
$('op').innerHTML = Object.entries(OPS).map(([k, z]) => `<option value="${k}">${z[0]}</option>`).join('');
$('op').onchange = ev => { push(); st.op = ev.target.value; change(); }; for (const k of ['opP', 'opL']) $(k).onchange = ev => { push(); st[k] = +ev.target.value; change(); };
$('zone').innerHTML = Object.entries(V.ZONES).map(([k, z]) => `<option value="${k}">${z.name}</option>`).join('');
$('zone').onchange = ev => { push(); const z = V.ZONES[ev.target.value]; Object.assign(st, {zoneAuto: 0, zone: ev.target.value, far: z.far, bcr: z.bcr, abs: z.abs, shade: z.shade, plane: z.plane, kodo: ''}); change(); };
$('useZone').onclick = () => { push(); useZone(); };
for (const [k, [a, b]] of Object.entries(NUM)) $(k).onchange = ev => { push(); if (k === 'far' || k === 'bcr') st.zoneAuto = 0; const v = parseFloat(ev.target.value); st[k] = isFinite(v) ? Math.min(b, Math.max(a, v)) : st[k]; change(); };
for (const k of ['kodo', 'shade']) $(k).onchange = ev => { push(); st[k] = ev.target.value; change(); };
for (const k of ['plane']) $(k).onchange = ev => { push(); st[k] = +ev.target.value; change(); };
$('px').onchange = ev => { st.px = ev.target.value; save(); show(); };
$('north').oninput = ev => { st.north = +ev.target.value; drawPlan(); $('northO').textContent = st.north + '°'; };
$('north').onpointerdown = push; $('north').onchange = () => change();
$('hour').oninput = ev => { st.hour = +ev.target.value; $('hour2').value = st.hour; light(); save(); vw.go(); };
const pick = (id, k, v, re) => $(id).onclick = () => { st[k] = v; re ? change() : (sync(), save(), show(k === 'anim'), strip(), lookFull()); };
pick('mSlant', 'mode', 'slant'); pick('mSky', 'mode', 'sky'); pick('aCut', 'anim', 'cut'); pick('aPile', 'anim', 'pile'); pick('sLow', 'shape', 'low', 1); pick('sTall', 'shape', 'tall', 1);
for (const [i, f] of [['zi', 1.25], ['zo', .8]]) $(i).onclick = () => { zoom = Math.min(5, Math.max(.4, zoom * f)); const h = cam.top / f; if (h < 1) return; cam.top = h; cam.bottom = -h; cam.right = h * asp; cam.left = -h * asp; cam.updateProjectionMatrix(); draw(); };
$('play').onclick = () => show(true); $('cage').onclick = () => { cage = !cage; sync(); if (cageObj) cageObj.visible = cage; draw(); };
function sync() {
  for (const k of [...Object.keys(NUM), 'zone', 'kodo', 'shade', 'plane', 'px', 'op', 'opP', 'opL', 'north', 'hour']) $(k).value = st[k];
  $('northO').textContent = st.north + '°';
  for (const [i, k, v] of [['mSlant', 'mode', 'slant'], ['mSky', 'mode', 'sky'], ['aCut', 'anim', 'cut'], ['aPile', 'anim', 'pile'], ['sLow', 'shape', 'low'], ['sTall', 'shape', 'tall'], ['cutYdir', 'cutDir', 'y'], ['cutXdir', 'cutDir', 'x']]) $(i).setAttribute('aria-pressed', st[k] === v);
  $('cage').setAttribute('aria-pressed', cage); $('undo').disabled = !undo.length; $('delV').disabled = selV < 0 || st.pts.length < 4;
  const g = !!st.geo; $('north').disabled = $('lat').disabled = g; $('northO').textContent = g ? '地図に合わせています' : st.north + '°'; site.classList.toggle('geo', g); $('desk').classList.toggle('geo', g); $('off').hidden = $('here').hidden = $('toRoad').hidden = !g;
  $('est').textContent = st.edges.some(e => e.road && e.est) ? '道路の幅員は地図の道路縁から測った目安です。実際の幅員は自治体の道路台帳で確かめてください。' : '';
  if (draft && draft.length) $('undo').disabled = false;
  $('opN').textContent = OPS[st.op][1]; $('opPw').hidden = st.op !== 'podium' && st.op !== 'lift'; $('opPt').textContent = st.op === 'lift' ? '抜く階数' : '低層の階数'; $('opJw').hidden = st.op !== 'jog' && st.op !== 'shift'; $('opJt').textContent = st.op === 'shift' ? '層ごとのずれの限度 m' : '出入りの限度 m'; $('opLw').hidden = st.op !== 'shift'; $('shapeW').hidden = $('shapeO').hidden = !!st.op;
  drawPlan(); dims();
}
const save = () => { try { localStorage.setItem('volume1', JSON.stringify(st)); } catch (e) {} };
// 計算は別スレッドで。新しい入力が来たら古い計算は捨てる
let timer = 0, job = null, turn = 0;
let busy = true;
// 用途地域と容積率：敷地の中の点で引き、またがるときは面積の割合で按分する（法52条7項・53条2項）
let zTurn = 0, found = null;
async function zoning() {
  const id = ++zTurn, el = $('zfound'); found = null; $('useZone').hidden = true; if (!st.geo || !map.online || st.quest) { el.textContent = ''; return; }
  el.textContent = '用途地域を調べています'; let r; try { r = await map.zoning(st.geo, inner(9)); } catch (e) { if (id === zTurn) el.textContent = '用途地域のデータにつながりませんでした。手で入れてください。'; return; } if (id !== zTurn) return;
  if (!r || r.none) { el.textContent = 'この場所の用途地域は、データの対象外か指定がありません。自治体の都市計画図を見て、手で入れてください。'; return; }
  const l = r.list, m = l[0], z = V.ZONES[m.zone], avg = (k, d) => Math.round(l.reduce((s, q) => s + (q[k] || d(q)) * q.part, 0)), noFar = l.some(q => !q.far);
  found = {zone: m.zone, far: avg('far', q => V.ZONES[q.zone].far), bcr: avg('bcr', q => V.ZONES[q.zone].bcr)}; const fars = l.map(q => q.far || V.ZONES[q.zone].far), sumUp = l.map((q, i) => `${fars[i]}%×${fmt(q.part * 100)}%`).join('＋'); if (new Set(fars).size > 1) found.mix = [...new Set(fars)].join('%と') + '%'; const same = found.zone === st.zone && found.far === st.far && found.bcr === st.bcr;
  const note = [l.length > 1 && '敷地が2つ以上の地域にまたがるので、用途は広い方、容積率と建蔽率は面積の割合で按分した目安です。' + (found.mix ? `容積率の上限は ${sumUp}＝約${found.far}%。敷地全体でこの上限を守ります。` : ''), noFar && '容積率はデータになく、一般的な値です。', l.some(q => !q.bcr) && '建蔽率はデータになく、一般的な値です。', l.some(q => q.x10) && '容積率の桁が違っていたので、10倍して読みました。'].filter(Boolean).join('');
  el.textContent = `この場所は ${l.map(q => `${q.name} ${q.far || '–'}%${q.bcr ? `／${q.bcr}%` : ''}${l.length > 1 ? `（${fmt(q.part * 100)}%）` : ''}`).join('、')}。${note}出典は国土交通省 PLATEAU（${r.year}年度）。高度地区・日影規制・地区計画、角地や防火の緩和は入りません。最新の都市計画図で確かめてください。`;
  sumLine(); if (same) return; if (st.zoneAuto) useZone(); else $('useZone').hidden = false;
}
function useZone() { if (!found) return; const q = found, z = V.ZONES[q.zone]; if (q.zone !== st.zone) Object.assign(st, {abs: z.abs, shade: z.shade, plane: z.plane, kodo: ''}); Object.assign(st, {zone: q.zone, far: q.far, bcr: q.bcr, zoneAuto: 1}); $('useZone').hidden = true; change(); }
// 敷地の中の点（n×n の升目のうち内側）
function inner(k) { const xs = st.pts.map(p => p[0]), ys = st.pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), g = []; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { const x = x0 + (a + .5) / k * (Math.max(...xs) - x0), y = y0 + (b + .5) / k * (Math.max(...ys) - y0); if (V.inside(st.pts, x, y)) g.push([x, y]); } return g.length ? g : [SH.centre(st.pts)]; }
// 標高：道路の中心と敷地の平均。地図につながるときだけ
let hTurn = 0, hTimer = 0;
async function heights() {
  const id = ++hTurn, el = $('tp'); el.textContent = ''; if (!st.geo || !map.online) return; const roads = st.edges.map((e, i) => i).filter(i => st.edges[i].road), n = st.pts.length, g = inner(7);
  const mid = roads.map(i => { const a = st.pts[i], b = st.pts[(i + 1) % n], o = outward(i), w = st.edges[i].w / 2; return [(a[0] + b[0]) / 2 + o[0] * w, (a[1] + b[1]) / 2 + o[1] * w]; }), r = await map.height(st.geo, [...mid, ...g]); if (id !== hTurn) return;
  if (!r) { el.textContent = '標高は読み取れませんでした。'; return; } const s = r.h.slice(mid.length), av = s.reduce((p, q) => p + q, 0) / s.length, tp = v => `T.P. ${v < 0 ? '−' : '+'}${fmt(Math.abs(v), 1)}m`, gap = roads.map((i, k) => av - r.h[k]), big = gap.some(v => Math.abs(v) >= 1);
  el.innerHTML = `<b>標高</b> ${roads.map((i, k) => `道路${String.fromCharCode(65 + i)} ${tp(r.h[k])}`).join('　')}　敷地の平均 ${tp(av)}<br>${roads.map((i, k) => `敷地は道路${String.fromCharCode(65 + i)}より ${fmt(Math.abs(gap[k]), 1)}m ${gap[k] < 0 ? '低い' : '高い'}`).join('、')}。国土地理院の${r.mesh}メッシュ標高から読んだ目安です。${big ? '<b>1m以上の高低差があります。</b>' : ''}高低差は斜線・天空率の計算にはまだ入れていません。`;
}
// 入力中は建物が画面の外にあるので、いつ計算して何が変わったかを下の帯で知らせる
let from0 = null, seen0 = null;
function strip(state) {
  const el = $('strip'), t = $('stripT'), r = out && out[st.mode]; el.classList.toggle('busy', state === 'busy'); if (state === 'busy') { t.innerHTML = '<b>計算しています</b>'; return; } if (state) { t.textContent = state; return; } if (!r) { t.textContent = 'この方法では建てられません'; return; }
  $('shapeO').textContent = r.gfa >= out.S.A * out.S.far / 100 * .985 ? '同じくらいの延床で建てるなら、どちらの形にするか。押すとすぐ計算します。ほかに入る形がなければ変わりません。' : 'いまは容積率を使い切れず、いちばん入る形がほぼ1つに決まります。どちらを押しても答えはほとんど変わりません。';
  const a = from0, sg = (v, u) => `${v > 0 ? '+' : '−'}${fmt(Math.abs(v))}${u}`, dg = a ? Math.round(r.gfa) - a.gfa : 0, df = a ? r.floors - a.floors : 0; from0 = null; if (el.hidden) seen0 = null;
  t.innerHTML = `<b>${fmt(r.gfa)}㎡・${r.floors}階</b><span>${st.op ? OPS[st.op][0] + '　' : ''}${st.mode === 'sky' ? '天空率' : '斜線制限'}　容積率 ${fmt(r.gfa / out.S.A * 100)}%${a ? ` <i>${dg || df ? [dg && sg(dg, '㎡'), df && sg(df, '階')].filter(Boolean).join('・') : '変わりません'}</i>` : ''}</span>`;
}
$('stripB').onclick = () => { const a = seen0; $('desk').scrollIntoView({block: 'start'}); if (a && st.view === 'box' && out) { shown = a; seen0 = null; show(); } };
new IntersectionObserver(q => { $('strip').hidden = q[0].isIntersecting; }, {rootMargin: '-25% 0px 0px 0px'}).observe($('desk'));
function change() { busy = true; { const r = out && out[st.mode]; if (!from0 && r) from0 = {gfa: Math.round(r.gfa), floors: r.floors}; if (shown && !seen0) seen0 = shown; } strip('busy'); clearTimeout(formT); vw.VIEW.cards.stale(); clearTimeout(hTimer); hTimer = setTimeout(() => { heights(); zoning(); }, 500); document.body.dataset.busy = 1; rebase(); quest(); sync(); save(); clearTimeout(timer); $('say').textContent = '計算しています'; timer = setTimeout(run, 60); }
const worker = () => { const u = URL.createObjectURL(new Blob([`(${VolumeEngine})(self);const checkVolume=${checkVolume};onmessage=e=>{let r;try{const i=e.data,V=self.Volume;r=V.plain(i);r.check={slant:checkVolume(V,i,r,'slant'),sky:checkVolume(V,i,r,'sky')}}catch(x){r={error:x.message}}postMessage(r)}`], {type: 'text/javascript'})), w = new Worker(u); URL.revokeObjectURL(u); return w; };
const input = () => ({...copy(st), cell: V.autoCell(Math.abs(V.area(st.pts)))});
function run() {
  $('err').textContent = ''; const id = ++turn, inp = input(); if (job) { job.terminate(); job = null; }
  const done = r => { if (id !== turn) return; job = null; busy = false; delete document.body.dataset.busy; if (r.error) fail(r.error); else { out = r; out.inp = inp; for (const m of ['slant', 'sky']) if (out[m]) { const w = out[m]; if (w.gap) w.H.gap = w.gap; w.reason = (k, f) => f > 90 ? 'far' : V.WHY[w.why[k * 90 + f - 1]]; } if (!out.slant && !out.sky) fail('後退や高さの条件が厳しく、建てられる箱がありません'); else { show(); strip(); shelve(); opening(); lookFull(); if (wantSave) { wantSave = false; vw.receipt.open(); } } } };
  if (!inp.edges.some(e => e.road)) return fail('道路に接する辺を選び、「隣地」を押して「道路」に変えてください');
  const local = () => { try { const r = V.plain(inp); r.check = {slant: checkVolume(V, inp, r, 'slant'), sky: checkVolume(V, inp, r, 'sky')}; done(r); } catch (e) { done({error: e.message}); } };
  try {
    job = worker();
    job.onmessage = e => { const w = job; done(e.data); if (w) w.terminate(); }; job.onerror = () => { job = null; if (id === turn) local(); }; job.postMessage(inp);
  } catch (e) { job = null; local(); }
}
function fail(t) { busy = false; from0 = seen0 = null; strip(t); delete document.body.dataset.busy; out = last = null; quest(); $('chk').textContent = ''; $('err').textContent = t; $('say').textContent = ''; $('gfa').textContent = '–'; $('sum').textContent = t; for (const i of ['pair', 'cut', 'fl', 'verdict', 'tight']) $(i).textContent = ''; clear(); draw(); }

// ---------- 3D ----------
let ren, scene, cam, ctl, group, sunL, mesh, cageObj, frame = 0, anim = null, okGL = true;
const css = k => { const d = document.createElement('i'); d.style.color = `var(${k})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); const m = c.match(/[\d.]+/g).map(Number); return new THREE.Color(m[0] / 255, m[1] / 255, m[2] / 255); };
try {
  ren = new THREE.WebGLRenderer({antialias: true, alpha: true}); ren.setPixelRatio(Math.min(2, devicePixelRatio)); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
  $('stage').prepend(ren.domElement); scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  ctl = new THREE.OrbitControls(cam, ren.domElement); ctl.enableZoom = false; ctl.enablePan = false; ren.domElement.style.touchAction = 'pan-y'; ctl.maxPolarAngle = 1.5; ctl.addEventListener('change', draw);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, .78)); sunL = new THREE.DirectionalLight(0xffffff, .34); sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048); sunL.shadow.bias = -.0008; sunL.shadow.normalBias = .05; scene.add(sunL, sunL.target);
} catch (e) { okGL = false; $('say').textContent = 'この端末では3Dを表示できません。数値は下に出ます'; }
function draw() { if (okGL && !frame && st.view === 'box') frame = requestAnimationFrame(tick); }
function resize() { if (!okGL) return; const s = $('stage'); ren.setSize(s.clientWidth, s.clientHeight); asp = s.clientWidth / s.clientHeight; if (asp > 1) cam.setViewOffset(s.clientWidth, s.clientHeight, -s.clientWidth * .13, 0, s.clientWidth, s.clientHeight); else { const top = 205, free = s.clientHeight - top - $('bar').offsetHeight; snug = Math.min(1, Math.max(.5, free / (s.clientWidth * .74))); cam.setViewOffset(s.clientWidth, s.clientHeight, 0, s.clientHeight / 2 - top - free / 2, s.clientWidth, s.clientHeight); } aim(); draw(); }
let snug = 1; // 縦長の画面で、文字とボタンの間に建物を収める倍率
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
  const half = reach * 1.12 * (asp < 1 ? 1.1 / asp / snug : 1) / zoom, dist = reach * 6;
  cam.top = half; cam.bottom = -half; cam.right = half * asp; cam.left = -half * asp;
  const e = out.S.E[out.S.main], th = out.S.th, ox = e.out[0] * Math.cos(th) - e.out[1] * Math.sin(th), oy = e.out[0] * Math.sin(th) + e.out[1] * Math.cos(th);
  const v = new THREE.Vector3(ox - oy, 1.05, -(oy + ox)).normalize().multiplyScalar(dist);
  ctl.target.copy(centre); cam.position.copy(centre).add(v); cam.near = 1; cam.far = dist * 3; cam.updateProjectionMatrix(); ctl.update();
}
const poly = (p, y, mat) => { const g = new THREE.ShapeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(q[0], q[1])))); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; };
const line = (p, y, color, loop) => new (loop ? THREE.LineLoop : THREE.Line)(new THREE.BufferGeometry().setFromPoints(p.map(q => new THREE.Vector3(q[0], y, -q[1]))), new THREE.LineBasicMaterial({color}));

const ORDER = ['setback', 'abs', 'road', 'side', 'north', 'kodo', 'sky', 'shade', 'bcr', 'slim', 'far', 'op', 'void'];
// 画面に出ている形を覚えておき、次の形との差だけを動かす。全部を積み直すのは、敷地を替えたときと「もう一度」だけ
let shown = null;
const snap = r => ({S: out.S, H: r.H, fh: st.fh, mode: r === out.slant ? 'slant' : 'sky'});
function before(o, S) { // 前の形の階数を、いまの升目の位置で読む
  if (!o) return null; const a = S.th - o.S.th, c = Math.cos(a), s = Math.sin(a); return S.cells.map(q => { const x = q.x * c - q.y * s, y = q.x * s + q.y * c, i = Math.floor((x - o.S.ox) / o.S.u), j = Math.floor((y - o.S.oy) / o.S.u), k = i < 0 || j < 0 || i >= o.S.nx || j >= o.S.ny ? -1 : o.S.idx[j * o.S.nx + i]; return k; }).reduce((H, k, n) => { if (k < 0) return H; H[n] = Math.round(o.H[k] * o.fh / st.fh); if (H.gap) for (let f = 1; f <= H[n]; f++) if (!V.has(o.H, k, Math.max(1, Math.min(o.H[k], Math.round(f * st.fh / o.fh))))) H.gap[n * 90 + f - 1] = 1; return H; }, Object.assign(new Uint8Array(S.cells.length), o.H.gap ? {gap: new Uint8Array(S.cells.length * 90)} : {}));
}
function tally(r, N) { const cnt = {}; out.S.cells.forEach((c, k) => { for (let f = r.H.gap ? 1 : r.H[k] + 1; f <= N; f++) { if (V.has(r.H, k, f)) continue; const w = r.reason(k, f); cnt[w] = (cnt[w] || 0) + 1; } }); return {cnt, phases: ORDER.filter(k => cnt[k])}; }
function show(again) {
  if (!out) return;
  const S = out.S, r = out[st.mode], fh = st.fh, u = S.u;
  clear(); if (!r) { last = null; quest(); $('say').textContent = 'この方法では建てられる箱がありません'; return draw(); }
  // 落とし始めの塊：高さは答えより一回り大きく、箱が多すぎない範囲で
  // 高さは斜線制限と天空率で共通にして、切り替えても縮尺が変わらないようにする
  const topF = Math.max(...['slant', 'sky'].map(m => out[m] ? out[m].floors : 0)), N = Math.max(topF, Math.min(88, Math.ceil(topF * 1.12) + 2)), {cnt, phases} = tally(r, N);
  last = {cnt, phases, N}; panels(r, cnt, phases, N); quest();
  if (st.view !== 'box') { shown = snap(r); aimed = ''; vw.fit(); vw.VIEW[st.view].prep(); vw.go(); return; }
  if (!okGL) return;
  const full = again === true || !shown;
  // 天空率の「もう一度」は、斜線制限の形を通ってから天空率の形へ
  if (full && st.mode === 'sky' && out.slant && st.anim === 'cut' && !calm.matches) { const o = out; build(out.slant, N, null); anim.next = () => { if (o === out) { clear(); build(r, N, shown); } }; } else build(r, N, full ? null : shown);
}
function build(r, N, from) {
  const S = out.S, fh = st.fh, u = S.u, {cnt, phases} = tally(r, N), old = before(from, S), shift = from && from.mode !== (r === out.slant ? 'slant' : 'sky'); shown = snap(r);
  {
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
    const made = boxes(S, r, N, phases, old); mesh = made.mesh; group.add(mesh);
    $('pxO').textContent = `いまは ${fmt(made.px, 2)}m 角・約${fmt(made.count / 1e4, made.count < 1e5 ? 1 : 0)}万個${st.px !== 'auto' && made.px > st.px * 1.2 ? '。箱が多すぎるため、描ける細かさに抑えています' : ''}`;
    cageObj = makeCage(S, N * fh); cageObj.visible = cage; group.add(cageObj);
    const key = JSON.stringify([st.pts, Math.round(Math.log(N * st.fh) / Math.log(1.3)), S.th]); if (key !== aimed) { aimed = key; aim(); }
    light(); start(phases, cnt, {u, r, uni: made.uni, end: made.end, old, gone: made.gone, come: made.come, shift});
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
const PH = .72, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], coarse = matchMedia('(pointer: coarse)').matches;
// old があれば、前の形から消える箱・残る箱・足す箱に分ける。なければ敷地いっぱいの塊から消すか、下から積む
function boxes(S, r, N, phases, old) {
  const cut = st.anim === 'cut', u = S.u, fh = st.fh, now = (k, f) => V.has(r.H, k, f), was = (k, f) => old ? V.has(old, k, f) : cut, keep = old ? (k, f) => now(k, f) && was(k, f) : now;
  const at = (i, j, f) => { const k = i < 0 || j < 0 || i >= S.nx || j >= S.ny ? -1 : S.idx[j * S.nx + i]; return k >= 0 && keep(k, f); };
  const buried = (c, k, f) => (old || cut) && keep(k, f) && keep(k, f + 1) && (f === 1 || keep(k, f - 1)) && at(c.i - 1, c.j, f) && at(c.i + 1, c.j, f) && at(c.i, c.j - 1, f) && at(c.i, c.j + 1, f), top = k => old ? Math.max(r.H[k], old[k]) : cut ? N : r.H[k], skip = (c, k, f) => !now(k, f) && !was(k, f) || buried(c, k, f);
  let floors = 0, gone = 0, come = 0, hi = 0, lo = 1e3; S.cells.forEach((c, k) => { for (let f = 1; f <= top(k); f++) { if (!skip(c, k, f)) floors++; if (old) { const a = now(k, f), b = was(k, f); if (b && !a) { gone++; hi = Math.max(hi, f); } if (a && !b) { come++; lo = Math.min(lo, f); } } } });
  const budget = st.px === 'auto' ? coarse ? 9e4 : 26e4 : coarse ? 25e4 : 9e5, want = st.px === 'auto' ? .25 : +st.px, total = n => floors * n * n * Math.max(1, Math.round(fh / u * n));
  let n = Math.max(1, Math.round(u / want)); while (n > 1 && total(n) > budget) n--;
  const m = Math.max(1, Math.round(fh / u * n)), px = u / n, ph = fh / m, count = floors * n * n * m, pos = new Float32Array(count * 3), mot = new Float32Array(count * 2), col = new Uint8Array(count * 3);
  const any = Object.fromEntries(ORDER.map(k => [k, [1, 3, 5].map(q => parseInt(RULE[k][1].substr(q, 2), 16))])), xs = S.P.map(p => p[0]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, half = (Math.max(...xs) - Math.min(...xs)) / 2 || 1;
  // 消す：上の階から順に一段ずつ光り、中央から左右へ消える。足す：下の階から、升ごとの塊で落ちてはまる
  const T0 = old ? .05 : .45, row = old ? Math.min(.05, .55 / Math.max(1, hi)) : Math.min(.03, .34 / N), wipe = (f, x) => (( old ? hi : N) - f) * row + Math.abs(x - mx) / half * .16, T1 = gone ? T0 + hi * row * .6 + .2 : T0, base = old ? lo : 1, high = Math.max(1, r.floors - base + 1), per = Math.min(old ? .09 : .2, (old ? .9 : 2.6) / high);
  let q = 0, end = T0;
  S.cells.forEach((c, k) => { const H = r.H[k], stop = r.reason(k, H + 1), bit = Math.abs(Math.sin(c.i * 12.9 + c.j * 78.2) * 43758.5) % 1;
    for (let f = 1; f <= top(k); f++) { if (skip(c, k, f)) continue; const why = now(k, f) ? '' : r.reason(k, f), drop = !why && (old ? !was(k, f) : !cut);
      const t = why ? T0 + (old ? 0 : phases.indexOf(why) * PH) + wipe(f, c.x) : drop ? T1 + .34 + (f - base) * per + bit * .22 : 0, kind = why ? 1 : drop ? 2 : 0; if (kind) end = Math.max(end, t + .3);
      for (let l = 0; l < m; l++) for (let b = 0; b < n; b++) for (let a = 0; a < n; a++, q++) {
        const x = c.x - u / 2 + (a + .5) * px, y = c.y - u / 2 + (b + .5) * px, z = (f - 1) * fh + (l + .5) * ph, I = c.i * n + a, J = c.j * n + b, L = (f - 1) * m + l, r1 = Math.random();
        pos.set([x, z, -y], q * 3); mot.set([t, kind], q * 2);
        const tone = Math.pow(((f - 1) * m + l + .5) / (Math.max(1, H) * m), 1.5) * 17, w = any[why || stop], on = why || BAYER[((I - J) & 3) * 4 + (L & 3)] < tone, g = (l === 0 ? .8 : 1) * (.86 + .14 * r1);
        col.set(on ? w.map(e => e * g) : [255 * g, 255 * g, 255 * g], q * 3);
      } } });
  const geo = new THREE.BoxGeometry(px * .97, ph * .97, px * .97), g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.attributes.position = geo.attributes.position; g.attributes.normal = geo.attributes.normal; g.instanceCount = count;
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3)); g.setAttribute('aMot', new THREE.InstancedBufferAttribute(mot, 2)); g.setAttribute('color', new THREE.InstancedBufferAttribute(col, 3, true));
  const uni = {uT: {value: 0}};
  const head = `attribute vec3 aPos; attribute vec2 aMot; uniform float uT;
void go(out vec3 p, out float s, out float glow) {
  p = aPos; s = 1.; glow = 0.; float d = uT - aMot.x;
  if (aMot.y > 1.5) { float e = -d; if (e > .34) s = 0.; else if (e > 0.) p.y += 150. * e * e; else glow = clamp(1. - d / .14, 0., 1.) * .7; }
  else if (aMot.y > .5) { if (d > 0.) { glow = 1.; s = d < .07 ? 1. : clamp(1. - (d - .07) / .09, 0., 1.); } } }
`;
  const patch = M => { M.onBeforeCompile = sh => { Object.assign(sh.uniforms, uni); sh.vertexShader = head + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nvec3 gp; float gs, gl; go(gp, gs, gl); vColor.rgb = mix(vColor.rgb, vec3(1.25), gl);\n#endif').replace('#include <begin_vertex>', 'vec3 fp; float fs, fg; go(fp, fs, fg); vec3 transformed = fp + position * fs;'); }; return M; };
  const mesh = new THREE.Mesh(g, patch(new THREE.MeshLambertMaterial({vertexColors: true}))); mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking})); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  return {mesh, uni, px, count, gone, come, end};
}
function start(phases, cnt, g) { const still = g.old && !g.gone && !g.come; anim = {phases, cnt, g, cut: st.anim === 'cut', end: g.end, t: calm.matches || still ? 1e3 : 0, last: 0, said: -2}; draw(); }
function step(A) {
  const {g, t} = A, ca = g.u * g.u, done = t >= A.end; g.uni.uT.value = t;
  const p = done ? 99 : g.old ? -1 : A.cut ? t < .45 ? -1 : Math.min(A.phases.length - 1, Math.floor((t - .45) / PH)) : -1;
  if (p !== A.said) { A.said = p; const k = A.phases[p], name = g.r === out.slant ? '斜線制限' : '天空率';
    $('say').textContent = p === 99 ? `${name}で ${g.r.floors}階建て` : g.old ? `${g.shift ? name + 'の形へ　' : ''}${[g.gone && `${fmt(g.gone * ca)}㎡ 消えて`, g.come && `${fmt(g.come * ca)}㎡ 積む`].filter(Boolean).join('、').replace(/消えて$/, '消える')}` : k ? `${RULE[k][0]}で ${fmt(A.cnt[k] * ca)}㎡ 消える` : A.cut ? '敷地いっぱいの箱から' : '下の階から積む'; }
}
function tick(now) {
  frame = 0;
  if (anim) { const d = anim.last ? Math.min(.05, (now - anim.last) / 1000) : 0; anim.last = now; anim.t += d; step(anim); if (anim.t >= anim.end + (anim.next ? .35 : 0)) { const next = anim.next; anim = null; if (next) next(); } else draw(); }
  ren.render(scene, cam);
}

// ---------- 数値 ----------
// 上限が按分で決まっているときは、元の容積率も並べる（611% のような半端な数字だけだと、外れて見える）
const mixed = () => found && found.mix && found.far === st.far && out && Math.abs(out.S.far - st.far) < .5 ? found.mix : '';
// 同じ広さの階をまとめる：332㎡×7階＋312㎡×9階
function byFloor(r) { const a = [], ca = out.S.u * out.S.u; for (let f = 1; f <= r.floors; f++) { const v = r.H.reduce((n, h, k) => n + (V.has(r.H, k, f) ? 1 : 0), 0) * ca, z = a[a.length - 1]; if (z && Math.abs(z[0] - v) < .01) z[1]++; else a.push([v, 1]); } return a.length > 3 ? '' : a.map(([v, n]) => `${fmt(v)}㎡×${n}階`).join('＋'); }
function sumLine() { const r = out && out[st.mode]; if (!r || (st.view !== 'box' && st.view)) return; const S = out.S, pc = v => fmt(v / S.A * 100) + '%', m = mixed(), b = byFloor(r); $('sum').textContent = `容積率 ${pc(r.gfa)}（上限 ${fmt(S.far)}%${m ? `＝${m}の按分` : ''}）　${r.floors}階${b ? `（${b}${st.op === 'twin' ? '、2棟の計' : ''}）` : ''}・${fmt(r.floors * st.fh, 1)}m　建蔽率 ${pc(r.foot)}`; }
// 容積率を使い切る案を知らせる。上限は外さず、上限の99%以上まで使えた案だけを挙げる
function tellFull(c) {
  const t = $('fullO'), box = $('fullL'), a = c.ops.slice().sort((x, y) => x.rest - y.rest || x.r.floors - y.r.floors), ok = a.filter(q => q.full), near = a.find(q => !q.bad); box.textContent = '';
  const n = ok.length, all = Object.keys(OPS).length, max = a.length ? fmt(a[0].max) : '';
  t.textContent = c.left < 0 ? 'この環境では、裏で案を計算できません。' : c.left ? `調べています（${all - c.left} / ${all} 案）${n ? `　いま ${n}案` : ''}` : n ? `${all}案のうち ${n}案が、上限の ${max}㎡ をほぼ使い切ります（99%以上）。${ok.every(q => q.slant || q.j.mode === 'slant') ? 'どれも斜線制限のままで使い切れます。' : ok.some(q => q.slant || q.j.mode === 'slant') ? '斜線制限のままで足りる案もあります。' : 'どれも天空率を使ったときだけです。'}` : near ? `使い切る案はありません。いちばん近いのは「${OPS[near.j.op][0]}」で、あと ${fmt(near.rest)}㎡ 残ります。` : '建てられる案がありません。';
  const show = ok.length ? ok : !c.left && near ? [near] : [];
  show.forEach(q => { const b = document.createElement('button'), on = q.j.op === st.op && q.j.mode === st.mode; b.innerHTML = `<b>${OPS[q.j.op][0]}${on ? '（いまの形）' : ''}</b><span>${q.r.floors}階　${fmt(q.r.gfa)}㎡　${fmt(q.far)}%　${q.rest < 1 ? '残りなし' : `残り ${fmt(q.rest)}㎡`}<br>${q.j.mode === 'sky' ? q.slant ? '天空率（斜線制限でも可）' : '天空率が必要' : '斜線制限'}</span>`; b.setAttribute('aria-pressed', on); b.onclick = () => { push(); Object.assign(st, {op: q.j.op, mode: q.j.mode}); change(); $('desk').scrollIntoView({block: 'start'}); }; box.append(b); });
}
let formT = 0; // 続けて条件を動かしている間は待つ
function lookFull() { clearTimeout(formT); formT = setTimeout(() => { if (!busy && out) { vw.VIEW.cards.forms(); tellFull(vw.VIEW.cards); } }, 900); }
function panels(r, cnt, phases, N) {
  const S = out.S, ca = S.u * S.u, pc = v => fmt(v / S.A * 100) + '%';
  $('gfa').textContent = fmt(r.gfa); $('gu').textContent = '㎡'; sumLine();
  const a = out.slant, b = out.sky, card = (t, q, w) => `<div class="${w ? 'win' : ''}"><p>${t}</p><b>${q ? pc(q.gfa) : 'なし'}</b><span>${q ? `${fmt(q.gfa)}㎡・${q.floors}階・${fmt(q.floors * st.fh, 1)}m` : '建てられません'}</span></div>`;
  const ga = a ? a.gfa : 0, gb = b ? b.gfa : 0, tie = Math.abs(ga - gb) < S.A * .02;
  $('pair').innerHTML = card('斜線制限で建てる', a, ga > gb && !tie) + card('天空率で建てる', b, gb > ga && !tie);
  const part = b && b.hold ? b.hold === 'road' ? '天空率は隣地側だけに使い、道路側は斜線制限のままにした案です。' : '天空率は道路側だけに使い、隣地側は斜線制限のままにした案です。' : '';
  $('verdict').textContent = part + (tie ? `どちらでも延床はほぼ同じです。${S.A * S.far / 100 - Math.max(ga, gb) < S.A * .05 ? '容積率を使い切れているので、違いは建物の形に出ます。' : ''}` : gb > ga ? `天空率を使うと、延床が ${fmt(gb - ga)}㎡ 増えます。` : `ここで探した形の中では、斜線制限の方が ${fmt(ga - gb)}㎡ 大きくなりました。天空率でも形を工夫すれば、同じかそれ以上を狙える場合があります。`);
  const max = Math.max(1, ...phases.map(k => cnt[k]));
  $('cut').innerHTML = phases.map(k => `<div><span>${RULE[k][0]}</span><i style="width:${Math.max(.5, cnt[k] / max * 100)}%;background:${RULE[k][1]}"></i><b>${fmt(cnt[k] * ca)}㎡</b></div>`).join('') + `<p class="note" style="margin-top:8px">敷地いっぱいに${N}階まで積んだ箱を、上の行から順にふるい落とした床面積です。残った箱の色は、そこから上を止めた規定を表します。</p>`;
  const fl = []; for (let f = r.floors; f > 0; f--) { let n = 0; r.H.forEach((v, k) => { if (V.has(r.H, k, f)) n++; }); fl.push([f, n * ca]); } const fm = Math.max(...fl.map(q => q[1]));
  $('fl').innerHTML = fl.map(([f, v]) => `<div><span>${f}階</span><i style="width:${v / fm * 100}%"></i><b>${fmt(v)}㎡</b></div>`).join('');
  const s = [`敷地 ${fmt(S.A, 1)}㎡、容積率の上限は ${fmt(S.far)}%${S.farRoad < st.far ? `（前面道路 ${S.W}m で決まる）` : mixed() ? `（${mixed()}の地域を面積で按分）` : '（指定容積率で決まる）'}、道路斜線の適用距離は ${S.L}m。`];
  if (r.sky && r.sky.length) { const m = r.sky.slice().sort((p, q) => p.plan - p.conf - q.plan + q.conf)[0]; s.push(`天空率が最も厳しい点は${m.road ? '道路の反対側' : '隣地側'}で、計画 ${fmt(m.plan * 100, 2)}% に対し適合建築物 ${fmt(m.conf * 100, 2)}%。`); }
  if (r.shade && r.shade.length) [0, 1].forEach(l => { const q = r.shade.filter(p => p.line === l).sort((p, q) => q.hours - p.hours)[0]; if (q) s.push(`${l ? 10 : 5}mラインの日影は最長 ${fmt(q.hours, 1)}時間（制限 ${q.lim}時間）。`); });
  if (r.noShade) s.push('日影規制の対象にならない高さに抑えた方が大きく建ちます。');
  $('tight').textContent = s.join('');
  const ck = checks(); $('chk').innerHTML = ck.map(c => `<div class="${c.ok ? '' : 'ng'}"><span>${c.name}</span><span>${c.text}</span><b>${c.ok ? '通過' : '不一致'}</b></div>`).join('');
}

// ---------- 画面の切り替え ----------
const checks = () => out && out.check && out.check[st.mode] || [];
let last = null, ptr = null;
const store = createStore(V, () => localStorage), vw = createViews({OPS, full: c => tellFull(c), store, opened, keep, shelf: k => shelf(k), V, map, fmt, RULE, st: () => st, out: () => out, last: () => last, input, worker, check: checks, apply: o => { push(); Object.assign(st, o); change(); }});
function view1(v, quiet) {
  st.view = v; vw.setCur(v); $('desk').dataset.view = v; document.querySelectorAll('#views [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); if (okGL) ren.domElement.hidden = v !== 'box'; $('flat').hidden = v === 'box' || v === 'cards'; $('cards').hidden = v !== 'cards'; anim = null; $('say').textContent = '';
  if (v === 'cards') shelf(); vw.fit(); if (!quiet) { save(); show(); }
}
$('views').onclick = ev => { const v = ev.target.dataset.v; if (v) view1(v); };
$('hide').onclick = () => { const on = document.querySelector('main').classList.toggle('solo'); $('hide').setAttribute('aria-pressed', on); $('hide').textContent = on ? '入力を出す' : '画面を広く'; };
let wantSave = false; // 計算中に押されたら、終わってから残す（古い結果と新しい条件を組にしない）
$('save').onclick = () => { if (busy) { wantSave = true; $('say').textContent = '計算が終わりしだい保存します'; } else vw.receipt.open(); }; $('slipOver').onclick = () => vw.receipt.choose('over'); $('slipNew').onclick = () => vw.receipt.choose('new'); $('slipSave').onclick = () => vw.receipt.file(); $('slipImg').onclick = () => vw.receipt.image(); $('slipX').onclick = () => { $('slip').hidden = true; $('save').focus(); };
$('slipName').onchange = ev => { if (vw.receipt.item && vw.receipt.item.id) { store.rename(vw.receipt.item.id, ev.target.value.trim()); shelf(); } };
$('eye').oninput = ev => vw.VIEW.sky.sel(+ev.target.value); $('eyeW').onclick = () => vw.VIEW.sky.sel(vw.VIEW.sky.worst());
$('sunp').onclick = () => { const s = vw.VIEW.shade; s.play = !s.play; if (s.play && st.hour >= 15.9) st.hour = 8; s.btn(); vw.go(); }; $('hour2').oninput = ev => { vw.VIEW.shade.play = false; vw.VIEW.shade.btn(); st.hour = +ev.target.value; $('hour').value = st.hour; vw.go(); };
for (const d of ['y', 'x']) $('cut' + d.toUpperCase() + 'dir').onclick = () => { st.cutDir = d; sync(); save(); if (out && out[st.mode]) { vw.VIEW.cut.prep(); vw.go(); } };
$('cutx').oninput = ev => { st[st.cutDir === 'x' ? 'cutY' : 'cut'] = +ev.target.value; vw.go(); }; $('turn').oninput = () => { if (out) { vw.VIEW.city.make(); vw.go(); } }; $('town').oninput = ev => { $('townO').textContent = +ev.target.value ? ev.target.value + '階' : 'なし'; if (out) { vw.VIEW.city.make(); vw.go(); } }; $('order').onchange = () => vw.VIEW.cards.sort();
for (const [e, on] of [['pointermove', 1], ['pointerdown', 2], ['pointerleave', 0]]) $('flat').addEventListener(e, ev => { const b = $('flat').getBoundingClientRect(); vw.setMouse(on ? [ev.clientX - b.left, ev.clientY - b.top] : null); if (on === 2 && out && vw.VIEW[st.view].tap) vw.VIEW[st.view].tap(); });
// ---------- 直近のデータ：アイコンを押すと、その敷地と条件に戻る ----------
function load(q) { shown = null; push(); const v = 'box'; st = {...copy(DEF), ...copy(q.st), view: v, quest: q.st.quest || ''}; if (!OPS[st.op]) st.op = ''; sel = 0; selV = -1; $('slip').hidden = true; if (st.geo) map.open().then(() => { sync(); if (out) show(); }); fit(); view1(v, true); change(); $('stage').scrollIntoView({block: 'nearest'}); }
// 開いているデータ。画面で変えても保存済みの中身はそのままで、上書きを押したときだけ入れ替える
let openId = null, back = null; try { openId = localStorage.getItem('volume-open'); } catch (e) {}
function setOpen(k) { openId = k || null; try { if (openId) localStorage.setItem('volume-open', openId); else localStorage.removeItem('volume-open'); } catch (e) {} opening(); }
function opened() { const q = openId && store.get(openId); return q ? {id: openId, item: q, name: q.name || q.t || '名前なし', dirty: store.same({...copy(DEF), ...q.st}) !== store.same({...copy(DEF), ...st})} : null; }
function opening() { const o = opened(); $('cur').hidden = !o; if (!o) return; $('curT').textContent = o.dirty ? `「${o.name}」を変更中` : `「${o.name}」を開いています`; $('curN').textContent = o.dirty ? '保存したデータは、上書きするまで元のままです。' : ''; $('curB').hidden = !o.dirty; }
// 残す：over は開いているデータを入れ替え、new は別のデータとして足す
function keep(way, q) {
  const got = way === 'over' ? store.over(openId, q) : store.put(q); if (!got) return null;
  if (way === 'over') back = {text: `「${got.item.name || got.item.t}」を上書きしました`, act: '前の中身に戻す', q: got.old}; else back = null;
  setOpen(store.id(got.item)); shelf(openId); return got;
}
for (const way of ['over', 'new']) $(way === 'over' ? 'curOver' : 'curNew').onclick = () => { if (busy || !out || !out[st.mode]) { $('curN').textContent = '計算が終わってから押してください。'; return; } const q = vw.receipt.make(), o = opened(); if (way === 'new' && o && o.item.name) q.name = o.item.name + ' 別案'; const got = keep(way, q); $('recentO').textContent = got ? way === 'over' ? '' : `「${got.item.name || got.item.t}」として保存しました` : 'このブラウザには保存できませんでした。'; };
$('curBack').onclick = () => { const o = opened(); if (o) { load(o.item); $('recentO').textContent = `「${o.name}」を保存した状態に戻しました`; } };
function shelf(fresh) {
  const a = store.list(), day = t => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : `${d.getMonth() + 1}月${d.getDate()}日`; };
  for (const [box, max] of [['recent1', 12], ['recent2', 1e3], ['kept', 1e3]]) { const el = $(box); el.textContent = ''; a.slice(0, max).forEach(q => { const w = document.createElement('div'), b = document.createElement('button'), i = document.createElement('img'), t = document.createElement('b'), s = document.createElement('span'), k = store.id(q); w.className = 'item' + (k === fresh ? ' new' : '') + (k === openId ? ' cur' : ''); i.alt = ''; if (/^data:image\/png;base64,/.test(q.img || '')) i.src = q.img; t.textContent = q.name || q.t || '名前なし'; s.textContent = q.name && q.t ? q.t : `${V.ZONES[q.st.zone].name}　${day(q.at)}`; b.append(i, t, s); b.setAttribute('aria-label', `${t.textContent} ${s.textContent} を読み込む`); b.onclick = () => { store.touch(k); load(q); setOpen(k); shelf(); $('recentO').textContent = `「${t.textContent}」を読み込みました`; }; w.append(b);
    if (box !== 'recent1') { const x = document.createElement('button'); x.className = 'del'; x.textContent = '取り出す'; x.setAttribute('aria-label', `${t.textContent} を取り出す`); x.onclick = () => handOver(q, t.textContent, w.parentElement); w.append(x); }
    if (box !== 'recent1') { const x = document.createElement('button'); x.className = 'del'; x.textContent = '消す'; x.setAttribute('aria-label', `${t.textContent} を消す`); x.onclick = () => { const q = store.remove(k); if (!q) return; back = {text: `「${q.name || q.t || '名前なし'}」を消しました`, act: '元に戻す', q}; $('hand').hidden = true; $('recentO').textContent = ''; shelf(); $(box === 'kept' ? 'back' : 'back2').focus({preventScroll: true}); }; w.append(x); } el.append(w); }); }
  $('keptH').hidden = !a.length; $('recent').classList.toggle('none', !a.length); for (const n of ['', '2']) { $('backP' + n).hidden = !back; if (back) { $('backT' + n).textContent = back.text; $('back' + n).textContent = back.act; } } opening();
}
// 取り出す：共有シートかファイル、またはデータを丸ごと含むリンク。リンクの # 以降はサーバーに送られない
const pack = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unpack = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
function handOver(q, name, shelfEl) {
  const p = $('hand'); shelfEl.after(p); p.hidden = false; $('handT').textContent = `「${name}」を取り出す`; $('handO').textContent = window.claude ? '' : 'リンクには敷地の場所と条件が入ります。'; $('handL').hidden = !!window.claude; $('handU').hidden = true;
  $('handF').onclick = async () => { const file = `${(q.name || q.t || 'ボリューム').replace(/[\\/:*?"<>|\s]+/g, '_')}.json`, text = store.file(q), f = new File([text], file, {type: 'application/json'});
    try { if (!window.claude && coarse && navigator.canShare && navigator.canShare({files: [f]})) await navigator.share({files: [f]}); else await vw.receipt.give(file, new Blob([text], {type: 'application/json'})); $('handO').textContent = 'ファイルを渡しました。「ファイルを読み込む」で戻せます。'; } catch (e) { $('handO').textContent = e.name === 'AbortError' ? '取り出しをやめました。' : 'ファイルを渡せませんでした。リンクをお使いください。'; } };
  $('handL').onclick = async () => { const u = location.href.split('#')[0] + '#d=' + pack(store.file(q)); try { await navigator.clipboard.writeText(u); $('handO').textContent = 'リンクをコピーしました。開くと同じ敷地と条件が出ます。'; } catch (e) { $('handU').hidden = false; $('handU').value = u; $('handU').select(); $('handO').textContent = '下のリンクを長押ししてコピーしてください。'; } };
  $('handF').focus({preventScroll: true});
}
function fromLink() { const m = location.hash.match(/^#d=([\w-]+)$/); if (!m) return; history.replaceState(null, '', location.pathname + location.search); try { const q = store.parse(unpack(m[1])); load(q); setOpen(null); fromFile = q; $('recentO').textContent = `「${q.name || 'リンクのデータ'}」を読み込みました`; } catch (e) { $('recentO').textContent = 'リンクのデータを読めませんでした。途中で切れているかもしれません。'; } }
addEventListener('hashchange', fromLink);
for (const i of ['back', 'back2']) $(i).onclick = () => { if (back && store.restore(back.q)) back = null; shelf(); };
for (const i of ['open1', 'open2']) $(i).onclick = () => $('file').click();
async function take(f) { const say = t => { $('recentO').textContent = t; if (!$('slip').hidden) $('slipO').textContent = t; }; if (!f) return; if (f.size > 2e6) return say('ファイルが大きすぎます'); try { const q = store.parse(await f.text()); load(q); setOpen(null); fromFile = q; say(`「${q.name || f.name}」を読み込みました`); } catch (e) { say(`読み込めません。${e.message}`); } }
let fromFile = null; // 計算が終わったらアイコンを作って棚に加える
$('file').onchange = ev => { take(ev.target.files[0]); ev.target.value = ''; };
const desk = $('desk'); desk.addEventListener('dragover', ev => ev.preventDefault()); desk.addEventListener('drop', ev => { ev.preventDefault(); take(ev.dataTransfer.files[0]); });
function shelve() { const r = out[st.mode], q = fromFile; if (!q || !r) return; fromFile = null; const got = store.put({st: q.st, name: q.name, at: q.at, used: Date.now(), img: vw.receipt.icon(out, st), t: `${r.floors}階　${fmt(r.gfa)}㎡`}); if (got) setOpen(store.id(got.item)); shelf(); }

// ---------- お題 ----------
const won = new Set();
function quest() {
  const p = PROJECTS.find(q => q.id === st.quest); $('qs').hidden = !!p; $('quest').hidden = !p; $('goal').textContent = '';
  if (!p) { $('qs').innerHTML = PROJECTS.map(q => `<button data-q="${q.id}"><b>${q.name}</b><small>${q.rule}</small><i>${won.has(q.id) ? '達成' : ''}</i></button>`).join(''); return; }
  const s = out && !busy ? projectScore(p, st, out, V) : {ok: false, goals: p.goals.map(g => ({t: g.t, ok: false, left: ''}))}; if (s.ok) won.add(p.id); const left = s.goals.filter(g => !g.ok), n = PROJECTS.indexOf(p), open = $('quest').querySelector('details[open]');
  $('goal').textContent = busy ? 'お題：計算しています' : s.ok ? `お題「${p.name}」達成` : `お題：${left[0].t}${left[0].left ? `（${left[0].left}）` : ''}`;
  $('quest').innerHTML = `<p class="note">${p.rule}</p><h3>${p.name}</h3><p>${p.brief}</p><ul>${s.goals.map(g => `<li class="${g.ok ? 'ok' : ''}"><span>${g.ok ? '✓' : '・'}</span><span>${g.t}</span><span>${g.left}</span></li>`).join('')}</ul>${s.ok ? '<p class="won">達成。この形で成り立ちます</p>' : `<details${open ? ' open' : ''}><summary>ヒント</summary><p>${p.hint}</p></details>`}<div class="row"><button data-a="see">「${vw.NAMES[p.see]}」で見る</button><button data-a="again">最初から</button>${n < PROJECTS.length - 1 ? '<button data-a="next">次のお題</button>' : ''}<button data-a="end">お題をやめる</button></div>`;
}
function begin(p) { shown = null; push(); setOpen(null); const v = st.view === 'cards' ? 'box' : st.view; st = {...projectState(p, DEF), quest: p.id, view: v}; sel = 0; selV = -1; if (st.geo) map.open().then(() => { sync(); if (out) show(); }); fit(); change(); if (v !== st.view || $('cards').hidden === false) view1(v, true); $('play6').scrollIntoView({block: 'nearest'}); }
$('qs').onclick = ev => { const b = ev.target.closest('button'); if (b) begin(PROJECTS.find(p => p.id === b.dataset.q)); };
$('quest').onclick = ev => { const a = ev.target.dataset.a, n = PROJECTS.findIndex(p => p.id === st.quest); if (a === 'see') view1(PROJECTS[n].see); if (a === 'again') begin(PROJECTS[n]); if (a === 'next') begin(PROJECTS[n + 1]); if (a === 'end') { st.quest = ''; save(); quest(); } };
// 困ったときに渡せる、条件と結果の写し。場所は含めない
$('copy').onclick = async () => { const {geo, ...s} = st, r = out && out[st.mode], t = JSON.stringify({st: s, 結果: r && {延床: r.gfa, 階: r.floors, 容積率: +(r.gfa / out.S.A * 100).toFixed(1)}, 検算: checks().map(c => `${c.name} ${c.ok ? '通過' : '不一致'} ${c.text}`)}); try { await navigator.clipboard.writeText(t); $('copyO').textContent = '写しました。気になる点と一緒に貼ってください'; } catch (e) { $('copyO').textContent = ''; prompt('この文字を写してください', t); } };

// ---------- 起動 ----------
function boot(d) {
  let s = d && d.st; if (!s) try { s = JSON.parse(localStorage.getItem('volume1')); } catch (e) {}
  if (s && Array.isArray(s.pts) && s.edges && s.pts.length === s.edges.length && V.ZONES[s.zone]) st = {...DEF, ...s}; if (!OPS[st.op]) st.op = '';
  if (st.geo) map.open().then(on => { if (!on && !map.sample) st.geo = null; sync(); heights(); zoning(); });
  if (!vw.NAMES[st.view]) st.view = 'box'; view1(st.view, true); quest(); shelf(); sync(); resize(); run(); light();
}
const ro = new ResizeObserver(() => { resize(); if (view) drawPlan(); if (vw) { vw.fit(); if (out && out[st.mode] && st.view !== 'box' && st.view !== 'cards') { vw.VIEW[st.view].prep(); vw.go(); } } }); ro.observe($('stage')); ro.observe(wrap);
const theme = () => { pal = null; drawPlan(); if (out) show(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme); const mo = new MutationObserver(theme); mo.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({st}));
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
fromLink();
}
