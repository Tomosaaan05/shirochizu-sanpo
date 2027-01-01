// 敷地と集団規定から最大ボリュームを求める計算部。画面には依存しない（node でも動く）。
// 座標は平面 x右・y上 [m]。計算は主道路の辺を x 軸に合わせて回した座標系で行う。
function VolumeEngine(root) {
'use strict';
const RAD = Math.PI / 180, EPS = 1e-6, INF = 1e9;

// k=道路斜線勾配, n=隣地斜線[立上り,勾配], north=北側斜線立上り, fr=道路幅員による容積係数, t=適用距離表
const ZONES = {
  teiso:   {name: '第一種低層住居専用', k: 1.25, n: null,       north: 5,  fr: .4, t: 'res', abs: 10, far: 100, bcr: 50, shade: '4-2.5', plane: 1.5, low: true},
  chuko:   {name: '第一種中高層住居専用', k: 1.25, n: [20, 1.25], north: 10, fr: .4, t: 'res', abs: 0, far: 200, bcr: 60, shade: '3-2', plane: 4},
  jukyo:   {name: '第一種住居',         k: 1.25, n: [20, 1.25], north: 0,  fr: .4, t: 'res', abs: 0, far: 200, bcr: 60, shade: '4-2.5', plane: 4},
  kinsho:  {name: '近隣商業',           k: 1.5,  n: [31, 2.5],  north: 0,  fr: .6, t: 'com', abs: 0, far: 400, bcr: 80, shade: '', plane: 4},
  shogyo:  {name: '商業',               k: 1.5,  n: [31, 2.5],  north: 0,  fr: .6, t: 'com', abs: 0, far: 600, bcr: 80, shade: '', plane: 4},
  junko:   {name: '準工業',             k: 1.5,  n: [31, 2.5],  north: 0,  fr: .6, t: 'res', abs: 0, far: 200, bcr: 60, shade: '5-3', plane: 4}
};
// 法別表第三：道路斜線の適用距離
function applyDist(zone, far) {
  const t = ZONES[zone].t === 'com'
    ? [[400, 20], [600, 25], [800, 30], [1000, 35], [1100, 40], [1200, 45], [INF, 50]]
    : [[200, 20], [300, 25], [400, 30], [INF, 35]];
  return t.find(r => far <= r[0] + EPS)[1];
}
// 東京都の高度地区（北側の斜線型）: d=真北方向の距離
const KODO = {
  '1': d => 5 + .6 * d,
  '2': d => d <= 8 ? 5 + 1.25 * d : 15 + .6 * (d - 8),
  '3': d => d <= 8 ? 10 + 1.25 * d : 20 + .6 * (d - 8)
};

function area(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
function inside(p, x, y) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function segDist(a, b, x, y) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}
function selfCross(p) {
  const s = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), n = p.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = p[i], b = p[i + 1], c = p[j], d = p[(j + 1) % n];
    if (s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0) return true;
  }
  return false;
}
// 冬至の太陽（真太陽時 h）。dir は太陽へ向かう平面の単位ベクトル、tan は高度の正接
function sun(h, lat, n) {
  const f = lat * RAD, d = -23.44 * RAD, H = 15 * (h - 12) * RAD;
  const sa = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H), ca = Math.sqrt(1 - sa * sa);
  const sA = Math.cos(d) * Math.sin(H) / ca, cA = (sa * Math.sin(f) - Math.sin(d)) / (ca * Math.cos(f));
  return {dir: [-n[0] * cA - n[1] * sA, -n[1] * cA + n[0] * sA], tan: sa / ca};
}

function setup(inp) {
  let pts = inp.pts.map(p => p.slice()), edges = inp.edges.map(e => ({...e}));
  if (pts.length < 3 || selfCross(pts)) throw new Error('敷地の線が交差しています');
  if (area(pts) < 0) { const n = pts.length; pts.reverse(); edges = edges.map((_, i) => edges[(2 * n - 2 - i) % n]); }
  const roads = edges.map((e, i) => i).filter(i => edges[i].road);
  if (!roads.length) throw new Error('道路に接する辺がありません（接道なし）');
  const len = i => { const a = pts[i], b = pts[(i + 1) % pts.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
  const main = roads.slice().sort((a, b) => edges[b].w - edges[a].w || len(b) - len(a))[0];
  const a0 = pts[main], b0 = pts[(main + 1) % pts.length], th = Math.atan2(b0[1] - a0[1], b0[0] - a0[0]);
  const c = Math.cos(th), s = Math.sin(th), rot = p => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c];
  const P = pts.map(rot), N = rot([Math.sin(inp.north * RAD), Math.cos(inp.north * RAD)]);
  const E = edges.map((e, i) => {
    const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return {...e, i, a, b, L, out: [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], sb: e.road ? inp.sbRoad : inp.sbSide};
  });
  const z = ZONES[inp.zone], A = area(P), W = Math.max(...E.filter(e => e.road).map(e => e.w));
  const farRoad = W < 12 ? W * z.fr * 100 : INF, far = Math.min(inp.far, farRoad), L = applyDist(inp.zone, far);
  const u = inp.cell, x0 = P[main][0] + E[(main + P.length - 1) % P.length].sb, y0 = P[main][1] + inp.sbRoad;
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const i0 = Math.floor((Math.min(...xs) - x0) / u), i1 = Math.ceil((Math.max(...xs) - x0) / u);
  const j0 = Math.floor((Math.min(...ys) - y0) / u), j1 = Math.ceil((Math.max(...ys) - y0) / u);
  const nx = i1 - i0, ny = j1 - j0, ox = x0 + i0 * u, oy = y0 + j0 * u;
  if (nx * ny > 40000) throw new Error('敷地に対して升目が細かすぎます');

  // 道路斜線：令132条により、広い道路の影響域では狭い道路も広い幅員とみなす（天空率側では使わない）
  const wide = E.filter(e => e.road && e.w === W);
  function roadH(e, x, y, strict) {
    const d = segDist(e.a, e.b, x, y);
    let w = e.w;
    if (!strict && w < W && (d + w / 2 > 10 || wide.some(q => segDist(q.a, q.b, x, y) <= Math.min(2 * W, 35)))) w = W;
    const D = d + w + e.sb;
    if (D > L + EPS) return INF;
    return D * (z.t === 'res' && z.k === 1.25 && !z.low && w >= 12 && D >= 1.25 * w ? 1.5 : z.k);
  }
  const sideH = (e, x, y) => z.n ? z.n[0] + z.n[1] * (segDist(e.a, e.b, x, y) + e.sb) : INF;
  // 真北方向の距離。北側が道路なら反対側の境界線まで
  function northD(x, y) {
    let best = INF, add = 0;
    for (const e of E) {
      const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], det = N[0] * dy - N[1] * dx;
      if (Math.abs(det) < 1e-9) continue;
      const ax = e.a[0] - x, ay = e.a[1] - y, t = (ax * dy - ay * dx) / det, q = (ax * N[1] - ay * N[0]) / det;
      const cosN = N[0] * e.out[0] + N[1] * e.out[1];
      if (t > -EPS && q > -EPS && q < 1 + EPS && cosN > 1e-6 && t < best) { best = t; add = e.road ? e.w / cosN : 0; }
    }
    return best === INF ? 0 : Math.max(0, best) + add;
  }
  const shade = inp.shade ? inp.shade.split('-').map(Number) : null;
  const northRise = z.north && !(inp.zone === 'chuko' && shade) ? z.north : 0; // 中高層は日影規制があれば北側斜線なし
  const hAbs = inp.abs > 0 ? inp.abs : INF;

  // 地図や測量の丸めで数mm足りないだけの列を捨てないよう、6mmまでの差は許す
  const cells = [], idx = new Int32Array(nx * ny).fill(-1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = ox + i * u, y = oy + j * u;
    let ok = true;
    for (let a = 0; a <= 2 && ok; a++) for (let b = 0; b <= 2 && ok; b++) {
      const px = x + Math.min(Math.max(a * u / 2, .006), u - .006), py = y + Math.min(Math.max(b * u / 2, .006), u - .006);
      if (!inside(P, px, py)) ok = false;
    }
    if (!ok) continue;
    const cor = [[x, y], [x + u, y], [x, y + u], [x + u, y + u]];
    const near = e => Math.min(...cor.map(p => segDist(e.a, e.b, p[0], p[1])));
    const min = f => Math.min(...cor.map(f));
    const rd = Math.min(...E.filter(e => e.road).map(near)), sd = Math.min(INF, ...E.filter(e => !e.road).map(near));
    const nd = northRise || inp.kodo ? min(p => northD(p[0], p[1])) : 0;
    idx[j * nx + i] = cells.length;
    cells.push({i, j, x: x + u / 2, y: y + u / 2, rd, sd, free: E.every(e => near(e) >= e.sb - .006),
      hRoad: min(p => Math.min(...E.filter(e => e.road).map(e => roadH(e, p[0], p[1])))),
      hSide: min(p => Math.min(INF, ...E.filter(e => !e.road).map(e => sideH(e, p[0], p[1])))),
      hNorth: northRise ? northRise + 1.25 * nd : INF,
      hKodo: inp.kodo ? KODO[inp.kodo](nd) : INF});
  }
  return {inp, z, P, E, N, th, A, W, far, farRoad, L, u, nx, ny, ox, oy, cells, idx, roadH, sideH, shade, northRise, hAbs, main};
}

// 点から方向 d へ進む線が通る升と、その升へ入るまでの距離
function ray(S, x, y, d, cb) {
  const {ox, oy, u, nx, ny, idx} = S, X1 = ox + nx * u, Y1 = oy + ny * u;
  let t0 = 0, t1 = INF;
  for (const [p, v, lo, hi] of [[x, d[0], ox, X1], [y, d[1], oy, Y1]]) {
    if (Math.abs(v) < 1e-12) { if (p < lo || p > hi) return; continue; }
    const a = (lo - p) / v, b = (hi - p) / v; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  if (t0 >= t1) return;
  const q = t0 + 1e-7;
  let i = Math.floor((x + d[0] * q - ox) / u), j = Math.floor((y + d[1] * q - oy) / u), t = t0;
  const si = d[0] > 0 ? 1 : -1, sj = d[1] > 0 ? 1 : -1, di = Math.abs(d[0]) < 1e-12 ? INF : u / Math.abs(d[0]), dj = Math.abs(d[1]) < 1e-12 ? INF : u / Math.abs(d[1]);
  let ti = di === INF ? INF : (ox + (i + (si > 0)) * u - x) / d[0], tj = dj === INF ? INF : (oy + (j + (sj > 0)) * u - y) / d[1];
  while (i >= 0 && j >= 0 && i < nx && j < ny) {
    const c = idx[j * nx + i]; if (c >= 0) cb(c, t, Math.min(ti, tj));
    if (ti < tj) { t = ti; ti += di; i += si; } else { t = tj; tj += dj; j += sj; }
  }
}

// 床の有無。H は升ごとの最上階、H.gap はその下で床のない階（ピロティ・張り出しの下）の印
const has = (H, k, f) => f >= 1 && f <= H[k] && !(H.gap && H.gap[k * 90 + f - 1]);
// 升の中で床が続く範囲 [下の階, 上の階] を下から並べる
function runs(H, k) { if (!H[k]) return []; if (!H.gap) return [[0, H[k]]]; const o = []; for (let f = 1; f <= H[k]; f++) if (!H.gap[k * 90 + f - 1]) { const l = o[o.length - 1]; if (l && l[1] === f - 1) l[1] = f; else o.push([f - 1, f]); } return o; }
const volume = H => { let n = 0; for (let k = 0; k < H.length; k++) n += H[k]; if (H.gap) for (const v of H.gap) n -= v; return n; };
const sq = v => v * v / (1 + v * v);
// 測る辺ごとの、測定点の離れ・間隔と、適合建築物の高さ
const skyGroups = S => S.E.filter(e => e.road || S.z.n).map(e => e.road
  ? {e, off: e.w, step: e.w / 2, h: (x, y) => S.roadH(e, x, y, true)}
  : {e, off: S.z.n[1] === 1.25 ? 16 : 12.4, step: S.z.n[1] === 1.25 ? 8 : 6.2, h: (x, y) => S.sideH(e, x, y)});
// 点 (x,y) から方向 d に見た適合建築物（後退線の内側いっぱいに斜線まで建てたもの）の仰角の正接。敷地に当たらなければ -1
function confRay(S, h, x, y, d) {
  const ts = [];
  for (const q of S.E) {
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], det = d[0] * dy - d[1] * dx; if (Math.abs(det) < 1e-9) continue;
    const ax = q.a[0] - x, ay = q.a[1] - y, t = (ax * dy - ay * dx) / det, v = (ax * d[1] - ay * d[0]) / det;
    if (t > 0 && v >= 0 && v <= 1) ts.push(t);
  }
  if (!ts.length) return -1;
  const lo = Math.min(...ts), hi = Math.max(...ts); let m = 0;
  for (let t = lo + 1e-3; t < hi; t += .25) {
    const px = x + d[0] * t, py = y + d[1] * t;
    if (!inside(S.P, px, py) || S.E.some(q => q.sb > 0 && segDist(q.a, q.b, px, py) < q.sb - 1e-3)) continue;
    const v = h(px, py); if (v < INF) m = Math.max(m, v / t);
  }
  return m;
}
// 天空率の測定点と、適合建築物の天空率。天空率 = 1 − 平均(sin²仰角)（正射影）
// 点から見て敷地が収まる方位の範囲 [始まり, 幅]。光線をここに集める
function span(S, x, y, out) {
  const m = Math.atan2(-out[1], -out[0]); let lo = 9, hi = -9;
  for (const p of S.P) { let a = Math.atan2(p[1] - y, p[0] - x) - m; a = Math.atan2(Math.sin(a), Math.cos(a)); lo = Math.min(lo, a); hi = Math.max(hi, a); }
  lo = Math.max(lo, -Math.PI / 2); hi = Math.min(hi, Math.PI / 2); return [m + lo, hi - lo];
}
// 一点から見た適合建築物と計画の空。光線 n 本。conf・plan は遮られる割合、back は計画が返した空、take は新しく隠した空
function skyAt(S, g, x, y, H, fh, n) {
  let conf = 0, plan = 0, back = 0, take = 0; const reg = S.cells.map(c => g.h(c.x, c.y) < INF), cm = new Float32Array(n), hit = Array(n);
  const [a0, aw] = span(S, x, y, g.e.out), k = aw / 2 / Math.PI / n;
  for (let r = 0; r < n; r++) {
    const a = a0 + (r + .5) * aw / n, d = [Math.cos(a), Math.sin(a)], m = confRay(S, g.h, x, y, d), l = []; if (m < 0) continue; let q = 0;
    const A = sq(m); conf += A;
    if (H.gap) { // 床の下が抜けていれば、そこから見える空は遮られていない。仰角の範囲を重ねて数える
      ray(S, x, y, d, (c, t, e) => { if (reg[c] && H[c]) { t = Math.max(t, .01); for (const [b, f] of runs(H, c)) l.push(t, f * fh / t, b * fh / e); } });
      const v = []; for (let z = 0; z < l.length; z += 3) v.push([l[z + 2], l[z + 1]]); v.sort((p, q) => p[0] - q[0]); let end = 0, all = 0, low = 0;
      for (const [b, f] of v) { const s0 = Math.max(b, end); if (f <= s0) continue; all += sq(f) - sq(s0); if (s0 < m) low += sq(Math.min(f, m)) - sq(s0); end = f; }
      plan += all; back += A - low; take += all - low;
    } else {
      ray(S, x, y, d, (c, t) => { if (reg[c] && H[c]) { t = Math.max(t, .01); const v = H[c] * fh / t; if (v > q) { q = v; l.push(t, v, 0); } } });
      const B = sq(q); plan += B; if (A > B) back += A - B; else take += B - A;
    }
    cm[r] = m; hit[r] = l;
  }
  return {conf: conf * k, plan: plan * k, back: back * k, take: take * k, cm, hit, a0, aw};
}
const RAYS = 400; // 一点あたり。間口が狭くても誤差が0.03%に収まる細かさ
function skySetup(S, hold) {
  const pts = [], rays = [], ang = [], by = S.cells.map(() => []);
  const groups = skyGroups(S).filter(g => hold !== (g.e.road ? 'road' : 'side')), blind = [];
  for (const g of groups) { const first = pts.length;
    const {e} = g, n = Math.max(1, Math.ceil(e.L / g.step - EPS));
    const inReg = S.cells.map(c => g.h(c.x, c.y) < INF);
    for (let k = 0; k <= n; k++) {
      const x = e.a[0] + (e.b[0] - e.a[0]) * k / n + e.out[0] * g.off, y = e.a[1] + (e.b[1] - e.a[1]) * k / n + e.out[1] * g.off;
      if (inside(S.P, x, y) || S.E.some(q => segDist(q.a, q.b, x, y) < .05)) continue; // へこんだ敷地では、辺の外側へ離れた点が自分の敷地に入ることがある。令135条の9・10の測定点は境界線の外側なので除く
      const [a0, aw] = span(S, x, y, e.out), w = aw / 2 / Math.PI / RAYS; let conf = 0; const p = pts.length;
      for (let r = 0; r < RAYS; r++) {
        const a = a0 + (r + .5) * aw / RAYS, d = [Math.cos(a), Math.sin(a)];
        const m = confRay(S, g.h, x, y, d); if (m < 0) continue;
        conf += m * m / (1 + m * m);
        const id = rays.length; let used = false;
        ray(S, x, y, d, (c, t) => { if (inReg[c]) { by[c].push(id, Math.max(t, .01)); used = true; } });
        if (used) { rays.push(p); ang.push(a); }
      }
      pts.push({x, y, edge: e.i, road: !!e.road, conf: conf * w, w});
    }
    if (pts.length === first) blind.push(g); // 測れる点が一つもない辺は、天空率で外さず斜線のまま守る
  }
  const lid = S.cells.map(c => { let m = INF; for (const g of blind) for (const a of [-1, 1]) for (const b of [-1, 1]) m = Math.min(m, g.h(c.x + a * S.u / 2, c.y + b * S.u / 2)); return hold === 'road' ? Math.min(m, c.hRoad) : hold === 'side' ? Math.min(m, c.hSide) : m; });
  return {hold: hold || '', pts, lid, ang: Float64Array.from(ang), rays: Int32Array.from(rays), by: by.map(b => Float64Array.from(b))};
}

// 日影：5m・10m ラインの測定点。道路に面する側は幅員の緩和（10m以下は中心、10m超は反対側から5m）
const STEP = 1 / 6;
function shadeSetup(S) {
  if (!S.shade) return null;
  const pts = [], rays = [], by = S.cells.map(() => []), relax = e => e.road ? (e.w <= 10 ? e.w / 2 : e.w - 5) : 0;
  const suns = []; for (let h = 8 + STEP / 2; h < 16; h += STEP) suns.push(sun(h, S.inp.lat, S.N));
  [5, 10].forEach((d, line) => {
    const add = (x, y) => { if (!inside(S.P, x, y) && S.E.every(e => segDist(e.a, e.b, x, y) >= d + relax(e) - .02)) pts.push({x, y, line, lim: S.shade[line]}); };
    S.E.forEach((e, k) => {
      const o = d + relax(e), n = Math.ceil(e.L / 2);
      for (let q = 0; q <= n; q++) add(e.a[0] + (e.b[0] - e.a[0]) * q / n + e.out[0] * o, e.a[1] + (e.b[1] - e.a[1]) * q / n + e.out[1] * o);
      const f = S.E[(k + 1) % S.E.length], o2 = d + relax(f), m = Math.max(o, o2);
      if (e.out[0] * f.out[1] - e.out[1] * f.out[0] > 0) {
        const a0 = Math.atan2(e.out[1], e.out[0]); let a1 = Math.atan2(f.out[1], f.out[0]); if (a1 < a0) a1 += 2 * Math.PI;
        const c = Math.ceil((a1 - a0) * m / 2); for (let q = 1; q < c; q++) { const a = a0 + (a1 - a0) * q / c; add(e.b[0] + Math.cos(a) * m, e.b[1] + Math.sin(a) * m); }
      }
    });
  });
  pts.forEach((p, k) => suns.forEach(s => {
    const id = rays.length; let used = false;
    ray(S, p.x, p.y, s.dir, (c, t) => { by[c].push(id, S.inp.plane + t * s.tan); used = true; });
    if (used) rays.push(k);
  }));
  return {pts, rays: Int32Array.from(rays), by: by.map(b => Float64Array.from(b))};
}

function measureSky(S, K, H) {
  if (H.gap) { const gr = skyGroups(S); return K.pts.map(p => ({...p, plan: 1 - skyAt(S, gr.find(g => g.e.i === p.edge), p.x, p.y, H, S.inp.fh, RAYS).plan, conf: 1 - p.conf})); }
  const m = new Float64Array(K.rays.length), b = new Float64Array(K.pts.length);
  H.forEach((f, c) => { if (f) { const q = K.by[c], h = f * S.inp.fh; for (let k = 0; k < q.length; k += 2) m[q[k]] = Math.max(m[q[k]], h / q[k + 1]); } });
  m.forEach((t, r) => { const p = K.rays[r]; b[p] += t * t / (1 + t * t) * K.pts[p].w; });
  return K.pts.map((p, i) => ({...p, plan: 1 - b[i], conf: 1 - p.conf}));
}
function measureShade(S, D, H) {
  const on = new Uint8Array(D.rays.length), t = new Float64Array(D.pts.length);
  H.forEach((f, c) => { if (f) { const q = D.by[c], h = f * S.inp.fh; for (let k = 0; k < q.length; k += 2) if (h > q[k + 1]) on[q[k]] = 1; } });
  on.forEach((v, r) => { if (v) t[D.rays[r]] += STEP; });
  return D.pts.map((p, i) => ({...p, hours: t[i]}));
}

// 一箱ずつ下の階から積み、どれかの規定に触れる箱は置かない
const MARGIN = .0008; // 天空率の余裕 0.08%（光線の誤差を含む）
function grow(S, F, cap, K, D, maxGFA, ctr) {
  const n = S.cells.length, H = new Uint8Array(n), why = {}, fh = S.inp.fh, ca = S.u * S.u;
  const sm = K && new Float64Array(K.rays.length), sb = K && new Float64Array(K.pts.length), acc = K && new Float64Array(K.pts.length);
  const on = D && new Uint8Array(D.rays.length), hr = D && new Float64Array(D.pts.length), add = D && new Float64Array(D.pts.length);
  let gfa = 0, alive = F;
  // 天空率や日影で止まった箱より外側（中心から見て）には積まない。切れ込みや中庭状の穴を防ぐ
  const inward = c => { const q = S.cells[c], r = [], g = (i, j) => { const k = i < 0 || j < 0 || i >= S.nx || j >= S.ny ? -1 : S.idx[j * S.nx + i]; if (k >= 0) r.push(k); };
    if (Math.abs(q.i - ctr[0]) >= .75) g(q.i + (q.i > ctr[0] ? -1 : 1), q.j); if (Math.abs(q.j - ctr[1]) >= .75) g(q.i, q.j + (q.j > ctr[1] ? -1 : 1)); return r; };
  const inn = K || D ? S.cells.map((_, c) => inward(c)) : null;
  for (let f = 1; alive.length && f < 90; f++) {
    const next = [];
    for (const c of alive) {
      if (cap[c] < f) continue;
      if (gfa + ca > maxGFA + EPS) { why[c] = 'far'; continue; }
      const h = f * fh; let bad = '', tk = null;
      if (inn) for (const k of inn[c]) if (why[k] === 'sky' || why[k] === 'shade') { bad = why[k]; break; }
      if (bad) { why[c] = bad; continue; }
      if (K) {
        const q = K.by[c], t = [];
        for (let k = 0; k < q.length; k += 2) {
          const r = q[k], v = h / q[k + 1]; if (v <= sm[r]) continue;
          const p = K.rays[r]; if (!acc[p]) t.push(p);
          acc[p] += (v * v / (1 + v * v) - sm[r] * sm[r] / (1 + sm[r] * sm[r])) * K.pts[p].w;
        }
        for (const p of t) { if (sb[p] + acc[p] > K.pts[p].conf - MARGIN) bad = 'sky'; }
        if (bad) for (const p of t) acc[p] = 0; else tk = t;
      }
      if (!bad && D) {
        const q = D.by[c], t = [];
        for (let k = 0; k < q.length; k += 2) if (h > q[k + 1] && !on[q[k]]) { const p = D.rays[q[k]]; if (!add[p]) t.push(p); add[p] += STEP; }
        for (const p of t) if (hr[p] + add[p] > D.pts[p].lim + EPS) bad = 'shade';
        if (!bad) { for (const p of t) hr[p] += add[p]; for (let k = 0; k < q.length; k += 2) if (h > q[k + 1]) on[q[k]] = 1; }
        for (const p of t) add[p] = 0;
      }
      if (K && tk) {
        for (const p of tk) { if (!bad) sb[p] += acc[p]; acc[p] = 0; }
        if (!bad) { const q = K.by[c]; for (let k = 0; k < q.length; k += 2) sm[q[k]] = Math.max(sm[q[k]], h / q[k + 1]); }
      }
      if (bad) { why[c] = bad; continue; }
      H[c] = f; gfa += ca; next.push(c);
    }
    alive = next;
  }
  tidy(S, H);
  gfa = 0; let floors = 0, foot = 0; H.forEach(v => { gfa += v * ca; floors = Math.max(floors, v); foot += v ? ca : 0; });
  return {H, why, gfa, floors, foot};
}
// 積み終えた形の上に、まだ規定に触れない箱を下の階から足す。斜線の内側に収まる形も出発点にできるので、天空率の答えが斜線制限を下回らない
function refill(S, r, cap, K, D, maxGFA, maxN) {
  const n = S.cells.length, H = Uint8Array.from(r.H), fh = S.inp.fh, ca = S.u * S.u, sq = v => v * v / (1 + v * v), sm = new Float64Array(K.rays.length), sb = new Float64Array(K.pts.length), on = D && new Uint8Array(D.rays.length), hr = D && new Float64Array(D.pts.length);
  let gfa = 0, foot = 0; H.forEach((f, c) => { if (!f) return; gfa += f * ca; foot++; const q = K.by[c]; for (let k = 0; k < q.length; k += 2) sm[q[k]] = Math.max(sm[q[k]], f * fh / q[k + 1]); if (D) { const p = D.by[c]; for (let k = 0; k < p.length; k += 2) if (f * fh > p[k + 1]) on[p[k]] = 1; } });
  sm.forEach((v, k) => { sb[K.rays[k]] += sq(v) * K.pts[K.rays[k]].w; }); if (D) on.forEach((v, k) => { if (v) hr[D.rays[k]] += STEP; });
  const why = {...r.why}, at = (i, j) => { const k = i < 0 || j < 0 || i >= S.nx || j >= S.ny ? -1 : S.idx[j * S.nx + i]; return k < 0 ? 0 : H[k]; };
  // まわりの箱が多い所から足し、へこみを先に埋める
  const F = r.F.slice(), near = c => { const q = S.cells[c], h = H[c]; let m = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (at(q.i + a, q.j + b) > h) m++; return m; }, rank = new Map(F.map((c, k) => [c, k]));
  for (let f = 1; f <= Math.max(...cap) && gfa + ca <= maxGFA + EPS; f++) for (let turn = 0; turn < 3; turn++) {
    const L = F.filter(c => H[c] === f - 1 && cap[c] >= f && (f > 1 || foot < maxN)).map(c => [c, near(c)]).sort((a, b) => b[1] - a[1] || rank.get(a[0]) - rank.get(b[0])); let put = 0;
    for (const [c] of L) {
      if (gfa + ca > maxGFA + EPS) { why[c] = 'far'; continue; } if (f === 1 && foot >= maxN) break;
      const h = f * fh, q = K.by[c], t = new Map(); let bad = '';
      for (let k = 0; k < q.length; k += 2) { const v = h / q[k + 1]; if (v > sm[q[k]]) { const p = K.rays[q[k]]; t.set(p, (t.get(p) || 0) + (sq(v) - sq(sm[q[k]])) * K.pts[p].w); } }
      for (const [p, v] of t) if (sb[p] + v > K.pts[p].conf - MARGIN) { bad = 'sky'; break; }
      const u = new Map(), z = D && D.by[c]; if (!bad && D) { for (let k = 0; k < z.length; k += 2) if (h > z[k + 1] && !on[z[k]]) { const p = D.rays[z[k]]; u.set(p, (u.get(p) || 0) + STEP); } for (const [p, v] of u) if (hr[p] + v > D.pts[p].lim + EPS) { bad = 'shade'; break; } }
      if (bad) { why[c] = bad; continue; }
      for (const [p, v] of t) sb[p] += v; for (let k = 0; k < q.length; k += 2) sm[q[k]] = Math.max(sm[q[k]], h / q[k + 1]);
      if (D) { for (const [p, v] of u) hr[p] += v; for (let k = 0; k < z.length; k += 2) if (h > z[k + 1]) on[z[k]] = 1; }
      if (!H[c]) foot++; H[c] = f; gfa += ca; put++;
    }
    if (!put) break;
  }
  tidy(S, H); let floors = 0; gfa = foot = 0; H.forEach(v => { gfa += v * ca; floors = Math.max(floors, v); foot += v ? ca : 0; });
  return {...r, H, why, gfa, foot, floors};
}
// 孤立した箱と、小さすぎる階を落とす（減らすだけなので規定は守られたまま）
function tidy(S, H) {
  const {cells, idx, nx, ny, u} = S, at = (i, j) => i < 0 || j < 0 || i >= nx || j >= ny || idx[j * nx + i] < 0 ? 0 : H[idx[j * nx + i]];
  for (let r = 0; r < 4; r++) cells.forEach((c, k) => { if (H[k]) {
    const v = [at(c.i - 1, c.j), at(c.i + 1, c.j), at(c.i, c.j - 1), at(c.i, c.j + 1)].sort((a, b) => b - a);
    H[k] = Math.min(H[k], v[1]);
  } });
  const need = Math.ceil(20 / (u * u)), top = Math.max(0, ...H);
  for (let f = top; f > 0; f--) { let n = 0; H.forEach(v => { if (v >= f) n++; }); if (n >= need) break; H.forEach((v, k) => { if (v >= f) H[k] = f - 1; }); }
}

function best(S, sky, K, D, from) {
  const {inp, cells, u} = S, ca = u * u, fh = inp.fh, maxGFA = S.A * S.far / 100, maxN = Math.floor(S.A * inp.bcr / 100 / ca + EPS);
  const caps = cells.map((c, k) => !c.free ? 0 : Math.max(0, Math.min(90, Math.floor(Math.min(S.hAbs, c.hNorth, c.hKodo, sky ? K.lid[k] : Math.min(c.hRoad, c.hSide)) / fh + EPS))));
  const g = Math.max(u, 1), steps = [0, 1, 2, 3, 4, 6, 8], seen = new Set(); let win = null; const good = [];
  const lowLimit = S.z.low ? Math.min(2, Math.floor(7 / fh)) : Math.floor(10 / fh + EPS); // 日影規制の対象外となる高さ
  const runs = D ? [[D, 90], [null, lowLimit]] : [[null, 90]];
  for (const a of steps) for (const b of steps) {
    let F = cells.map((c, k) => k).filter(k => caps[k] > 0 && cells[k].rd >= a * g + (a ? inp.sbRoad : 0) - EPS && cells[k].sd >= b * g + (b ? inp.sbSide : 0) - EPS);
    const pre = F.length; if (!pre || pre * ca < Math.min(inp.plate || 20, S.A * .3)) continue;
    const key = pre + ':' + F[0]; if (seen.has(key)) continue; seen.add(key);
    const edge = k => Math.min(cells[k].rd, cells[k].sd), q = Math.max(1, Math.ceil(maxGFA / ca / Math.min(pre, maxN)));
    F.sort((m, n) => Math.min(caps[n], q * 2) - Math.min(caps[m], q * 2) || edge(n) - edge(m) || m - n);
    F = F.slice(0, maxN);
    const mean = g => F.reduce((s, k) => s + g(cells[k]), 0) / F.length, south = Math.abs(S.N[1]) > .5 ? [0, -Math.sign(S.N[1])] : [-Math.sign(S.N[0]), 0], cc = [mean(c => c.i), mean(c => c.j)];
    const span = Math.sqrt(F.length) * .3, ctrs = D ? [cc, [cc[0] + south[0] * span, cc[1] + south[1] * span]] : [cc];
    const slim = Math.floor(6 * Math.sqrt(F.length * ca) / fh); // 塔状比 6 まで
    for (const ctr of ctrs) for (const [d, lim0] of runs) {
      F = F.slice().sort((m, n) => Math.abs(cells[m].i - ctr[0]) + Math.abs(cells[m].j - ctr[1]) - Math.abs(cells[n].i - ctr[0]) - Math.abs(cells[n].j - ctr[1]) || m - n);
      const lim = Math.min(lim0, slim), r = grow(S, F, lim < 90 ? caps.map(v => Math.min(v, lim)) : caps, K, d, maxGFA, ctr);
      r.F = F; r.caps = caps; r.noShade = !!D && !d; r.lim = lim; r.cutBcr = pre > maxN;
      if (sky) good.push(r); take(r);
    }
  }
  // 天空率：延床の大きい案と、斜線制限の答えを出発点に、まだ足せる箱を足して比べ直す
  if (sky) { good.sort((a, b) => b.gfa - a.gfa); const seeds = good.filter((g, k) => k < 6);
    if (from) { const lim = from.lim, cap = caps.map((v, k) => Math.min(v, from.H[k])), F = from.F.slice(), ctr = [0, 1].map(d => F.reduce((q, k) => q + (d ? cells[k].j : cells[k].i), 0) / F.length), g = grow(S, F, cap, K, from.noShade ? null : D, maxGFA, ctr); if (g.gfa) seeds.push({...g, F, caps, noShade: from.noShade, lim, cutBcr: from.cutBcr}); }
    for (const g of seeds) take(refill(S, g, caps.map(v => Math.min(v, g.lim)), K, g.noShade ? null : D, maxGFA, maxN)); }
  function take(r) {
      const full = g => Math.min(g.gfa, maxGFA * .985), t = win && full(r) - full(win), tol = S.A * .01;
      if (!win || t > tol || (Math.abs(t) <= tol && (inp.shape === 'tall' ? r.floors > win.floors || (r.floors === win.floors && r.gfa > win.gfa) : r.floors < win.floors || (r.floors === win.floors && r.gfa > win.gfa)))) win = r;
  }
  if (!win) return null;
  const set = new Set(win.F);
  // 残らなかった箱の理由
  win.reason = (k, f) => {
    const c = cells[k], h = f * fh - 1e-6;
    if (!c.free) return 'setback';
    if (h > S.hAbs) return 'abs';
    if ((!sky || K.hold === 'road') && h > c.hRoad) return 'road';
    if ((!sky || K.hold === 'side') && h > c.hSide) return 'side';
    if (h > c.hNorth) return 'north';
    if (h > c.hKodo) return 'kodo';
    if (!set.has(k)) return win.cutBcr ? 'bcr' : K ? 'sky' : D ? 'shade' : 'far';
    if (f > win.lim) return win.noShade ? 'shade' : 'slim';
    return win.why[k] || 'far';
  };
  win.hold = K ? K.hold : ''; win.sky = K ? measureSky(S, K, win.H) : null;
  win.shade = D && !win.noShade ? measureShade(S, D, win.H) : null;
  return win;
}
// ---------- 形の操作 ----------
// 平面を長方形の組に絞って探す。塊は [長方形, 上の階, 下の階]。下の階が0でなければ宙に浮いた塊
//  plate 同じ階を積む / high 細くして高く / podium 低層＋基準階 / step 途中で一度だけ絞る / jog 出入りを限度まで / twin 二棟に割る
//  shift 同じ平面の層をずらす（ずれは限度まで）/ lift 足元を抜く（コアだけ地面に下ろす）
const OPS = ['plate', 'high', 'podium', 'step', 'jog', 'twin', 'shift', 'lift'];
function form(S, sky, K, D, op = S.inp.op, jog = S.inp.opJ) {
  const {inp, cells, idx, nx, ny, u} = S, ca = u * u, fh = inp.fh, maxGFA = S.A * S.far / 100, maxN = Math.floor(S.A * inp.bcr / 100 / ca + EPS), plate = Math.max(20, inp.plate || 0);
  const caps = cells.map((c, k) => !c.free ? 0 : Math.max(0, Math.min(90, Math.floor(Math.min(S.hAbs, c.hNorth, c.hKodo, sky ? K.lid[k] : Math.min(c.hRoad, c.hSide)) / fh + EPS))));
  const use = cells.map((c, k) => k).filter(k => caps[k] > 0); if (!use.length) return null;
  const I = use.map(k => cells[k].i), J = use.map(k => cells[k].j), i0 = Math.min(...I), i1 = Math.max(...I) + 1, j0 = Math.min(...J), j1 = Math.max(...J) + 1, W = i1 - i0, H0 = j1 - j0;
  const q = Math.max(1, Math.round(1 / u), Math.ceil(Math.max(W, H0) / 22)), memo = new Map(), lowLimit = S.z.low ? Math.min(2, Math.floor(7 / fh)) : Math.floor(10 / fh + EPS);
  // 長方形 [x0,y0,x1,y1) の中の使える升と、それぞれの光線が最初に当たる距離（同じ高さなら手前だけが効く）
  function box(x0, y0, x1, y1) {
    const key = x0 + ',' + y0 + ',' + x1 + ',' + y1; if (memo.has(key)) return memo.get(key);
    const F = []; let cap = 90; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = idx[j * nx + i]; if (k >= 0 && caps[k] > 0) { F.push(k); cap = Math.min(cap, caps[k]); } }
    let b = null; const side = Math.min(x1 - x0, y1 - y0) * u; if (F.length && F.length >= (x1 - x0) * (y1 - y0) * .8) b = {F, n: F.length, cap, x0, y0, x1, y1, slim: Math.floor(6 * Math.min(side, Math.sqrt(F.length * ca)) / fh)}; memo.set(key, b); return b;
  }
  const near = (b, M, k0) => { if (!M) return null; const key = k0; if (b[key]) return b[key]; const m = new Float64Array(M.rays.length).fill(INF), at = (i, j) => { if (i < b.x0 || j < b.y0 || i >= b.x1 || j >= b.y1) return false; const k = idx[j * nx + i]; return k >= 0 && caps[k] > 0; };
    for (const c of b.F) { const z = cells[c]; if (at(z.i - 1, z.j) && at(z.i + 1, z.j) && at(z.i, z.j - 1) && at(z.i, z.j + 1)) continue; const g = M.by[c]; for (let k = 0; k < g.length; k += 2) if (g[k + 1] < m[g[k]]) m[g[k]] = g[k + 1]; } return b[key] = m; };
  // 光線が長方形を抜ける距離。欠けた升も詰まっているとみなす（安全側）
  const exit = b => { if (b.ex) return b.ex; const m = new Float64Array(K.rays.length), X0 = S.ox + b.x0 * u, X1 = S.ox + b.x1 * u, Y0 = S.oy + b.y0 * u, Y1 = S.oy + b.y1 * u; for (let r = 0; r < m.length; r++) { const p = K.pts[K.rays[r]], c = Math.cos(K.ang[r]), s = Math.sin(K.ang[r]); m[r] = Math.min(Math.abs(c) < 1e-12 ? INF : ((c > 0 ? X1 : X0) - p.x) / c, Math.abs(s) < 1e-12 ? INF : ((s > 0 ? Y1 : Y0) - p.y) / s); } return b.ex = m; };
  function float(parts) { // 浮いた塊を含むとき：光線ごとに遮られる仰角の範囲を重ねる
    const b = new Float64Array(K.pts.length), P = parts.map(([z, f, l]) => [near(z, K, 'sk'), f * fh, l ? exit(z) : null, (l || 0) * fh]), lo = new Float64Array(P.length), hi = new Float64Array(P.length);
    for (let r = 0; r < K.rays.length; r++) { let n = 0; for (const [t, f, e, l] of P) { if (t[r] === INF) continue; const h = f / t[r], g = e ? l / Math.max(e[r], t[r]) : 0; let k = n++; while (k > 0 && lo[k - 1] > g) { lo[k] = lo[k - 1]; hi[k] = hi[k - 1]; k--; } lo[k] = g; hi[k] = h; }
      let end = 0, sum = 0; for (let k = 0; k < n; k++) { const a = Math.max(lo[k], end); if (hi[k] > a) { sum += sq(hi[k]) - sq(a); end = hi[k]; } } b[K.rays[r]] += sum * K.pts[K.rays[r]].w; }
    return b;
  }
  // 塊（長方形と階数の組）が規定を守るか。日影は、抜けた足元も詰まっているとみなす（安全側）
  function ok(parts) {
    if (sky && parts.some(p => p[2])) { const b = float(parts); if (K.pts.some((p, k) => b[k] > p.conf - MARGIN)) return 'sky'; }
    else if (sky) { const m = new Float64Array(K.rays.length), b = new Float64Array(K.pts.length); for (const [z, f] of parts) { const t = near(z, K, 'sk'), h = f * fh; for (let r = 0; r < m.length; r++) { const v = h / t[r]; if (v > m[r]) m[r] = v; } } for (let r = 0; r < m.length; r++) if (m[r]) b[K.rays[r]] += m[r] * m[r] / (1 + m[r] * m[r]) * K.pts[K.rays[r]].w; if (K.pts.some((p, k) => b[k] > p.conf - MARGIN)) return 'sky'; }
    if (D && parts.some(p => p[1] > lowLimit)) { const t = new Float64Array(D.pts.length), n = parts.map(([z, f]) => [near(z, D, 'sh'), f * fh]); for (let r = 0; r < D.rays.length; r++) if (n.some(([m, h]) => h > m[r])) t[D.rays[r]] += STEP; if (D.pts.some((p, k) => t[k] > p.lim + EPS)) return 'shade'; }
    return '';
  }
  // make(f) が規定を守る最大の階数
  const climb = (make, lo, hi) => { if (hi < lo || ok(make(lo))) return 0; while (lo < hi) { const m = (lo + hi + 1) >> 1; ok(make(m)) ? hi = m - 1 : lo = m; } return lo; };
  const list = []; let win = null;
  const tall = op === 'high', score = r => op === 'high' ? r.f * 1e6 + r.g : Math.min(r.g, maxGFA * .985) + (tall ? r.f : r.std / 50) * S.A * .0004;
  let keep = op === 'shift' || op === 'lift' ? 60 : 12; const top = () => list.length < keep ? -1 : list[keep - 1].s;
  const put = r => { r.s = score(r); if (r.s <= top()) return; list.push(r); list.sort((a, b) => b.s - a.s); if (list.length > keep) list.pop(); };
  const rects = fn => { const w0 = Math.max(1, Math.round(5 / u)); for (let w = W; w >= w0; w -= q) for (let d = H0; d >= w0; d -= q) { if (w * d * ca < plate) continue; const fx = W - w, fy = H0 - d, X = [...new Set([0, fx >> 1, fx])], Y = []; for (let y = 0; y <= fy; y += q) Y.push(y); if (fy % q) Y.push(fy);
    for (const x of X) for (const y of Y) { const b = box(i0 + x, j0 + y, i0 + x + w, j0 + y + d); if (b && b.n * ca >= plate) fn(b); } } };
  const most = b => Math.min(b.cap, b.slim), single = b => { if (b.n > maxN) return; const hi = Math.min(most(b), Math.floor(maxGFA / ca / b.n + EPS)); if (hi < 1 || score({g: b.n * ca * hi, f: hi, std: b.n * ca}) <= top()) return; const f = climb(f => [[b, f]], 1, hi); if (f) put({parts: [[b, f]], g: b.n * ca * f, f, std: b.n * ca}); };
  if (op === 'plate' || op === 'high' || op === 'jog' || op === 'step') rects(single);
  if (op === 'podium') {
    // 低層：敷地いっぱい。建蔽率を超えるときは道路側か奥を引いて収める
    const pods = []; for (const back of [0, 1]) for (const w of [W, W - 2 * q]) for (let d = H0; d > 0; d--) { const x = i0 + ((W - w) >> 1), b = box(x, back ? j0 : j1 - d, x + w, back ? j0 + d : j1); if (b && b.n <= maxN) { pods.push(b); break; } }
    const P = inp.op && inp.opP > 0 ? [Math.round(inp.opP)] : [1, 2, 3, 4], seen = new Set();
    for (const p of P) for (const L of pods) { const key = p + ':' + L.x0 + ',' + L.y0 + ',' + L.x1 + ',' + L.y1; if (seen.has(key)) continue; seen.add(key); if (L.cap < p || ok([[L, p]])) continue;
      rects(b => { if (b.x0 < L.x0 || b.y0 < L.y0 || b.x1 > L.x1 || b.y1 > L.y1 || b.n > L.n * .85) return; const hi = Math.min(most(b), p + Math.floor((maxGFA / ca - L.n * p) / b.n + EPS)), g = f => (L.n * p + b.n * (f - p)) * ca; if (hi <= p || score({g: g(hi), f: hi, std: b.n * ca}) <= top()) return; const f = climb(f => [[L, p], [b, f]], p + 1, hi); if (f) put({parts: [[L, p], [b, f]], g: g(f), f, std: b.n * ca}); }); }
  }
  if (op === 'step') {
    // 下の平面から、道路側・奥・両脇を一度だけ引いて上へ伸ばす
    const base = []; rects(b => { if (b.n <= maxN) base.push(b); }); base.sort((a, b) => b.n - a.n); const pick = base.filter((b, k) => k % Math.ceil(base.length / 60) === 0), T = [0, q, 2 * q, 3 * q, 5 * q]; list.length = 0;
    for (const L of pick) for (const y of T) for (const x of T) for (const z of [0, 2 * q]) { if (!x && !y && !z || L.x1 - L.x0 <= 2 * x + 1 || L.y1 - L.y0 <= y + z + 1) continue; const b = box(L.x0 + x, L.y0 + y, L.x1 - x, L.y1 - z); if (!b || b.n * ca < plate) continue;
      const hl = Math.min(L.cap, most(b) - 1); for (const p of new Set([.35, .55, .75].map(v => Math.max(2, Math.round(hl * v))))) { if (p > hl) continue; const hi = Math.min(most(b), p + Math.floor((maxGFA / ca - L.n * p) / b.n + EPS)), g = f => (L.n * p + b.n * (f - p)) * ca; if (hi <= p || score({g: g(hi), f: hi, std: b.n * ca}) <= top()) continue; const f = climb(f => [[L, p], [b, f]], p + 1, hi); if (f) put({parts: [[L, p], [b, f]], g: g(f), f, std: b.n * ca}); } }
  }
  if (op === 'twin') {
    const G = [...new Set([2, 3, 4, 6].map(v => Math.max(1, Math.round(v / u))))];
    for (const gap of G) rects(o => { for (const v of [0, 1]) { const len = v ? o.y1 - o.y0 : o.x1 - o.x0, a = (len - gap) >> 1; if (a * u < 5) continue; const A = v ? box(o.x0, o.y0, o.x1, o.y0 + a) : box(o.x0, o.y0, o.x0 + a, o.y1), B = v ? box(o.x0, o.y1 - a, o.x1, o.y1) : box(o.x1 - a, o.y0, o.x1, o.y1); if (!A || !B || Math.min(A.n, B.n) * ca < Math.max(plate, 30) || A.n + B.n > maxN) continue;
      const n = A.n + B.n, hi = Math.min(most(A), most(B), Math.floor(maxGFA / ca / n + EPS)); if (hi < 1 || score({g: n * ca * hi, f: hi, std: A.n * ca}) <= top()) continue; const f = climb(f => [[A, f], [B, f]], 1, hi); if (f) put({parts: [[A, f], [B, f]], g: n * ca * f, f, std: A.n * ca}); } });
  }
  if (op === 'shift' || op === 'lift') {
    rects(single); const seeds = list.filter((r, k) => k % 3 === 0).map(r => r.parts[0][0]); list.length = 0; keep = 12;
    const tower = (ps, make, g, lo, std) => { let hi = Math.min(...ps.map(most)); while (hi >= lo && g(hi) > maxGFA + EPS) hi--; if (hi < lo || score({g: g(hi), f: hi, std}) <= top()) return; const f = climb(make, lo, hi); if (f) put({parts: make(f), g: g(f), f, std}); };
    if (op === 'shift') {
      const m = Math.max(1, Math.round((jog > 0 ? jog : 1) / u)), N = inp.opL > 1 ? [Math.round(inp.opL)] : [2, 3, 4];
      for (const b of seeds) for (const o of new Set([m, Math.max(1, m >> 1)])) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const n of N) for (const lean of n > 2 ? [1, 0] : [1]) {
        const at = [...Array(n)].map((_, k) => (lean ? k : k & 1) * o), r = lean ? (n - 1) * o : o, w = b.x1 - b.x0, d = b.y1 - b.y0, fit = (p, v, len, a, z) => { const s = p - Math.round(v * r / 2), lo = v < 0 ? a + r : a, hi = z - len - (v > 0 ? r : 0); return lo > hi ? null : Math.max(lo, Math.min(hi, s)); };
        const x = fit(b.x0, dx, w, i0, i1), y = fit(b.y0, dy, d, j0, j1); if (x === null || y === null) continue; const L = at.map(v => box(x + dx * v, y + dy * v, x + dx * v + w, y + dy * v + d)); if (L.some(z => !z || z.n * ca < plate)) continue;
        if (b.n * 1.5 > maxN && new Set(L.flatMap(z => z.F)).size > maxN) continue; const cut = (f, k) => Math.round(f * k / n), g = f => L.reduce((v, z, k) => v + z.n * (cut(f, k + 1) - cut(f, k)), 0) * ca;
        tower(L, f => L.map((z, k) => [z, cut(f, k + 1), cut(f, k)]), g, n, Math.min(...L.map(z => z.n)) * ca); }
    } else {
      const P = inp.opP > 0 ? [Math.round(inp.opP)] : [1, 2, 3];
      for (const b of seeds) { const w = b.x1 - b.x0, d = b.y1 - b.y0, a = Math.max(1, Math.round(w / 2)), e = Math.max(1, Math.round(d / 2)); // コアは平面の約4分の1
        for (const [fx, fy] of [[.5, .5], [0, .5], [1, .5], [.5, 0], [.5, 1]]) { const x = b.x0 + Math.round((w - a) * fx), y = b.y0 + Math.round((d - e) * fy), c = box(x, y, x + a, y + e); if (!c) continue;
          for (const p of P) tower([b], f => [[c, p, 0], [b, f, p]], f => (c.n * p + b.n * (f - p)) * ca, p + 1, b.n * ca); } }
    }
  }
  if (!list.length) return null;
  const build = parts => { const H = new Uint8Array(cells.length); for (const [b, f] of parts) for (const c of b.F) H[c] = Math.max(H[c], f); if (parts.some(p => p[2])) { const g = H.gap = new Uint8Array(cells.length * 90); H.forEach((h, c) => g.fill(1, c * 90, c * 90 + h)); for (const [b, f, l] of parts) for (const c of b.F) g.fill(0, c * 90 + (l || 0), c * 90 + f); } return H; };
  const wrap = (r, H) => { const gfa = volume(H) * ca; let foot = 0, floors = 0; H.forEach(v => { foot += v ? ca : 0; floors = Math.max(floors, v); }); return {H, gfa, foot, floors, why: {}, std: r.std, plan: r.parts.map(([b, f, l]) => ({x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, f, b: l || 0})), low: D ? floors <= lowLimit : false}; };
  if (op === 'jog') {
    // 基準の長方形から外へ出てよいのは限度まで。中心を少し低くして、まわりに足す案も比べる
    const m = Math.max(1, Math.round((jog > 0 ? jog : 1) / u)), M = K || {rays: [], pts: [], by: cells.map(() => [])};
    for (const r of list.slice(0, 5)) { const [b, f0] = r.parts[0], F = [...use].filter(k => { const c = cells[k]; return c.i >= b.x0 - m && c.i < b.x1 + m && c.j >= b.y0 - m && c.j < b.y1 + m; });
      for (const cut of [0, 1, 2, 4]) { const f = f0 - cut; if (f < 1) continue; const H = build([[b, f]]), low = D && f0 <= lowLimit, z = refill(S, {H, F, why: {}, lim: b.slim}, caps.map(v => Math.min(v, b.slim, low ? lowLimit : 90)), M, low ? null : D, maxGFA, maxN), got = {...wrap(r, z.H), why: z.why}; if (!win || got.gfa > win.gfa) { win = got; win.b = b; } } }
    win.plan[0].f = 0;
  } else { const r = list[0]; win = wrap(r, build(r.parts)); }
  const lim = Math.min(...list[0].parts.map(p => p[0].slim)), up = win.H.some(v => v) && op !== 'jog' ? list[0].parts.map(([b, f, l], k) => k === list[0].parts.length - 1 || op === 'twin' ? [b, f + 1, l] : [b, f, l]) : null, full = win.gfa + win.std > maxGFA + EPS, stop = up && !full ? ok(up) : '';
  win.reason = (k, f) => { if (f <= win.H[k]) return 'void'; const c = cells[k], h = f * fh - 1e-6; if (!c.free) return 'setback'; if (h > S.hAbs) return 'abs'; if ((!sky || K.hold === 'road') && h > c.hRoad) return 'road'; if ((!sky || K.hold === 'side') && h > c.hSide) return 'side'; if (h > c.hNorth) return 'north'; if (h > c.hKodo) return 'kodo';
    if (win.H[k] < win.floors && op !== 'jog') return 'op'; return win.why[k] || (full ? 'far' : win.floors >= lim ? 'slim' : stop || 'op'); };
  win.lim = lim; win.noShade = !!D && win.low; win.hold = K ? K.hold : ''; win.sky = K ? measureSky(S, K, win.H) : null; win.shade = D && !win.noShade ? measureShade(S, D, win.H) : null;
  return win;
}
function solve(inp) {
  const S = setup(inp), K = skySetup(S), D = shadeSetup(S), op = OPS.includes(inp.op);
  if (op) { const slant = form(S, false, null, D); let sky = form(S, true, K, D); if (S.z.n && (!sky || sky.gfa < S.A * S.far / 100 * .985)) for (const hold of ['road', 'side']) { const r = form(S, true, skySetup(S, hold), D); if (r && (!sky || (inp.op === 'high' ? r.floors > sky.floors : r.gfa > sky.gfa + S.A * .02))) sky = r; } return {S, K, D, slant, sky}; }
  const slant = best(S, false, null, D); let sky = best(S, true, K, D, slant);
  // 天空率は道路・隣地を別々に選んで使える（法56条7項）。両方に使っても容積が余るときは、片方だけ斜線のまま残す案も比べる
  const room = r => !r || r.gfa < Math.min(S.A * S.far / 100 * .985, slant ? slant.gfa * 1.15 : 1e9);
  if (S.z.n) for (const hold of ['road', 'side']) if (room(sky)) { const r = best(S, true, skySetup(S, hold), D, slant); if (r && (!sky || r.gfa > sky.gfa + S.A * .02)) sky = r; }
  // 整った平面を積んだ方が大きくなる敷地もあるので、基準階＋少しの出入り、低層＋基準階とも比べる
  if (!sky || sky.gfa < S.A * S.far / 100 * .985) for (const kind of ['jog', 'podium']) { const r = form(S, true, K, D, kind, 2); if (r && (!sky || r.gfa > sky.gfa + S.A * .005)) { const why = r.reason; r.reason = (k, f) => { const w = why(k, f); return w === 'op' ? 'sky' : w; }; r.plan = null; r.std = 0; sky = r; } }
  return {S, K, D, slant, sky};
}
// 画面へ渡す形（関数を含まない）。why は [升 * 90 + 階-1] に理由の番号
const WHY = ['setback', 'abs', 'road', 'side', 'north', 'kodo', 'sky', 'shade', 'bcr', 'slim', 'far', 'op', 'void'];
function plain(inp) {
  const R = solve(inp), S = R.S, n = S.cells.length, o = {S: {}};
  for (const k of ['P', 'N', 'th', 'A', 'W', 'far', 'farRoad', 'L', 'u', 'nx', 'ny', 'ox', 'oy', 'cells', 'idx', 'main']) o.S[k] = S[k];
  o.S.E = S.E.map(e => ({...e}));
  for (const m of ['slant', 'sky']) { const r = R[m]; if (!r) { o[m] = null; continue; }
    const why = new Uint8Array(n * 90); for (let k = 0; k < n; k++) for (let f = r.H.gap ? 1 : r.H[k] + 1; f <= 90; f++) if (!has(r.H, k, f)) why[k * 90 + f - 1] = WHY.indexOf(r.reason(k, f));
    o[m] = {H: r.H, gap: r.H.gap || null, gfa: r.gfa, floors: r.floors, foot: r.foot, sky: r.sky, shade: r.shade, noShade: r.noShade, hold: r.hold, std: r.std || 0, plan: r.plan || null, why}; }
  return o;
}
// 升目は敷地の広さから決める
const autoCell = A => A <= 420 ? .5 : A <= 1800 ? 1 : A <= 7000 ? 2 : A <= 28000 ? 4 : 8;
const api = {has, runs, volume, OPS, WHY, plain, autoCell, ZONES, solve, setup, sun, area, selfCross, skySetup, shadeSetup, measureSky, measureShade, applyDist, inside, segDist, ray, confRay, skyGroups, skyAt, INF};
if (typeof module !== 'undefined') module.exports = api; else root.Volume = api;
}
VolumeEngine(typeof self !== 'undefined' ? self : globalThis);
