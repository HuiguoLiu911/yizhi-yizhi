// 取东西：网站偶尔会回一次“忙”，不能让一张图卡住整页，多试几回再说
export async function tries(f, n = 4) { for (let i = 0; ; i++) try { return await f(i); } catch (e) { if (i >= n - 1) throw e; await new Promise(r => setTimeout(r, 300 * 3 ** i)); } }
export const image = src => tries(async i => { const m = new Image(); m.src = i ? `${src}?${i}` : src; await m.decode(); return m; });
/** 只给显卡用的图：在后台解码，交上去的时候不卡画面。浏览器太旧就还用上面那种 */
export const pixels = async src => { try { return await createImageBitmap(await tries(async i => { const r = await fetch(i ? `${src}?${i}` : src); if (!r.ok) throw Error(r.status); return r.blob(); }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { return image(src); } };
