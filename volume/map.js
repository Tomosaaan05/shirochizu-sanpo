// 国土地理院の地図を敷地図の下に描く。近くはベクトル（建物・道路縁）、遠くは淡色地図、写真は空中写真。
// 平面座標は原点 geo からの東・北 [m]。楕円体の半径で縦横の縮尺を合わせる。
function createMap(onLoad) {
  'use strict';
  const R = 6378137, E2 = .00669437999, W = 2 * Math.PI * R, rad = Math.PI / 180, BASE = 'https://cyberjapandata.gsi.go.jp/xyz/';
  const X = lon => R * lon * rad, Y = lat => R * Math.asinh(Math.tan(lat * rad)), iX = x => x / R / rad, iY = y => Math.atan(Math.sinh(y / R)) / rad;
  const vec = new Map(), img = new Map(), M = {online: null, geo: null, layer: 'map', sample: null};
  function frame(g) {
    const s = Math.sin(g.lat * rad), c = Math.cos(g.lat * rad), q = 1 - E2 * s * s;
    return {x0: X(g.lon), y0: Y(g.lat), sx: c / Math.sqrt(q), sy: c * (1 - E2) / Math.pow(q, 1.5)};
  }
  M.toGeo = (g, p) => { const f = frame(g); return {lat: iY(f.y0 + p[1] / f.sy), lon: iX(f.x0 + p[0] / f.sx)}; };
  M.toLocal = (g, h) => { const f = frame(g); return [(X(h.lon) - f.x0) * f.sx, (Y(h.lat) - f.y0) * f.sy]; };

  // Mapbox Vector Tile の読み取り（使う層だけ）
  const td = new TextDecoder();
  function fields(b) {
    let p = 0; const o = [], v = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; };
    while (p < b.length) { const t = v(), w = t & 7, f = Math.floor(t / 8); if (w === 0) o.push([f, v()]); else if (w === 2) { const n = v(); o.push([f, b.subarray(p, p + n)]); p += n; } else p += w === 5 ? 4 : 8; }
    return o;
  }
  function ints(b) { const o = []; let r = 0, m = 1; for (const c of b) { r += (c & 127) * m; m *= 128; if (c < 128) { o.push(r); r = 0; m = 1; } } return o; }
  function geom(b) {
    const a = ints(b), out = []; let x = 0, y = 0, i = 0, cur = null; const z = n => n % 2 ? -(n + 1) / 2 : n / 2;
    while (i < a.length) { const c = a[i] & 7, n = a[i] >> 3; i++; if (c === 7) { if (cur) cur.closed = true; continue; }
      for (let k = 0; k < n; k++) { x += z(a[i++]); y += z(a[i++]); if (c === 1) { cur = []; out.push(cur); } cur.push([x, y]); } }
    return out;
  }
  M.decode = function (buf) {
    const o = {BldA: [], RdEdg: [], RailCL: [], WA: [], Anno: []};
    for (const [f, l] of fields(buf)) { if (f !== 3) continue; const L = fields(l), name = td.decode(L.find(q => q[0] === 1)[1]); if (!o[name]) continue;
      const keys = L.filter(q => q[0] === 3).map(q => td.decode(q[1])), vals = L.filter(q => q[0] === 4).map(q => { const v = fields(q[1])[0]; return v ? typeof v[1] === 'number' ? v[1] : td.decode(v[1]) : ''; });
      for (const [g, x] of L) { if (g !== 2) continue; const F = fields(x), ge = F.find(q => q[0] === 4); if (!ge) continue; const G = geom(ge[1]);
        if (name === 'Anno') { const t = F.find(q => q[0] === 2), a = t ? ints(t[1]) : []; for (let i = 0; i < a.length; i += 2) if (keys[a[i]] === 'vt_text') o.Anno.push([G[0][0][0], G[0][0][1], String(vals[a[i + 1]])]); }
        else o[name].push(...G.map(r => ({c: !!r.closed, p: r}))); } }
    return o;
  };
  function prepare(d) {
    const path = (n) => { const q = new Path2D(); for (const r of d[n]) { r.p.forEach((p, i) => i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1])); if (r.c) q.closePath(); } return q; };
    return {bld: path('BldA'), road: path('RdEdg'), rail: path('RailCL'), water: path('WA'), anno: d.Anno, edges: d.RdEdg, polys: d.BldA};
  }
  async function zcat(b) { const u = new Uint8Array(b); return u[0] === 31 && u[1] === 139 ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : u; }
  function getVec(x, y) {
    const k = x + '/' + y; if (vec.has(k)) return vec.get(k); vec.set(k, null);
    if (M.sample && M.sample.tiles[k]) { vec.set(k, prepare(M.sample.tiles[k])); return vec.get(k); }
    if (M.online) fetch(BASE + 'optimal_bvmap-v1/16/' + k + '.pbf').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(zcat).then(u => { vec.set(k, prepare(M.decode(u))); onLoad(); }).catch(s => { if (s !== 404) setTimeout(() => vec.delete(k), 4000); });
    return null;
  }
  function getImg(kind, z, x, y) {
    const k = kind + z + '/' + x + '/' + y; let i = img.get(k); if (i) return i;
    if (img.size > 400) img.delete(img.keys().next().value);
    i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { i.ok = true; onLoad(); }; i.src = BASE + (kind === 'photo' ? 'seamlessphoto' : 'pale') + '/' + z + '/' + x + '/' + y + (kind === 'photo' ? '.jpg' : '.png'); img.set(k, i); return i;
  }
  // 地図につながるか確かめ、だめなら同梱の見本を読む
  M.open = async function () {
    if (M.online !== null) return M.online;
    try { const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); M.online = (await fetch(BASE + 'pale/5/28/12.png', {signal: c.signal})).ok; clearTimeout(t); } catch (e) { M.online = false; }
    if (!M.online) try { M.sample = await (await fetch('sample-map.json')).json(); } catch (e) { M.sample = null; }
    return M.online;
  };
  M.search = async function (q) {
    const m = q.normalize('NFKC').match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/); if (m) return [{name: '座標 ' + m[1] + ', ' + m[2], lat: +m[1], lon: +m[2]}];
    const r = await fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(q)); if (!r.ok) throw new Error(r.status);
    return (await r.json()).slice(0, 8).map(f => ({name: f.properties.title, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0]}));
  };
  const range = (f, v, z) => { const n = 2 ** z, S = W / n, a = (f.x0 + (v.x - v.w / 2 / v.k) / f.sx + W / 2) / S, b = (f.x0 + (v.x + v.w / 2 / v.k) / f.sx + W / 2) / S, c = (W / 2 - f.y0 - (v.y + v.h / 2 / v.k) / f.sy) / S, d = (W / 2 - f.y0 - (v.y - v.h / 2 / v.k) / f.sy) / S;
    return {S, x0: Math.max(0, Math.floor(a)), x1: Math.min(n - 1, Math.floor(b)), y0: Math.max(0, Math.floor(c)), y1: Math.min(n - 1, Math.floor(d))}; };
  M.draw = function (cv, v, g, col) {
    const dpr = Math.min(2, devicePixelRatio || 1), c = cv.getContext('2d'); if (cv.width !== Math.round(v.w * dpr) || cv.height !== Math.round(v.h * dpr)) { cv.width = Math.round(v.w * dpr); cv.height = Math.round(v.h * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, v.w, v.h); if (!g || (!M.online && !M.sample)) return;
    const f = frame(g), px = mx => v.w / 2 + ((mx - f.x0) * f.sx - v.x) * v.k, py = my => v.h / 2 - ((my - f.y0) * f.sy - v.y) * v.k;
    const near = v.k > .9, photo = M.layer === 'photo' && M.online;
    if (M.online && (photo || !near)) {
      const z = Math.max(5, Math.min(18, Math.round(Math.log2(W * f.sx * v.k / 256) + .3))), r = range(f, v, z), kind = photo ? 'photo' : 'pale';
      if (kind === 'pale' && col.dark) c.filter = 'invert(1) grayscale(1)';
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { const i = getImg(kind, z, x, y); if (!i.ok) continue; const a = px(x * r.S - W / 2), b = py(W / 2 - y * r.S); c.drawImage(i, a, b, r.S * f.sx * v.k + .5, r.S * f.sy * v.k + .5); }
      c.filter = 'none';
    }
    if (!near) return;
    const r = range(f, v, 16), U = r.S / 4096, tiles = [];
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { const t = getVec(x, y); if (t) tiles.push([t, px(x * r.S - W / 2), py(W / 2 - y * r.S)]); }
    const kx = U * f.sx * v.k, ky = U * f.sy * v.k;
    for (const [t, a, b] of tiles) {
      c.save(); c.beginPath(); c.rect(a, b, 4096 * kx, 4096 * ky); c.clip(); c.translate(a, b); c.scale(kx, ky);
      if (!photo) { c.fillStyle = col.water; c.fill(t.water, 'evenodd'); c.fillStyle = col.bld; c.fill(t.bld, 'evenodd'); c.lineWidth = .8 / kx; c.strokeStyle = col.sub; c.stroke(t.bld); }
      c.lineWidth = (photo ? 1.6 : 1.4) / kx; c.strokeStyle = photo ? '#ffe000' : col.ink; c.stroke(t.road); c.setLineDash([6 / kx, 4 / kx]); c.stroke(t.rail); c.restore();
    }
    c.font = '13px "Zen Kaku Gothic New",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const used = [];
    if (!photo) for (const [t, a, b] of tiles) for (const n of t.anno) { const x = a + n[0] * kx, y = b + n[1] * ky, w = n[2].length * 7; if (x < 0 || y < 0 || x > v.w || y > v.h || used.some(q => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < 18)) continue; used.push([x, y, w]); c.lineWidth = 4; c.strokeStyle = col.bg; c.strokeText(n[2], x, y); c.fillStyle = col.sub; c.fillText(n[2], x, y); }
  };
  // 辺から外へ見て、向かい側の道路縁までの距離を測る（幅員の初期値）
  M.roadWidth = function (g, a, b, out) {
    if (!g) return null; const f = frame(g), S = W / 65536, hits = [];
    for (const t of [.2, .35, .5, .65, .8]) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; let best = 1e9;
      const cx = Math.floor((f.x0 + x / f.sx + W / 2) / S), cy = Math.floor((W / 2 - f.y0 - y / f.sy) / S);
      for (let ty = cy - 1; ty <= cy + 1; ty++) for (let tx = cx - 1; tx <= cx + 1; tx++) { const q = vec.get(tx + '/' + ty); if (!q) continue; const ox = tx * S - W / 2 - f.x0, oy = W / 2 - ty * S - f.y0, U = S / 4096;
        for (const e of q.edges) for (let i = 1; i < e.p.length; i++) { const p = [(ox + e.p[i - 1][0] * U) * f.sx - x, (oy - e.p[i - 1][1] * U) * f.sy - y], r = [(ox + e.p[i][0] * U) * f.sx - x, (oy - e.p[i][1] * U) * f.sy - y], dx = r[0] - p[0], dy = r[1] - p[1], det = out[0] * dy - out[1] * dx; if (Math.abs(det) < 1e-9 || Math.abs(det) < .7 * Math.hypot(dx, dy)) continue;
          const d = (p[0] * dy - p[1] * dx) / det, s = (p[0] * out[1] - p[1] * out[0]) / det; if (s >= 0 && s <= 1 && d > 2.5 && d < 60) best = Math.min(best, d); } }
      if (best < 60) hits.push(best); }
    if (hits.length < 3) return null; hits.sort((p, q) => p - q); return Math.max(4, Math.round(hits[hits.length >> 1] * 10) / 10);
  };
  // 原点から半径 r の範囲の建物の外形を、平面座標 [m] の多角形で返す（影と街の画面用）
  M.buildings = function (g, x, y, r) {
    if (!g || (!M.online && !M.sample)) return []; const f = frame(g), S = W / 65536, o = [], X0 = (f.x0 + (x - r) / f.sx + W / 2) / S, X1 = (f.x0 + (x + r) / f.sx + W / 2) / S, Y0 = (W / 2 - f.y0 - (y + r) / f.sy) / S, Y1 = (W / 2 - f.y0 - (y - r) / f.sy) / S;
    for (let ty = Math.floor(Y0); ty <= Math.floor(Y1); ty++) for (let tx = Math.floor(X0); tx <= Math.floor(X1); tx++) { const q = getVec(tx, ty); if (!q) continue; const ox = tx * S - W / 2 - f.x0, oy = W / 2 - ty * S - f.y0, U = S / 4096;
      for (const b of q.polys) { const a = b.p[0], ax = (ox + a[0] * U) * f.sx, ay = (oy - a[1] * U) * f.sy; if (Math.hypot(ax - x, ay - y) < r) o.push(b.p.map(p => [(ox + p[0] * U) * f.sx, (oy - p[1] * U) * f.sy])); } }
    return o;
  };
  // 辺の中ほどから、いちばん近い道路縁までの距離
  M.nearEdge = function (g, a, b) {
    const f = frame(g), S = W / 65536, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], al = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / al, uy = (b[1] - a[1]) / al; let best = 1e9;
    const cx = Math.floor((f.x0 + m[0] / f.sx + W / 2) / S), cy = Math.floor((W / 2 - f.y0 - m[1] / f.sy) / S);
    for (let ty = cy - 1; ty <= cy + 1; ty++) for (let tx = cx - 1; tx <= cx + 1; tx++) { const q = vec.get(tx + '/' + ty); if (!q) continue; const ox = tx * S - W / 2 - f.x0, oy = W / 2 - ty * S - f.y0, U = S / 4096;
      for (const e of q.edges) for (let i = 1; i < e.p.length; i++) { const p = [(ox + e.p[i - 1][0] * U) * f.sx, (oy - e.p[i - 1][1] * U) * f.sy], r = [(ox + e.p[i][0] * U) * f.sx, (oy - e.p[i][1] * U) * f.sy], dx = r[0] - p[0], dy = r[1] - p[1], l = dx * dx + dy * dy; if (!l || Math.abs(dx * uy - dy * ux) > .4 * Math.sqrt(l)) continue; const t = Math.max(0, Math.min(1, ((m[0] - p[0]) * dx + (m[1] - p[1]) * dy) / l)); best = Math.min(best, Math.hypot(m[0] - p[0] - t * dx, m[1] - p[1] - t * dy)); } }
    return best;
  };
  // 敷地の辺のうち、道路縁の近く（tol m 以内）をほぼ平行に走るものを、道路縁の上へ移す。角は隣の辺との交点で引き直す
  M.fitRoad = function (g, pts, tol) {
    const n = pts.length, box = [Math.min(...pts.map(p => p[0])) - 8, Math.min(...pts.map(p => p[1])) - 8, Math.max(...pts.map(p => p[0])) + 8, Math.max(...pts.map(p => p[1])) + 8], f = frame(g), S = W / 65536, seg = [];
    const cx = [Math.floor((f.x0 + box[0] / f.sx + W / 2) / S), Math.floor((f.x0 + box[2] / f.sx + W / 2) / S)], cy = [Math.floor((W / 2 - f.y0 - box[3] / f.sy) / S), Math.floor((W / 2 - f.y0 - box[1] / f.sy) / S)];
    for (let ty = cy[0]; ty <= cy[1]; ty++) for (let tx = cx[0]; tx <= cx[1]; tx++) { const q = getVec(tx, ty); if (!q) continue; const ox = tx * S - W / 2 - f.x0, oy = W / 2 - ty * S - f.y0, U = S / 4096, at = p => [(ox + p[0] * U) * f.sx, (oy - p[1] * U) * f.sy];
      for (const e of q.edges) for (let i = 1; i < e.p.length; i++) { const a = at(e.p[i - 1]), b = at(e.p[i]); if (Math.max(a[0], b[0]) > box[0] && Math.min(a[0], b[0]) < box[2] && Math.max(a[1], b[1]) > box[1] && Math.min(a[1], b[1]) < box[3]) seg.push([a, b]); } }
    const hit = [], L = pts.map((a, i) => { const b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [u[1], -u[0]], s = [];
      for (const t of [.1, .25, .4, .5, .6, .75, .9]) { const p = [a[0] + u[0] * l * t, a[1] + u[1] * l * t]; let m = 1e9; for (const [c, d] of seg) { const dx = d[0] - c[0], dy = d[1] - c[1], z = Math.hypot(dx, dy); if (!z || Math.abs(dx * u[0] + dy * u[1]) < .94 * z) continue; const det = v[0] * dy - v[1] * dx, X0 = c[0] - p[0], Y0 = c[1] - p[1], k = (X0 * dy - Y0 * dx) / det, w = (X0 * v[1] - Y0 * v[0]) / det; if (w >= 0 && w <= 1 && Math.abs(k) < Math.abs(m)) m = k; } if (Math.abs(m) <= tol) s.push([t * l, m]); }
      if (s.length < 4 || l < 2) return {p: a, u};
      const mt = s.reduce((q, z) => q + z[0], 0) / s.length, md = s.reduce((q, z) => q + z[1], 0) / s.length, k = s.reduce((q, z) => q + (z[0] - mt) * (z[1] - md), 0) / s.reduce((q, z) => q + (z[0] - mt) ** 2, 0), fit = t => md + k * (t - mt);
      if (Math.max(...s.map(z => Math.abs(z[1] - fit(z[0])))) > .6) return {p: a, u}; // 曲がった道路縁は一本の線にできない
      const A = [a[0] + v[0] * fit(0), a[1] + v[1] * fit(0)], B = [b[0] + v[0] * fit(l), b[1] + v[1] * fit(l)], z = Math.hypot(B[0] - A[0], B[1] - A[1]); hit.push({i, by: Math.max(Math.abs(fit(0)), Math.abs(fit(l)))}); return {p: A, u: [(B[0] - A[0]) / z, (B[1] - A[1]) / z]}; });
    if (!hit.length) return null; const on = new Set(hit.map(q => q.i));
    const out = pts.map((p, i) => { const h = (i + n - 1) % n; if (!on.has(i) && !on.has(h)) return p; const a = L[h], b = L[i], det = a.u[0] * b.u[1] - a.u[1] * b.u[0]; let q; if (Math.abs(det) < .2) { const e = on.has(i) ? b : a, t = (p[0] - e.p[0]) * e.u[0] + (p[1] - e.p[1]) * e.u[1]; q = [e.p[0] + e.u[0] * t, e.p[1] + e.u[1] * t]; } else { const t = ((b.p[0] - a.p[0]) * b.u[1] - (b.p[1] - a.p[1]) * b.u[0]) / det; q = [a.p[0] + a.u[0] * t, a.p[1] + a.u[1] * t]; } return Math.hypot(q[0] - p[0], q[1] - p[1]) > tol * 2.5 ? null : [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]; });
    return out.some(q => !q) ? null : {pts: out, on: [...on], by: Math.max(...hit.map(q => q.by))};
  };
  // 用途地域・指定容積率・建蔽率：国土交通省 PLATEAU の都市計画決定情報（MVT）。sites は敷地の中の点。面積の割合つきで返す
  let zones = null; const ztile = new Map();
  const ZNAME = [[/低層住居|田園住居/, 'teiso', 50], [/中高層住居/, 'chuko', 100], [/住居/, 'jukyo', 100], [/近隣商業/, 'kinsho', 100], [/商業/, 'shogyo', 200], [/工業/, 'junko', 100]];
  // 容積率を 1/10 で納めている都市（大阪市など）があるので、法定の下限を下回る値は10倍して読む
  M.zoneOf = (name, far, bcr) => { const z = ZNAME.find(q => q[0].test(name || '')); if (!z) return null; let f = +far || 0, b = +bcr || 0; const x10 = f > 0 && f < z[2]; if (x10) f *= 10; if (b > 0 && b < 10) b *= 10; if (f < 50 || f > 1300) f = 0; if (b < 30 || b > 80) b = 0; return {zone: z[1], name, far: f, bcr: b, x10}; };
  M.zoneTile = function (buf) {
    const out = []; for (const [f, l] of fields(buf)) { if (f !== 3) continue; const L = fields(l), keys = L.filter(q => q[0] === 3).map(q => td.decode(q[1])), ext = (L.find(q => q[0] === 5) || [0, 4096])[1];
      const vals = L.filter(q => q[0] === 4).map(q => { const u = q[1], t = u[0] >> 3; if (t === 1) return td.decode(fields(u)[0][1]); const d = new DataView(u.buffer, u.byteOffset); if (t === 2) return d.getFloat32(1, true); if (t === 3) return d.getFloat64(1, true); const v = fields(u)[0][1]; return t === 6 ? v % 2 ? -(v + 1) / 2 : v / 2 : v; });
      for (const [g, x] of L) { if (g !== 2) continue; const F = fields(x), ge = F.find(q => q[0] === 4), tg = F.find(q => q[0] === 2); if (!ge || !tg) continue; const a = ints(tg[1]), o = {}; for (let i = 0; i < a.length; i += 2) o[keys[a[i]]] = vals[a[i + 1]];
        let far = o.urf_floorAreaRate, bcr = o.urf_buildingCoverageRate; if (far === undefined || bcr === undefined) try { const q = JSON.parse(o.attributes); far = far === undefined ? q['urf:floorAreaRate'] : far; bcr = bcr === undefined ? q['urf:buildingCoverageRate'] : bcr; } catch (e) {}
        out.push({name: o.urf_function, far, bcr, ext, rings: geom(ge[1])}); } }
    return out;
  };
  const inRings = (rs, x, y) => { let c = false; for (const p of rs) for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  M.zoning = async function (g, ps) {
    if (!g || !M.online) return null; if (!zones) zones = await (await fetch('zoning.json')).json();
    const at = ps.map(p => M.toGeo(g, p)), c = at[0], S = W / 65536, cand = zones.cities.filter(q => c.lon >= q[1] && c.lat >= q[2] && c.lon <= q[3] && c.lat <= q[4]); if (!cand.length) return {none: true};
    const tile = async (q, x, y) => { const k = `${q[5]}/16/${x}/${y}`; if (!ztile.has(k)) ztile.set(k, fetch(zones.base + k + '.mvt').then(r => r.ok ? r.arrayBuffer().then(zcat).then(M.zoneTile) : r.status === 404 || r.status === 403 ? [] : Promise.reject(r.status))); try { return await ztile.get(k); } catch (e) { ztile.delete(k); throw e; } };
    let best = null; await Promise.all(cand.map(async q => { const n = new Map(); let hit = 0;
      for (const h of at) { const X0 = (X(h.lon) + W / 2) / S, Y0 = (W / 2 - Y(h.lat)) / S, T = await tile(q, Math.floor(X0), Math.floor(Y0)), f = T.find(z => inRings(z.rings, X0 % 1 * z.ext, Y0 % 1 * z.ext)), z = f && M.zoneOf(f.name, f.far, f.bcr); if (!z) continue; hit++; const k = z.name + z.far + '/' + z.bcr; if (!n.has(k)) n.set(k, {...z, n: 0}); n.get(k).n++; }
      if (hit && (!best || hit > best.hit)) best = {hit, city: q[0], year: q[6], list: [...n.values()].sort((a, b) => b.n - a.n).map(z => ({...z, part: z.n / hit}))}; }));
    return best || {none: true};
  };
  // 標高 T.P. [m]。細かい測量から順に探す：1m・5m・10m の標高タイル
  const dem = new Map(), DEM = [['dem1a_png', 17, '1m'], ['dem5a_png', 15, '5m'], ['dem5b_png', 15, '5m'], ['dem_png', 14, '10m']];
  function demTile(kind, z, x, y) { const k = `${kind}/${z}/${x}/${y}`; if (!dem.has(k)) dem.set(k, new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d', {willReadFrequently: true}); q.drawImage(i, 0, 0); try { ok(q.getImageData(0, 0, 256, 256).data); } catch (e) { ok(null); } }; i.onerror = () => ok(null); i.src = BASE + k + '.png'; })); return dem.get(k); }
  M.demValue = (r, g, b) => { const v = r * 65536 + g * 256 + b; return v === 8388608 ? null : (v < 8388608 ? v : v - 16777216) * .01; };
  M.height = async function (g, ps) {
    if (!g || !M.online) return null; const f = frame(g);
    for (const [kind, z, mesh] of DEM) { const S = W / 2 ** z, o = await Promise.all(ps.map(async p => { const X0 = (f.x0 + p[0] / f.sx + W / 2) / S, Y0 = (W / 2 - f.y0 - p[1] / f.sy) / S, d = await demTile(kind, z, Math.floor(X0), Math.floor(Y0)); if (!d) return null; const k = (Math.floor(Y0 % 1 * 256) * 256 + Math.floor(X0 % 1 * 256)) * 4; return M.demValue(d[k], d[k + 1], d[k + 2]); })); if (o.every(v => v !== null)) return {h: o, mesh}; }
    return null;
  };
  return M;
}
if (typeof module !== 'undefined') module.exports = createMap;
