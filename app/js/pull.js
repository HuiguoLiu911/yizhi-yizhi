// 取东西：网站偶尔会回一次“忙”，不能让一张图卡住整页，多试几回再说
export async function tries(f, n = 4) { for (let i = 0; ; i++) try { return await f(i); } catch (e) { if (i >= n - 1) throw e; await new Promise(r => setTimeout(r, 300 * 3 ** i)); } }
export const image = src => tries(async i => { const m = new Image(); m.src = i ? `${src}?${i}` : src; await m.decode(); return m; });
