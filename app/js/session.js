// 一次挑花的全部记录，以及它和链接之间的互相转换。没有服务器：整段过程都写在链接里。
import { FLOWERS } from './flowers.js';

export const MAX_STEMS = 21;
export const PAPERS = ['milk', 'pink', 'sage', 'blue', 'kraft', 'bare', 'curl']; // 链接里记的是“第几个”：新的只能往后加，前面的顺序不能动
export const RIBBONS = ['ivory', 'rose', 'wine', 'green'];

export function newSession() {
  return { v: 3, to: '', from: '', card: '', at: Date.now(), dur: 0, paper: 'milk', ribbon: 'wine', ev: [], says: {} };
}

// ev 里每一项：{ t: 毫秒, k: 'look'|'put'|'back'|'move'|'leave', f: 花的序号, s: 第几枝, a: 角度, r: 长度系数, m: 是否镜像, d: 停留毫秒 }

/** 按记录推出此刻（或某一刻）花束里有哪些花 */
export function stemsAt(ev, until = Infinity) {
  const map = new Map();
  for (const e of ev) {
    if (e.t > until) break;
    if (e.k === 'put') map.set(e.s, { s: e.s, f: e.f, a: e.a, r: e.r, m: e.m });
    else if (e.k === 'move' && map.has(e.s)) Object.assign(map.get(e.s), { a: e.a, r: e.r });
    else if (e.k === 'back') map.delete(e.s);
  }
  return [...map.values()];
}

export function stats(ses) {
  const stems = stemsAt(ses.ev);
  return { stems, count: stems.length, returned: ses.ev.filter(e => e.k === 'back').length, left: ses.ev.filter(e => e.k === 'leave').length };
}

export function humanDuration(ms) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s} 秒`;
  const m = Math.floor(s / 60), r = s % 60;
  return r ? `${m} 分 ${r} 秒` : `${m} 分钟`;
}

export function humanMoment(ts) {
  const d = new Date(ts), h = d.getHours();
  const part = h < 5 ? '凌晨' : h < 9 ? '早上' : h < 12 ? '上午' : h < 14 ? '中午' : h < 18 ? '下午' : '晚上';
  return { day: `${d.getMonth() + 1}月${d.getDate()}日`, time: `${part} ${((h + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')}` };
}

/* ---------- 编码：先排成短数组，再压缩成 base64url ---------- */
const KINDS = ['look', 'put', 'back', 'move', 'leave'];

function pack(ses) {
  let last = 0;
  const ev = ses.ev.map(e => {
    const dt = Math.max(0, Math.round((e.t - last) / 100)); last = e.t;
    const k = KINDS.indexOf(e.k);
    if (e.k === 'look' || e.k === 'leave') return [k, dt, e.f, Math.round((e.d || 0) / 100)];
    if (e.k === 'put') return [k, dt, e.f, e.s, Math.round(e.a * 100), Math.round(e.r * 100), e.m ? 1 : 0];
    if (e.k === 'move') return [k, dt, e.s, Math.round(e.a * 100), Math.round(e.r * 100)];
    return [k, dt, e.s];
  });
  return [3, ses.to, ses.from, ses.card, Math.round(ses.at / 1000), Math.round(ses.dur / 100), PAPERS.indexOf(ses.paper), RIBBONS.indexOf(ses.ribbon), ev, Object.entries(ses.says).map(([s, t]) => [+s, t])];
}

const int = (x, lo, hi) => { if (!Number.isInteger(x) || x < lo || x > hi) throw new Error('链接内容不对'); return x; };
const str = (x, n) => { if (typeof x !== 'string') throw new Error('链接内容不对'); return x.slice(0, n); };

function unpack(a) {
  if (!Array.isArray(a) || a[0] !== 3) throw new Error('这个链接的版本不认识');
  const nf = FLOWERS.length - 1;
  let t = 0;
  if (!Array.isArray(a[8]) || a[8].length > 5000) throw new Error('链接内容不对');
  const ev = a[8].map(x => {
    const k = KINDS[int(x[0], 0, 4)]; t += int(x[1], 0, 1e6) * 100;
    if (k === 'look' || k === 'leave') return { t, k, f: int(x[2], 0, nf), d: int(x[3], 0, 1e6) * 100 };
    if (k === 'put') return { t, k, f: int(x[2], 0, nf), s: int(x[3], 0, 999), a: int(x[4], -314, 314) / 100, r: int(x[5], 10, 700) / 100, m: !!x[6] };
    if (k === 'move') return { t, k, s: int(x[2], 0, 999), a: int(x[3], -314, 314) / 100, r: int(x[4], 10, 700) / 100 };
    return { t, k, s: int(x[2], 0, 999) };
  });
  const says = {};
  for (const [s, txt] of a[9] || []) says[int(s, 0, 999)] = str(txt, 40);
  return { v: 3, to: str(a[1], 20), from: str(a[2], 20), card: str(a[3], 120), at: int(a[4], 0, 1e11) * 1000, dur: int(a[5], 0, 1e8) * 100, paper: PAPERS[int(a[6], 0, PAPERS.length - 1)], ribbon: RIBBONS[int(a[7], 0, RIBBONS.length - 1)], ev, says };
}

async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
export async function encode(ses) {
  const z = await pipe(new TextEncoder().encode(JSON.stringify(pack(ses))), new CompressionStream('deflate-raw'));
  let s = ''; for (const b of z) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function decode(code) {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const out = await pipe(Uint8Array.from(bin, c => c.charCodeAt(0)), new DecompressionStream('deflate-raw'));
  return unpack(JSON.parse(new TextDecoder().decode(out)));
}
