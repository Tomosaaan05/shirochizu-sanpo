// 敷地の形の操作（手描きの線を多角形にする、直角に整える、寸法で直す）。画面に依存しない
(function (root) {
'use strict';
const H = Math.hypot, n1 = (i, n) => (i + 1) % n;
const area = p => { let s = 0; p.forEach((a, i) => { const b = p[n1(i, p.length)]; s += a[0] * b[1] - b[0] * a[1]; }); return s / 2; };
const centre = p => { const A = area(p); if (Math.abs(A) < 1e-9) return p[0]; let x = 0, y = 0; p.forEach((a, i) => { const b = p[n1(i, p.length)], c = a[0] * b[1] - b[0] * a[1]; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; }); return [x / 6 / A, y / 6 / A]; };
function dp(p, tol) {
  if (p.length < 3) return p; const a = p[0], b = p[p.length - 1], L = H(b[0] - a[0], b[1] - a[1]) || 1e-9; let m = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (p[i][1] - a[1]) - (b[1] - a[1]) * (p[i][0] - a[0])) / L; if (d > m) { m = d; k = i; } }
  return m <= tol ? [a, b] : dp(p.slice(0, k + 1), tol).slice(0, -1).concat(dp(p.slice(k), tol));
}
// 手描き：書き始めが角でなくてもよいよう、重心から最も遠い点で分けて間引く
function fromStroke(s, tol) {
  if (s.length < 4) return null; const far = q => s.reduce((m, p, i) => H(p[0] - q[0], p[1] - q[1]) > H(s[m][0] - q[0], s[m][1] - q[1]) ? i : m, 0);
  const c = [s.reduce((t, p) => t + p[0], 0) / s.length, s.reduce((t, p) => t + p[1], 0) / s.length], i = far(c), r = s.slice(i).concat(s.slice(0, i)); s = r; const j = far(r[0]); if (!j) return null;
  let o = dp(r.slice(0, j + 1), tol).slice(0, -1).concat(dp(r.slice(j).concat([r[0]]), tol).slice(0, -1));
  for (let k = 0; k < o.length && o.length > 3;) { const a = o[(k + o.length - 1) % o.length], b = o[k], d = o[n1(k, o.length)], u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - b[0], d[1] - b[1]], t = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])); if (t < .2 || H(v[0], v[1]) < tol * 1.5) { o.splice(k, 1); k = 0; } else k++; }
  return o.length < 3 || Math.abs(area(o)) < 4 ? null : o.map(p => [round(p[0]), round(p[1])]);
}
const round = v => Math.round(v * 100) / 100;
// 主な向きから 18 度以内の辺を直角・平行に揃える
function square(pts, edges) {
  let sx = 0, sy = 0; const n = pts.length, L = pts.map((a, i) => { const b = pts[n1(i, n)], l = H(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]); sx += l * Math.cos(4 * t); sy += l * Math.sin(4 * t); return {m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t, l}; });
  const base = Math.atan2(sy, sx) / 4, Q = Math.PI / 2; L.forEach(e => { const k = Math.round((e.t - base) / Q), d = e.t - base - k * Q; if (Math.abs(d) < .32) e.t = base + k * Q; });
  const P = [], E = [];
  L.forEach((e, i) => { const q = L[(i + n - 1) % n], det = Math.sin(e.t - q.t); if (Math.abs(det) < .05) { if (Math.cos(e.t - q.t) > 0 && Math.abs((e.m[0] - q.m[0]) * Math.sin(e.t) - (e.m[1] - q.m[1]) * Math.cos(e.t)) < .6) { if (edges[i].road && E.length && !E[E.length - 1].road) E[E.length - 1] = edges[i]; return; } P.push(pts[i]); E.push(edges[i]); return; }
    const d = ((e.m[0] - q.m[0]) * Math.sin(e.t) - (e.m[1] - q.m[1]) * Math.cos(e.t)) / det; P.push([round(q.m[0] + Math.cos(q.t) * d), round(q.m[1] + Math.sin(q.t) * d)]); E.push(edges[i]); });
  return P.length < 3 ? null : {pts: P, edges: E};
}
// 辺 i の長さを変える。次の辺を平行に送るので、長方形は長方形のまま
function setLength(pts, i, len) { const n = pts.length, a = pts[i], j = n1(i, n), b = pts[j], l = H(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) * (len / l - 1), (b[1] - a[1]) * (len / l - 1)], o = pts.map(p => p.slice()); for (const k of n > 3 ? [j, n1(j, n)] : [j]) o[k] = [o[k][0] + d[0], o[k][1] + d[1]]; return o; }
function rect(pts, i, w, d) { const a = pts[i], b = pts[n1(i, pts.length)], l = H(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s = area(pts) > 0 ? 1 : -1, v = [-u[1] * s, u[0] * s]; return [a, [a[0] + u[0] * w, a[1] + u[1] * w], [a[0] + u[0] * w + v[0] * d, a[1] + u[1] * w + v[1] * d], [a[0] + v[0] * d, a[1] + v[1] * d]]; }
function map(pts, k, deg) { const c = centre(pts), q = deg * Math.PI / 180, s = Math.sin(q) * k, o = Math.cos(q) * k; return pts.map(p => [c[0] + (p[0] - c[0]) * o - (p[1] - c[1]) * s, c[1] + (p[0] - c[0]) * s + (p[1] - c[1]) * o]); }
const api = {area, centre, fromStroke, square, setLength, rect, map};
if (typeof module !== 'undefined') module.exports = api; else root.Shape = api;
})(typeof self !== 'undefined' ? self : this);
