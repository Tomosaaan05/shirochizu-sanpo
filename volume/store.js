// 保存データ。敷地と条件をまるごと残し、読み込むと同じ状態から続けられる。絵はデータを見分けるアイコン
const STORE_KEY = 'volume-kept', FILE_APP = 'poroporo-volume';
function createStore(V, storage) {
  const read = () => { try { const a = JSON.parse(storage().getItem(STORE_KEY)); return Array.isArray(a) ? a.filter(q => q && valid(q.st)) : []; } catch (e) { return []; } };
  const write = a => { try { storage().setItem(STORE_KEY, JSON.stringify(a)); return true; } catch (e) { return false; } };
  const num = v => typeof v === 'number' && isFinite(v), when = q => q.used || q.at || 0;
  // 読み込んでよい形か。壊れたファイルや別のファイルはここで断る
  function valid(s) { return !!s && Array.isArray(s.pts) && s.pts.length >= 3 && s.pts.length <= 200 && s.pts.every(p => Array.isArray(p) && num(p[0]) && num(p[1])) && Array.isArray(s.edges) && s.edges.length === s.pts.length && s.edges.every(e => e && num(+e.w)) && Object.keys(V.ZONES).includes(s.zone) && ['far', 'bcr', 'fh'].every(k => num(s[k]) && s[k] > 0) && ['slant', 'sky'].includes(s.mode); }
  // リンクやファイルは他の人からも届く。知っている項目だけを、決まった型で受け取る
  const NUMS = ['north', 'far', 'bcr', 'abs', 'plane', 'lat', 'fh', 'sbRoad', 'sbSide', 'plate', 'hour', 'cut', 'cutY', 'zoneAuto', 'opP', 'opJ', 'opL'], PICK = {op: /^[a-z]{0,8}$/, zone: /^[a-z]{1,12}$/, kodo: /^[123]?$/, shade: /^(\d(\.5)?-\d(\.5)?)?$/, px: /^(auto|[\d.]{1,5})$/, shape: /^(low|tall)$/, mode: /^(slant|sky)$/, anim: /^(cut|pile)$/, view: /^[a-z]{1,8}$/, cutDir: /^[xy]$/, quest: /^[a-z]{0,12}$/};
  function clean(s) { const o = {pts: s.pts.map(p => [p[0], p[1]]), edges: s.edges.map(e => ({...(e.road === undefined ? {} : {road: e.road ? 1 : 0}), w: +e.w, ...(e.est ? {est: 1} : {})}))}; for (const k of NUMS) if (num(s[k])) o[k] = s[k]; for (const k in PICK) if (PICK[k].test(String(s[k] === undefined ? '#' : s[k]))) o[k] = String(s[k]); o.geo = s.geo && num(s.geo.lat) && num(s.geo.lon) && Math.abs(s.geo.lat) < 80 && Math.abs(s.geo.lon) <= 180 ? {lat: s.geo.lat, lon: s.geo.lon} : null; return o; }
  // 見方や時刻は中身ではないので、同じデータかどうかの比較から外す
  const same = s => { const {view, hour, cut, anim, quest, px, cutY, cutDir, zoneAuto, op, opP, opJ, opL, ...r} = s; if (op) Object.assign(r, {op}, op === 'podium' || op === 'lift' ? {opP} : op === 'jog' ? {opJ} : op === 'shift' ? {opJ, opL} : {}); return JSON.stringify(Object.keys(r).sort().map(k => [k, r[k]])); };
  const id = q => q.id || String(q.at);
  return {
    valid, id, same, get: k => read().find(z => id(z) === k) || null, list: () => read().sort((a, b) => when(b) - when(a)),
    // 同じ条件なら上書き、違えば追加。古いデータを黙って消さない
    put(q) { const a = read(), k = same(q.st), i = a.findIndex(z => same(z.st) === k), n = {...(i >= 0 ? a[i] : {}), ...q}; n.id = i >= 0 ? id(a[i]) : `${q.at}-${a.length}`; if (i >= 0 && a[i].name && !q.name) n.name = a[i].name; if (i >= 0) a[i] = n; else a.push(n); return write(a) ? {item: n, again: i >= 0} : null; },
    touch(k) { const a = read(), q = a.find(z => id(z) === k); if (q) { q.used = Date.now(); write(a); } },
    rename(k, name) { const a = read(), q = a.find(z => id(z) === k); if (q) { q.name = name.slice(0, 40); return write(a); } return false; },
    remove(k) { const a = read(), q = a.find(z => id(z) === k); if (!q) return null; return write(a.filter(z => z !== q)) ? q : null; },
    // 開いているデータを入れ替える。前の中身を返すので、取り消せる。番号と名前は引き継ぐ
    over(k, q) { const a = read(), i = a.findIndex(z => id(z) === k); if (i < 0) return null; const old = a[i]; a[i] = {...q, id: k, name: q.name || old.name}; return write(a) ? {item: a[i], old} : null; },
    restore(q) { const a = read(), i = a.findIndex(z => id(z) === id(q)); if (i >= 0) a[i] = q; else a.push(q); return write(a); },
    file: q => JSON.stringify({app: FILE_APP, v: 1, name: q.name || '', at: q.at, st: q.st, 結果: q.r || null}, null, 1),
    parse(t) { let d; try { d = JSON.parse(t); } catch (e) { throw new Error('データの形ではありません'); } if (!d || d.app !== FILE_APP) throw new Error('このツールのデータではありません'); if (d.v > 1) throw new Error('新しい版のデータなので読めません'); if (!valid(d.st)) throw new Error('敷地か条件が欠けています'); return {name: String(d.name || '').slice(0, 40), at: num(d.at) ? d.at : Date.now(), st: clean(d.st)}; }
  };
}
if (typeof module !== 'undefined') module.exports = createStore;
