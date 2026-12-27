/* ベクトルタイル(MVT)から線だけを取り出す小さな読み取り器。国土地理院のベクトルタイル提供実験で使う */
const MVT = (() => {
  function reader(b) {
    let p = 0; const T = new TextDecoder();
    const u = () => { let r = 0, s = 1, c; do { c = b[p++]; r += (c & 127) * s; s *= 128; } while (c & 128); return r; };
    return {u, get p() { return p; }, set p(v) { p = v; }, get end() { return p >= b.length; }, bytes() { const n = u(), s = b.subarray(p, p + n); p += n; return s; }, str() { return T.decode(this.bytes()); }, skip(t) { if (t === 0) u(); else if (t === 1) p += 8; else if (t === 2) p += u(); else if (t === 5) p += 4; else throw Error("mvt"); }};
  }
  const fields = (b, f) => { const r = reader(b); while (!r.end) { const k = r.u(), n = Math.floor(k / 8), t = k & 7; if (!f(n, r, t)) r.skip(t); } };
  /** name の層の線を [{line: [[x, y], ...] (タイル内 0〜1), code}] で返す */
  function lines(buf, name, want = 2) {   // want: 2 線、3 面(輪の列)
    const out = [];
    fields(new Uint8Array(buf), (n, r) => { if (n !== 3) return false; const L = r.bytes(); let nm = "", ext = 4096; const fs = [], keys = [], vals = [];
      fields(L, (n, r) => { if (n === 1) nm = r.str(); else if (n === 5) ext = r.u(); else if (n === 2) fs.push(r.bytes()); else if (n === 3) keys.push(r.str()); else if (n === 4) { let v = null; fields(r.bytes(), (n, r, t) => { if (t === 0) { v = r.u(); return true; } if (n === 1) { v = r.str(); return true; } return false; }); vals.push(v); } else return false; return true; });
      if (nm !== name) return true;
      for (const f of fs) { let type = 0, g = null, tg = null; fields(f, (n, r) => { if (n === 3) type = r.u(); else if (n === 4) g = r.bytes(); else if (n === 2) tg = r.bytes(); else return false; return true; }); if (type !== want || !g) continue;
        const at = {}; if (tg) { const r = reader(tg); while (!r.end) { const k = keys[r.u()]; at[k] = vals[r.u()]; } }
        const r = reader(g); let x = 0, y = 0, line = null; const z = v => v % 2 ? -(v + 1) / 2 : v / 2;
        while (!r.end) { const c = r.u(), id = c & 7, m = c >> 3; for (let i = 0; i < m && id !== 7; i++) { x += z(r.u()); y += z(r.u()); if (id === 1) { line = []; out.push({line, at}); } line.push([x / ext, y / ext]); } } }
      return true; });
    return out;
  }
  return {lines};
})();
if (typeof module !== "undefined") module.exports = MVT;
