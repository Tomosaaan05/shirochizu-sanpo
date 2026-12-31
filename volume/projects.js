// お題：高さ制限が主役の架空プロジェクト。敷地も施主も実在しない。start が出題時の条件、goals が達成条件、answer は test-play.js が解けることを確かめる一例
const PROJECTS = (() => {
  const r = w => ({road: 1, w}), n = () => ({road: 0, w: 6}), box = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]], kanda = {lat: 35.692995, lon: 139.768066};
  const far = v => ({t: `容積率 ${v}% 以上`, f: x => x.far >= v, left: x => x.far < v ? `あと ${Math.ceil(v - x.far)}%` : ''}), high = v => ({t: `高さ ${v}m 以下`, f: x => x.h <= v + 1e-6, left: x => x.h > v ? `${(x.h - v).toFixed(1)}m 超過` : ''}), floor = v => ({t: `階高 ${v}m 以上`, f: x => x.st.fh >= v - 1e-6}), slant = {t: '斜線制限のまま建てる', f: x => x.st.mode === 'slant'};
  return [
    {id: 'sky', name: '使い切れない容積', rule: '道路斜線 → 天空率', brief: '商業地の小さな事務所ビル。容積率は660%まで使えるのに、道路斜線で上の階が削られ、582%で止まっています。', see: 'sky', hint: '高さ制限の扱いを「天空率」に変え、「空」の画面で、隠した空と返した空の釣り合いを見てください。道路側へ少し下がると、もう一段返せます。',
      start: {pts: [[15.155, 62.868], [1.883, 58.413], [6.338, 45.141], [19.61, 49.596]], geo: kanda, edges: [r(11), n(), n(), n()], zone: 'shogyo', far: 700, bcr: 80, mode: 'slant'}, goals: [far(630), floor(3.5), {t: '隣地から 0.5m 以上', f: x => x.st.sbSide >= .5}], answer: {mode: 'sky', sbRoad: 1}},
    {id: 'back', name: '下がると、伸びる', rule: '道路斜線の後退緩和', brief: '近隣商業地の店舗ビル。施主は天空率の審査を避けて、斜線制限だけで確認を出したい。いまは446%です。', see: 'cut', hint: '「道路側の後退」を0.5mずつ増やし、「断面」で黄色い線の起点が道路の向こうへ動くのを見てください。',
      start: {pts: [[6.389, .419], [.177, 19.43], [-11.23, 15.703], [-5.018, -3.308]], geo: kanda, edges: [r(8), n(), n(), n()], zone: 'kinsho', far: 600, bcr: 80, mode: 'slant'}, goals: [slant, far(470)], answer: {sbRoad: 1}},
    {id: 'north', name: '北の家の日ざし', rule: '北側斜線・高度地区', brief: '低層住宅地の小さな集合住宅。北隣への斜線で3階が消え、2階建て120%になっています。3階建てで成り立たせたい。', see: 'cut', hint: '断面の右側から下りてくる線が北側の制限です。階高を下げると、線の下にもう一層入ります。',
      start: {pts: box(12, 9), edges: [r(6), n(), n(), n()], zone: 'teiso', far: 200, bcr: 60, abs: 10, kodo: '1', fh: 3.3, plate: 30, north: 0, mode: 'slant'}, goals: [{t: '3階建て', f: x => x.r.floors === 3}, far(135), floor(2.8)], answer: {fh: 2.8}},
    {id: 'shade', name: '影は3時間まで', rule: '日影規制・高度地区', brief: '中高層住居地の賃貸マンション。北へ落ちる影と第2種高度地区に挟まれて、容積率300%のうち255%しか使えていません。', see: 'shade', hint: '「影」で時刻を動かすと、長く影になる場所が分かります。階高、道路側の後退、天空率の組み合わせが効きます。',
      start: {pts: box(24, 30), edges: [r(8), n(), n(), n()], zone: 'chuko', far: 300, bcr: 60, kodo: '2', shade: '3-2', plane: 4, fh: 3.2, north: 0, mode: 'slant'}, goals: [far(285), floor(2.9)], answer: {fh: 3, mode: 'sky'}},
    {id: 'corner', name: '角地の31m', rule: '二つの道路斜線と高さ', brief: '二方向道路の角地。天空率なら容積を使い切れますが、56mの塔になります。街並みの協議で、高さは31mまでと言われました。', see: 'cards', hint: '「くらべる」で、道路側の後退を変えた候補を並べてみてください。高い塔でなくても容積を使い切る形があります。',
      start: {pts: box(18, 20), edges: [r(8), r(6), n(), n()], zone: 'shogyo', far: 600, bcr: 80, mode: 'sky'}, goals: [far(475), high(31)], answer: {mode: 'slant', sbRoad: 1}},
    {id: 'cap', name: '一階ぶんの30cm', rule: '絶対高さ 31m', brief: '景観の取り決めで高さ31mが上限の事務所ビル。階高3.5mでは8階で28m、9階目は50cmはみ出してが消えます。貸室のために階高3.3mは守りたい。', see: 'city', hint: '31mを9で割ってみてください。隣地側の後退や天空率も、床を少し足してくれます。',
      start: {pts: box(20, 24), edges: [r(12), n(), n(), n()], zone: 'shogyo', far: 700, bcr: 80, abs: 31, mode: 'slant'}, goals: [far(670), {t: '9階建て', f: x => x.r.floors === 9}, floor(3.3)], answer: {fh: 3.4}}
  ];
})();
// 出題時の条件と、敷地・法規を変えていないか
const projectState = (p, def) => ({...JSON.parse(JSON.stringify(def)), geo: null, north: 15, abs: 0, kodo: '', shade: '', ...JSON.parse(JSON.stringify(p.start))});
function projectScore(p, st, out, V) {
  const r = out[st.mode], a = V.area(p.start.pts), same = Math.abs(Math.abs(V.area(st.pts)) - Math.abs(a)) < .5 && ['zone', 'far', 'bcr', 'abs', 'kodo', 'shade'].every(k => st[k] === (k in p.start ? p.start[k] : {abs: 0, kodo: '', shade: ''}[k])) && p.start.edges.every((e, i) => st.edges[i] && st.edges[i].road === e.road && (!e.road || st.edges[i].w === e.w));
  const x = r && {st, r, far: r.gfa / out.S.A * 100, h: r.floors * st.fh}, g = p.goals.map(q => ({t: q.t, ok: !!x && q.f(x), left: x && q.left ? q.left(x) : ''}));
  g.push({t: '敷地と法規は変えない', ok: same, left: ''}); return {goals: g, ok: g.every(q => q.ok)};
}
if (typeof module !== 'undefined') module.exports = {PROJECTS, projectState, projectScore};
