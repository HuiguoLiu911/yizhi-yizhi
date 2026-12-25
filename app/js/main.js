import { FLOWERS } from './flowers.js';
import * as S from './session.js';
import * as art from './art.js';
import { buildFilm, hesitations, defaultHidden } from './film.js';
import * as music from './music.js';
import { ac, bus, wake, alive as sounding } from './sound.js';
import { image } from './pull.js';
import { awake } from './awake.js';
import { demoSession } from './demo.js';
import { Take, Wrapping, never } from './wrap.js';
import { Flex, nod } from './flex.js';
import { quiet, watch } from './idle.js';

const $ = id => document.getElementById(id), { W, GAP, clamp, lerp, ease, easeOut, easeInOut } = art;
const cv = $('stage'), cx = cv.getContext('2d', { alpha: false }), css = (k, v) => document.documentElement.style.setProperty(k, v);
let at = document.body.dataset.view, turn = null; // turn：新的一页正在底下画，画稳了页面上的字才开始换
const cur = () => at, view = v => { const far = v !== at && /load|door|send|gift/.test(at + v); if (far) soften(); at = v; layout(); steps(); mark(v); if (far) { turn = { t: performance.now(), n: 0, all: 0, need: /send|gift/.test(v) ? 10 : 3 }; document.body.classList.add('turning'); } else if (!turn) document.body.dataset.view = v; }; // 有影片的两页头几帧最重；桌面本来就连着的几页，字马上换
let mode = 'row'; const setMode = m => { mode = document.body.dataset.mode = m; };
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname), LAST = FLOWERS.length - 1;

/* ---------- 舞台：1080 宽的台面贴到任意屏幕上 ---------- */
let sharp = 3, slow = 0; // 手机按屏幕真正的精细度画；画不动了再降
let vw = 0, vh = 0, dpr = 1, k = 1, H = 1920, ox = 0, x0 = 0, x1 = W, MINI = { x: W - 176, y: 262, z: .26 };
const wide = () => vw >= 1000 && vh >= 560 && vw >= vh * 1.1; // 平板竖着拿，跟手机一样排
function layout() {
  vw = cv.clientWidth || innerWidth; vh = cv.clientHeight || innerHeight; dpr = Math.min(devicePixelRatio || 1, vw < 900 ? sharp : 2); // 量画布自己有多大。iPhone 弹键盘时 innerHeight 会变小，照它排，键盘一收花就被拉长
  const w = Math.round(vw * dpr), h = Math.round(vh * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const sw = Math.min(vw, vh * .62); k = sw / W; H = vh / k; ox = (vw - sw) / 2; x0 = -ox / k; x1 = (vw - ox) / k;
  MINI = wide() ? { x: (vw * .07 - ox) / k + 150, y: H - 190, z: .34 } : { x: W - 168, y: 262, z: .26 };
  css('--vh', `${vh}px`); css('--ox', `${wide() ? vw * .07 : ox}px`); css('--sw', `${wide() ? Math.min(vw >= 1700 && vh >= 900 ? 540 : 440, vw * .32) : sw}px`);
  const b = $('toBunch').style; b.left = `${ox + (MINI.x - 150) * k}px`; b.top = `${(MINI.y - 225) * k}px`; b.width = `${300 * k}px`; b.height = `${285 * k}px`;
}
const relay = () => { layout(); if (cur() === 'gift') measure(); };
addEventListener('resize', relay); new ResizeObserver(() => { if (cv.clientWidth !== vw || cv.clientHeight !== vh) relay(); }).observe(cv);
addEventListener('focusout', () => setTimeout(() => { if (!/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) scrollTo(0, 0); kb(); }, 60)); // iPhone 收键盘以后页面有时停在半路
visualViewport?.addEventListener('resize', kb); visualViewport?.addEventListener('scroll', kb);
function kb() { const v = visualViewport, h = v ? cv.clientHeight - v.height - v.offsetTop : 0; css('--kb', `${h > 90 && v.scale < 1.05 && /INPUT|TEXTAREA/.test(document.activeElement?.tagName) ? h : 0}px`); } // 键盘弹出来，字和输入框跟着往上让
const setStage = c => { c.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, 0); c.globalAlpha = 1; };
const toStage = e => [(e.clientX - ox) / k, e.clientY / k];
const sideX = () => (vw * .655 - ox) / k; // 宽屏时花放在哪里
/** 当前这一屏底下那块字有多高（舞台单位） */
const footTop = () => { const f = document.querySelector(cur() === 'shop' ? { row: '#cap', all: '#spread', bunch: '#note' }[mode] : `#${cur()} .foot:not([hidden])`); return f ? f.getBoundingClientRect().top / k : H; };

/* ---------- 声音 ---------- */
const ping = (i, v = .5) => { if (ac) music.key(ac, bus, ac.currentTime + .01, music.tune(FLOWERS[i].note), v); };
const crinkle = (d = .5, v = .06, at = 0) => { if (ac) music.rustle(ac, bus, ac.currentTime + .02 + at, d, v); };

/* ---------- 挑花：状态和记录 ---------- */
let ses = S.newSession(), stems = [], nextId = 1, pos = 0, target = 0, run = 0, vel = 0, grid = 0, cam = 0, enter = 0;
let clock = 0, lastTick = 0, lastTouch = 0, lookAt = -1, lookFrom = 0, held = null, drag = null, sel = null, strum = false, wheel = 0;
const poke = () => (lastTouch = performance.now());
function tick(now) { const d = now - lastTick; lastTick = now; if (d < 1000 && now - lastTouch < 60000 && cur() === 'shop') clock += d; }
const rec = o => { ses.ev.push({ t: Math.round(clock), ...o }); keep(); };
function closeLook() { if (lookAt >= 0) { const d = Math.min(60000, clock - lookFrom); if (d >= 3000 && ses.ev.length < 260) { ses.ev.push({ t: Math.round(lookFrom), k: 'look', f: lookAt, d: Math.round(d) }); ses.ev.sort((a, b) => a.t - b.t); } } lookAt = -1; }
const centre = () => clamp(Math.round(pos), 0, LAST);
const rowTop = () => (wide() ? 150 : 296), rowBottom = () => (wide() ? H - 130 : footTopRow - 40); let footTopRow = 1500;
let bunchV = [0, 0], bunchP = { x: W / 2, y: 1100, z: 1 }; // 花束在“看花束”时的位置，拖动和点选都按它换算

function spot(f) { // 给“拿这枝”找个舒服的位置：离别的花远一点，主花靠中间，细的往外伸
  const F = FLOWERS[f], [r0, r1] = F.role === 'main' ? [300, 520] : F.role === 'line' ? [500, 630] : [430, 600], tilt = stems.reduce((s, x) => s + x.a, 0); let best = null;
  for (let i = 0; i < 180; i++) {
    const a = ((i * .618034) % 1 * 2 - 1) * .9, R = lerp(r0, r1, (i * .7548777) % 1), p = art.headAt({ a, R }); if (Math.abs(p[0]) > Math.min(380, 470 - F.size)) continue; let near = 1.05;
    for (const s of stems) { const q = art.headAt(s); near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1]) / (F.size + FLOWERS[s.f].size)); }
    const sc = near * 2.2 - Math.abs(a) * (F.role === 'main' ? .55 : .18) - Math.abs(tilt + a) * .16 - (stems.length ? 0 : Math.abs(R - 450) / 300); if (!best || sc > best.sc) best = { sc, a, R };
  }
  return best;
}
function fromPoint(x, y) { const P = bunchP, a = clamp(Math.atan2((x - P.x) / P.z, Math.max(60, (P.y - y) / P.z)), -1.05, 1.05), R = clamp(Math.hypot((x - P.x) / P.z, (P.y - y) / P.z), ...art.REACH); return { a, R: clamp(Math.min(R, 425 / Math.max(.05, Math.abs(Math.sin(a)))), ...art.REACH) }; }
const round = s => { s.a = Math.round(s.a * 100) / 100; s.R = Math.round(s.R); return s; };
const full = () => stems.length >= S.MAX_STEMS;

/* ---------- 花束：包装现在的样子、花现在怎么晃 ---------- */
const wr = new Wrapping('layer'), flex = new Flex(), near3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)); let hand = null, tone = null, rib = null, swapTo = '', worn = 'milk', tieP = null, tieV = [0, 0], tieA = [0, 0];
wr.on = k => { if (k === 'gone') { if (swapTo) { wr.setStyle(swapTo); swapTo = ''; wr.start().byHand = false; } return; } if (k === 'tie') { crinkle(.35, .05); return; } crinkle(k === 'K' ? .4 : .75, k === 'K' ? .07 : .11, .12); };
const styleOf = () => art.PAPER_SET[ses.paper].style, inWrap = v => v === 'wrap' || v === 'write';
function wrapStep(v, ls, P, t) {
  if (!swapTo) worn = ses.paper; const want = art.PAPER_SET[ses.paper].tone, wr1 = art.RIBBON_SET[ses.ribbon].tone, k = 1 - Math.exp(-dt * 7); tone = swapTo && tone ? tone : tone && wr.slide > 0 ? { a: near3(tone.a, want.a, k), b: near3(tone.b, want.b, k), tis: near3(tone.tis, want.tis, k), grain: want.grain } : want; rib = swapTo && rib ? rib : rib && wr.sig > 0 ? near3(rib, wr1, k) : wr1; if (Math.abs(tone.a[0] - want.a[0]) + Math.abs(tone.a[2] - want.a[2]) + Math.abs(tone.b[0] - want.b[0]) < .002 && !swapTo) tone = want; if (Math.abs(rib[0] - wr1[0]) + Math.abs(rib[1] - wr1[1]) < .002 && !swapTo) rib = wr1;
  if (inWrap(v)) { if (!wr.off && !swapTo && !wr.busy && !wr.done) { wr.setStyle(styleOf()); wr.start().byHand = v === 'wrap'; } if (v === 'write' && wr.busy) wr.hurry(); } else if (wr.slide > 0 || wr.sig >= 0) { swapTo = ''; if (!wr.off) wr.undo(); }
  if (tieP) { const vx = (P.x - tieP.x) / dt / P.z, vy = (P.y - tieP.y) / dt / P.z; tieA = [lerp(tieA[0], clamp((vx - tieV[0]) / dt, -3e3, 3e3), .5), lerp(tieA[1], clamp((vy - tieV[1]) / dt, -3e3, 3e3), .5)]; tieV = [vx, vy]; } tieP = { x: P.x, y: P.y }; const still = Math.hypot(...tieA) < 40; // 花束自己被挪动时，花和丝带会跟着甩
  wr.step(dt, still ? [0, 0] : [tieA[0] / 100 * .5, -tieA[1] / 100 * .5]);
  art.settle(ls.filter(s => !s.gone && !s.out).concat(held?.at && mode === 'bunch' ? { ...held.at, f: held.f, w: held.q * .5, o: [0, 0] } : []), dt); const f = clamp(wr.folded) * art.snug(worn), sq = wr.near, go = Math.abs(sq[0]) + Math.abs(sq[1]) > .05; flex.step(dt, ls, s => art.placed(s, f, worn), { t, push: still ? [0, 0] : [tieA[0] * .35, -tieA[1] * .35], hand, shove: go ? (x, y) => { const v = sq[x < 0 ? 0 : 1], w = clamp(Math.abs(x) / 260); return [(x < 0 ? 1 : -1) * v * w * 300, Math.abs(v) * w * 60]; } : null });
}
let taken = -1; // 刚拿走的那一枝，原处先空着
function put(f, place, from, m, drop = null) {
  taken = f;
  closeLook(); const s = round({ s: nextId++, f, a: place.a, R: place.R, m: m ?? art.mirrorFor(f, place.a), p: drop ? 1 : 0, from, drop }); stems.push(s);
  rec({ k: 'put', f, s: s.s, a: s.a, r: s.R / 100, m: s.m }); setTimeout(() => ping(f, .55), drop ? 170 : 620); setMode('bunch'); ask(s, true); refresh();
}
function giveBack(s) { s.gone = { far: true, x: W / 2, y: H + 700, rot: s.a * .5, r: FLOWERS[s.f].size * 1.6, len: FLOWERS[s.f].size * 7, m: s.m }; s.from = s.gone; s.p = 1; delete ses.says[s.s]; rec({ k: 'back', s: s.s }); ping(s.f, .22); if (sel === s) unselect(); refresh(); }
const alive = () => stems.filter(s => !s.gone);

/* ---------- 看花束：给哪一枝写句话 ---------- */
/** 名字短就直接叫名字，长了或者没写就说 TA */
const named = s => (ses.to && [...ses.to].length <= 4 ? s.replace(/ ?TA ?/g, ses.to) : s);
const PROMPTS = ['为什么是它', '它像 TA 的哪一点', '看到它想起什么', '想对 TA 说半句什么'];
function ask(s) { keepSay(); sel = s; $('say').value = ses.says[s.s] || ''; $('say').placeholder = named(PROMPTS[(s.s - 1) % PROMPTS.length]); note(); }
function keepSay() { if (!sel) return; const v = $('say').value.trim(); if (v) ses.says[sel.s] = v; else delete ses.says[sel.s]; }
function unselect(quiet) { sel = null; if (document.activeElement === $('say')) $('say').blur(); if (!quiet) note(); }
function note() { if (mode !== 'bunch') return; // 正在淡出去的字不换，换了就是一闪
  const n = alive().length; $('say').hidden = $('putBack').hidden = !sel; $('toWrap').hidden = n < 3; $('more').hidden = full(); $('more').classList.toggle('line', !sel && n >= 3); $('toWrap').classList.toggle('line', !!sel);
  $('nname').textContent = sel ? FLOWERS[sel.f].cn : n ? `${n} 枝` : '还没有花'; $('nline').textContent = sel ? named('写一句，TA 会在影片里看到。不写也行。') : n ? advise() || '点一枝写句话，拖动可以换位置。' : '回去挑一枝。';
}
function toRow() { keepSay(); setMode('row'); unselect(); poke(); refresh(); }
$('note').onsubmit = e => { e.preventDefault(); wake(); toRow(); };
$('putBack').onclick = () => { if (sel) { const s = sel; giveBack(s); } };
$('toBunch').onclick = () => { taken = -1; wake(); poke(); closeLook(); setMode('bunch'); unselect(); };

function advise() { // 店主的提醒：只看花束的搭配，不替人挑
  const n = alive().length, by = r => alive().filter(s => FLOWERS[s.f].role === r).length;
  if (n < 3) return `再挑 ${3 - n} 枝就能包起来。`;
  if (n >= 4 && !by('fill')) return '大花够了。配一两枝满天星或者尤加利，会松快一些。';
  if (n >= 5 && !by('line')) return '可以来一枝长的，比如大飞燕或者紫罗兰，把高度拉开。';
  if (n >= 4 && !by('main')) return '还缺一枝站中间的，看看芍药、玫瑰、绣球。';
  return '';
}
function refresh() { const n = alive().length; $('tip').textContent = n ? advise() : '左右滑着看，看中哪一枝就往上拎。'; $('toBunch').hidden = !n; $('toBunch').setAttribute('aria-label', `看看花束，现在 ${n} 枝`); label(true); note(); steps(); }
let shown = -1;
/** 换字：旧的淡下去，新的淡上来，不硬切。换得太勤的时候直接换 */
function swap(el, s) {
  if (el.textContent === s) return; const now = performance.now(), quick = now - (el.at ?? -1e4) < 260, had = el.textContent; el.at = now; el.ghost?.remove(); el.ghost = null;
  if (had && !quick && el.offsetParent && !matchMedia('(prefers-reduced-motion:reduce)').matches) { const g = (el.ghost = el.cloneNode(true)); g.removeAttribute('id'); g.setAttribute('aria-hidden', 'true'); const a = el.getBoundingClientRect(), b = el.offsetParent.getBoundingClientRect(); g.style.cssText = `position:absolute;margin:0;left:${a.left - b.left}px;top:${a.top - b.top}px;width:${a.width}px;pointer-events:none`; el.parentElement.append(g); const o = { duration: 180, easing: 'ease-in-out', fill: 'both' }; g.animate([{ opacity: 1 }, { opacity: 0 }], o).onfinish = () => g.remove(); el.animate([{ opacity: 0 }, { opacity: 1 }], { ...o, fill: 'none' }); }
  el.textContent = s;
}
function label(force) { const i = hop ? clamp(Math.round(target), 0, LAST) : centre(); if (i === shown && !force) return; shown = i; const f = FLOWERS[i]; swap($('fname'), f.cn); swap($('fline'), f.line); $('prev').disabled = i === 0; $('next').disabled = i === LAST; $('take').disabled = full(); $('scrub').value = i; $('scrub').setAttribute('aria-valuetext', `${f.cn}，第 ${i + 1} 种，共 ${FLOWERS.length} 种`); for (const d of [0, 1, -1]) art.loadBig(i + d); }

/* ---------- 色带：26 种花各裁一条，划到哪里就看哪一枝 ---------- */
const strip = $('strip'), sg = strip.getContext('2d'), img = image('img/band.webp').then(i => { petals = i; stripKey = ''; }, () => {}); let stripKey = '', petals = null; // 每种花最干净的一小片花瓣，40×132 一格
let hop = null, peak = 0; // hop：正从一枝跳到很远的另一枝；peak：色带上哪一格立着
function drawStrip() {
  const w = strip.clientWidth, h = strip.clientHeight, have = new Set(alive().map(s => s.f)), key = `${w}|${h}|${peak.toFixed(2)}|${[...have]}`; if (!w || key === stripKey) return; stripKey = key;
  const sw0 = Math.round(w * dpr), sh0 = Math.round(h * dpr); if (strip.width !== sw0 || strip.height !== sh0) { strip.width = sw0; strip.height = sh0; } sg.setTransform(dpr, 0, 0, dpr, 0, 0); sg.clearRect(0, 0, w + 1, h + 1); sg.imageSmoothingQuality = 'high'; const cw = w / FLOWERS.length, base = h - 9;
  FLOWERS.forEach((f, i) => { const g = Math.exp(-((i - peak) ** 2) / .55), hh = base * .52 + g * base * .48, z = Math.max(cw / 40, hh / 132), sw = cw / z, sh = hh / z; if (petals) sg.drawImage(petals, i * 40 + (40 - sw) / 2, (132 - sh) / 2, sw, sh, i * cw, base - hh, cw + .3, hh); if (have.has(i)) { sg.fillStyle = '#24261f'; sg.fillRect(i * cw + cw / 2 - 1.5, h - 5, 3, 3); } });
}
let press = null, tapAt = -1e4; // 点一下色带：翻到那一格，响那种花的音。按着划过去不出声
$('scrub').oninput = e => { wake(); poke(); if (performance.now() - tapAt > 300) target = +e.target.value; };
$('scrub').onpointerdown = e => { press = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
$('scrub').onpointermove = e => { if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press = null; };
$('scrub').onpointercancel = () => { press = null; };
$('scrub').onpointerup = e => { const p = press; press = null; if (p?.id !== e.pointerId || mode !== 'row') return; const b = strip.getBoundingClientRect(), i = clamp(Math.floor((p.x - b.left) / b.width * FLOWERS.length), 0, LAST); wake(); poke(); tapAt = performance.now(); target = i; ping(i, .4); };

/* ---------- 四步：随时能回去 ---------- */
const STEPS = ['shop', 'wrap', 'write', 'send'], tabs = [...document.querySelectorAll('#steps button')];
function steps() { const v = cur(), n = alive().length; $('count').textContent = n || ''; tabs.forEach(b => { const on = b.dataset.go === v; on ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); b.setAttribute('aria-disabled', b.dataset.go !== 'shop' && n < 3); }); }
tabs.forEach(b => (b.onclick = () => go(b.dataset.go)));
let going = false;
async function go(v) {
  const from = cur(); if (going || !STEPS.includes(from)) return; wake(); poke(); if (v !== 'shop' && alive().length < 3) { $('tip').textContent = `再挑 ${3 - alive().length} 枝就能包起来。`; return; }
  if (v === from) { if (v === 'shop' && mode !== 'row') toRow(); return; } going = true; keep(true);
  const b = $({ wrap: 'toWrite', write: 'toSend' }[from] ?? (mode === 'bunch' ? 'toWrap' : 'tip')), slow = setTimeout(() => b.id === 'tip' || flash(b, '马上就好', 0), 600); // 手机慢的时候，按下去也要有个回应
  try {
    if (from === 'shop') { keepSay(); unselect(true); closeLook(); ses.dur = Math.round(clock); await art.loadWraps(ses.paper, ses.ribbon); if (v !== 'send') { crinkle(.8, .1); if (pose && !never()) { const w = new Wrapping(styleOf()).finish(); w.slide = .5; art.drawBouquet(document.createElement('canvas').getContext('2d'), pose, alive(), { wr: w, paper: ses.paper, band: ses.ribbon, q: k * dpr, view: [x0, 0, x1, H] }); await settled(); } } }
    if (from === 'write') readCard(); if (from === 'send') { stopSound(); reel++; film = null; playing = false; }
    if (v === 'shop') { setMode('bunch'); view('shop'); refresh(); }
    if (v === 'wrap') { swatches('papers', art.PAPER_SET, 'paper', 'paperName'); swatches('ribbons', art.RIBBON_SET, 'ribbon', 'ribbonName'); view('wrap'); setTimeout(() => { for (const p in art.PAPER_SET) if (!art.PAPER_SET[p].old) art.loadWraps(p, ses.ribbon, true).catch(() => {}); }, 3600); } // 等这张包完再备别的，不抢
    if (v === 'write') { $('cardTo').textContent = ses.to ? `${ses.to}：` : ''; $('card').value = ses.card; $('from').value = ses.from; crinkle(.4, .05); view('write'); grow(); fitFrom(); Take.of(styleOf()).prepare().catch(() => {}); } // 影片里包装那几秒，写字的时候就先算着
    if (v === 'send') { ses.hide ??= defaultHidden(ses); hesList(); $('msg').textContent = ''; $('sendHead').textContent = `${ses.to || 'TA '}会收到这个。`; $('hesFor').textContent = named('给 TA 看哪些犹豫'); for (const f of ['export', 'sheet']) import(`./${f}.js`).catch(() => {}); $('share').textContent = canShare ? `发给${ses.to || ' TA'}` : `复制链接，发给${ses.to || ' TA'}`; stems = alive(); await preview(); if (film) { sheetBox(); film.draw(off.getContext('2d', { alpha: false }), filmT, {}); await settled(); for (const t of cues(film).slice(0, 4)) { dress(film, t); await settled(); } film.seen = film.cue = 1e3; filmLast = performance.now(); } fhNow = 0; view('send'); }
    clearTimeout(slow); unsay(b);
  } catch (e) { console.warn(e); clearTimeout(slow); if (cur() === 'shop') note(); if (b.id === 'tip') b.textContent = '没有取到，再点一次。'; else flash(b, '没有取到，再点一次', 4000); } finally { going = false; }
}

/* ---------- 留稿：挑到一半来电话、切去微信、刷新一下，花都还在。只存在自己这台手机上 ---------- */
const DRAFT = 'yizhi-draft'; let keepT = 0;
function keep(now) {
  clearTimeout(keepT); if (now !== true) { keepT = setTimeout(keep, 500, true); return; }
  if (!STEPS.includes(cur()) || !ses.ev.some(e => e.k === 'put')) return; if (cur() === 'write') readCard(); keepSay();
  try { alive().length ? localStorage.setItem(DRAFT, JSON.stringify({ at: Date.now(), clock: Math.round(clock), nextId, f: centre(), view: cur(), ses })) : localStorage.removeItem(DRAFT); } catch {}
}
function draft() { // 两周以内、现在还认得的才算
  try { const d = JSON.parse(localStorage.getItem(DRAFT)), s = d.ses; if (art.PAPER_SET[s.paper]?.old) s.paper = 'curl'; return Date.now() - d.at < 12096e5 && s.v === 3 && s.ev.every(e => !(e.f > LAST)) && art.PAPER_SET[s.paper] && art.RIBBON_SET[s.ribbon] && S.stemsAt(s.ev).length ? d : null; } catch { return null; }
}
addEventListener('pagehide', () => keep(true)); document.addEventListener('visibilitychange', () => document.hidden && keep(true)); document.addEventListener('input', () => keep());

/* ---------- 手机的返回键：回上一步，不是离开 ---------- */
let popping = false; const wait = ms => new Promise(r => setTimeout(r, ms));
function mark(v) { if (!popping && history.state?.v !== v) history[history.state?.v ? 'pushState' : 'replaceState']({ v }, ''); }
addEventListener('popstate', async e => {
  const v = e.state?.v; if (!v) return; while (going) await wait(50); const from = cur(); popping = true;
  try {
    if (STEPS.includes(v) && STEPS.includes(from)) await go(v);
    else if (v === 'door' && from === 'shop' && mode !== 'row') { toRow(); history.pushState({ v: 'shop' }, ''); } // 正看着花束或铺开的花：先回到那一排
    else if (v === 'door' && from !== 'door') { keep(true); if (from === 'shop') { unselect(); closeLook(); } stopSound(); reel++; film = gift = peel = tug = null; playing = false; atDoor(); }
    if (history.state?.v !== cur()) history.replaceState({ v: cur() }, '');
  } finally { popping = false; }
});

/* ---------- 手势 ---------- */
const hitStem = (x, y) => { const P = bunchP; let best = null; for (const s of alive()) { const [hx, hy] = art.headAt(s), d = Math.hypot((x - P.x) / P.z - hx, (P.y - y) / P.z - hy) / FLOWERS[s.f].size; if (d < 1.05 && (!best || d < best.d)) best = { d, s }; } return best?.s; };
const gridBox = () => [wide() ? x0 + vw * .06 / k : 0, wide() ? x1 - vw * .06 / k : W, wide() ? 225 : 170, wide() ? H - Math.max(240, (vh * .045 + 90) / k) : footTop() - 20];
const indexAt = x => clamp(Math.round((hop ? hop.b : pos) + (x - art.ROW.cx) / GAP / (x < art.ROW.cx ? art.ROW.left : 1)), 0, LAST);
let ptr = null; // 台面上一次只认一根手指：第二根碰上来不算，右键也不算
cv.addEventListener('pointerdown', e => {
  if (e.button > 0 || (ptr !== null && !e.isPrimary)) return; if (ptr !== null) release({ type: 'pointercancel' }); ptr = e.pointerId;
  wake(); poke(); const v = cur(); const [x, y] = toStage(e);
  if (v === 'gift') { if (peel) return grab(e); strum = true; return tapGift(e); } if (inWrap(v) && pose) return touchWrap(e, x, y); if (v !== 'shop') return; if (document.activeElement === $('say')) $('say').blur();
  const s = mode === 'bunch' ? hitStem(x, y) : null; drag = { id: e.pointerId, x, y, x0: x, y0: y, pos0: target, s, mode: mode === 'row' ? 'row?' : mode === 'all' ? 'all' : s ? 'stem?' : 'void', lx: x, v: 0, far: 0 }; cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== ptr) return; const [x, y] = toStage(e); if (cur() === 'gift') { if (tug) return pull(e); if (strum) tapGift(e, true); return; } if (wrapPtr === e.pointerId) return moveWrap(x, y); if (!drag || e.pointerId !== drag.id) return; poke(); const dx = x - drag.x0, dy = y - drag.y0;
  if (drag.mode === 'row?') {
    if (dy < -26 && -dy > Math.abs(dx) * 1.15) { const i = indexAt(drag.x0); if (full()) { drag.mode = 'off'; $('tip').textContent = `一束最多 ${S.MAX_STEMS} 枝。想换的话，先放回去一枝。`; return; } drag.mode = 'held'; target = i; const p = art.rowPose(i, pos, rowTop(), rowBottom()); held = { f: i, ...p, p0: { ...p }, dx: p.x - x, dy: p.y - y, from: 'row', t: clock, q: 0 }; document.body.classList.add('held'); ping(i, .28); }
    else if (Math.abs(dx) > 14) { drag.mode = 'row'; drag.x0 += Math.sign(dx) * 14; }
  }
  if (drag.mode === 'stem?' && Math.hypot(dx, dy) > 16) { const s = drag.s, P = bunchP, q = art.poseIn(s); keepSay(); drag.mode = 'held'; held = { f: s.f, x: P.x + q.x * P.z, y: P.y + q.y * P.z, rot: q.rot, r: q.r * P.z, len: q.len * P.z, m: s.m, from: 'stem', s, t: clock, q: 1 }; held.dx = held.x - x; held.dy = held.y - y; s.out = true; if (sel) { document.body.classList.add('held'); unselect(true); } }
  if (drag.mode === 'void' && Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 1.4) { drag = null; return toRow(); }
  if (drag.mode === 'row') { target = clamp(drag.pos0 - (x - drag.x0) / GAP * 1.18, -.3, LAST + .3); drag.v = lerp(drag.v, (x - drag.lx) / GAP, .4); drag.lx = x; }
  if (drag.mode === 'held') { drag.x = x; drag.y = y; drag.far = Math.max(drag.far, drag.y0 - y); if (held.from === 'row' && drag.far > 210 && mode === 'row') { closeLook(); setMode('bunch'); unselect(); } }
});
function release(e) {
  if (wrapPtr !== null) { wrapPtr = null; hand = null; cv.classList.remove('grab'); wr.drop(); return; }
  strum = false; if (tug) return letGo(); if (!drag) return; const d = drag; drag = null; document.body.classList.remove('held');
  if (d.mode === 'row') target = clamp(Math.round(target - d.v * 5), 0, LAST);
  else if (d.mode === 'row?') { target = indexAt(d.x0); }
  else if (d.mode === 'all' && Math.hypot(d.x - d.x0, d.y - d.y0) < 30) { let best = null; FLOWERS.forEach((f, i) => { const g = art.gridCell(i, ...gridBox()), q = Math.hypot((d.x0 - g.x) / g.w, (d.y0 - g.y) / g.h); if (q < .75 && (!best || q < best.q)) best = { q, i }; }); if (best) { ping(best.i, .4); pos = target = best.i; label(true); setMode('row'); } }
  else if (d.mode === 'stem?') { ping(d.s.f, .3); ask(d.s); }
  else if (d.mode === 'void') unselect();
  else if (d.mode === 'held' && held) {
    const h = held, y = h.y; held = null; if (h.s) delete h.s.out; const inside = mode === 'bunch' && y < bunchP.y + 40;
    if (h.s) { if (inside) { Object.assign(h.s, fromPoint(h.x, h.y)); round(h.s); rec({ k: 'move', s: h.s.s, a: h.s.a, r: h.s.R / 100 }); setTimeout(() => ping(h.f, .34), 150); h.s.drop = dropOf(h); h.s.h = null; h.s.p = 1; note(); } else giveBack(h.s); }
    else if (inside && e?.type !== 'pointercancel') { const pl = fromPoint(h.x, h.y); put(h.f, pl, { x: h.x, y: h.y, rot: h.rot, r: h.r, len: h.len, m: h.m }, h.m, h.q > .97 ? dropOf(h) : null); }
    else { if (d.far > 150 && clock - h.t > 500) { closeLook(); rec({ k: 'leave', f: h.f, d: Math.round(clock - h.t) }); } back = { ...h, q: 0 }; setMode('row'); }
  }
}
/** 松手那一刻，手里这枝在哪、多快、多高 */
const dropOf = h => ({ h: [(h.x - bunchP.x) / bunchP.z, (bunchP.y - h.y) / bunchP.z], v: [(h.vx ?? 0) / bunchP.z * .5, -(h.vy ?? 0) / bunchP.z * .5], z: h.hz ?? 0, nd: h.nd, nw: h.nw, pose: Number.isFinite(h.rot * (h.full ?? h.len)) ? { x: (h.x - bunchP.x + (h.b ?? 0)) / bunchP.z, rot: h.rot, len: (h.full ?? h.len) / bunchP.z } : null });
/* 包装这一屏：折纸、拨丝带、碰花 */
let wrapPtr = null; const inBunch = (x, y) => [(x - pose.x) / pose.z, (pose.y - y) / pose.z];
function touchWrap(e, x, y) { const [bx, by] = inBunch(x, y); if (Math.abs(bx) > 640 || by > 1000 || by < -680) return; if (document.activeElement?.blur) document.activeElement.blur(); wrapPtr = e.pointerId; cv.setPointerCapture(e.pointerId); const what = wr.touch(bx / 100, by / 100); cv.classList.add('grab'); if (!what) moveWrap(x, y); else if (what === 'fold') crinkle(.3, .05); }
function moveWrap(x, y) { const [bx, by] = inBunch(x, y); if (wr.grab || wr.pull) wr.drag(bx / 100, by / 100); else hand = { x: bx, y: by, r: 74 }; }
let back = null; // 拎起来又放下的那枝，自己躺回原处
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (e.pointerId === ptr) { ptr = null; release(e); } });
cv.addEventListener('wheel', e => { if (cur() !== 'shop' || mode !== 'row') return; e.preventDefault(); poke(); wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(wheel) > 60) { step(Math.sign(wheel)); wheel = 0; } }, { passive: false });
const step = d => { poke(); target = clamp(Math.round(target) + d, 0, LAST); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
$('take').onclick = () => { if (full() || mode !== 'row') return; wake(); poke(); const i = clamp(Math.round(target), 0, LAST); if (hop) { pos = i; hop = null; } ping(i, .28); put(i, spot(i), art.rowPose(i, pos, rowTop(), rowBottom())); };
$('all').onclick = () => { wake(); closeLook(); crinkle(.5, .03); setMode('all'); }; $('unspread').onclick = () => { setMode('row'); poke(); };
addEventListener('keydown', e => {
  if (cur() !== 'shop') return; if (e.key === 'Escape') return mode === 'row' ? 0 : toRow(); if (/INPUT|TEXTAREA|BUTTON/.test(e.target.tagName) && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; if (/INPUT/.test(e.target.tagName) || mode !== 'row') return;
  if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('take').click(); }
});

/* ---------- 每一帧 ---------- */
let film = null, filmT = 0, filmLast = 0, playing = false, tune = null, off = null, giftSel = null, ended = 0, pose = null, dt = 1 / 60, frameAt = 0;
const glide = (p, v, b, w = 8.5) => { const y = p - b, c = v + w * y, e = Math.exp(-w * dt); return [b + (y + c * dt) * e, (v - w * c * dt) * e]; }; // 慢慢起步、慢慢停：整束花要挪位置时用，不猛地一动
const to = (v, x, s) => lerp(v, x, 1 - Math.exp(-dt * s)); // 不管屏幕多少帧，走得一样快
/** 点中的那朵慢慢抬起来，换了别的就慢慢落回去，不一下子跳。L 里记着每一枝抬了几成 */
const rise = new Map(), giftRise = new Map(), rising = (L, id, s) => { if (id !== undefined && !L.has(id)) L.set(id, 0); for (const [n, q] of L) { const v = to(q, n === id ? 1 : 0, s); n !== id && v < .004 ? L.delete(n) : L.set(n, v); } return L.size ? L : null; };
/* 换到完全不同的一屏时，旧画面慢慢淡掉，不硬切（硬切像闪了一下） */
let ghost = null, ghostQ = 1;
function soften() { if (!cv.width) return; ghost ??= document.createElement('canvas'); ghost.width = cv.width; ghost.height = cv.height; ghost.getContext('2d', { alpha: false }).drawImage(cv, 0, 0); ghostQ = 0; }
/* 新画面的头一两帧，手机要现备贴图，会卡一下。淡入淡出要是这时候就开始，时间全耗在卡顿里，看着就是突然一闪。所以先盖着旧画面，等画稳了再淡 */
function frame(now) {
  const gap = now - frameAt; requestAnimationFrame(frame); scene(now); if (turn) { turn.all++; if (gap < 110) turn.n++; else { turn.n = 0; turn.need = 10; } if (turn.n >= turn.need || turn.all > 24 || now - turn.t > 1800) { /* 卡过一下，后面多半还有一下，多等几帧 */ turn = null; document.body.dataset.view = at; document.body.classList.remove('turning'); } } if (ghostQ >= 1) return;
  if (!turn) ghostQ = Math.min(1, ghostQ + dt / .42); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = Math.min(.992, 1 - easeInOut(ghostQ)); /* 完全盖死的话浏览器会跳过底下那层，等淡开才画，又卡一下 */ cx.drawImage(ghost, 0, 0, cv.width, cv.height); cx.globalAlpha = 1; if (ghostQ === 1) ghost.width = ghost.height = 1;
}
function scene(now) {
  tick(now); if (!playing) sounding(); if (sharp > 2 && vw < 900) { const d = now - frameAt; slow = d > 200 ? slow : lerp(slow, d, .04); if (slow > 42) { sharp = 2; slow = 0; layout(); } } dt = Math.min(.05, (now - frameAt) / 1000 || 1 / 60); frameAt = now; const t = now / 1000, v = cur();
  if (film && (v === 'send' || v === 'gift')) return playFilm(now); art.drawTable(cx); if (v === 'load') return; setStage(cx);
  if (v === 'door') { doorQ = to(doorQ, 1, 2.2); const w = wide(), s = w ? Math.min(1.35, H / 1050, (vw * .655 - document.querySelector('.fill span').getBoundingClientRect().right - 24) / k / 460, (vw * .345 - 16) / k / 448) : Math.min(1.02, (footTop() - 150) / 760), x = w ? sideX() - 460 * s : 76 - 14 * s, y = w ? H / 2 - 330 * s : Math.max(96, (footTop() - 640 * s) * .42); art.drawLogo(cx, x, y + (1 - ease(doorQ)) * 60, s, { t, alpha: ease(doorQ) }); return art.drawLight(cx, H, { x0, x1 }); }
  shopFrame(now, t, v);
}
let doorQ = 0, warmed = '';
/** 画面现在是不是正在动：是的话，后台备料先让一让 */
watch(() => !!(drag || held || back || hop || swapTo || wr.off || wr.busy || playing || Math.abs(pos - target) > .004 || (cam > .003 && cam < .997) || stems.some(s => s.p < 1)));
async function warmWraps(key) { // 花备好了，再备包装：先备现在用的这种，一种一种来
  for (const p of new Set([ses.paper, ...Object.keys(art.PAPER_SET).filter(p => !art.PAPER_SET[p].old)])) { await quiet(); if (warmed !== key || cur() !== 'shop') return; await art.loadWraps(p, ses.ribbon, true).catch(() => {}); }
}
async function warmUp() { // 进店以后趁空闲备好：先是眼前几枝花，再是现在用的这张纸，再是远处的花，最后是别的纸
  const key = `${vw}x${vh}`; if (warmed === key) return; warmed = key; const left = new Set(FLOWERS.keys()), on = () => warmed === key && cur() === 'shop'; await wait(500); await quiet(); let paper = false; if (on() && !stems.length) dryRun(centre());
  while (left.size) {
    await quiet(); if (!on()) { if (warmed === key) warmed = ''; return; } if (!paper && (mode !== 'row' || left.size < FLOWERS.length - 5)) { paper = true; await art.loadWraps(ses.paper, ses.ribbon, true).catch(() => {}); continue; } await wait(mode === 'row' ? 40 : 200); if (drag || mode !== 'row') continue;
    const i = [...left].reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a)); left.delete(i); art.warm(i, rowTop(), rowBottom());
  }
  warmWraps(key);
}
/** 悄悄画一束，谁也看不见 */
function dryRun(f) { const ls = [-.5, -.2, .1, .35, .6, -.35, 0, .25, -.65].map((a, i) => ({ s: 1e6 + i, f, a, R: 320 + i % 3 * 110, m: art.mirrorFor(f, a), p: i ? 1 : .9, from: { x: W / 2, y: H * .4, rot: 0, r: 200, len: 900, m: false } })); art.rehearse(art.fit(ls, false, wide() ? 110 : 150, (wide() ? H - 110 : footTop()) - 50, { max: 1.34 }), ls, { q: k * dpr, view: [x0, 0, x1, H] }); }
/** 松了手：从手指那个速度接着走，越走越慢，正好停住，不冲过头 */
function coast() {
  const w = 14, y = pos - target; if (run * y < 0) run = clamp(run, -w * Math.abs(y), w * Math.abs(y)); const c = run + w * y, e = Math.exp(-w * dt); pos = target + (y + c * dt) * e; run = (run - w * c * dt) * e;
  if (Math.abs(pos - target) < .00012 && Math.abs(run) < .004) { pos = target; run = 0; }
}
function shopFrame(now, t, v) {
  const shop = v === 'shop', ls = alive(), e0 = cam < .02, at = wide() ? { x: sideX() } : {}; art.ROW.cx = wide() ? sideX() : W / 2; art.ROW.left = wide() ? 2.6 : 1; if (shop && mode === 'row') drawStrip();
  if (shop) {
    warmUp(); const free = drag?.mode !== 'row' && !held, near = clamp(Math.round(target), 0, LAST); let gone = 0;
    if (hop) { const h0 = hop.at(hop.q); hop.q = free ? Math.min(1, hop.q + dt / hop.s) : 1; gone = hop.at(hop.q) - h0; if (hop.q === 1) { pos = hop.b; hop = null; run = 0; } }
    else if (!(free && mode === 'row' && (hop = art.hopOf(pos, near, wide() ? 1 : 0)))) { const p0 = pos; if (drag?.mode === 'row') { pos = to(pos, target, 26); run = (pos - p0) / dt; } else coast(); gone = pos - p0; }
    peak = to(peak, hop ? target : pos, hop ? 13 : 30); vel = lerp(vel, gone / dt, .2); label(); enter = to(enter, 1, 2.6);
    const i = centre(), still = mode === 'row' && !hop && Math.abs(pos - i) < .12 && !held; if (still && i !== lookAt) { closeLook(); lookAt = i; lookFrom = clock; } else if (!still && lookAt >= 0 && i !== lookAt) closeLook(); if (still && clock - lookFrom > 300) art.handy(i, () => art.mirrorFor(i, spot(i).a), f => stems.some(s => s.f === f));
    if (mode === 'row') footTopRow = footTop(); if (!held) { const b = art.fit(ls, false, wide() ? 110 : 150, wide() ? H - 110 : (mode === 'bunch' ? footTop() : H - 660) - 50, { max: 1.34, ...at }); if (e0) { bunchP = b; bunchV = [0, 0]; } else { const [y, vy] = glide(bunchP.y, bunchV[0], b.y), [z, vz] = glide(bunchP.z, bunchV[1], b.z); bunchP = { x: b.x, y, z }; bunchV = [vy, vz]; } } else bunchV = [0, 0];
  }
  const camT = shop && mode !== 'bunch' ? 0 : 1; cam = clamp(camT, cam - dt / .76, cam + dt / .76); grid = to(grid, shop && mode === 'all' ? 1 : 0, 4.6); if (grid < .002) grid = 0; if (grid > .998) grid = 1;
  for (const s of stems) if (s.gone) s.p -= dt * 1.9; else if (s.p < 1) s.p = Math.min(1, s.p + dt * 1.02); if (stems.some(s => s.gone && s.p <= 0)) stems = stems.filter(s => !(s.gone && s.p <= 0)); const lift = rising(rise, sel?.s, 8);
  /* 一排花 */
  const e = ease(cam), dy = e * (H + 260) + (1 - ease(enter)) * 380, box = gridBox();
  if (e < .999 && shop) art.drawRow(cx, pos, rowTop(), rowBottom(), { hop, x0, x1, dy, grid, gridBox: box, tilt: clamp(vel * .012, -.07, .07), skip: held?.from === 'row' ? held.f : back ? back.f : mode === 'bunch' ? taken : -1, big: Math.abs(vel) < 9 });
  if (back) { back.q = Math.min(1, back.q + dt * 2.2); const q = easeInOut(back.q), p = art.rowPose(back.f, pos, rowTop(), rowBottom()), r = lerp(back.r, p.r, q); art.drawLying(cx, back.f, lerp(back.x, p.x, q), lerp(back.y, p.y, q) + dy * q, lerp(back.rot, p.rot, q), { r, len: Math.round(lerp(back.len / back.r, p.len / p.r, q) * 8) / 8 * r, m: p.m, up: (1 - q) * .6 * ease(back.up ?? 1) }); if (back.q >= 1) back = null; }
  /* 花束 */
  let P; if (shop) P = art.mixPose({ ...MINI, y: MINI.y + easeInOut(grid) * (wide() ? 760 : -520) }, bunchP, e);
  else if (wide()) P = art.fit(ls, ses.paper, 70, H - 70, { max: 1.04, ...at }); else { const f = footTop(); P = v === 'wrap' ? art.fit(ls, ses.paper, 130, f - (vw < 380 ? Math.max(74, 42 / k) : 74), { max: 1 }) : art.fit(ls, ses.paper, 130, Math.max(f + 90, H * .36), { max: .8 }); }
  if (!shop) { pose = pose ? { x: to(pose.x, P.x, 4.2), y: to(pose.y, P.y, 4.2), z: to(pose.z, P.z, 4.2) } : P; P = pose; } else pose = P;
  if (shop) hand = null; if (shop && e < .02) { tieP = null; tieA = [0, 0]; } if (held && drag) carry();
  wrapStep(v, stems, P, t); foldHint(v);
  const near = held && drag ? ease(art.seg(held.q, .72, .97)) : 0, hv = near > 0 ? { ...held.at, s: held.s?.s ?? nextId, vary: held.from === 'stem' ? 1 : near, f: held.f, m: held.m, x: (held.x - P.x) / P.z, y: (held.y - P.y) / P.z, rot: held.rot, r: held.r / P.z, len: (held.full ?? held.len) / P.z, bend: { d: held.b / P.z }, hz: held.hz, nd: held.nd, alpha: Math.min(1, near * 2) } : null;
  const took = art.drawBouquet(cx, P, stems.filter(s => !s.out), { t, sway: .4, wr, tone, rib, paper: worn, band: ses.ribbon, lift, q: k * dpr, view: [x0, 0, x1, H], held: hv });
  if (held && drag && !(took && near >= 1)) art.drawLying(cx, held.f, held.x, held.y, held.rot, { r: held.r, len: held.len, m: held.m, up: .6 * ease(held.up ?? 1), big: true, bend: { d: held.b }, alpha: took ? 1 - clamp(near * 2 - 1) : 1 });
  art.drawLight(cx, H, { x0, x1 });
}

/** 手里拎着的一枝：跟着手指走，花茎慢半拍，花头跟着点；到了花束上面，花茎自己对准扎口 */
function carry() {
  held.q = held.from === 'stem' ? 1 : to(held.q, mode === 'bunch' ? 1 : 0, 6); if (held.q > .995) held.q = 1; const q = ease(held.q), f = FLOWERS[held.f], pl = (held.at = fromPoint(drag.x + held.dx, drag.y + held.dy)), a = art.turnFor(f, held.m, pl.a, pl.R), p0 = held.p0 ?? held, r = lerp(p0.r, f.size * bunchP.z * 1.08, held.from === 'stem' ? 1 - Math.exp(-dt * 10) : q), full = lerp(p0.len / p0.r, (pl.R + art.TAIL) / f.size, q), ratio = Math.round(full * 8) / 8; held.dx = to(held.dx, 0, held.q > .5 ? 7 : 0); held.dy = to(held.dy, -40, held.q > .5 ? 7 : 0); held.hz = to(held.hz ?? 0, 120, 9);
  held.up = Math.min(1, (held.up ?? 0) + dt * 4); const lx = held.x, ly = held.y; held.x = to(held.x, drag.x + held.dx, 24); held.y = to(held.y, drag.y + held.dy, 24); held.rot = to(held.rot, lerp(p0.rot, a, q), 12); held.r = r; held.len = ratio * r; held.full = full * r; const w = 11, vx = (held.x - lx) / dt, vy = (held.y - ly) / dt; nod(held, (vx - (held.vx ?? vx)) / bunchP.z, -(vy - (held.vy ?? vy)) / bunchP.z, dt); held.vx = vx; held.vy = vy;
  const side = clamp(-(vx * Math.cos(held.rot) + vy * Math.sin(held.rot)) * .042, -.18 * held.len, .18 * held.len); held.bv = (held.bv ?? 0) + (w * w * (side - (held.b ?? 0)) - 2 * .62 * w * (held.bv ?? 0)) * dt; held.b = clamp((held.b ?? 0) + held.bv * dt, -.3 * held.len, .3 * held.len); // 手捏着花头，花茎慢半拍
}

/* ---------- 影片播放 ---------- */
let fhNow = 0, boxKey = '';
const ICON = { play: 'M17 12v24l20-12z', again: 'M35 24a11 11 0 1 1-4-8.5M31.5 8v8h-8' };
function playBox(x, y, w, h) { // 影片上盖一个看不见的按钮：点一下停，再点接着放
  const s = playing ? '' : filmT >= film.dur ? 'again' : 'play', key = [x, y, w, h].map(Math.round) + s, b = $('play'); b.style.setProperty('--p', clamp(filmT / film.dur)); if (key === boxKey) return; boxKey = key;
  Object.assign(b.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); b.dataset.s = s; b.setAttribute('aria-label', s === 'again' ? '再放一遍' : s ? '接着放' : '暂停'); if (s) b.querySelector('path').setAttribute('d', ICON[s]);
}
$('play').onclick = () => { wake(); if (!film) return; if (playing) { playing = false; stopSound(); } else if (filmT >= film.dur) preview(); else { tune = ac ? music.player(ac, film.score, filmT) : null; playing = true; filmLast = performance.now(); } };
/** 送出页上那张影片放在哪、多大，顺手把画它的画布备好 */
function sheetBox() {
  const side = wide(), top = side ? vh * .07 : 62, room = side ? vh * .86 : Math.max(130, document.querySelector('#send .foot').getBoundingClientRect().top - top - 26), q = Math.min(1, room * dpr / 1920), w = Math.round(1080 * q), h = Math.round(1920 * q);
  off ??= document.createElement('canvas'); if (off.width !== w || off.height !== h) { off.width = w; off.height = h; } return { side, top, room };
}
/** 换到新的一屏以前，先在看不见的地方画一遍：头一次画要顿一下，顿在换之前，别顿在正动着的时候 */
const settled = () => new Promise(r => { const t = setTimeout(r, 400); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
/** 影片里头一次画到某些花、纸，要顿一下。趁还没开始放，先在一张看不见的小画布上把那几处各画一遍 */
let stage = null; const cues = ({ T }) => [T.out + .8, T.out + 1.7, T.out + 2.6, T.rew + .6, T.rew + 1.2, T.pick + .6, T.pick + 1.2, T.wrap + .3, T.wrap + 1, T.hero, T.card + .6];
function cueUp() { const k = film.seen ??= 0; if (k < film.cast.length * 2) { film.seen++; if (k % 2 === 0) art.touch(...film.cast[k / 2]); return; } const n = film.cue ??= 0, i = n / 6, list = cues(film); if (n % 6 === 0 && i > 2 && !film.set()) return; film.cue++; if (n % 6 === 0 && i < list.length) dress(film, list[i]); } // 头三处只要花到了就能画，后面的要等包装那几秒也算好
function dress(f, t) { stage ??= document.createElement('canvas'); const h = 480, w = Math.round(h * cv.width / cv.height); if (stage.width !== w) { stage.width = w; stage.height = h; } f.draw(stage.getContext('2d', { alpha: false }), Math.min(t, f.dur), { label: false, wide: cur() === 'gift' && wide() }); }
function playFilm(now) {
  awake('film', playing);
  const step = Math.min(.1, (now - filmLast) / 1000); filmLast = now;
  if (playing && filmT > film.T.rew - .15 && !film.set()) { if (!film.hold) { const f = film; f.hold = true; stopSound(); f.full().catch(() => setTimeout(() => (f.hold = false), 2000)); } } // 花还没到齐，或者包装那几秒还没算好：花束先停在这儿，好了再往下放
  else if (playing) { // 有声音时跟着声音的时钟走，没有就按真实时间走
    film.hold = false; if (ac && tune?.ctx !== ac) tune = music.player(ac, film.score); const on = sounding(); // 影片自己往前走；声音的时钟真的在走时才跟着它对齐
    if (tune && on) { tune.t0 ??= ac.currentTime - filmT + .05; const at = filmT + step, off = ac.currentTime - tune.t0 - at; if (off < -.25) tune.t0 = ac.currentTime - at; filmT = off > .25 ? at + off : off < -.25 ? at : Math.max(filmT, at + off * .08); tune.pump(filmT); } else filmT += step; // 声音的时钟是一格一格跳的，直接照它走画面会一顿一顿：画面自己匀着走，慢慢往声音上靠
    if (cur() === 'gift' && filmT > film.T.tail + .8 && $('giftEnd').hidden) endGift();
    if (filmT >= film.dur) { playing = false; filmT = film.dur; }
  }
  const live = filmT >= film.dur, tt = live ? film.dur + (now - (ended ||= now)) / 1000 : ((ended = 0), filmT), o = { live, lift: rising(giftRise, giftSel?.s, 9) };
  if (cur() === 'gift') { cx.setTransform(1, 0, 0, 1, 0, 0); film.draw(cx, tt, { ...o, label: false, wide: wide(), room: giftRoom }); if (peel) { drawPeel(now); if (peel && !peel.go) { if (film.cue === undefined) art.ample(cv.width * 1.2, cv.height * .8); cueUp(); } } return; }
  if (playing && filmT < film.T.rew - .3) cueUp(); const { side, top, room } = sheetBox(); fhNow = fhNow ? to(fhNow, room, 9) : room;
  const fh = fhNow, fw = fh * 9 / 16, x = (side ? vw * .655 : vw / 2) - fw / 2, y = top; playBox(x, y, fw, fh);
  film.draw(off.getContext('2d', { alpha: false }), tt, o);
  art.drawTable(cx); cx.setTransform(dpr, 0, 0, dpr, 0, 0); for (const [b, oy, a] of [[60, 26, .26], [16, 7, .24], [3, 1.5, .3]]) { cx.save(); cx.shadowColor = `rgba(46,38,52,${a})`; cx.shadowBlur = b * dpr; cx.shadowOffsetX = oy * .5 * dpr; cx.shadowOffsetY = oy * dpr; cx.fillStyle = '#ccc'; cx.fillRect(x, y, fw, fh); cx.restore(); } cx.drawImage(off, x, y, fw, fh); // 像一张刚洗出来的照片，放在台面上
}
let reel = 0; // 第几卷：等花到齐的时候人可能已经走开，或者又改了，那就不放了
async function startFilm(s) { stopSound(); const n = ++reel, f = buildFilm(s); await f.full(); if (n !== reel) return false; if (film && /send|gift/.test(cur())) soften(); film = f; filmT = 0; giftSel = null; tune = ac ? music.player(ac, f.score) : null; playing = true; filmLast = performance.now(); return true; }
function stopSound() { tune?.stop(); tune = null; awake('film', false); }

/* ---------- 包花、写卡片 ---------- */
function swatches(id, set, key, nameId) {
  const name = o => `${o.cn}${o.mat ?? '真丝带'}`; $(nameId).textContent = name(set[ses[key]]); const say = () => { const own = art.tieOf(ses.paper, '') === 'cord'; $('ribbonName').closest('fieldset').disabled = own; $('ribbonName').textContent = own ? '这张纸自带白棉绳' : `${art.RIBBON_SET[ses.ribbon].cn}真丝带`; }; say(); // 卷边白纸自己带绳子，丝带那排先放一放
  $(id).replaceChildren(...Object.entries(set).filter(([, o]) => !o.old).map(([v, o]) => { const l = document.createElement('label'), r = document.createElement('input'), i = document.createElement('i'); r.type = 'radio'; r.name = key; r.value = v; r.checked = ses[key] === v; r.setAttribute('aria-label', o.cn); i.style.backgroundImage = `url(img/wrap/sw-${v}.webp)`; r.onchange = async () => { wake(); const was = styleOf(); try { await art.loadWraps(key === 'paper' ? v : ses.paper, key === 'ribbon' ? v : ses.ribbon); } catch (e) { console.warn(e); if (r.checked) { $(id).querySelector(`[value=${ses[key]}]`).checked = true; $(nameId).textContent = '没有取到，再点一次'; } return; } if (!r.checked) return; ses[key] = v; $(nameId).textContent = name(o); say(); const st = styleOf(); if (key === 'paper' && st !== was) { swapTo = st; wr.undo(); } else if (key === 'paper') { wr.kick('L', -2.2); wr.kick('R', -2.6); } else wr.flick(); crinkle(key === 'paper' ? .7 : .25, key === 'paper' ? .08 : .03); }; l.append(r, i); return l; }));
}
let hintKey = '', hintAt = 0; // 桌上那句提示：该折哪边、丝带能拨
function foldHint(v) { if (v !== 'wrap') { hintKey = ''; return; } const n = wr.next, k = n || (wr.done && wr.byHand && !hintAt ? 'pull' : wr.sig >= 0 && hintAt ? 'pull' : ''); if (k === hintKey) return; hintKey = k; if (k === 'pull') hintAt = 1; $('foldTip').textContent = k === 'L' ? '把左边的纸折过来。' : k === 'R' ? '再折右边。' : k === 'pull' ? (never() ? '花可以碰一碰。' : `${styleOf() === 'curl' ? '绳子' : '丝带'}可以拉一拉，花也能碰。`) : ''; }
$('toWrap').onclick = () => go('wrap'); $('toWrite').onclick = () => go('write'); $('toSend').onclick = () => go('send');
const grow = () => { const c = $('card'); c.style.height = 'auto'; c.style.height = `${c.scrollHeight}px`; }; $('card').oninput = grow;
const fitFrom = () => { const e = $('from'), s = e.style; s.fontSize = ''; const q = e.clientWidth / e.scrollWidth; if (q < 1) s.fontSize = `${parseFloat(getComputedStyle(e).fontSize) * q * .97}px`; }; $('from').oninput = fitFrom; // 名字长就写小一点
const readCard = () => { ses.card = $('card').value.trim(); ses.from = $('from').value.trim(); };

/* ---------- 发送 ---------- */
const outgoing = () => { // 送出去的只有对方该看到的：关掉的犹豫、没列出来的停留，影片和链接里都不留
  const drop = new Set(ses.hide || []), all = hesitations(ses), keep = new Set(all.filter(h => !drop.has(h.i)).flatMap(h => h.idx)), dead = new Set(all.filter(h => h.kind === 'back' && drop.has(h.i)).map(h => h.s));
  const last = new Map(); ses.ev.forEach((e, i) => { if (e.k === 'move') last.set(e.s, i); }); // 来回摆了很多次的，只记最后站在哪，链接才不会太长
  return { ...ses, hide: [], ev: ses.ev.filter((e, i) => (e.k === 'look' || e.k === 'leave' ? keep.has(i) : !dead.has(e.s) && (e.k !== 'move' || last.get(e.s) === i))) };
};
function hesList() {
  const all = hesitations(ses), count = () => { const on = all.filter(h => !ses.hide.includes(h.i)).length; $('hesN').textContent = !all.length ? '没有犹豫过' : on === all.length ? `${on} 条都给看` : on ? `${all.length} 条里给看 ${on} 条` : '都不给看'; }; count();
  $('hes').replaceChildren(...(all.length ? all.map(h => { const l = document.createElement('label'), c = document.createElement('input'), s = document.createElement('span'); c.type = 'checkbox'; c.checked = !ses.hide.includes(h.i); s.textContent = h.line; c.onchange = () => { ses.hide = c.checked ? ses.hide.filter(x => x !== h.i) : [...ses.hide, h.i]; count(); preview(); }; l.append(c, s); return l; }) : [Object.assign(document.createElement('p'), { textContent: '这次挑得很干脆。', className: 'soft' })]));
}
const canShare = !!navigator.share && matchMedia('(pointer:coarse)').matches; $('copyRow').hidden = !canShare;
let link = '', asked = 0;
const linkOf = async s => `${location.origin}${location.pathname}#${await S.encode(s)}`;
async function preview() { for (const b of kept.keys()) unsay(b); kept.clear(); const s = outgoing(), n = ++asked, l = await linkOf(s); if (n !== asked) return; link = l; if (await startFilm(s)) filmT = film.T.rew - .9; } // 送花的人看预览：开头静着的那一段略过，一进来就在动
const said = new Map();
function flash(b, text, ms = 2600) { const el = b.querySelector('i') ?? b; clearTimeout(said.get(b)?.t); const old = said.get(b)?.old ?? el.textContent; el.textContent = text; said.set(b, { old, t: ms ? setTimeout(() => { el.textContent = old; said.delete(b); }, ms) : 0 }); }
async function copy(b) { try { await navigator.clipboard.writeText(link); flash(b, '复制好了'); $('msg').textContent = local ? '现在是本机预览，这个链接只有这台电脑能打开。' : ''; } catch { $('msg').textContent = '浏览器不让复制。长按下面这行自己选：' + link; } }
$('copy').onclick = () => copy($('copy'));
$('share').onclick = async () => { if (!canShare) return copy($('share')); try { await navigator.share({ title: ses.to ? `给${ses.to}的花` : '给你的花', text: '我一枝一枝给你挑了一束花。', url: link }); } catch (e) { if (e.name !== 'AbortError') copy($('copy')); } };
$('mp4').onclick = async () => {
  const b = $('mp4'), msg = s => ($('msg').textContent = named(s)); if (again(b)) return; b.disabled = true; stopSound(); playing = false; awake('mp4', true); msg('存好之前，先停在这一页。');
  let away = false; const gone = () => (away ||= document.hidden); document.addEventListener('visibilitychange', gone);
  try {
    const s = outgoing(), f = buildFilm(s), was = await linkOf(s), { exportMp4 } = await import('./export.js'); await f.full(); flash(b, '正在配音乐', 0);
    const blob = await exportMp4(f, await music.renderScore(f.score), p => flash(b, `正在存，${Math.round(p * 100)}%`, 0)); msg(''); if (await linkOf(outgoing()) !== was) { flash(b, '刚改过，再点一次', 6000); throw null; } await hand2(b, blob, `给${ses.to || 'TA'}的花.mp4`, `存好了，${(blob.size / 1e6).toFixed(1)} MB`);
    if (blob.silent) msg('这台手机存下来的视频没有声音。想让 TA 听到，发链接。');
  } catch (e) { if (e) { console.error(e); flash(b, '没存成', 6000); msg(away ? '刚才离开了一下，没存完。再点一次，存好之前停在这一页。' : /^no /.test(e.message) ? '这个浏览器存不了视频。发链接，TA 一样看得到。' : '没存成。再点一次试试，或者先发链接。'); } }
  document.removeEventListener('visibilitychange', gone); awake('mp4', false); b.disabled = false;
};
$('sheet').onclick = async () => { if (again($('sheet'))) return; try { const s = outgoing(), { drawSheet } = await import('./sheet.js'), c = await drawSheet(s, await linkOf(s)); c.toBlob(b => hand2($('sheet'), b, `花店单子-给${ses.to || 'TA'}.png`, '存好了，发给花店')); } catch (e) { console.error(e); flash($('sheet'), '没存成，再点一次', 4000); } };
/** 手机上交给系统的分享面板：能存进相册，也能直接发微信。做得太久、系统嫌不是刚点的，就请人再点一下 */
const unsay = b => { const x = said.get(b); if (!x) return; clearTimeout(x.t); (b.querySelector('i') ?? b).textContent = x.old; said.delete(b); };
const kept = new Map(), phone = matchMedia('(pointer:coarse)').matches;
async function hand2(b, blob, name, done) {
  const file = new File([blob], name, { type: blob.type }); if (!phone || !navigator.canShare?.({ files: [file] })) { save(blob, name); return flash(b, done, 6000); }
  try { await navigator.share({ files: [file] }); kept.delete(b); flash(b, done, 6000); } catch (e) { if (e.name === 'AbortError' || e.name === 'NotAllowedError') { kept.set(b, [blob, name, done]); return flash(b, '再点一下保存', 0); } kept.delete(b); save(blob, name); flash(b, done, 6000); }
}
const again = b => { const k = kept.get(b); if (!k) return false; kept.delete(b); hand2(b, ...k); return true; };
function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

/* ---------- 收花的人：花上盖着一张雪梨纸 ---------- */
let gift = null, peel = null, tug = null, tissue = null;
function sheetOf() { // 纸底下的花隐约透出来：先把花束糊开，再盖上纸
  const w = cv.width, h = cv.height, c = document.createElement('canvas'), s = document.createElement('canvas'), f = document.createElement('canvas'); c.width = f.width = w; c.height = f.height = h; film.draw(f.getContext('2d'), 0, { label: false, wide: wide() });
  let q = Math.max(30, w / (17 * dpr) | 0); s.width = q; s.height = Math.round(q * h / w); const sg = s.getContext('2d'); sg.imageSmoothingQuality = 'high'; const m = document.createElement('canvas'); m.width = q * 4; m.height = s.height * 4; const mg = m.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(f, 0, 0, m.width, m.height); sg.drawImage(m, 0, 0, s.width, s.height);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; for (let i = 0; i < 3; i++) { mg.globalAlpha = 1; mg.drawImage(s, 0, 0, m.width, m.height); mg.globalAlpha = .5; mg.drawImage(m, 2, 2); mg.drawImage(m, -3, 1); mg.globalAlpha = 1; sg.drawImage(m, 0, 0, s.width, s.height); } mg.drawImage(s, 0, 0, m.width, m.height); g.drawImage(m, 0, 0, w, h); paperOn(g, w, h, .70); return c;
}
function paperOn(g, w, h, a) { const s = Math.max(w / tissue.width, h / tissue.height); g.save(); g.globalAlpha = a; g.fillStyle = '#fbf9f4'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1; g.drawImage(tissue, (w - tissue.width * s) / 2, (h - tissue.height * s) / 2, tissue.width * s, tissue.height * s); g.restore(); }
function drawPeel(now) { // 从右下角把纸往左上掀：折线扫过去，折过来的那一片是纸的背面
  const w = cv.width, h = cv.height; if (peel.w !== w || peel.h !== h) { peel.w = w; peel.h = h; peel.front = sheetOf(); peel.back = document.createElement('canvas'); peel.back.width = w; peel.back.height = h; const g = peel.back.getContext('2d'); paperOn(g, w, h, 1); g.save(); g.translate(w, 0); g.scale(-1, 1); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .75; const k = Math.max(w / tissue.width, h / tissue.height) * 1.35; g.drawImage(tissue, (w - tissue.width * k) * .3, (h - tissue.height * k) * .7, tissue.width * k, tissue.height * k); g.restore(); } // 背面：两层折痕叠起来
  if (peel.go) { peel.p = Math.min(1, peel.p + dt / 1.7); if (peel.p > .16 && !playing && peel.go !== 2) { peel.go = 2; playing = true; filmLast = now; } if (peel.p >= 1) { peel = null; return; } } else if (!tug) peel.p = to(peel.p, .045 + Math.sin(now / 1000 * 1.1) * .008, 5);
  const e = peel.go ? easeInOut(peel.p) : peel.p, th = lerp(-.62, -.28, e), nx = -Math.sin(th), ny = Math.cos(th), far = w * nx + h * ny, d = lerp(far, -h * .16, e); // 法线朝右下，折线到左上角的距离从最远缩到 0
  const c = cx, half = (sx, off) => { c.beginPath(); const L = w + h, px = nx * (d + off), py = ny * (d + off); c.moveTo(px - ny * L, py + nx * L); c.lineTo(px + ny * L, py - nx * L); c.lineTo(px + ny * L + sx * nx * L * 2, py - nx * L + sx * ny * L * 2); c.lineTo(px - ny * L + sx * nx * L * 2, py + nx * L + sx * ny * L * 2); c.closePath(); };
  const band = (a, b, stops) => { const g = c.createLinearGradient(nx * (d + a), ny * (d + a), nx * (d + b), ny * (d + b)); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; }, S = Math.min(w, h);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  c.save(); half(1, 0); c.clip(); c.fillStyle = band(0, S * .3, [[0, 'rgba(46,38,52,.36)'], [.3, 'rgba(46,38,52,.15)'], [1, 'rgba(46,38,52,0)']]); c.fillRect(0, 0, w, h); c.restore(); // 纸投在花上的影子
  c.save(); half(-1, 0); c.clip(); c.drawImage(peel.front, 0, 0); c.fillStyle = band(-S * .02, -Math.min(S * .9, (far - d) * 1.25 + S * .12), [[0, 'rgba(46,38,52,.30)'], [.72, 'rgba(46,38,52,.16)'], [1, 'rgba(46,38,52,0)']]); c.fillRect(0, 0, w, h); c.restore();
  if (far - d > 1) { c.save(); half(-1, 0); c.clip(); c.transform(1 - 2 * nx * nx, -2 * nx * ny, -2 * nx * ny, 1 - 2 * ny * ny, 2 * d * nx, 2 * d * ny); c.shadowColor = 'rgba(46,38,52,.4)'; c.shadowBlur = S * .06; c.drawImage(peel.back, 0, 0); c.shadowColor = 'transparent'; const g = c.createLinearGradient(nx * d, ny * d, nx * (d + S * .34), ny * (d + S * .34)); [[0, 'rgba(92,82,96,.40)'], [.045, 'rgba(110,100,112,.16)'], [.10, 'rgba(255,255,255,.46)'], [.19, 'rgba(255,255,255,.14)'], [.40, 'rgba(128,118,128,.13)'], [1, 'rgba(120,110,120,.02)']].forEach(([o, col]) => g.addColorStop(o, col)); c.fillStyle = g; c.fillRect(0, 0, w, h); c.restore(); }
  c.restore();
}
const grab = e => { tug = { x: e.clientX, y: e.clientY, p: peel.p }; cv.setPointerCapture(e.pointerId); }, pull = e => { if (peel && !peel.go) peel.p = clamp(tug.p + ((tug.y - e.clientY) / vh * .75 + (tug.x - e.clientX) / vw * .25) * .9, .03, .6); }, letGo = () => { const go = tug && peel && !peel.go && peel.p > .16; tug = null; if (go) openIt(); };
async function openIt() { wake(); if (!peel || peel.go) return; $('cover').classList.add('off'); crinkle(1.5, .16); crinkle(.9, .1, .5); const q = peel.p; peel.p = clamp(Math.cbrt(q / 4)); tune = ac ? music.player(ac, film.score) : null; filmT = 0; peel.go = 1; }
$('open').onclick = openIt;
let giftRoom; // 展签从哪里开始，花束就停在它上面
function measure() { if (!gift || !film) return; const e = $('giftEnd'), was = e.hidden; e.style.visibility = 'hidden'; e.hidden = false; const fr = film.frame(cx); giftRoom = e.getBoundingClientRect().top * dpr / fr.sc - 46; e.hidden = was; e.style.visibility = ''; }
function fillTag() { talk(null); $('readCard').hidden = !gift.card; const n = Object.keys(gift.says).length; $('giftHint').textContent = n ? '点一枝看原因。手指划过去，花会响。' : '手指从花上划过去，花会响。'; $('tagTitle').textContent = film.title; $('tagSign').replaceChildren(...film.sign.match(/[^，]+，?/g).map(x => { const e = document.createElement('span'); e.style.display = 'inline-block'; e.textContent = x; return e; })); /* 名字、日期、时间各自不拆开 */ $('tagMat').textContent = film.mat; $('tagStay').textContent = film.stay; measure(); }
function endGift() { fillTag(); $('giftEnd').hidden = false; }
function talk(name, s) { showCard(false); $('tag').hidden = !!s; $('talk').hidden = !s; if (s) { $('talkName').textContent = name; $('talkSay').textContent = s; $('talkSay').classList.toggle('long', s.length > 30); } }
function showCard(on) { $('giftCard').hidden = !on; $('readCard').textContent = on ? '收起卡片' : '看卡片'; $('giftHint').hidden = on; if (on) { $('tag').hidden = $('talk').hidden = true; $('gcTo').textContent = gift.to ? `${gift.to}：` : ''; $('gcSay').textContent = gift.card; $('giftCard').classList.toggle('long', gift.card.length > 60 || gift.card.split('\n').length > 6); $('gcFrom').textContent = gift.from; } }
$('replay').onclick = () => { $('giftEnd').hidden = true; startFilm(gift); };
$('readCard').onclick = () => { const on = $('giftCard').hidden; giftSel = null; if (on) { crinkle(.3, .05); showCard(true); } else talk(null); };
function tapGift(e, sliding) { // 点一枝看它的话；手指划过去，花会一枝一枝响
  if (!film || filmT < film.T.tail + 1.2) return; const fr = film.frame(cx), sc = fr.sc / dpr, s = film.pick(cx, e.clientX / sc - fr.side, e.clientY / sc, wide(), giftRoom);
  if (!s) { if (!sliding) { giftSel = null; talk(null); } return; } if (giftSel?.s === s.s) return;
  giftSel = s; ping(s.f, sliding ? .42 : .55); talk(FLOWERS[s.f].cn, gift.says[s.s] || FLOWERS[s.f].line); $('talkSay').classList.toggle('hand', !!gift.says[s.s]);
}

/* ---------- 进门 ---------- */
const go1 = $('doorForm').querySelector('.btn'), lead = $('door').querySelector('.lead'), LEAD = lead.textContent, DEMO = $('seeDemo').textContent; let left = null; // 上次没挑完的那一束
function sayDoor(d) { left = d; const n = d && S.stemsAt(d.ses.ev).length, to = d?.ses.to; lead.textContent = d ? `上次${to ? `给${to}` : ''}挑了 ${n} 枝，都还留着。` : LEAD; go1.textContent = d ? '继续' : '开始挑'; $('seeDemo').textContent = d ? '另挑一束' : DEMO; $('to').value = to ?? ''; }
function atDoor() { document.title = '一枝一枝'; doorQ = 0; sayDoor(draft()); view('door'); }
/** 门先开，其余的花在后面接着到。人比花快，就在按钮上等一下 */
let stock = null, here = 0, stocked = false;
const fetchRest = () => { stock = Promise.all([art.loadFlowers(undefined, p => (here = p)), art.loadCard(), art.loadFonts(FLOWERS.map(f => f.cn).join('') + document.body.textContent)]).then(() => { stocked = true; }); stock.catch(() => (stock = null)); return stock; };
async function arrived(b) {
  if (stocked) return true; const was = b.textContent, say = () => (b.textContent = `花正在到，${Math.round(here * 100)}%`); b.disabled = true; say(); const id = setInterval(say, 200), other = b === go1 ? $('seeDemo') : go1; other.disabled = true;
  try { await (stock ?? fetchRest()); return true; } catch { lead.textContent = '花没有取到。看看网络，再点一次。'; return false; } finally { clearInterval(id); b.textContent = was; b.disabled = other.disabled = false; }
}
$('doorForm').onsubmit = async e => {
  e.preventDefault(); if (go1.disabled || cur() !== 'door') return; wake(); $('to').blur(); if (!(await arrived(go1)) || cur() !== 'door') return; const d = left; left = null; film = back = held = null; taken = -1;
  ses = d ? d.ses : S.newSession(); ses.to = $('to').value.trim(); stems = d ? S.stemsAt(ses.ev).map(s => ({ ...s, R: art.toR(s.r), p: 1 })) : []; nextId = d ? d.nextId : 1; clock = d ? d.clock : 0; lookAt = -1; target = d ? clamp(d.f, 0, LAST) : 0; pos = target > LAST - 2 ? target - 1.3 : target + 1.3; enter = 0; cam = grid = 0; pose = null;
  crinkle(.6, .05); [62, 69, 74].forEach((m, i) => ac && music.key(ac, bus, ac.currentTime + .05 + i * .16, m, .34)); sel = null; setMode('row'); view('shop'); poke(); refresh(); if (d && d.view !== 'shop') go(d.view);
};
$('seeDemo').onclick = async () => { if (cur() !== 'door') return; wake(); if (left) return sayDoor(null); if (await arrived($('seeDemo'))) openGift(demoSession()); };
async function openGift(s) {
  s.hide = []; gift = s; $('giftLead').textContent = s.to ? `${s.to}，\n${s.from || '有人'}给你挑了一束花。` : `${s.from || '有人'}给你挑了一束花。`; document.title = s.to ? `给${s.to}的花` : '给你的花';
  const f = buildFilm(s); [tissue] = await Promise.all([tissue ?? image('img/tissue.webp'), f.ready(), art.loadFonts($('gift').textContent)]); film = f; filmT = 0; playing = false; giftSel = null; peel = { p: 0, go: 0 }; $('cover').classList.remove('off'); $('giftEnd').hidden = true; view('gift'); fillTag();
}
addEventListener('hashchange', () => location.reload());

(async () => {
  history.replaceState(null, ''); layout(); setMode('row'); requestAnimationFrame(frame); const code = location.hash.slice(1), later = () => { try { music.readyKeys(new OfflineAudioContext(1, 1, 48000)); } catch {} music.readyRoom(48000, 44100).catch(() => {}); }; let g = null, bad = false; // 琴音先备好，第一声就是真琴
  if (code) try { g = await S.decode(code); } catch (e) { console.warn(e); bad = true; }
  if (g) art.loadWraps(g.paper, g.ribbon).then(() => Take.of(art.PAPER_SET[g.paper].style).prepare()).catch(() => {}); // 包装和花的图片同时备，不排队
  const at = ['ranunculus', 'anemone'].map(id => FLOWERS.findIndex(f => f.id === id)), step = p => ($('loading').textContent = `花正在到，${Math.round(p * 100)}%`);
  try { if (g) { await art.loadFlowers(S.stemsAt(g.ev).map(s => s.f), step); await openGift(g); return later(); } await Promise.all([art.loadFlowers(at, step), art.loadFonts($('door').textContent, '谁')]); }
  catch (e) { console.error(e); $('loading').textContent = '花没有取到。看看网络，点这里再试。'; $('loading').onclick = () => location.reload(); return; }
  atDoor(); if (bad) { history.replaceState(history.state, '', location.pathname + location.search); lead.textContent = `这个链接不完整，可能是复制的时候少了一截。请对方再发一次${left ? '。你上次挑的花还留着。' : '，或者你也来挑一束。'}`; } at.forEach(art.loadBig); later();
  try { await fetchRest(); } catch { return; } art.loadFonts(FLOWERS.map(f => f.cn + f.line).join(''), PROMPTS.join('') + '想说的话你的名字：' + document.body.textContent); for (let i = 0; i <= LAST; i++) for (const m of [true, false]) await art.loadSide(i, m);
})();
// 只在本机调试时用
if (local) window.__shop = { S, art, buildFilm, exportMp4: async (...a) => (await import('./export.js')).exportMp4(...a), music, drawSheet: async (...a) => (await import('./sheet.js')).drawSheet(...a), demoSession, keep, draft, get state() { return { ses, stems, pos, target, clock, film, filmT, playing, mode, cam, grid, peel, bunchP, pose }; }, get wr() { return wr; }, set peel(p) { peel.p = p; tug = {}; }, seek(s, t) { const f = buildFilm(s); return f.full().then(() => { film = f; gift = s; playing = false; peel = null; filmT = t; $('cover').classList.add('off'); $('giftEnd').hidden = true; view('gift'); fillTag(); if (t >= f.T.tail + .8) endGift(); }); }, set(s) { ses = s; stems = S.stemsAt(s.ev).map(x => ({ ...x, R: art.toR(x.r), p: 1 })); nextId = 500; clock = s.dur; cam = 0; enter = 1; pose = null; setMode('row'); view('shop'); refresh(); }, mode: setMode };
