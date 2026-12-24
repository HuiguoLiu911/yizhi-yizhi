// 示例：一次完整的挑花记录
import { byId } from './flowers.js';
import { mirrorFor } from './art.js';
const f = id => byId[id].i;
export function demoSession() {
  const rows = [
    ['look', 'peony', 4200], ['put', 'peony', -.05, 3.7, '你第一次来我家，桌上摆的就是这个'],
    ['put', 'ranunculus', .52, 4.2, ''], ['look', 'sunflower', 11000], ['leave', 'sunflower'],
    ['put', 'delph', -.17, 6.0, '你那条洗得发白的蓝裙子'], ['put', 'rosecream', -.42, 4.9, ''],
    ['put', 'rosered', .28, 5.9, ''], ['back', 4], ['put', 'stock', .24, 6.1, ''],
    ['look', 'hydpurple', 7000], ['put', 'lisianthus', .06, 5.5, ''], ['put', 'poppy', .34, 2.9, '风一吹就抖，像你憋着笑'],
    ['put', 'gyps', .76, 5.2, '细得快看不见，但我看见了'], ['put', 'euca', -.74, 5.4, ''], ['put', 'silver', .56, 6.1, ''], ['put', 'anemone', -.62, 3.3, ''],
  ];
  const ev = [], says = {}; let t = 2500, s = 0;
  for (const r of rows) {
    if (r[0] === 'look') { ev.push({ t, k: 'look', f: f(r[1]), d: r[2] }); t += r[2] + 700; }
    else if (r[0] === 'leave') { ev.push({ t, k: 'leave', f: f(r[1]), d: 2600 }); t += 9000; }
    else if (r[0] === 'back') { ev.push({ t, k: 'back', s: r[1] + 1 }); t += 12000; }
    else { ev.push({ t, k: 'put', f: f(r[1]), s: ++s, a: r[2], r: r[3], m: mirrorFor(f(r[1]), r[2]) }); if (r[4]) says[s] = r[4]; t += r[4] ? 52000 : 26000; }
  }
  return { v: 3, to: '小雨', from: '阿川', card: '本来想直接买一束现成的。\n站在店里才发现，每一种我都能想起你一件事，就一枝一枝挑了。', at: new Date(2026, 11, 23, 16, 20).getTime(), dur: t + 60000, paper: 'milk', ribbon: 'wine', ev, says };
}
