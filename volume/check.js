// 検算：答えのボリュームを、積むときとは別の手順で規定に当て直す。計算スレッドの中で毎回走る
function checkVolume(V, inp, o, mode) {
  'use strict';
  const r = o[mode]; if (!r) return []; const S = V.setup(inp), {cells, u, E, P, A, N} = S, fh = inp.fh, out = [], add = (name, ok, text) => out.push({name, ok: !!ok, text}), f1 = v => v.toFixed(1), E3 = 1e-3;
  const on = cells.map((c, k) => ({c, h: r.H[k] * fh, cor: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => [c.x + q[0] * u / 2, c.y + q[1] * u / 2])})).filter(q => q.h > 0), top = Math.max(...on.map(q => q.h));
  // 角がすべて敷地の内側にあり、後退線を越えない
  add('後退線', on.every(q => q.cor.every(p => V.inside(P, c1(p[0], q.c.x), c1(p[1], q.c.y)) && E.every(e => V.segDist(e.a, e.b, p[0], p[1]) >= e.sb - .007))), '箱がすべて後退線の内側');
  function c1(v, m) { return v + Math.sign(m - v) * .007; }
  const foot = on.length * u * u, gfa = r.H.reduce((a, b) => a + b, 0) * u * u;
  add('建蔽率', foot <= A * inp.bcr / 100 + E3, `${f1(foot / A * 100)}% ≦ ${inp.bcr}%`); add('容積率', gfa <= A * S.far / 100 + E3, `${f1(gfa / A * 100)}% ≦ ${f1(S.far)}%`);
  if (inp.abs > 0) add('絶対高さ', top <= inp.abs + E3, `${f1(top)}m ≦ ${inp.abs}m`);
  // 北側：角から真北へ少しずつ進んで境界までの距離を測る
  const k2 = {'1': d => 5 + .6 * d, '2': d => d <= 8 ? 5 + 1.25 * d : 15 + .6 * (d - 8), '3': d => d <= 8 ? 10 + 1.25 * d : 20 + .6 * (d - 8)}[inp.kodo];
  if (S.northRise || k2) { let worst = 1e9; for (const q of on) for (const p of q.cor) { let d = 0, x = c1(p[0], q.c.x), y = c1(p[1], q.c.y); while (V.inside(P, x + N[0] * d, y + N[1] * d)) d += .05; const X = x + N[0] * d, Y = y + N[1] * d, e = E.slice().sort((a, b) => V.segDist(a.a, a.b, X, Y) - V.segDist(b.a, b.b, X, Y))[0], cs = N[0] * e.out[0] + N[1] * e.out[1]; if (e.road && cs > .05) d += e.w / cs;
      if (S.northRise) worst = Math.min(worst, S.northRise + 1.25 * d - q.h); if (k2) worst = Math.min(worst, k2(d) - q.h); } add('北側の斜線', worst > -.1, `余裕 ${f1(Math.max(0, worst))}m`); }
  { const byR = mode === 'slant' || r.hold === 'road', byS = mode === 'slant' || r.hold === 'side'; let a = 1e9, b = 1e9; for (const q of on) for (const p of q.cor) for (const e of E) { if (e.road) a = Math.min(a, S.roadH(e, p[0], p[1]) - q.h); else b = Math.min(b, S.sideH(e, p[0], p[1]) - q.h); } if (byR) add('道路斜線', a > -E3, a > 1e6 ? '適用距離の外' : `余裕 ${f1(a)}m`); if (byS && b < 1e6) add('隣地斜線', b > -E3, `余裕 ${f1(b)}m`); }
  if (mode === 'sky' && r.sky && r.sky.length) { // 天空率：厳しい5点を、積むときの4倍の細かさの光線で測り直す
    let w = 1; for (const p of r.sky.slice().sort((a, b) => a.plan - a.conf - b.plan + b.conf).slice(0, 5)) { const g = V.skyGroups(S).find(g => g.e.i === p.edge), t = V.skyAt(S, g, p.x, p.y, r.H, fh, 1600); w = Math.min(w, t.conf - t.plan); }
    add('天空率', w >= 0, `余裕 ${(w * 100).toFixed(3)}%`); }
  if (r.shade && r.shade.length) { let w = -9, t = ''; for (const p of r.shade) { let n = 0; for (let h = 8 + 1 / 24; h < 16; h += 1 / 12) { const s = V.sun(h, inp.lat, N); for (let d = .1; inp.plane + d * s.tan < top; d += .4) { const i = Math.floor((p.x + s.dir[0] * d - S.ox) / u), j = Math.floor((p.y + s.dir[1] * d - S.oy) / u); if (i < 0 || j < 0 || i >= S.nx || j >= S.ny) continue; const k = S.idx[j * S.nx + i]; if (k >= 0 && r.H[k] * fh > inp.plane + d * s.tan) { n++; break; } } }
      if (n / 12 - p.lim > w) { w = n / 12 - p.lim; t = `${p.line ? 10 : 5}mラインで ${f1(n / 12)}時間 ≦ ${p.lim}時間`; } } add('日影', w <= .17, t); }
  return out;
}
if (typeof module !== 'undefined') module.exports = checkVolume;
