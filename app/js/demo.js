// 示例：“看看收到是什么样”点开的这一束，送给妈妈的
import { byId } from './flowers.js';
import { mirrorFor } from './art.js';
const f = id => byId[id].i;
export function demoSession() {
  const rows = [
    ['look', 'peony', 4200], ['put', 'peony', .43, 3.7, '您总说，买花浪费钱。'],
    ['put', 'sunflower', -.03, 3.3, '可妈妈也曾是那个喜欢收到花的女孩。'],
    ['look', 'poppy', 11000], ['leave', 'poppy'], ['put', 'rosered', .25, 4.85, ''], ['put', 'rosecream', -.14, 4.34, ''],
    ['put', 'anemone', -.49, 3.91, ''], ['put', 'ranunculus', -.44, 5.05, ''], ['put', 'rosepink', .49, 5.17, ''], ['put', 'tulip', -.24, 6.18, ''],
    ['put', 'rosecream', .04, 5.6, ''], ['put', 'silver', -.38, 6.4, ''], ['put', 'stock', .33, 6.4, ''], ['put', 'euca', .75, 5.62, ''],
    ['put', 'gyps', -.77, 5.34, ''], ['put', 'rosecream', .18, 6.1, ''], ['put', 'anemone', .62, 4.3, ''],
  ];
  const ev = [], says = {}; let t = 2500, s = 0;
  for (const r of rows) {
    if (r[0] === 'look') { ev.push({ t, k: 'look', f: f(r[1]), d: r[2] }); t += r[2] + 700; }
    else if (r[0] === 'leave') { ev.push({ t, k: 'leave', f: f(r[1]), d: 2600 }); t += 9000; }
    else { ev.push({ t, k: 'put', f: f(r[1]), s: ++s, a: r[2], r: r[3], m: mirrorFor(f(r[1]), r[2]) }); if (r[4]) says[s] = r[4]; t += r[4] ? 52000 : 26000; }
  }
  return { v: 3, to: '妈妈', from: '小满', card: '今年我早点回家。', at: new Date(2026, 11, 20, 15, 36).getTime(), dur: t + 60000, paper: 'milk', ribbon: 'wine', ev, says };
}
