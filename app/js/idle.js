// 备料（纸的网格、丝带、屋子的回声）都不小，一口气做完画面会顿。切成几毫秒一小段，趁空闲做；手正在动就先让路，有人正等着用就不歇
let rush = 0, moving = () => false;
/** 告诉这里：现在画面是不是正在动 */
export const watch = f => { moving = f; };
/** 有人等着用：f 做完之前，备料都赶着做 */
export async function hurry(f) { rush++; try { return await f(); } finally { rush--; } }
const nap = ms => new Promise(r => setTimeout(r, ms)), idle = () => (rush ? nap(0) : window.requestIdleCallback ? new Promise(r => requestIdleCallback(r, { timeout: 200 })) : nap(12));
/** 切不开的一整块（交给显卡的那种）：等手停下来再做，最多等三秒 */
export async function quiet() { for (let i = 0; i < 50 && !rush && moving(); i++) await nap(60); await idle(); }
/** 能切开的：g 每 yield 一次就看看时间，够久了就歇一歇。返回 g 最后交出来的东西 */
export async function slowly(g) { let t = performance.now(), r; while (!(r = g.next()).done) if (performance.now() - t > (rush ? 24 : 4)) { await idle(); t = performance.now(); } return r.value; }
/** 不歇，一口气做完 */
export function atOnce(g) { let r; while (!(r = g.next()).done); return r.value; }
