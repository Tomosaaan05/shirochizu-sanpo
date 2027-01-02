// 舞台の画面：空（天空率）・影・断面・街・くらべる・保存のレシート。計算結果を網点で描く
function createViews(A) {
  'use strict';
  const {V, map, fmt, RULE} = A, $ = id => document.getElementById(id), host = $('stage'), cv = $('flat'), c = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)'), TAU = Math.PI * 2, FONT = '"Zen Kaku Gothic New","Hiragino Sans","Noto Sans JP",sans-serif';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const NAMES = {box: '箱', sky: '空', shade: '影', cut: '断面', city: '街', cards: 'くらべる'};
  let cur = 'box', w = 0, h = 0, small = false, raf = 0, last = 0, mouse = null, memo = null, memoKey = null;
  const setupNow = () => { const o = A.out(); if (memoKey !== o) { memoKey = o; memo = V.setup(o.inp); } return memo; };
  const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
  function tick(n) { raf = 0; if (cur === 'box' || cur === 'cards' || !A.out()) { last = 0; return; } const d = last ? Math.min(.05, (n - last) / 1000) : .016; last = n; c.clearRect(0, 0, w, h); if (VIEW[cur].draw(d)) go(); else last = 0; }
  function fit() { const r = Math.min(2, devicePixelRatio || 1); w = host.clientWidth; h = host.clientHeight; small = w < 820; if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); } c.setTransform(r, 0, 0, r, 0, 0); }
  const barH = () => $('bar').offsetHeight + 8, text = (t, x, y, s = 15, col = '#fff', al = 'left', wt = 700) => { c.font = `${wt} ${s}px ${FONT}`; c.textAlign = al; c.fillStyle = col; c.fillText(t, x, y); };
  const head = (big, unit, sum, say) => { $('gfa').textContent = big; $('gu').textContent = unit; $('sum').innerHTML = sum; $('say').innerHTML = say || ''; };
  const sw = (col, t) => `<span class="sw" style="--c:${col}">${t}</span>`;
  // 平面の点を画面へ。主道路の座標系のまま、上が敷地の奥
  const bounds = P => { const x = P.map(p => p[0]), y = P.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  const path = (P, f) => { c.beginPath(); P.forEach((p, i) => { const q = f(p); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); };

  // ---------- 配置図：どこから見上げているか、どこで切っているか。上が敷地の奥、建物は屋根の段がわかる伏図 ----------
  const around = {}; // 周りの建物。同じ計算結果のあいだは使い回す
  function near() { const st = A.st(), o = A.out(); if (around.o !== o || !(around.T || []).length) { around.o = o; const S = setupNow(), a = Math.cos(S.th), b = Math.sin(S.th); around.T = st.geo ? map.buildings(st.geo, st.pts[0][0], st.pts[0][1], 60).map(p => p.map(q => [q[0] * a + q[1] * b, -q[0] * b + q[1] * a])) : []; } return around.T; }
  function keyplan(x, box, o) {
    const S = setupNow(), r = A.out()[A.st().mode], [x0, y0, W, H] = box, cap = o.cap ? 20 : 0, road = S.E.filter(e => e.road).map(e => [e.a, e.b, [e.b[0] + e.out[0] * e.w, e.b[1] + e.out[1] * e.w], [e.a[0] + e.out[0] * e.w, e.a[1] + e.out[1] * e.w]]), b = bounds([...S.P, ...road.flat(), ...(o.pts || []).map(q => [q.x, q.y])]), m = o.pts ? 9 : 12;
    const k = Math.min((W - m * 2) / (b[2] - b[0]), (H - cap - m * 2) / (b[3] - b[1])), f = q => [x0 + W / 2 + (q[0] - (b[0] + b[2]) / 2) * k, y0 + cap + (H - cap) / 2 - (q[1] - (b[1] + b[3]) / 2) * k], P = p => { x.beginPath(); p.forEach((q, i) => { const z = f(q); i ? x.lineTo(z[0], z[1]) : x.moveTo(z[0], z[1]); }); x.closePath(); };
    const T = (t, a, e, s, col, al) => { x.font = `700 ${s}px ${FONT}`; x.textAlign = al || 'left'; x.fillStyle = col; x.fillText(t, a, e); };
    x.save(); x.beginPath(); x.rect(x0, y0, W, H); x.fillStyle = o.bg; x.fill(); x.clip(); x.strokeStyle = 'rgba(255,255,255,.32)'; x.lineWidth = 1; for (const p of near()) { P(p); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.2)'; for (const p of road) { P(p); x.fill(); } P(S.P); x.fillStyle = o.bg; x.fill();
    const u = S.u * k; if (r) S.cells.forEach((q, i) => { if (!r.H[i]) return; const z = f([q.x, q.y]); x.fillStyle = `rgba(255,255,255,${.3 + .6 * Math.pow(r.H[i] / r.floors, 1.6)})`; x.fillRect(z[0] - u / 2, z[1] - u / 2, u + .4, u + .4); });
    P(S.P); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke();
    if (o.fan) { const e = f([o.fan.x, o.fan.y]), [a0, aw] = [o.fan.a0, o.fan.aw], L = Math.hypot(W, H); x.fillStyle = 'rgba(255,212,0,.3)'; x.beginPath(); x.moveTo(e[0], e[1]); for (let i = 0; i <= 12; i++) { const a = a0 + aw * i / 12; x.lineTo(e[0] + Math.cos(a) * L, e[1] - Math.sin(a) * L); } x.fill(); }
    if (o.ray) { const a = f(o.ray[0]), e = f(o.ray[1]); x.strokeStyle = '#ffd400'; x.lineWidth = 2; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(e[0], e[1]); x.stroke(); }
    (o.pts || []).forEach((q, i) => { if (i === o.at) return; const z = f([q.x, q.y]); x.fillStyle = '#fff'; x.beginPath(); x.arc(z[0], z[1], W < 150 ? 2.6 : 4, 0, TAU); x.fill(); });
    if (o.fan) { const z = f([o.fan.x, o.fan.y]); x.fillStyle = '#ffd400'; x.strokeStyle = '#052a52'; x.lineWidth = 2; x.beginPath(); x.arc(z[0], z[1], 7, 0, TAU); x.fill(); x.stroke(); }
    if (o.cut != null) { // 奥行き方向は A–A′（縦の線）、間口方向は B–B′（横の線）
      const wide = o.dir === 'x', p = wide ? f([b[0], o.cut]) : f([o.cut, b[1]]), q = wide ? f([b[2], o.cut]) : f([o.cut, b[3]]), s = o.cap ? 14 : 13, N = o.names; x.strokeStyle = '#ffd400'; x.lineWidth = o.cap ? 3 : 2; x.beginPath(); if (wide) { x.moveTo(p[0] - 5, p[1]); x.lineTo(q[0] + 5, q[1]); } else { x.moveTo(p[0], p[1] + 5); x.lineTo(q[0], q[1] - 5); } x.stroke();
      const side = p[0] > x0 + W - 26 ? -1 : 1, up = p[1] < y0 + cap + 24 ? 18 : -6, at = wide ? [[N[0], p[0] - 5, p[1] + up, 'left'], [N[1], q[0] + 6, q[1] + up, 'right']] : [[N[0], p[0] + 6 * side, p[1] + 4, side < 0 ? 'right' : 'left'], [N[1], q[0] + 6 * side, q[1] + 5, side < 0 ? 'right' : 'left']];
      x.font = `700 ${s}px ${FONT}`; x.strokeStyle = o.bg; x.lineWidth = 4; x.lineJoin = 'round'; for (const [t, a, e, al] of at) { x.textAlign = al; x.strokeText(t, a, e); T(t, a, e, s, '#ffd400', al); } }
    if (o.cap) { x.fillStyle = o.bg; x.fillRect(x0, y0, W, cap); T(o.cap, x0 + 7, y0 + 15, 13, '#ffd400'); }
    if (W > 90) { const c0 = [x0 + W - 15, y0 + H - 16], n = S.N; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(c0[0] - n[0] * 8, c0[1] + n[1] * 8); x.lineTo(c0[0] + n[0] * 8, c0[1] - n[1] * 8); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(c0[0] + n[0] * 8, c0[1] - n[1] * 8, 3, 0, TAU); x.fill(); }
    x.restore(); return {f, box, at: (px, py) => [(px - x0 - W / 2) / k + (b[0] + b[2]) / 2, (b[1] + b[3]) / 2 - (py - y0 - cap - (H - cap) / 2) / k]};
  }
  const inBox = (m, b) => m && b && m[0] >= b[0] && m[0] <= b[0] + b[2] && m[1] >= b[1] && m[1] <= b[1] + b[3];

  // ---------- 空：天空率 ----------
  const sky = {
    pt: -1, k: 1,
    prep() {
      const o = A.out(), st = A.st(), S = this.S = setupNow(), base = (o.sky || {}).sky || [], r = this.r = o[st.mode], H = r ? r.H : [], gr = V.skyGroups(S);
      if (this.key !== o || this.mode !== st.mode) { const fresh = this.key !== o; this.key = o; this.mode = st.mode; this.all = base.map(p => { const g = gr.find(g => g.e.i === p.edge), a = V.skyAt(S, g, p.x, p.y, H, st.fh, 400); return {...p, g, conf: a.conf, plan: a.plan, back: a.back, take: a.take, m: a.conf - a.plan}; }); if (fresh || this.pt >= this.all.length) this.pt = this.worst(); this.k = 0; }
      const R = $('eye'); R.max = Math.max(0, this.all.length - 1); R.value = this.pt; this.look();
    },
    worst() { let b = 0; this.all.forEach((p, i) => { if (p.m < this.all[b].m) b = i; }); return b; },
    layout() {
      const b = h - barH(), hd = document.querySelector('.head'), hb = hd.offsetTop + hd.offsetHeight + 12, top = small ? innerWidth < 820 ? 160 : hb : Math.max(hb, w > 1250 ? 200 : 180); this.wide = !small && w > 1250; this.one = small;
      if (this.one) { // スマホ：円の横か下、円が大きく取れる方に配置図を置く
        const H = b - top, sh = h < 600 ? 40 : 50, R1 = Math.min((w - 40 - 134) / 2, (H - sh - 34) / 2), ph = 122, R2 = Math.min(w / 2 - 22, (H - ph - 26) / 2);
        if (R2 > R1) { this.Rr = R2; this.C = [[w / 2, top + R2]]; this.plan = [16, b - ph - 6, 150, ph]; this.strip = [180, b - ph + 24, w - 198, ph - 36]; }
        else { this.Rr = R1; this.C = [[18 + R1, top + R1]]; const x = 30 + R1 * 2; this.plan = [x, top + 4, w - x - 14, Math.min(R1 * 2 - 4, 190)]; this.strip = [20, b - sh - 8, w - 40, sh]; } }
      else if (this.wide) { this.Rr = Math.min((w - 470) / 4 - 14, (b - top - 56) / 2); const cy = top + this.Rr; this.C = [[56 + this.Rr, cy], [84 + this.Rr * 3, cy]]; const x = 124 + this.Rr * 4; this.plan = [x, top, w - x - 30, (b - top) * .56]; this.strip = [x, top + (b - top) * .56 + 40, w - x - 30, (b - top) * .44 - 62]; }
      else { this.Rr = Math.min((w - 84) / 4, (b - top - 186) / 2); const cy = top + this.Rr, x = w - this.Rr * 4 - 48; this.C = [[x + this.Rr, cy], [x + 28 + this.Rr * 3, cy]]; const y = top + this.Rr * 2 + 54; this.plan = [28, y, 190, b - y - 8]; this.strip = [240, y + 14, w - 270, b - y - 34];
        // 窓が低いと円が潰れる。見出しの右に円、見出しの下に配置図と余裕を置く方が大きければ、そちらにする
        const say = $('say'), t2 = Math.max(70, say.offsetTop + say.offsetHeight + 14), R2 = Math.min((w - 440 - 24 - 24) / 4, (b - t2 - 44) / 2), y2 = hb;
        if (R2 > this.Rr) { this.Rr = R2; const c2 = t2 + R2, x2 = w - 24 - R2 * 4 - 24; this.C = [[x2 + R2, c2], [x2 + 24 + R2 * 3, c2]]; this.plan = [20, y2, 160, clamp(b - y2 - 8, 60, 300)]; this.strip = [200, y2 + 26, Math.min(230, x2 - 216), clamp(b - y2 - 40, 30, 268)]; } }
      this.g = Math.max(small ? 3 : 3.1, this.Rr / 105);
    },
    // 円の中の点ごとに、空・適合だけ・計画だけ・両方 を決める
    look() {
      const p = this.all[this.pt]; if (!p) return; const n = 1440, a = V.skyAt(this.S, p.g, p.x, p.y, this.r ? this.r.H : [], A.st().fh, n);
      // 文字を入れると操作列の段数が変わることがあるので、書いてから配置を決める
      this.now = {...p, conf: a.conf, plan: a.plan, back: a.back, take: a.take, m: a.conf - a.plan, a0: a.a0, aw: a.aw}; this.say(); this.layout(); const R = this.Rr, g = this.g, o = [], fh = A.st().fh;
      for (let j = -Math.ceil(R / g); j <= R / g; j++) for (let i = -Math.ceil(R / g) - 1; i <= R / g; i++) { const x = (i + (j & 1) * .5) * g, y = j * g, q = Math.hypot(x, y) / R; if (q > 1) continue; const t = Math.sqrt(1 - q * q) / Math.max(q, 1e-3); let az = (Math.atan2(-y, x) - a.a0) % TAU; if (az < 0) az += TAU; let ch = 0, ph = 0, s = 0;
        if (az < a.aw) { const r = Math.min(n - 1, Math.floor(az / a.aw * n)); ch = a.cm[r] > t ? 1 : 0; const l = a.hit[r]; if (l) for (let k = 0; k < l.length; k += 3) if (l[k + 1] > t && l[k + 2] <= t) { const f = t * l[k] / fh; ph = 1; s = (f - Math.floor(f) < .2 ? .5 : 1) * (1 - clamp((l[k] - l[0]) / 26) * .3); break; } }
        o.push([x, y, ch, ph, s]); }
      const old = this.dots; this.old = old && old.length === o.length ? old : null; this.dots = o; this.k = calm.matches || !this.old ? 1 : 0;
    },
    say() {
      const q = this.now, ok = q.m >= 0, st = A.st(), pc = v => (v * 100).toFixed(2);
      head(pc(1 - q.plan), '%', `計画の天空率。適合建築物は ${pc(1 - q.conf)}%<br>${ok ? `<b>${pc(q.m)}ポイントの余裕</b>` : st.mode === 'sky' ? `<b>${pc(-q.m)}ポイント不足</b>` : `<b>${pc(-q.m)}ポイント下回る</b>（斜線制限で建てるなら問題ありません）`}`,
        `${sw('#fff', `返した空 ${pc(q.back)}`)}${sw('#ffd400', `隠した空 ${pc(q.take)}`)}<small>白い面が黄色い面より大きければ、斜線を越えて建てられます</small>`);
      $('eyeO').textContent = `測定点 ${this.pt + 1} / ${this.all.length}　${q.road ? '道路の反対側' : '隣地側'}`;
    },
    sel(i) { i = clamp(i, 0, this.all.length - 1); if (i === this.pt) return; this.pt = i; $('eye').value = i; this.look(); go(); },
    drawDome(cx, cy, side) {
      const g = this.g, k = ease(this.k), m = mouse, col = {bg: '#ffffff', both: '#052a52', take: '#ffd400', back: '#ffffff', conf: '#7fd0ff'}, lay = {};
      // side 0=適合建築物 1=計画。[色, 大きさ]
      const kind = d => { const [, , ch, ph, s] = d; if (side) return ph ? ch ? ['both', .4 + .56 * s] : ['take', .4 + .56 * s] : ch ? ['back', 1] : ['bg', .4]; return ch ? ph ? ['both', .92] : ['conf', .92] : ['bg', .4]; };
      this.dots.forEach((d, i) => { let [n, s] = kind(d); if (k < 1 && this.old) { const [n0, s0] = kind(this.old[i]); const e = clamp(k * 1.6 - rnd(i) * .6); if (n0 !== n) { if (e < .5) { n = n0; s = s0 * (1 - e * 2); } else s *= e * 2 - 1; } else s = mix(s0, s, e); } let x = cx + d[0], y = cy + d[1]; if (m && this.hv && n !== 'bg') { const q = Math.hypot(x - m[0], y - m[1]); if (q < 26) s *= .55 + .45 * q / 26; } if (s > .05) (lay[n] = lay[n] || []).push(x, y, s * g * .94); });
      for (const n in lay) { c.fillStyle = col[n]; const l = lay[n]; for (let i = 0; i < l.length; i += 3) c.fillRect(l[i] - l[i + 2] / 2, l[i + 1] - l[i + 2] / 2, l[i + 2], l[i + 2]); }
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1; for (const e of [0, 30, 60]) { c.beginPath(); c.arc(cx, cy, this.Rr * Math.cos(e * Math.PI / 180) + (e ? 0 : 3), 0, TAU); c.setLineDash(e ? [3, 5] : []); c.stroke(); } c.setLineDash([]);
      const N = this.S.N, R = this.Rr + 3; c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + N[0] * R, cy - N[1] * R, 10, 0, TAU); c.fill(); text('北', cx + N[0] * R, cy - N[1] * R + 4.5, 13, '#0b7fd0', 'center', 900);
      const q = this.now, lab = side ? `計画（${A.st().mode === 'sky' ? '天空率' : '斜線制限'}）　${this.r ? this.r.floors : 0}階` : '適合建築物（斜線いっぱい）'; if (!this.one) { c.font = `700 17px ${FONT}`; const fit = c.measureText(lab).width <= this.Rr * 2 + 20; text(fit ? lab : side ? `計画　${this.r ? this.r.floors : 0}階` : '適合建築物', cx, cy + this.Rr + 30, fit ? 17 : 15, '#fff', 'center'); }
    },
    draw(d) {
      if (!this.all || !this.all.length || !this.now) { head('–', '', '天空率で比べる測定点がありません', ''); return false; }
      if (this.k < 1) this.k = Math.min(1, this.k + d / .7); this.hv = null; const S = this.S, p = this.now;
      this.C.forEach(([x, y], i) => { const m = mouse; if (m) { const q = Math.hypot(m[0] - x, m[1] - y) / this.Rr; if (q < 1) this.hv = {az: Math.atan2(y - m[1], m[0] - x), el: Math.acos(q), side: this.one ? 1 : i}; } });
      this.C.forEach(([x, y], i) => this.drawDome(x, y, this.one ? 1 : i));
      // 触れた向き：仰角、そこに見える階
      if (this.hv) { const v = this.hv, H = this.r ? this.r.H : [], n = 8, a = V.skyAt(S, p.g, p.x, p.y, H, A.st().fh, 1440); let az = (v.az - a.a0) % TAU; if (az < 0) az += TAU; let t = `仰角 ${Math.round(v.el * 180 / Math.PI)}°　空`, dist = 60; if (az < a.aw) { const r = Math.min(1439, Math.floor(az / a.aw * 1440)), tn = Math.tan(v.el), l = a.hit[r] || []; if (v.side) { for (let k = 0; k < l.length; k += 3) if (l[k + 1] > tn && l[k + 2] <= tn) { t = `仰角 ${Math.round(v.el * 180 / Math.PI)}°　${Math.floor(tn * l[k] / A.st().fh) + 1}階　${fmt(l[k], 1)}m先`; dist = l[k]; break; } } else if (a.cm[r] > tn) t = `仰角 ${Math.round(v.el * 180 / Math.PI)}°　斜線の内側`; }
        this.ray = [v.az, dist]; c.font = `700 15px ${FONT}`; const tw = c.measureText(t).width + 20, x = clamp(mouse[0] + 14, 8, w - tw - 8), y = Math.max(40, mouse[1] - 20); c.fillStyle = '#052a52'; c.fillRect(x, y - 21, tw, 30); text(t, x + 10, y, 15); } else this.ray = null;
      if (this.plan) this.f = keyplan(c, this.plan, {bg: '#052a52', cap: '● 見上げる位置', pts: this.all, at: this.pt, fan: p, ray: this.ray && [[p.x, p.y], [p.x + Math.cos(this.ray[0]) * this.ray[1], p.y + Math.sin(this.ray[0]) * this.ray[1]]]}).f;
      const [sx, sy, sw_, sh] = this.strip, n = this.all.length, bw = sw_ / n, mx = Math.max(.002, ...this.all.map(q => Math.abs(q.m))), neg = this.all.some(q => q.m < 0), y1 = sy + (neg ? sh * .55 : sh), sc = (neg ? sh * .5 : sh - 18) / mx; let was = -1;
      this.all.forEach((q, i) => { const x = sx + i * bw + (q.edge !== was && i ? 4 : 0), v = Math.max(3, Math.abs(q.m) * sc); c.fillStyle = i === this.pt ? '#ffd400' : q.m < 0 ? '#ffb3a8' : 'rgba(255,255,255,.88)'; if (q.m >= 0) c.fillRect(x, y1 - v, Math.max(2, bw - 5), v); else c.fillRect(x, y1, Math.max(2, bw - 5), v); was = q.edge; });
      c.fillStyle = '#fff'; c.fillRect(sx, y1, sw_, 1); if (!small) text(sw_ < 350 ? '測定点ごとの余裕' : '測定点ごとの余裕（選ぶと、そこから見上げます）', sx, sy - 10, 14);
      return this.k < 1;
    },
    tap() { const [x, y, W, H] = this.strip; if (mouse[1] > y - 8 && mouse[1] < y + H + 8 && mouse[0] >= x && mouse[0] <= x + W) return this.sel(Math.floor((mouse[0] - x) / W * this.all.length)); if (inBox(mouse, this.plan)) { let b = 40, k = -1; this.all.forEach((q, i) => { const z = this.f([q.x, q.y]), d = Math.hypot(z[0] - mouse[0], z[1] - mouse[1]); if (d < b) { b = d; k = i; } }); if (k >= 0) this.sel(k); } }
  };

  // ---------- 影：冬至の一日 ----------
  const shade = {
    play: false,
    prep() {
      const o = A.out(), st = A.st(), S = this.S = setupNow(), r = this.r = o[st.mode]; if (!r) return; const N = S.N, b = bounds(S.P), size = Math.max(b[2] - b[0], b[3] - b[1]), hh = r.floors * st.fh, bh = barH(); this.M = Math.min((h - bh - 40) / (size * 1.5 + Math.min(110, hh * 2.1)), w / (size + Math.min(160, hh * 3))); const M = this.M;
      this.mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; this.cx = w * (small ? .5 : .54); this.cy = h - bh - size * .75 * M - 16;
      this.f = p => { const x = p[0] - this.mid[0], y = p[1] - this.mid[1]; return [this.cx + (x * N[1] - y * N[0]) * M, this.cy - (x * N[0] + y * N[1]) * M]; };
      this.b = (px, py) => { const u = (px - this.cx) / M, v = (this.cy - py) / M; return [this.mid[0] + u * N[1] + v * N[0], this.mid[1] - u * N[0] + v * N[1]]; };
      const g = this.g = small ? 5 : 5.5, D = this.D = []; for (let j = 0, y = g / 2; y < h; y += g, j++) for (let x = g / 2 + (j & 1) * g / 2; x < w; x += g) { const q = this.b(x, y), i = Math.floor((q[0] - S.ox) / S.u), jj = Math.floor((q[1] - S.oy) / S.u); if (i >= 0 && jj >= 0 && i < S.nx && jj < S.ny) { const k = S.idx[jj * S.nx + i]; if (k >= 0 && r.H[k]) continue; } D.push({x, y, q, n: 0}); }
      this.done = 0; this.top = hh; this.town(); if (!this.seen && !calm.matches) { this.seen = true; this.play = true; } this.btn();
    },
    town() { const st = A.st(), c0 = Math.cos(this.S.th), s0 = Math.sin(this.S.th); this.T = st.geo ? map.buildings(st.geo, st.pts[0][0], st.pts[0][1], 190).map(p => p.map(q => [q[0] * c0 + q[1] * s0, -q[0] * s0 + q[1] * c0])) : []; },
    hit(q, s) { let v = false; if (s.tan <= 0) return false; const st = A.st(), H = this.r.H; V.ray(this.S, q[0], q[1], s.dir, (k, t, e) => { if (v || H[k] * st.fh <= t * s.tan) return; v = !H.gap || V.runs(H, k).some(([b, f]) => f * st.fh > t * s.tan && b * st.fh < e * s.tan); }); return v; },
    btn() { $('sunp').textContent = this.play ? '止める' : '一日を流す'; $('sunp').setAttribute('aria-pressed', this.play); },
    draw(d) {
      const st = A.st(); if (!this.r) return false; if (this.done < 32) for (let k = 0; k < 2; k++) { const s = V.sun(8 + (this.done + .5) / 4, st.lat, this.S.N); for (const q of this.D) if (this.hit(q.q, s)) q.n++; this.done++; }
      if (this.play) { st.hour += d * 1.1; if (st.hour >= 16) { st.hour = 16; this.play = false; this.btn(); } $('hour2').value = $('hour').value = st.hour; }
      c.strokeStyle = 'rgba(20,20,20,.34)'; c.lineWidth = 1; for (const p of this.T) { path(p, this.f); c.stroke(); }
      const g = this.g, s = V.sun(clamp(st.hour, 8.01, 15.99), st.lat, this.S.N), now = []; c.fillStyle = '#cf8f00'; for (const q of this.D) { const n = q.n / 4; if (n) { const z = g * clamp(.26 + n * .2, 0, 1); c.fillRect(q.x - z / 2, q.y - z / 2, z, z); } if (this.hit(q.q, s)) now.push(q); }
      c.fillStyle = '#141414'; const z = g * .8; for (const q of now) c.fillRect(q.x - z / 2, q.y - z / 2, z, z);
      const S = this.S; c.fillStyle = '#fff'; const u = S.u / 2; S.cells.forEach((q, i) => { if (this.r.H[i]) { path([[q.x - u, q.y - u], [q.x + u, q.y - u], [q.x + u, q.y + u], [q.x - u, q.y + u]], this.f); c.fill(); } }); path(S.P, this.f); c.lineWidth = 2; c.strokeStyle = '#141414'; c.stroke();
      const lines = this.r.shade || []; let worst = null; for (const p of lines) { const q = this.f([p.x, p.y]), over = p.hours / p.lim; c.fillStyle = over > .95 ? '#d0001c' : '#141414'; c.beginPath(); c.arc(q[0], q[1], over > .95 ? 4 : 2.2, 0, TAU); c.fill(); if (!worst || over > worst.hours / worst.lim) worst = p; }
      if (worst) { const q = this.f([worst.x, worst.y]); c.font = `700 15px ${FONT}`; const t = `${worst.line ? 10 : 5}mライン 最長${fmt(worst.hours, 1)}時間 / ${worst.lim}時間`, tw = c.measureText(t).width + 20, x = clamp(q[0] + 10, 8, w - tw - 8); c.fillStyle = '#d0001c'; c.fillRect(x, q[1] - 34, tw, 30); text(t, x + 10, q[1] - 13, 15); }
      if (mouse) { const q = this.b(mouse[0], mouse[1]); let n = 0; for (let i = 0; i < 48; i++) if (this.hit(q, V.sun(8 + (i + .5) / 6, st.lat, S.N))) n++; const t = `ここは ${fmt(n / 6, 1)}時間`, tw = 130, x = clamp(mouse[0] + 14, 8, w - tw - 8), y = Math.max(40, mouse[1] - 16); c.fillStyle = '#141414'; c.fillRect(x, y - 21, tw, 30); text(t, x + 10, y, 15); }
      if (small) { const G = c.createLinearGradient(0, 148, 0, 176); G.addColorStop(0, '#ffcc00'); G.addColorStop(1, 'rgba(255,204,0,0)'); c.fillStyle = G; c.fillRect(0, 0, w, 176); }
      const m = Math.floor(st.hour * 60 / 5 + 1e-6) * 5; head(`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, '', `冬至の影（真太陽時、地面の高さ）。上が北<br>${this.r.shade && this.r.shade.length ? '赤い点が、日影規制に最も近い場所' : this.r.noShade ? '日影規制の対象にならない高さです' : '日影規制なし。参考として表示'}`, `${sw('#141414', 'いまの影')}${sw('#cf8f00', '大きい点ほど長く影')}`);
      return this.play || this.done < 32;
    }
  };

  // ---------- 断面：条件の結果を一枚で ----------
  const cutState = {}; let cutPlan = null;
  function section(x, W, H, key, d) {
    const o = A.out(), st = A.st(), S = setupNow(), r = o[st.mode], M0 = S.E[S.main], b = bounds(S.P), y0 = M0.a[1], cs = S.cells; if (!r) return false; const T = (t, a, e, s, col, al) => { x.font = `700 ${s}px ${FONT}`; x.textAlign = al || 'left'; x.fillStyle = col || '#fff'; x.fillText(t, a, e); };
    // t は切断線に沿った向き（奥行き方向なら y、間口方向なら x）、w はそれに直交する向き
    const wide = st.cutDir === 'x', t = wide ? 0 : 1, v0 = 1 - t, ij = wide ? 'j' : 'i', tj = wide ? 'i' : 'j', tp = q => wide ? q.x : q.y, count = wide ? S.ny : S.nx, names = wide ? ['B', 'B′'] : ['A', 'A′'];
    let i = wide ? st.cutY : st.cut; const used = [...new Set(cs.filter((q, k) => r.H[k]).map(q => q[ij]))].sort((a, b) => a - b); if (!used.length) return false; if (i == null || i < 0 || i >= count) i = used[used.length >> 1]; const cx = (wide ? S.oy : S.ox) + (i + .5) * S.u;
    // 切断線が敷地の境界を横切る所。道路に面していれば、その幅も描く
    const hit = []; S.E.forEach(e => { const a = e.a[v0] - cx, z = e.b[v0] - cx; if (a > 0 === z > 0) return; hit.push([e.a[t] + (e.b[t] - e.a[t]) * a / (a - z), e.road ? Math.min(e.w / Math.max(.3, Math.abs(e.out[t])), 40) : 0]); }); hit.sort((a, b) => a[0] - b[0]);
    const h0 = hit[0] || [b[t], 0], h1 = hit[hit.length - 1] || [b[t + 2], 0], org = wide ? h0[0] : y0, road = wide ? h0[1] : M0.w, dep = h1[0] - org, rear = h1[1], top = Math.max(r.floors * st.fh, 12);
    const left = small ? 16 : Math.max(330, W * .26), x1 = W - (small ? 58 : 150), gy = H - (barH() + 44), ty = small ? 166 : 70, k = Math.min((x1 - left - (wide && !0)) / (road + dep + rear + (4)), (gy - ty) / (top * 1.12)), x0 = wide ? left + 16 + Math.max(0, (x1 - left - 16 - (road + dep + rear) * k) / 2) : left, X = v => x0 + (v + road) * k, Y = z => gy - z * k;
    const gap = r.H.gap, col = cs.map((q, n) => [q, r.H[n], n]).filter(q => q[0][ij] === i).sort((a, b) => a[0][tj] - b[0][tj]), ck = key + t, C = cutState[ck] = cutState[ck] || {}; let move = false;
    x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke();
    const g = small ? 4 : 5; x.fillStyle = '#fff'; const u = S.u * k, tops = []; for (const [q, n, id] of col) { const to = n * st.fh, was = C[q[tj]] == null ? 0 : C[q[tj]], v = calm.matches ? to : Math.abs(to - was) < .05 ? to : was + (to - was) * Math.min(1, d * 7); C[q[tj]] = v; if (v !== to) move = true; tops.push([X(tp(q) - S.u / 2 - org), X(tp(q) + S.u / 2 - org), v, id]); }
    const xa = X(0), n1 = Math.ceil(dep * k / g); for (let a = 0; a <= n1; a++) { const px = xa + (a + .5) * g, t = tops.find(q => px >= q[0] && px < q[1]); if (!t) continue; for (let e = 0; (e + .5) * g < t[2] * k; e++) { const z = (e + .5) * g / k / st.fh; if (gap && !V.has(r.H, t[3], Math.min(r.H[t[3]], Math.floor(z) + 1))) continue; const s = z - Math.floor(z) < Math.min(.4, g / k / st.fh) ? g : g * (.38 + .1 * ((a + e) & 1)); x.fillRect(px - s / 2, gy - (e + .5) * g - s / 2, s, s); } }
    x.lineWidth = 2.5; x.beginPath(); let pv = 0; if (gap) tops.forEach((t, n) => { // 抜けた所も輪郭を引く
      const z = Math.min(1, t[2] / Math.max(.1, r.H[t[3]] * st.fh)) * st.fh, near = [tops[n - 1], tops[n + 1]]; for (const [b, f] of V.runs(r.H, t[3])) for (const v of [b, f]) if (v) { x.moveTo(t[0], Y(v * z)); x.lineTo(t[1], Y(v * z)); }
      for (let f = 1; f <= r.H[t[3]]; f++) if (V.has(r.H, t[3], f)) near.forEach((o, e) => { if (!o || Math.abs(e ? o[0] - t[1] : t[0] - o[1]) > 1 || !V.has(r.H, o[3], f)) { x.moveTo(t[e], Y((f - 1) * z)); x.lineTo(t[e], Y(f * z)); } }); }); else tops.forEach((t, n) => { if (!n || Math.abs(t[0] - tops[n - 1][1]) > 1) pv = 0; if (pv === 0 && t[2]) x.moveTo(t[0], gy); if (t[2]) { x.lineTo(t[0], Y(t[2])); x.lineTo(t[1], Y(t[2])); if (!tops[n + 1] || !tops[n + 1][2]) x.lineTo(t[1], gy); } pv = t[2]; }); x.stroke();
    // 規定の線。天空率で外した道路斜線・隣地斜線は破線
    const free = st.mode === 'sky' && r.hold !== 'road', freeS = st.mode === 'sky' && r.hold !== 'side', lab = 16, line = (pts, color, dash) => { x.save(); x.beginPath(); x.rect(0, small ? ty + 14 : 0, W, gy + 1); x.clip(); x.strokeStyle = color; x.lineWidth = 3; x.setLineDash(dash ? [7, 6] : []); x.beginPath(); pts.forEach((p, n) => n ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1]))); x.stroke(); x.restore(); };
    if (!wide) {
    const sb = M0.sb, z = S.z, lim = S.L - road - sb, kk = S.roadH(M0, cx, y0 + 1, true) / (1 + road + sb) || z.k, end = Math.min(lim, dep + 6); line([[-road - sb, 0], [end, (end + road + sb) * kk]], '#ffd400', free); if (lim < dep) line([[lim, S.L * kk], [lim, S.L * kk + 400]], '#ffd400', true);
    const rl = `道路斜線 1:${kk}${free ? '（天空率で外す）' : ''}`; if (small) T(rl, x0, ty + (6), lab, '#ffd400'); else T(rl, X(-road * .3) - 16, Y((road * .7 + sb) * kk), lab, '#ffd400', 'right'); x.fillStyle = '#ffd400'; x.beginPath(); x.arc(X(-road - sb), gy, 7, 0, TAU); x.fill();
    }
    const usedY = [Y(Math.max(...tops.map(q => q[2]))) + 10], curve = (f, color, name, dash) => { const p = []; for (const [q] of col) { const v = f(q); if (v < 1e6) p.push([tp(q) - org, v]); } if (p.length < 2 || Y(Math.min(...p.map(q => q[1]))) < (small ? ty + 14 : 4)) return; // 図の外にある線は、名前も出さない
      line(p, color, dash); const e = p[p.length - 1]; { let ly = clamp(Y(e[1]), small ? ty + 30 : ty, gy - 8); while (usedY.some(v => Math.abs(v - ly) < 22)) ly += small ? -6 : 6; usedY.push(ly); T(name, X(e[0]) + 12, ly, lab, color); } };
    if (wide) curve(q => q.hRoad, '#ffd400', '道路斜線', free);
    curve(q => q.hSide, '#ff9ecb', '隣地斜線', freeS); curve(q => q.hNorth, '#8dffb0', '北側斜線'); curve(q => q.hKodo, '#ffb36b', '高度地区'); if (st.abs > 0) { line([[0, st.abs], [dep, st.abs]], '#ff7a7a'); T(`絶対高さ ${st.abs}m`, X(dep) + 12, Y(st.abs) + 5, lab, '#ff9a9a'); }
    const by = gy + (14), dims = [road && [-road, 0, `道路 ${fmt(road, 1)}`], [0, dep, `敷地 ${fmt(dep, 1)}`], rear && [dep, dep + rear, `道路 ${fmt(rear, 1)}`]].filter(Boolean), fs = lab - (1); let free0 = 4; // 狭い区間の文字は右へずらして重ねない
    for (const [a, e, t] of dims) { x.strokeStyle = '#fff'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(X(a), by); x.lineTo(X(e), by); for (const q of [a, e]) { x.moveTo(X(q) - 3, by + 3); x.lineTo(X(q) + 3, by - 3); } x.stroke(); x.font = `700 ${fs}px ${FONT}`; const tw = x.measureText(t).width, tx = Math.max(free0, (X(a) + X(e) - tw) / 2); T(t, tx, by + (20), fs); free0 = tx + tw + 10; }
    // どこで切ったか。スマホは見出しの右の空き、PCは左の空きに置く
    const kb = small ? [W - 114, 12, 100, 136] : [28, Math.max(236, gy - 330), Math.min(250, left - 60), Math.min(300, gy - 250)]; if (kb[3] > 50) { const z = keyplan(x, kb, {bg: '#0a2590', cap: `${names[0]}–${names[1]} で切断`, cut: cx, dir: st.cutDir, names}); cutPlan = z; }
    { T(names[0], road ? X(-road) + 20 : X(0) - 6, gy - 8, 17, '#ffd400', road ? 'left' : 'right'); T(names[1], X(dep + rear) + 12, gy - 8, 17, '#ffd400'); }
    const hi = Math.max(...tops.map(q => q[2])), hx = Math.max(...tops.filter(q => q[2]).map(q => q[1])); T(`${fmt(hi, 1)}m`, hx + 6, Y(hi) + 14, 22); return move ? 1 : 0;
  }
  const cut = { prep() { const st = A.st(), wide = st.cutDir === 'x', n = wide ? setupNow().ny : setupNow().nx, v = wide ? st.cutY : st.cut; $('cutx').max = n - 1; $('cutx').value = v != null ? v : n >> 1; const r = A.out()[st.mode], S = setupNow(); if (r) head(fmt(r.floors * st.fh, 1), 'm', `${r.floors}階・容積率 ${fmt(r.gfa / S.A * 100)}%<br>${st.mode === 'sky' ? '破線は、天空率で外した斜線' : '線に触れる床は積めません'}`, ''); }, draw(d) { return section(c, w, h, 'big', d); }, tap() { if (!cutPlan || !inBox(mouse, cutPlan.box)) return; const S = setupNow(), st = A.st(); const p = cutPlan.at(...mouse); $('cutx').value = st.cutDir === 'x' ? st.cutY = clamp(Math.floor((p[1] - S.oy) / S.u), 0, S.ny - 1) : st.cut = clamp(Math.floor((p[0] - S.ox) / S.u), 0, S.nx - 1); go(); } };

  // ---------- 立体を網点に ----------
  const off = document.createElement('canvas'), oc = off.getContext('2d', {willReadFrequently: true});
  function halftone(W, H, g, draw) { off.width = Math.ceil(W); off.height = Math.ceil(H); draw(oc); const d = oc.getImageData(0, 0, off.width, off.height).data, o = [], b = off.width; for (let j = 0, y = g / 2; y < H; y += g, j++) for (let x = g / 2 + (j & 1) * g / 2; x < W; x += g) { let l = 0, a = 0, m = 0; for (const [p, q] of [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]]) { const i = (clamp(Math.floor(y + q * g), 0, off.height - 1) * b + clamp(Math.floor(x + p * g), 0, b - 1)) * 4; if (d[i + 3] < 100) continue; a++; m += d[i + 1] > 0 ? 1 : 0; l += Math.max(d[i], d[i + 1]); } if (a > 1) o.push([x, y, l / a / 255, m > a / 2 ? 1 : 0]); } return o; }
  // S の升と高さ H を回して描く。緑の成分＝自分の建物、赤の成分＝周りの建物
  function solid(x, S, H, fh, cx, cy, s, a, mid, k = .5) {
    const ca = Math.cos(a), sa = Math.sin(a), u = S.u, P = (X, Y, z) => { const p = X - mid[0], q = -(Y - mid[1]); return [cx + (p * ca - q * sa) * s, cy + (p * sa + q * ca) * s * k - z * s * .87]; }, at = (i, j) => { const n = i < 0 || j < 0 || i >= S.nx || j >= S.ny ? -1 : S.idx[j * S.nx + i]; return n; };
    const q = []; S.cells.forEach((e, n) => { if (H[n]) q.push([e, H[n], (e.x - mid[0]) * sa - (e.y - mid[1]) * ca, n]); }); q.sort((m, n) => m[2] - n[2]); const face = (p, l) => { x.fillStyle = x.strokeStyle = `rgb(0,${Math.round(clamp(l, .04) * 255)},0)`; x.lineWidth = .7; x.beginPath(); p.forEach((r, i) => i ? x.lineTo(r[0], r[1]) : x.moveTo(r[0], r[1])); x.closePath(); x.fill(); x.stroke(); };
    const v = u / 2, NB = [[1, 0, [v, -v], [v, v]], [-1, 0, [-v, -v], [-v, v]], [0, 1, [-v, v], [v, v]], [0, -1, [-v, -v], [v, -v]]]; for (const [e, z, , id] of q) { for (const [dx, dy, m, n] of NB) { if (dx * sa - dy * ca <= .001) continue; const o = at(e.i + dx, e.j + dy); if (!H.gap && o >= 0 && H[o] >= z) continue; const l = .52 - .4 * (dx * ca + dy * sa), bay = Math.floor(((dx ? e.y : e.x) / 1.5) % 2 + 2) % 2;
        for (let t = H.gap || o < 0 ? 0 : H[o]; t < z; t++) { if (H.gap && (!V.has(H, id, t + 1) || o >= 0 && V.has(H, o, t + 1))) continue; const F = (g, h1) => [P(e.x + m[0], e.y + m[1], (t + g) * fh), P(e.x + n[0], e.y + n[1], (t + g) * fh), P(e.x + n[0], e.y + n[1], (t + h1) * fh), P(e.x + m[0], e.y + m[1], (t + h1) * fh)]; face(F(0, 1), l); if (fh * s > 5 && bay) face(F(.25, .82), l * .3); face(F(0, .16), .05); } }
      for (const [, z] of V.runs(H, id)) face([[-v, -v], [v, -v], [v, v], [-v, v]].map(r => P(e.x + r[0], e.y + r[1], z * fh)), .99); } return P;
  }
  const city = {
    k: 1,
    prep() {
      const o = A.out(), st = A.st(), S = this.S = setupNow(), r = this.r = o[st.mode]; if (!r) return; const b = bounds(S.P), F = Math.max(o.slant ? o.slant.floors : 0, o.sky ? o.sky.floors : 0) * st.fh, sz = Math.max(b[2] - b[0], b[3] - b[1]), bh = barH(); this.s = clamp((h - bh - (small ? 196 : 90)) / (F * .87 + sz * 1.5), 1, 9); this.mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; this.cx = w * (small ? .5 : .6); this.cy = h - bh - sz * this.s * .62 - (small ? 20 : 40); this.g = small ? 3.6 : 4.4;
      const c0 = Math.cos(S.th), s0 = Math.sin(S.th), rot = q => [q[0] * c0 + q[1] * s0, -q[0] * s0 + q[1] * c0], R = Math.min(330, Math.hypot(w, h * 2) / this.s * .62); this.T = st.geo ? map.buildings(st.geo, st.pts[0][0], st.pts[0][1], R).map(p => p.map(rot)).filter(p => { const m = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]); return !V.inside(S.P, m[0], m[1]) && !p.some(q => V.inside(S.P, q[0], q[1])); }) : [];
      const key = o + st.mode, morph = this.vol && this.out === o && this.mode !== st.mode; this.out = o; this.mode = st.mode; this.make(morph);
      head(fmt(r.gfa), '㎡', `${r.floors}階・${fmt(r.floors * st.fh, 1)}m　容積率 ${fmt(r.gfa / S.A * 100)}%<br>${st.geo ? '周りの建物の高さは、すべて仮の値です' : '地図から敷地を選ぶと、ここに周りの街が入ります'}`, '');
    },
    make(morph) {
      const st = A.st(), a = this.a = +$('turn').value * Math.PI / 180, S = this.S, {cx, cy, s, mid} = this, zn = +$('town').value * 3.2, ca = Math.cos(a), sa = Math.sin(a), P = (q, z) => { const p = q[0] - mid[0], v = -(q[1] - mid[1]); return [cx + (p * ca - v * sa) * s, cy + (p * sa + v * ca) * s * .5 - z * s * .87]; }, dep = q => (q[0] - mid[0]) * sa - (q[1] - mid[1]) * ca;
      const poly = (x, p, l) => { x.fillStyle = x.strokeStyle = `rgb(${Math.round(l * 255)},0,0)`; x.lineWidth = .6; x.beginPath(); p.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); x.fill(); x.stroke(); };
      const T = this.T.map(p => ({p, d: p.reduce((v, q) => v + dep(q), 0) / p.length, ccw: V.area(p) > 0})).sort((m, n) => m.d - n.d), town = (x, t) => { const p = t.ccw ? t.p : t.p.slice().reverse(), z = zn * (zn ? .7 + .6 * rnd(Math.round(p[0][0] * 3)) : 0); if (z) for (let i = 0; i < p.length; i++) { const q = p[i], e = p[(i + 1) % p.length], L = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1, nx = (e[1] - q[1]) / L, ny = -(e[0] - q[0]) / L; if (nx * sa - ny * ca <= 0) continue; poly(x, [P(q, 0), P(e, 0), P(e, z), P(q, z)], .72 + .26 * (nx * ca + ny * sa)); } poly(x, p.map(q => P(q, z)), zn ? .2 : .5 + .3 * rnd(Math.round(p[0][0] * 3))); };
      const all = halftone(w, h, this.g, x => { let done = false; const me = () => { if (S.P) { x.fillStyle = 'rgba(0,0,0,0)'; } solid(x, S, this.r.H, st.fh, cx, cy, s, a, mid); done = true; }; for (const t of T) { if (!done && t.d > 0) me(); town(x, t); } if (!done) me(); });
      const ex = small ? w * .75 : w * .5, ey = (h - barH()) * (small ? .42 : .56), my = small ? h * .55 : h * .47; this.town = all.filter(q => !q[3]).map(q => { const e = Math.hypot((q[0] - cx) / ex, (q[1] - my) / ey); let l = q[2] * clamp((1 - e) * 7); if (q[1] > h - barH() - 14) l = 0; if (!small && q[0] < 400 && q[1] < 230) l *= clamp((q[0] - 330) / 70); if (small && q[1] < 180) l *= clamp((q[1] - 154) / 26); return [q[0], q[1], l]; }).filter(q => q[2] > .03);
      const v = all.filter(q => q[3]).sort((m, n) => n[1] - m[1] || rnd(m[0]) - rnd(n[0])); this.was = morph && !calm.matches ? this.vol : null; this.vol = v; this.k = this.was ? 0 : 1; this.line = S.P.map(q => P(q, 0));
    },
    draw(d) {
      if (!this.r) return false; if (this.k < 1) this.k = Math.min(1, this.k + d / 2.2); const g = this.g, m = mouse; c.fillStyle = '#2a0a02'; for (const [x, y, l] of this.town) { const s = g * 1.02 * Math.sqrt(l); c.fillRect(x - s / 2, y - s / 2, s, s); }
      c.strokeStyle = '#fff3e2'; c.lineWidth = 2; c.beginPath(); this.line.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.stroke(); const B = this.vol, O = this.was || B, n = Math.max(B.length, O.length), k = this.k;
      if (k >= 1) { c.fillStyle = '#2a0a02'; for (const [x, y] of B) c.fillRect(x - g * .55, y - g * .55, g * 1.1, g * 1.1); c.fillStyle = '#fff3e2'; for (const [x, y, l] of B) { const s = g * 1.03 * Math.sqrt(Math.max(.07, l)); c.fillRect(x - s / 2, y - s / 2, s, s); } return false; }
      c.fillStyle = '#fff3e2'; const hum = Math.sin(Math.PI * k); for (let i = 0; i < n; i++) { const p = O[i % O.length], q = B[i % B.length], r1 = rnd(i), e = ease(clamp(k * 1.5 - r1 * .5)); const x = mix(p[0], q[0], e) + (rnd(i + 99) - .5) * 190 * hum, y = mix(p[1], q[1], e) + 120 * r1 * hum, s = g * Math.sqrt(Math.max(.25 * hum, mix(i < O.length ? p[2] : 0, i < B.length ? q[2] : 0, e))); if (s > .4) c.fillRect(x - s / 2, y - s / 2, s, s); } return true;
    }
  };

  // ---------- くらべる：候補を裏で計算して並べる ----------
  // 上限まであと何㎡か。上限の99%以上なら使い切りとみなす（箱と階の単位でしか積めないため）
  function use(o, m) { const max = o.S.A * o.S.far / 100, rest = r => Math.max(0, max - r.gfa), full = r => !!r && r.gfa >= max * .99, ok = k => !(o.check && o.check[k] || []).some(q => !q.ok); return {max, rest: rest(o[m]), full: full(o[m]) && ok(m), bad: !ok(m), slant: m === 'sky' && full(o.slant) && ok('slant')}; }
  const KEYS = ['pts', 'edges', 'north', 'zone', 'far', 'bcr', 'abs', 'kodo', 'shade', 'plane', 'lat', 'fh', 'plate'];
  const cards = {
    list: [], ops: [], grid: {turn: 0, jobs: []}, form: {turn: 0, jobs: []}, left: 0,
    prep() {
      const st = A.st(), {sbRoad, sbSide, shape, mode, ...rest} = A.input(), key = JSON.stringify(KEYS.map(k => rest[k])); this.forms(); this.mark(); if (key === this.key) return; this.key = key; this.list = []; $('grid').textContent = '';
      const R = [...new Set([0, 1, 2, 3, 4, sbRoad])], D = [...new Set([sbSide, .5, 1])], q = []; for (const a of R) for (const b of D) for (const s of ['low', 'tall']) if (s === 'low' || b === sbSide) q.push({sbRoad: a, sbSide: b, shape: s}); const total = q.length;
      this.halt(this.grid); $('cardsO').textContent = '計算しています'; this.after = () => this.pool(this.grid, q, 2, (j, o, left) => { this.take(j, o, st); $('cardsO').textContent = left ? `${total - left} / ${total} 通りを計算` : `${total}通りを計算し、違う形 ${this.list.length}案`; }, () => { $('cardsO').textContent = 'この環境では候補を裏で計算できません'; }); if (this.left <= 0) this.go();
    },
    go() { const f = this.after; this.after = null; if (f) f(); }, // 後退を変えた案は、形の操作が終わってから
    // 形の操作の7案。箱の画面にいる間も裏で計算し、容積率を使い切る案を知らせる
    formsKey: inp => JSON.stringify([...KEYS, 'opP', 'opJ', 'opL', 'sbRoad', 'sbSide', 'shape'].map(k => inp[k])),
    forms() {
      const inp = A.input(), key = this.formsKey(inp); if (key === this.formKey) return; this.formKey = key; this.ops = []; $('ops').textContent = ''; const K = Object.keys(A.OPS); this.left = K.length; A.full(this);
      const {sbRoad, sbSide, shape} = inp; this.pool(this.form, K.map(op => ({sbRoad, sbSide, shape, op})), 2, (j, o, left) => { this.left = left; if (!o.error) this.addOp(j, o); $('opsO').textContent = left ? `${K.length - left} / ${K.length} 案` : '押すと、その形が箱・空・影・断面に入ります。低層の階数や出入りの限度は「建て方」で変えられます。'; A.full(this); if (!left) this.go(); }, () => { this.left = -1; A.full(this); this.go(); });
    },
    pool(p, q, max, got, fail) {
      this.halt(p); const turn = p.turn; let left = q.length; const inp = A.input();
      const next = W => { if (turn !== p.turn) return W.terminate(); const j = q.shift(); if (!j) return W.terminate(); W.onmessage = e => { if (turn !== p.turn) return; left--; for (const m of ['slant', 'sky']) { const r = e.data[m]; if (r && r.gap) r.H.gap = r.gap; } got(j, e.data, left); next(W); }; W.postMessage({...inp, op: '', ...j}); };
      try { for (let i = 0; i < Math.min(max, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)); i++) { const W = A.worker(); p.jobs.push(W); next(W); } } catch (e) { fail(); }
    },
    halt(p) { p.turn++; p.jobs.forEach(j => j.terminate()); p.jobs = []; },
    // 条件が変わったら、古い条件の計算を止めて、古い案を消す
    stale() { if (!this.formKey || this.formsKey(A.input()) === this.formKey) return; this.halt(this.form); this.formKey = null; this.ops = []; $('ops').textContent = ''; $('fullL').textContent = ''; $('fullO').textContent = '条件が変わったので、調べ直します。'; },
    take(j, o, st) { if (o.error) return; for (const m of ['slant', 'sky']) { const r = o[m]; if (!r) continue; const id = r.gfa + ':' + r.floors + ':' + r.foot; if (this.list.some(q => q.id === id)) continue; const it = {id, j: {...j, mode: m}, r, S: o.S, far: r.gfa / o.S.A * 100, bad: (o.check && o.check[m] || []).some(q => !q.ok)}; it.el = this.card(it); this.list.push(it); } this.sort(); },
    // 形の操作は、天空率と斜線制限のうち広く建つ方を並べる。高く伸ばす案だけは階数で選ぶ
    addOp(j, o) {
      const by = j.op === 'high' ? 'floors' : 'gfa', m = o.sky && (!o.slant || o.sky[by] >= o.slant[by]) ? 'sky' : 'slant', r = o[m]; if (!r) return; const A0 = o.S.A, it = {j: {...j, mode: m}, r, S: o.S, far: r.gfa / A0 * 100, ...use(o, m)}; it.el = this.card(it);
      const top = r.H.reduce((n, v, k) => n + (V.has(r.H, k, Math.ceil(r.floors * .7)) ? 1 : 0), 0) * o.S.u * o.S.u; it.el.querySelector('b').textContent = A.OPS[j.op][0]; it.el.querySelector('span').innerHTML = `${r.floors}階　${fmt(r.gfa)}㎡　${fmt(it.far)}%<br>${j.op ? `基準階 ${fmt(r.std)}㎡` : `上の階 ${fmt(top)}㎡`}${j.op === 'twin' ? '×2' : ''}　${m === 'sky' ? '天空率' : '斜線制限'}<br>${it.bad ? '検算 要確認' : it.full ? '<em>容積率を使い切る</em>' : `容積率 あと${fmt(it.rest)}㎡`}`; this.ops.push(it);
      const K = Object.keys(A.OPS); this.ops.sort((a, b) => K.indexOf(a.j.op) - K.indexOf(b.j.op)).forEach(q => $('ops').append(q.el)); this.mark();
    },
    card(it) {
      const b = document.createElement('button'), k = document.createElement('canvas'), W = 170, H = 190; k.width = W * 2; k.height = H * 2; b.append(k); b.insertAdjacentHTML('beforeend', `<b>${it.r.floors}階　${fmt(it.r.gfa)}㎡</b><span>${it.j.mode === 'sky' ? '天空率' : '斜線制限'}　${fmt(it.far)}%<br>後退 道路${it.j.sbRoad}m 隣地${it.j.sbSide}m</span>`);
      dots(k, it.S, it.r.H, A.st().fh, W, H, 2.6, '#1c1038', Math.max(it.r.floors, 12)); b.onclick = () => A.apply({op: '', ...it.j}); return b;
    },
    sort() { const by = $('order').value, f = {far: (a, b) => b.far - a.far || a.r.floors - b.r.floors, low: (a, b) => a.r.floors - b.r.floors || b.far - a.far, open: (a, b) => a.r.foot - b.r.foot || b.far - a.far}[by]; this.list.sort(f).forEach(q => $('grid').append(q.el)); this.mark(); },
    mark() { const st = A.st(); this.ops.forEach(q => q.el.setAttribute('aria-pressed', q.j.op === (st.op || '') && q.j.mode === st.mode)); this.list.forEach(q => q.el.setAttribute('aria-pressed', !st.op && q.j.mode === st.mode && q.j.shape === st.shape && q.j.sbRoad === st.sbRoad && q.j.sbSide === st.sbSide)); const o = A.out(), r = o && o[st.mode]; if (r && cur === 'cards') { $('say').textContent = ''; } },
    draw() {}
  };
  // 小さな網点の立体（候補・控え・レシート用）
  function dots(k, S, H, fh, W, Hh, g, col, F, light) { const x = k.getContext('2d'), b = bounds(S.P), sz = Math.hypot(b[2] - b[0], b[3] - b[1]), s = Math.min(Hh * .94 / (F * fh * .87 + sz * .5), W * .9 / sz), r = k.width / W, D = halftone(W, Hh, g, q => solid(q, S, H, fh, W / 2, Hh * .97 - sz * .25 * s, s, -.62, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])); x.setTransform(r, 0, 0, r, 0, 0); x.fillStyle = col; for (const [a, e, l] of D) { const z = g * 1.04 * Math.sqrt(clamp(1.04 - l)); x.fillRect(a - z / 2, e - z / 2, z, z); } }

  // ---------- 保存：データを残す。レシートの印字はその演出 ----------
  const receipt = {
    // 紙に描く。1回目は長さを測るため、2回目が本番
    print(k, W, H, d) {
      const x = k.getContext('2d'), col = '#141414', {o, L, st} = d, S = o.S, r = o[st.mode], ca = S.u * S.u, p2 = n => String(n).padStart(2, '0'), t = d.at; let y = 40;
      k.width = W * 2; k.height = H * 2; k.style.aspectRatio = `${W}/${H}`; x.setTransform(2, 0, 0, 2, 0, 0); x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0); for (let i = 24; i >= 0; i--) x.lineTo(W / 24 * i, H - (i & 1 ? 0 : 8)); x.closePath(); x.fillStyle = '#fff'; x.fill();
      const F = s => { x.font = `${s}px DotGothic16,${FONT}`; x.fillStyle = col; }, row = (p, q, s = 16) => { F(s); x.textAlign = 'left'; x.fillText(p, 24, y); x.textAlign = 'right'; x.fillText(q, W - 24, y); y += s * 1.6; }, mid = (p, s, n) => { F(s); x.textAlign = 'center'; x.fillText(p, W / 2, y); y += n; }, rule = () => { x.strokeStyle = col; x.lineWidth = 2; x.setLineDash([6, 5]); x.beginPath(); x.moveTo(24, y - 8); x.lineTo(W - 24, y - 8); x.stroke(); x.setLineDash([]); y += 16; };
      mid('ぽろぽろボリューム', 20, 24); mid(`${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())} ${p2(t.getHours())}:${p2(t.getMinutes())}`, 14, 24); rule(); x.drawImage(d.pic, 0, y - 16, W, 250); y += 250; rule();
      row(V.ZONES[st.zone].name, `${st.far}%/${st.bcr}%`); row('敷地', `${fmt(S.A, 1)}㎡`); row('前面道路', `${fmt(S.W, 1)}m`); row('後退 道路/隣地', `${st.sbRoad}m/${st.sbSide}m`); row('階高', `${st.fh}m`); if (st.abs) row('絶対高さ', `${st.abs}m`); if (st.kodo) row('高度地区', `第${st.kodo}種`); if (st.shade) row('日影規制', st.shade.replace('-', '時間/') + '時間'); rule();
      row(`敷地いっぱい ${L.N}階`, fmt(S.cells.length * L.N * ca)); L.phases.forEach(q => row(RULE[q][0], '-' + fmt(L.cnt[q] * ca))); rule(); y += 10; row('建つ床', fmt(r.gfa) + '㎡', 27); row('容積率', fmt(r.gfa / S.A * 100, 1) + '%'); row('階数/高さ', `${r.floors}階/${fmt(r.floors * st.fh, 1)}m`); row('高さ制限', st.mode === 'sky' ? '天空率' : '斜線制限'); row('検算', d.ok.length ? d.ok.every(q => q.ok) ? `${d.ok.length}項目 通過` : '要確認' : 'なし'); rule(); y += 4; mid('初期検討の試算。申請には使えません', 13, 34); return y;
    },
    icon(o, st) { const k = document.createElement('canvas'), r = o[st.mode]; k.width = 200; k.height = 220; dots(k, o.S, r.H, st.fh, 100, 110, 2.2, '#1c1038', Math.max(12, r.floors)); return k.toDataURL(); },
    make() { const o = A.out(), st = JSON.parse(JSON.stringify(A.st())), r = o[st.mode], t = Date.now(); return {st, img: this.icon(o, st), t: `${r.floors}階　${fmt(r.gfa)}㎡`, at: t, used: t, r: {延床: r.gfa, 階: r.floors, 高さ: +(r.floors * st.fh).toFixed(2), 容積率: +(r.gfa / o.S.A * 100).toFixed(1)}}; },
    keep(way, q) { const got = A.keep(way, q); if (got) { this.item = got.item; $('slipAsk').hidden = true; $('slipName').value = got.item.name || ''; } else if (way === 'new' && !A.opened()) $('slipName').disabled = true; $('slipO').textContent = !got ? 'このブラウザには保存できません。データをファイルに書き出してください' : way === 'over' ? '上書きしました' : got.again ? '同じ条件のデータがあったので、それを使います' : 'データを保存しました。このブラウザに残ります'; },
    choose(way) { const now = A.opened(), n = $('slipName').value.trim(); this.keep(way, {...this.item, name: way === 'new' && now && n && n === now.item.name ? n + ' 別案' : n}); },
    async open() {
      const o = A.out(), L = A.last(), st = JSON.parse(JSON.stringify(A.st())); if (!o || !L || !o[st.mode]) return; const r = o[st.mode], at = new Date();
      // 先にデータを残し、それから印字する。開いたデータを変えたときは、上書きか別かを選ぶまで残さない
      const q = this.make(), now = A.opened(), ask = now && now.dirty; this.item = {...q, id: ''}; $('slip').hidden = false; $('paperbox').style.visibility = 'hidden'; $('slipAsk').hidden = !ask; $('slipName').disabled = false;
      if (ask) { $('slipO').textContent = `「${now.name}」を開いて変更しています。まだ保存していません`; $('slipName').value = now.item.name || ''; A.shelf(now.id); } else this.keep('new', q);
      const item = this.item;
      try { await Promise.race([document.fonts.load('16px DotGothic16', '敷地0'), new Promise(q => setTimeout(q, 1500))]); } catch (e) {}
      const pic = document.createElement('canvas'), W = 360; pic.width = W * 2; pic.height = 500; dots(pic, o.S, r.H, st.fh, W, 250, 3.1, '#141414', r.floors); const d = {o, L, st, pic, ok: A.check(), at}; this.print($('paper'), W, this.print($('paper'), W, 900, d), d); this.name = `ボリューム_${Math.round(r.gfa)}㎡_${at.getMonth() + 1}${String(at.getDate()).padStart(2, '0')}`;
      const el = $('paperbox'), P = $('paper'); el.classList.remove('big'); el.onclick = () => el.classList.toggle('big'); el.style.setProperty('--fit', Math.max(120, ($('slip').clientHeight - document.querySelector('.sbar').offsetHeight - 58) * P.width / P.height) + 'px'); el.style.visibility = ''; el.getAnimations().forEach(q => q.cancel()); $('slip').scrollTop = 0; const to = item.id && document.querySelector('#recent1 .new'); if (calm.matches) return; if (to) to.style.visibility = 'hidden';
      // 印字 → 紙が棚まで落ちて、アイコンになる
      el.animate([{transform: 'translateY(-100%)'}, {transform: 'none'}], {duration: 1500, easing: 'steps(26)'}).onfinish = () => { if ($('slip').hidden) return; const n = to && to.isConnected ? to : null; if (!n) return; const a = P.getBoundingClientRect(), b = n.getBoundingClientRect(), k = P.cloneNode(); k.removeAttribute('id'); k.removeAttribute('aria-label'); k.getContext('2d').drawImage(P, 0, 0); k.className = 'fly'; k.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`; document.body.append(k);
        k.animate([{transform: 'none'}, {transform: 'translateY(-14px) rotate(-2deg)', offset: .25, easing: 'cubic-bezier(.5,0,.9,.6)'}, {transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${b.width / a.width},${b.height / a.height})`, opacity: .9}], {duration: 650, easing: 'ease-out'}).onfinish = () => { k.remove(); n.style.visibility = ''; n.animate([{transform: 'scale(1.18,.8)'}, {transform: 'scale(.94,1.08)'}, {transform: 'none'}], {duration: 320}); }; };
    },
    async give(name, data) {
      const D = window.claude && window.claude.use ? await Promise.race([window.claude.use('downloads'), new Promise(q => setTimeout(q, 3000))]) : null;
      if (D) await D.save({filename: name, data}); else { const u = URL.createObjectURL(data), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4e3); }
    },
    async file() { const q = {...this.item, name: $('slipName').value.trim()}; try { await this.give((q.name.replace(/[\\/:*?"<>|]/g, '_') || this.name) + '.json', new Blob([A.store.file(q)], {type: 'application/json'})); $('slipO').textContent = 'データをファイルに書き出しました。「ファイルを読み込む」で戻せます'; } catch (e) { $('slipO').textContent = 'ファイルは書き出していません。もう一度押すと書き出せます'; } },
    async image() { try { await this.give(this.name + '.png', await new Promise(q => $('paper').toBlob(q, 'image/png'))); $('slipO').textContent = 'レシートの画像を書き出しました'; } catch (e) { $('slipO').textContent = '画像は書き出していません。もう一度押すと書き出せます'; } }
  };
  const VIEW = {sky, shade, cut, city, cards};
  return {NAMES, VIEW, section, dots, solid, halftone, receipt, get cur() { return cur; }, fit, go, setCur(v) { cur = v; mouse = null; }, setMouse(m) { mouse = m; if (cur !== 'box' && cur !== 'cards') go(); }, get mouse() { return mouse; }};
}
