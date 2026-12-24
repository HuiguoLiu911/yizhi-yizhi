// 给花店的单子：一张 A4 竖版图，打印或直接发过去都行。不需要花店装任何东西。
import qrcode from '../vendor/qrcode.mjs';
import { FLOWERS } from './flowers.js';
import { stats, humanMoment } from './session.js';
import * as art from './art.js';
import { image } from './pull.js';
import { Take, LONG } from './wrap.js';
const { FONT, text } = art, K = '#24261f', G = '#6d6c61';
const pic = src => image(src).catch(() => null);

export async function drawSheet(ses, url) {
  const st = stats(ses), W = 1654, H = 2339, L = 110, E = W - 110, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const all = art.settle(st.stems.map(s => ({ s: s.s, f: s.f, a: s.a, R: art.toR(s.r), m: s.m }))), when = humanMoment(ses.at), P = art.PAPER_SET[ses.paper], B = art.RIBBON_SET[ses.ribbon], own = P.style === 'curl';
  const kinds = []; all.forEach(s => { let k = kinds.find(x => x.f === s.f); if (!k) kinds.push((k = { f: s.f, n: 0, say: 0 })); k.n++; if (ses.says[s.s]) k.say++; }); kinds.forEach((k, i) => (k.no = i + 1));
  const [sw] = await Promise.all([pic(`img/wrap/sw-${ses.paper}.webp`), art.loadWraps(ses.paper, ses.ribbon), ...all.map(s => art.loadSide(s.f, s.m)), art.loadFonts([SHEET_WORDS, ses.to, ses.from, ...FLOWERS.map(f => f.cn + f.swap), P.cn, B.cn].join(''), `${ses.to}${ses.from}，扫一下，看这束花是怎么挑出来的。`)]);
  const T = (s, x, y, size, o = {}) => text(c, s, x, y, { size, color: K, align: 'left', max: 900, lh: 1.45, ...o }), rule = (y, x0 = L, x1 = E, w = 1.5) => { c.fillStyle = K; c.fillRect(x0, y, x1 - x0, w); };
  const dot = (x, y, r, k) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = k.say ? K : '#fff'; c.fill(); c.strokeStyle = k.say ? '#fff' : K; c.lineWidth = 2.5; c.stroke(); c.fillStyle = k.say ? '#fff' : K; c.font = `${r * 1.2}px ${FONT.ui}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(k.no, x, y + r * .43); };
  const q = qrcode(0, 'L'); q.addData(url); q.make(); const qn = q.getModuleCount(), m = Math.max(3, Math.floor(380 / (qn + 8))), S = m * (qn + 8), up = Math.max(0, S + 8 - 410); // 话写得多，码就大：上面收紧一点，给底下的卡片让地方
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  T('给花店的单子', L, 86, 76, { lh: 1.2 }); T(`${ses.to ? `送给${ses.to}` : '一束花'}，共 ${st.count} 枝`, E, 96, 34, { align: 'right' }); T(`${ses.from ? `${ses.from}，` : ''}${when.day}挑的`, E, 146, 28, { align: 'right', color: G }); rule(226, L, E, 3);

  // 左：成品的样子，花上标号
  const e = art.extent(all, ses.paper), top = 262, bot = 1420 - up, z = Math.min((bot - top) / (e.up + e.down), 800 / (e.side * 2)), b = { x: L + 400, y: top + e.up * z + (bot - top - (e.up + e.down) * z) / 2, z };
  art.drawBouquet(c, b, all, { wr: Take.of(P.style).at(LONG), paper: ses.paper, band: ses.ribbon, cast: 0, q: 1.3 });
  // 标号要落在这朵花露出来的地方：避开压在它前面的花、包装纸和已经标好的号
  const order = all.map((s, i) => ({ s, i })).sort((p, q) => art.depthOf(q.s) - art.depthOf(p.s) || p.i - q.i), spots = [], at = s => art.placed(s, art.snug(ses.paper), ses.paper);
  order.forEach(({ s }, n) => {
    const k = kinds.find(x => x.f === s.f), F = FLOWERS[s.f], [cx, cy] = at(s), front = order.slice(n + 1).map(o => [...at(o.s), FLOWERS[o.s.f]]); let best = null;
    for (let r = 0; r <= (F.role === 'main' ? .8 : .3); r += .1) for (let t = 0; t < 16; t++) { const x = cx + Math.cos(t * .3927) * r * F.size, y = cy + Math.sin(t * .3927) * r * F.size; let cost = r;
      for (const [fx, fy, f] of front) { const d = Math.hypot(x - fx, y - fy) / f.size, thin = f.role === 'main' ? 1 : .35; if (d < 1.12) cost += (1.12 - d) * 6 * thin; } for (const p of spots) { const d = Math.hypot(x - p[0], y - p[1]); if (d < 74) cost += (74 - d) / 8; } if (P.style !== 'bare' && y < art.rimAt(x, ses.paper) + 24) cost += 3; if (!best || cost < best.cost) best = { cost, x, y }; }
    spots.push([best.x, best.y]); dot(b.x + best.x * z, b.y - best.y * z, 21, k);
  });

  // 右：花材，每一行躺着这枝花
  const X = 960, y1 = 262, step = Math.min(132, (bot - y1) / Math.max(1, kinds.length)), tight = step < 92; let y = y1;
  for (const k of kinds) {
    const f = FLOWERS[k.f], m = step * .5, r = Math.min(step * (f.role === 'main' ? .43 : .58), 150 / (1 + art.topOf(f) / f.size)); dot(X + 20, y + m - 2, 19, k);
    c.save(); c.beginPath(); c.rect(X + 50, y + 2, 172, step - 4); c.clip(); art.drawStem(c, k.f, X + 218 - r * art.topOf(f) / f.size, y + m, Math.PI / 2, { r, len: 200 }); c.restore();
    T(f.cn, X + 240, y + m - (tight ? 24 : 45), 32, { max: 320 }); T(`${k.n} 枝`, E, y + m - (tight ? 24 : 45), 32, { align: 'right' });
    if (!tight) T(k.say ? '有话要说，请别换。缺货先问' : `缺货换${f.swap}`, X + 240, y + m + 2, 23, { color: k.say ? K : G, max: E - X - 240, lh: 1.32 }); y += step; rule(y - 1, X, E, 1);
  }
  if (tight) T('缺货换颜色大小接近的，实心号码的请别换。', X, bot + 6, 22, { color: G, max: E - X });

  // 包装和扎法
  const y2 = 1476 - up; rule(y2, L, E, 3); T('包装', L, y2 + 26, 36);
  [...(P.style === 'layer' ? [[sw, null, '外层', `${P.cn}${P.mat} 9 张，后 5 前 2 下摆 2`], [null, '#fbf9f4', '里层', '白色雪梨纸 3 张，后 1 前 2']] : P.style === 'roll' ? [[sw, null, '外层', `${P.cn}${P.mat} 1 大张，斜着卷，收口围一条`]] : own ? [[sw, null, '外层', `${P.cn}${P.mat} 1 大张，前面压低，右上角往外卷`]] : [[sw, null, '外层', '不用纸，花茎露出来，切口剪齐']]), [null, own ? '#f1ede4' : B.c, own ? '绳子' : '丝带', own ? '白色细棉绳，并着绕六圈打结，绳尾留长' : `${B.cn}真丝带，毛边，4 厘米宽`]].forEach(([im, col, n, s], i) => { const yy = y2 + 98 + i * 62; if (im) c.drawImage(im, L, yy, 48, 48); else { c.fillStyle = col; c.fillRect(L, yy, 48, 48); if (n === '里层') { c.strokeStyle = '#c9c6bb'; c.lineWidth = 1; c.strokeRect(L + .5, yy + .5, 47, 47); } } T(n, L + 70, yy + 4, 27, { color: G }); T(s, L + 144, yy + 4, 27, { max: 560 }); });
  T('按挑的先后扎', 860, y2 + 26, 36); const seq = all.map(s => FLOWERS[s.f].cn).join('，'), big = seq.length > 62, hs = T(`${seq}。`, 860, y2 + 92, big ? 23 : 28, { max: E - 860, lh: 1.55 }); T('高的往后放，矮的压在前面，位置大致对就好。', 860, y2 + 100 + hs, 23, { color: G, max: E - 860 });

  // 底：剪下来放进花里的小卡
  const y0 = 1826 - up, h0 = 410 + up; c.save(); c.setLineDash([12, 10]); c.strokeStyle = G; c.lineWidth = 2; c.strokeRect(L, y0, E - L, h0); c.restore(); T('请把这张卡剪下来，放进花里', L, y0 - 44, 23, { color: G });
  const n = qn, qx = L + 16, qy = y0 + Math.round((h0 - S) / 2); c.fillStyle = K; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) c.fillRect(qx + (k + 4) * m, qy + (r + 4) * m, m, m);
  const tx = qx + S + 40; T(ses.to ? `${ses.to}，` : '', tx, y0 + 62, 62, { font: FONT.hand }); T('扫一下，看这束花是怎么挑出来的。', tx, y0 + (ses.to ? 152 : 100), 62, { font: FONT.hand, max: E - tx - 40, lh: 1.32, even: true }); if (ses.from) T(ses.from, E - 44, y0 + h0 - 100, 54, { font: FONT.hand, align: 'right' });
  return cv;
}
const SHEET_WORDS = '给花店的单子送给一束花共枝月日挑的缺货换这枝有话要说请别换先问送花人时换颜色和大小接近的实心号码包装外层里层丝带白色雪梨纸张正反两色真丝带毛边厘米宽按挑的先后扎高的往后放矮的压在前面位置大致对就好请把这张卡剪下来放进花里扫一下看这束花是怎么挑出来的欧雅纸牛皮纸后前下摆大张斜着卷收口围一条不用纸花茎露出来切口剪齐纯压纹前面低右上角往外细棉绳并着绕六圈打结尾留长，。0123456789';
