// 回放影片：把一次挑花的记录排成分镜。draw(ctx, t) 对同一个 t 永远画出同一帧，所以能播放也能逐帧导出。
// 开场先看到整束花，然后倒带回空台面，再从第一枝开始。
import { FLOWERS } from './flowers.js';
import { stats, humanDuration, humanMoment } from './session.js';
import * as art from './art.js';
import { Take, LONG, TIE } from './wrap.js';
import { drift, nature, tip } from './flex.js';
const { W, FONT, SOFT, clamp, lerp, ease, easeOut, easeInOut, seg, text } = art;

/** 从记录里挑出值得给对方看的“犹豫”。返回全部候选，送花人可以关掉其中任何一条 */
export function hesitations(ses) {
  const out = [], putF = new Map(), stood = new Map();
  ses.ev.forEach(e => { if (e.k === 'put') putF.set(e.s, e.f); });
  ses.ev.forEach((e, i) => {
    if (e.k === 'back') out.push({ i, t: e.t, kind: 'back', f: putF.get(e.s), s: e.s, w: 3, idx: [i], line: `${FLOWERS[putF.get(e.s)].cn}，放进去了，又拿出来。` });
    if (e.k === 'leave') out.push({ i, t: e.t, kind: 'leave', f: e.f, w: 2, idx: stood.has(e) ? [i, stood.get(e).i] : [i], line: stood.has(e) ? `在${FLOWERS[e.f].cn}前面站了 ${stood.get(e).sec} 秒，拿起来，又放下了。` : `${FLOWERS[e.f].cn}，拿起来，又放下了。` });
    if (e.k === 'look' && e.d >= 5000) {
      const next = ses.ev.slice(i + 1).find(x => (x.k === 'put' || x.k === 'leave') && x.f === e.f && x.t - e.t - e.d < 20000);
      const took = next?.k === 'put', sec = Math.round(e.d / 1000);
      if (next?.k === 'leave') { stood.set(next, { sec, i }); return; } // 站了很久又放下，合成一句
      out.push({ i, t: e.t, kind: 'look', f: e.f, w: Math.min(2.5, e.d / 8000), idx: [i], line: took ? `在${FLOWERS[e.f].cn}前面站了 ${sec} 秒，才拿。` : `在${FLOWERS[e.f].cn}前面站了 ${sec} 秒，没拿。` });
    }
  });
  return out;
}
export const defaultHidden = ses => { const all = hesitations(ses), keep = new Set([...all].sort((a, b) => b.w - a.w).slice(0, 3).map(h => h.i)); return all.filter(h => !keep.has(h.i)).map(h => h.i); };

const track = (list, t, v0) => { let v = v0; for (const m of list) { if (t >= m.t1) v = m.b; else if (t > m.t0) return lerp(m.a, m.b, easeInOut(seg(t, m.t0, m.t1))); else break; } return v; };
/** 像展签一样列出这束花用了什么 */
export const wrapText = ses => { const p = art.PAPER_SET[ses.paper], r = `${art.RIBBON_SET[ses.ribbon].cn}真丝带`; return p.style === 'bare' ? `没有包纸，只扎一根${r}` : p.style === 'curl' ? `一整张${p.cn}${p.mat}，边往外卷，白色细棉绳` : p.style === 'roll' ? `一整张${p.mat}斜着卷，${r}` : `${p.cn}${p.mat}，雪梨纸衬里，${r}`; };
const materials = (ses, stems) => `${[...new Set(stems.map(s => FLOWERS[s.f].cn))].join('，')}。${wrapText(ses)}。`;

const SP = 1.12; // 影片里包得比手快一点
export function buildFilm(ses) {
  const st = stats(ses), hidden = new Set(ses.hide ?? defaultHidden(ses)), hes = hesitations(ses).filter(h => !hidden.has(h.i));
  const final = new Map(st.stems.map(s => [s.s, s])), puts = new Map(ses.ev.filter(e => e.k === 'put').map(e => [e.s, e])), acts = [];
  ses.ev.forEach((e, i) => {
    const h = hes.find(x => x.i === i);
    if (e.k === 'put' && final.has(e.s)) acts.push({ k: 'put', f: e.f, s: e.s, st: final.get(e.s), say: ses.says[e.s] || '' });
    else if (h) acts.push({ k: h.kind, f: h.f, line: h.line, st: h.s != null ? puts.get(h.s) : null, s: -9 - i });
  });

  /* ---- 排时间 ---- */
  const N = st.count, quiet = acts.filter(a => a.k === 'put' && !a.say).length, pace = clamp(5 / Math.max(5, quiet), .5, 1), notes = [];
  const T = { rew: 2.3 }; T.out = T.rew + 1.4; T.date = T.out + 2.2; // 倒放：先松丝带、拆纸，纸摊开了（out）花才一枝枝退回去，不然花茎会从纸里穿出来。别太急，急了看着像闪
  T.pick = T.date + 2.5;
  const cams = [], slides = []; let t = T.pick, cam = 1, pos = acts[0]?.f ?? 0;
  const toBunch = () => { if (cam === 0) { cams.push({ t0: t, t1: t + .8, a: 0, b: 1 }); cam = 1; t += .4; } };
  for (const a of acts) {
    if (a.k === 'look' || a.k === 'leave' || a.say) { // 值得停下来的：凑近看这一枝
      const dir = a.f >= pos ? 1 : -1;
      if (cam === 1) { cams.push({ t0: t, t1: t + .9, a: 1, b: 0 }); slides.push({ t0: t, t1: t + 1.25, a: a.f - dir * 1.4, b: a.f }); a.t0 = t + .95; cam = 0; }
      else { const go = Math.abs(a.f - pos) > 2 ? .85 : .65; slides.push({ t0: t, t1: t + go, a: pos, b: a.f }); a.t0 = t + go - .15; }
      pos = a.f;
      if (a.k === 'put') { a.take = a.t0 + 1 + a.say.length * .115; a.fly = 1.05; cams.push({ t0: a.take, t1: a.take + 1.05, a: 0, b: 1 }); cam = 1; a.t1 = a.take + 1.3; a.txt = [a.t0 - .1, a.take + .2]; }
      else { a.t1 = a.t0 + (a.k === 'look' ? 2.4 : 2.8); a.txt = [a.t0 - .1, a.t1 + .1]; }
    } else {
      toBunch(); a.t0 = a.take = t; a.fly = .85;
      if (a.k === 'put') { a.t1 = t + Math.max(.46, .85 * pace); a.txt = [t, a.t1 + .12]; } else { a.out = t + 1.75; a.t1 = t + 2.75; a.txt = [t + .1, a.t1]; pos = a.f; }
    }
    if (a.k === 'put') notes.push({ t: a.take + a.fly * .74, m: FLOWERS[a.f].note, v: a.say ? .62 : .5, p: clamp(a.st.a * .6, -.6, .6) });
    else notes.push({ t: a.t0 + .7, m: FLOWERS[a.f].note, v: .26 });
    t = a.t1;
  }
  const style = art.PAPER_SET[ses.paper].style, bare = style === 'bare', snug = art.snug(ses.paper), take = Take.of(style), P0 = ses.paper;
  toBunch(); T.wrap = t + .75; T.ribbon = T.wrap + (bare ? .1 : TIE) / SP; T.hero = T.ribbon + 1.9;
  const tune = notes.map(n => n.m).slice(0, 24); // 挑花的顺序就是旋律：开场倒着弹一遍，扎好以后再正着弹一遍
  tune.slice().reverse().forEach((m, i, l) => notes.push({ t: T.out + i * 2 / l.length, m, v: .2 + .1 * Math.sin(i), p: Math.sin(i * 2) * .5 }));
  tune.forEach((m, i, l) => notes.push({ t: T.ribbon + .5 + i * lerp(.3, .17, clamp(l.length / 18)), m, v: .4 + .12 * Math.sin(i * 1.3), p: Math.sin(i) * .4 }));
  [50, 62, 69, 78].forEach((m, i) => notes.push({ t: .15 + i * .16, m, v: .42 - i * .04 }));
  const n = [...ses.card].length; T.card = T.hero + 1.7; T.write = T.card + .95; T.tail = ses.card ? T.write + n * .055 + 1.9 + n * .055 : T.card; T.end = T.tail + 5.2;
  [62, 69, 74, 78].forEach((m, i) => notes.push({ t: T.tail + .5 + i * .34, m, v: .42 - i * .05 }));
  const score = { dur: T.end + .4, notes, pad: [.15, T.end - 3.4], calm: T.hero, rustle: [T.rew + (bare ? .1 : .7), ...(bare ? [T.ribbon] : [T.wrap, T.wrap + .5 / SP, T.wrap + .98 / SP, T.wrap + 1.5 / SP]), ...(ses.card ? [T.card + .1] : [])] };

  /* ---- 文字 ---- */
  const when = humanMoment(ses.at), who = ses.to.trim(), by = ses.from.trim(), head = `${by || '有人'}给${who || '你'}挑了一束花。`, title = who ? `《给${who}》` : '《无题》';
  const stay = `挑了 ${humanDuration(ses.dur)}，留下 ${N} 枝${st.returned + st.left ? `，放回去 ${st.returned + st.left} 枝` : ''}。`, mat = materials(ses, st.stems), sign = `${by ? by + '，' : ''}${when.day}，${when.time}`;
  const all = art.settle(st.stems.map(s => ({ s: s.s, f: s.f, a: s.a, R: art.toR(s.r), m: s.m }))), spot = a => ({ s: a.s, f: a.f, a: a.st.a, R: art.toR(a.st.r), o: all.find(s => s.s === a.s)?.o }); // spot：这一枝最后站在哪

  /* ---- 花怎么晃：落进来时自己颤一下，把旁边的挤开；纸折过来时往中间一拢 ---- */
  const lands = acts.filter(a => a.k === 'put').map(a => ({ t: a.take + a.fly * .97, s: a.s, f: a.f, at: art.placed(spot(a), 0, P0) })), shake = new Map();
  for (const a of acts) { if (!a.st) continue; const s = spot(a), [x, y] = art.placed(s), k = nature(s), born = a.take + a.fly, hits = [], R = Math.hypot(x, y) || 1;
    if (a.k === 'put') hits.push({ t: born, x: -x / R * 60 + (a.s % 2 ? 1 : -1) * 90, y: -y / R * 120 });
    for (const l of lands) { if (l.s === a.s || l.t < born) continue; const X = x - l.at[0], Y = y - l.at[1], d = Math.hypot(X, Y) || 1, r = (FLOWERS[l.f].size + FLOWERS[a.f].size) * 1.15; if (d < r) { const q = (1 - d / r) * 480 / k.m; hits.push({ t: l.t, x: X / d * q, y: Y / d * q }); } }
    if (snug && a.k === 'put') { const w = art.clamp(Math.abs(x) / 260), left = x < 0; hits.push({ t: T.wrap + (left ? .86 : 1.34) / SP, x: (left ? 1 : -1) * w * 210, y: w * 40 }, { t: T.wrap + (left ? 1.34 : .86) / SP, x: (left ? -1 : 1) * 50, y: 0 }); }
    hits.push({ t: T.ribbon + .55 / SP, x: (a.s % 2 ? 1 : -1) * 26, y: -30 }); shake.set(a.s, { hits, k }); }

  /* ---- 取景 ---- */
  const frame = c => { const w = c.canvas.width, h = c.canvas.height; if (w / h < .5625) return { sc: w / W, H: h / w * W, side: 0 }; const sc = h / 1920; return { sc, H: 1920, side: (w / sc - W) / 2 }; };
  const HERO = (H, wide) => art.fit(all, ses.paper, wide ? 80 : 110, H - (wide ? 80 : 300), { max: 1.06, x: W / 2 + (wide ? 380 : 0) }), CARD = H => art.fit(all, ses.paper, 60, H * .52 + 60, { max: .72 });
  const END = (H, wide, room) => (wide ? HERO(H, true) : art.fit(all, ses.paper, 70, room ?? H - 540, { max: .98 })); // room：底下那块字从哪里开始
  const rowTop = 290, rowBottom = H => H - 500, MINI = { x: W - 176, y: 262, z: .26 };

  // 影片里那排花永远在正中，不跟着页面的排版走（ROW 用完还回去）
  function draw(c, t, { live = false, lift = null, label = true, wide = false, room } = {}) { // 画布比 9:16 高就往下长，比它宽就往两边长
    const { sc, H, side } = frame(c), x0 = -side - 1, x1 = W + side + 1, row = { ...art.ROW }; Object.assign(art.ROW, { cx: W / 2, left: 1 }); art.drawTable(c); c.setTransform(sc, 0, 0, sc, side * sc, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    const show = (a, b, f = .5) => ease(seg(t, a, a + f)) * (1 - ease(seg(t, b - .35, b))), cm = track(cams, t, 1), ps = track(slides, t, pos);
    const cur = acts.findLast(a => t >= a.t0 - .1 && t < a.t1), bunch = art.fit(all, false, 120, H - 470, { max: 1.04 }), intro = t < T.date + .4;

    /* 花束里此刻有哪些花 */
    const stems = []; let wt = -1, P;
    if (intro) {
      const k = 2 / Math.max(1, N); wt = t < T.rew ? LONG : lerp(LONG, 2.9, seg(t, T.rew, T.rew + .42)) - 2.9 * seg(t, T.rew + .42, T.rew + 1.9); P = art.mixPose(HERO(H, wide), bunch, easeInOut(seg(t, T.rew, T.rew + 2)));
      all.forEach((s, i) => { const o = T.out + (N - 1 - i) * k, p = 1 - seg(t, o, o + .95); if (p > 0) stems.push({ ...s, p, from: { far: true, x: W / 2 + Math.sin(i * 2.4) * 620, y: H + 760, rot: Math.sin(i * 1.7) * .5, r: FLOWERS[s.f].size * 2, len: FLOWERS[s.f].size * 9, m: s.m } }); });
    } else {
      const grown = acts.reduce((n, a) => n + (a.k === 'put' ? ease(seg(t, a.take, a.take + 1.4)) : 0), 0), near = lerp(1.34, 1, ease(clamp((grown - 1) / Math.max(4, Math.min(9, N - 1)))));
      let back = 1.34; for (const a of acts) if (a.st && t >= a.take && (a.k === 'put' || t < a.t1)) { const top = art.headAt(spot(a))[1] + art.topOf(FLOWERS[a.f]); back = Math.min(back, lerp(1.34, (bunch.y - 60) / (top * bunch.z), ease(seg(t, a.take, a.take + .8)))); } // 高的花放进来，镜头就退一点
      const h = easeInOut(seg(t, T.wrap - .2, T.hero)), cd = ses.card ? easeInOut(seg(t, T.card - .2, T.card + 1)) : 0, en = easeInOut(seg(t, T.tail - .1, T.tail + 1.3));
      P = art.mixPose(MINI, { ...bunch, z: bunch.z * Math.max(.6, Math.min(near, back)) }, ease(cm)); P = art.mixPose(P, HERO(H, wide), h); P = art.mixPose(P, CARD(H), cd); P = art.mixPose(P, END(H, wide, room), en);
      wt = (t - T.wrap) * SP;
      for (const a of acts) {
        if (!a.st || t < a.take) continue;
        const from = a.say ? art.rowPose(a.f, a.f, rowTop, rowBottom(H)) : { far: true, x: W / 2 + Math.sin(a.f * 2.4 + a.t0) * 300, y: H + 560, rot: Math.sin(a.f) * .3, r: 300, len: 1250, m: a.st.m }; let p = Math.max(1e-6, seg(t, a.take, a.take + a.fly)); // 刚拎起来的那一刻也要画，不然正好落在这一刻的那一帧，花会没了
        if (a.k === 'back' && t > a.out) { if (t > a.out + .85) continue; p = 1 - seg(t, a.out, a.out + .85); }
        stems.push({ s: a.s, f: a.f, a: a.st.a, R: art.toR(a.st.r), m: a.st.m, p, from });
      }
    }
    if (cm < 1 && !intro) { const up = cur?.k === 'leave' ? Math.sin(Math.PI * ease(seg(t, cur.t0 + .3, cur.t0 + 2.5))) : 0; const m = slides.find(m => t > m.t0 && t < m.t1), hop = m && art.hopOf(m.a, m.b, side > 0 ? 1 : 0); if (hop) hop.q = seg(t, m.t0, m.t1); art.drawRow(c, ps, rowTop, rowBottom(H), { hop, x0, x1, dy: ease(cm) * (H + 240), skip: cur && cur.k === 'put' && t >= cur.take ? cur.f : -1, raise: up > 0 ? { f: cur.f, up } : null }); }
    const wr = wt > .001 ? take.at(wt) : null, fold = wr ? clamp(wr.folded) * snug : 0; art.settle(stems); for (const s of stems) { const q = shake.get(s.s); if (q) { s.d = drift(t, s, art.placed(s, fold, P0), q.hits, q.k); s.nd = tip(t, q.hits, q.k); } }
    art.drawBouquet(c, P, stems, { t, sway: .4, wr, paper: ses.paper, band: ses.ribbon, lift, q: sc, view: [x0, 0, x1, H] });

    /* 印在台面上的字 */
    const X = 76, foot = H - 96;
    if (intro) text(c, head, X, foot, { size: 60, alpha: label ? 1 - ease(seg(t, T.rew - .25, T.rew + .15)) : 0, valign: 'bottom', max: 930, even: true });
    text(c, `${when.day}，${when.time}`, X, H * .43, { size: 46, color: SOFT, alpha: show(T.date, T.pick + .15, .6) }); text(c, '从第一枝开始。', X, H * .43 + 84, { size: 96, alpha: show(T.date + .45, T.pick + .15, .6), lh: 1.3 });
    if (!intro) for (const a of acts) {
      if (t < a.txt[0] || t > a.txt[1]) continue; const alpha = ease(seg(t, a.txt[0], a.txt[0] + .3)) * (1 - ease(seg(t, a.txt[1] - .25, a.txt[1]))), up = (1 - easeOut(seg(t, a.txt[0], a.txt[0] + .6))) * 24;
      if (a.say) { const o = { size: 100, font: FONT.hand, max: 940, lh: 1.24, even: true }, hh = text(c, a.say, 0, 0, { ...o, measure: true }); text(c, a.say, X, foot + 20, { ...o, alpha, valign: 'bottom', dy: up }); text(c, FLOWERS[a.f].cn, X, foot - hh - 8, { size: 42, color: SOFT, alpha, valign: 'bottom', dy: up }); }
      else if (a.k === 'put') text(c, FLOWERS[a.f].cn, X, foot, { size: 76, alpha, valign: 'bottom', lh: 1.3 });
      else text(c, a.line, X, foot, { size: 60, alpha, valign: 'bottom', dy: up, max: 930, lh: 1.45, even: true });
    }
    if (ses.card) { // 卡片：放到花旁边，字一个一个写上去
      const u = easeOut(seg(t, T.card, T.card + 1)), out = easeInOut(seg(t, T.tail - .1, T.tail + .9));
      if (u > 0 && out < 1) {
        const fit = size => { const o = { size, font: FONT.hand, max: 760, lh: 1.4 }, hw = who ? text(c, `${who}：`, 0, 0, { ...o, measure: true }) + 6 : 0, hb = text(c, ses.card, 0, 0, { ...o, measure: true }), bh = Math.max(480, hw + hb + (by ? size * 1.4 : 0) + 128); return bh > 1000 && size > 22 ? fit(size * .92) : { size, o, bh }; }; // 分了很多行的，字小一点，卡片不出画面
        const { size, o, bh } = fit(n > 66 ? 56 : n > 34 ? 63 : 76), k = Math.floor((t - T.write) / .055), y = Math.min(H - 70 - bh / 2, H * .53 + bh / 2 + Math.max(0, H * .47 - 70 - bh) * .4);
        art.drawCard(c, W / 2 + (1 - u) * 260 + out * 200, y + (1 - u) * H * .6 + out * H * .7, 920, bh, lerp(.09, -.018, u) + out * .1, g => {
          let yy = -bh / 2 + 60; if (who) yy += text(g, `${who}：`, -380, yy, { ...o, alpha: ease(seg(t, T.write - .35, T.write - .05)) }) + 6;
          text(g, ses.card, -380, yy, { ...o, chars: k }); if (by) text(g, by, 380, bh / 2 - 60 - size * 1.4, { ...o, align: 'right', alpha: ease(seg(t, T.write + n * .055 + .2, T.write + n * .055 + .7)) });
        });
      }
    }
    if (label && t > T.tail) { // 展签
      const a = i => ease(seg(t, T.tail + .7 + i * .16, T.tail + 1.4 + i * .16)), o = { size: 38, max: 928, lh: 1.55 }; const tall = [mat, stay].reduce((h, s) => h + text(c, s, 0, 0, { ...o, measure: true }), 84 * 1.3 + 14 + 38 * 1.55); let y = H - 84 - tall;
      y += text(c, title, X - 42, y, { size: 84, lh: 1.3, alpha: a(0), hang: 42 }) + 10; y += text(c, sign, X, y, { ...o, alpha: a(1) }) + 4; y += text(c, mat, X, y, { ...o, alpha: a(2), color: SOFT }); y += text(c, stay, X, y, { ...o, alpha: a(3), color: SOFT });
    }
    art.drawLight(c, H, { x0, x1 }); Object.assign(art.ROW, row);
  }
  /** 影片结束后，按坐标找到点中的那枝花 */
  function pick(c, x, y, wide, room) {
    const { H } = frame(c), P = END(H, wide, room), px = (x - P.x) / P.z, py = (P.y - y) / P.z; let best = null;
    for (const s of all) { const [hx, hy] = art.placed(s, snug, P0), d = Math.hypot(px - hx, py - hy) / FLOWERS[s.f].size; if (d < 1.1 && (!best || d < best.d)) best = { d, s }; }
    return st.stems.find(s => s.s === best?.s.s) || null;
  }
  const near = [...new Set(acts.filter(a => a.say || a.k === 'look' || a.k === 'leave').map(a => a.f))]; // 会凑近看的那几枝，大图先备好
  const hand = [ses.to, ses.from, ses.card, ...Object.values(ses.says), '：'].join(''), words = [hand, ...hes.map(h => h.line), ...FLOWERS.map(f => f.cn), when.day, when.time, head, title, stay, mat, sign, '从第一枝开始。一枝一枝：'].join('');
  const soon = () => { art.keepBig(near.length + 3); return Promise.all([art.loadFlowers(all.map(s => s.f)), ...all.map(s => art.loadSide(s.f, s.m)), art.loadWraps(ses.paper, ses.ribbon).then(() => { take.prepare(); }), art.loadFonts(words, hand)]); };
  let rest = null, here = false; const later = () => (rest ??= Promise.all([art.loadFlowers(), art.loadCard(), ...near.map(art.loadBig), ...acts.filter(a => a.st).map(a => art.loadSide(a.f, a.st.m))]).then(() => { here = true; }, e => { rest = null; throw e; }));
  const ready = () => soon().then(() => { later().catch(() => {}); }); // 先够画出花束就行；店里其余的花、包装那几秒，趁看的时候接着备
  const full = () => soon().then(later).then(() => take.prepare(true)); // 要放、要存之前，全部备好
  const cast = [...new Set([...all.map(s => s.f + '|' + +!!s.m), ...acts.map(a => a.f + '|')])].filter(k => !k.startsWith('undefined')).map(k => { const [f, m] = k.split('|'); return [+f, m === '' ? undefined : m === '1']; });
  return { T, cast, dur: T.end, draw, score, acts, stats: st, pick, frame, ready, full, set: () => here && !!take.f, title, sign, mat, stay, head, words };
}
