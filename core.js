/* 白地図さんぽの計算。画面に触らない。長さは m、x は東、y は北 */
const Core = (() => {
  const STEP = 5, SNAP = 16, R = 6371008.8, rad = Math.PI / 180;   // SNAP より近い所は同じ道とみなす
  const project = ([a, o]) => { const c = Math.cos(a * rad); return ([la, lo]) => [(lo - o) * rad * R * c, (la - a) * rad * R]; };
  const unproject = ([a, o]) => { const c = Math.cos(a * rad); return ([x, y]) => [a + y / R / rad, o + x / R / rad / c]; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const tier = n => n >= 4 ? 2 : n >= 2 ? 1 : 0;   // 1回 / 2〜3回 / 4回以上

  /** 歩いた順に点を足していく地図。1 本の軌跡は、太さと「初めてか」が同じ区間 runs に分けて持つ */
  function graph(org) {
    const P = project(org), U = unproject(org), nodes = [], grid = new Map(), edges = new Map(), walks = []; let cur = null, total = 0;
    function near(p) {
      const gx = Math.floor(p[0] / SNAP), gy = Math.floor(p[1] / SNAP); let best = -1, d = SNAP;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const n of grid.get((gx + i) + "," + (gy + j)) || []) { const e = dist(nodes[n], p); if (e < d) { d = e; best = n; } }
      if (best < 0) { best = nodes.push(p) - 1; const k = gx + "," + gy; grid.has(k) ? grid.get(k).push(best) : grid.set(k, [best]); }
      return best;
    }
    function step(p) {
      const n = near(p);
      if (cur.last >= 0 && n !== cur.last) {
        const k = Math.min(n, cur.last) + "_" + Math.max(n, cur.last); let e = edges.get(k);
        if (!e) { edges.set(k, e = {n: 0, w: -1, by: cur.i}); const d = dist(nodes[n], nodes[cur.last]); cur.fresh += d; total += d; }
        if (e.w !== cur.i) { e.w = cur.i; e.n++; }
        const t = tier(e.n), f = e.by === cur.i, r = cur.runs[cur.runs.length - 1];
        if (!r || cur.brk || r.t !== t || r.f !== f) cur.runs.push({t, f, pts: cur.wait}); else r.pts.push(...cur.wait.slice(1));
        cur.wait = [p]; cur.brk = false;
        const q = cur.runs[cur.runs.length - 1].pts; if (q[q.length - 1] !== p) q.push(p);
      } else cur.wait.push(p);
      cur.last = n;
    }
    return {
      org, P, U, walks, get total() { return total; }, get cur() { return cur; },
      begin(w) { cur = {i: walks.length, w, xy: [], runs: [], wait: [], last: -1, len: 0, fresh: 0, sec: [], cut: new Set(), brk: false}; walks.push(cur); return cur; },
      /* ll = [緯度, 経度, そこに居た秒, 1 なら直前から線をつながない] */
      push(ll) { const b = P(ll), a = cur.xy[cur.xy.length - 1]; cur.xy.push(b); cur.sec.push(ll[2] ?? null); if (ll[3]) { cur.cut.add(cur.xy.length - 1); cur.last = -1; cur.wait = []; cur.brk = true; } if (!a || ll[3]) return step(b); const d = dist(a, b), n = Math.max(1, Math.ceil(d / STEP)); cur.len += d; for (let k = 1; k <= n; k++) step([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); },
      stay(s) { const i = cur.sec.length - 1, q = cur.w.pts[cur.w.pts.length - 1]; if (i < 0) return; cur.sec[i] = (cur.sec[i] || 0) + s; if (q) q[2] = Math.round(((q[2] || 0) + s) * 10) / 10; },
      add(w) { this.begin(w); for (const p of w.pts) this.push(p); return cur; },
    };
  }
  const build = (walks, org) => { const g = graph(org || walks.find(w => w.pts.length)?.pts[0] || [35.68, 139.76]); for (const w of walks) g.add(w); return g; };
  return {graph, build, dist, project, unproject, tier};
})();
if (typeof module !== "undefined") module.exports = Core;
