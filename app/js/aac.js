// 视频里的声音：自己带一个 AAC 编码器，不靠手机的。
// iPhone 上的 Safari 要么没有这个功能（iOS 26 以前），要么写出来的说明信息是错的（WebKit bug 302253），存下来的视频就没声音。
let mod = null;
const tries = async f => { for (let i = 0; ; i++) try { return await f(i); } catch (e) { if (i === 2) throw e; await new Promise(r => setTimeout(r, 400 + i * 1200)); } }; // 网站偶尔会回一次“忙”，多试两回
const ready = () => (mod ??= (async () => {
  const [{ default: create }, bin] = await Promise.all([tries(i => import('../vendor/aac-encoder.mjs' + (i ? '?' + i : ''))), tries(async () => { const r = await fetch(new URL('../vendor/aac-encoder.wasm', import.meta.url)); if (!r.ok) throw new Error('aac ' + r.status); return r.arrayBuffer(); })]);
  return create({ wasmBinary: bin });
})().catch(e => { mod = null; throw e; }));

/** AudioBuffer → [{ data, t, d }]，每段 1024 个采样，t 和 d 是微秒；head 是播放器要的说明信息 */
export async function encodeAac(audio, bitrate = 160_000) {
  const m = await ready(), f = (n, r, a = ['number']) => m.cwrap(n, r, a), sr = audio.sampleRate, ch = 2, ctx = f('init_encoder', 'number', ['number', 'number', 'number'])(ch, sr, bitrate); if (!ctx) throw new Error('aac init');
  const N = f('get_encoder_frame_size', 'number')(ctx), p = f('get_encoder_extradata', 'number')(ctx), head = m.HEAPU8.slice(p, p + f('get_encoder_extradata_size', 'number')(ctx)), input = f('get_encode_input_ptr', 'number', ['number', 'number']), send = f('send_frame', 'number', ['number', 'number']), recv = f('receive_packet', 'number'), at = f('get_encoded_data', 'number'), out = [];
  const drain = () => { let n; while ((n = recv(ctx)) > 0) { const q = at(ctx); out.push({ data: m.HEAPU8.slice(q, q + n), t: out.length * N / sr * 1e6, d: N / sr * 1e6 }); } if (n < 0) throw new Error('aac ' + n); };
  const L = audio.getChannelData(0), R = audio.numberOfChannels > 1 ? audio.getChannelData(1) : L, buf = new Float32Array(N * ch);
  for (let i = 0, k = 0; i < L.length; i += N, k++) {
    buf.fill(0); const n = Math.min(N, L.length - i); for (let j = 0; j < n; j++) { buf[j * 2] = L[i + j]; buf[j * 2 + 1] = R[i + j]; }
    const q = input(ctx, buf.byteLength); m.HEAPU8.set(new Uint8Array(buf.buffer), q); if (send(ctx, BigInt(i)) < 0) throw new Error('aac send'); drain(); if (k % 120 === 119) await new Promise(r => setTimeout(r)); // 隔一会儿让画面喘口气
  }
  f('flush_encoder_start', null)(ctx); drain(); f('close_encoder', null)(ctx); return { head, packets: out };
}
