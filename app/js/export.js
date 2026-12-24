// 逐帧导出 MP4（H.264 + AAC），在浏览器里完成，不上传任何东西。
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { encodeAac } from './aac.js';

/** 声音编成 AAC。先用自带的编码器；万一没取到，才用浏览器的，说明信息由我们自己写（iPhone 给的是错的） */
async function track(audio) {
  try { const r = await encodeAac(audio); if (r.packets.length) return r; } catch (e) { console.warn('自带的编码器没用上', e); }
  const c = { codec: 'mp4a.40.2', sampleRate: audio.sampleRate, numberOfChannels: 2, bitrate: 160_000 }; if (!('AudioEncoder' in window) || !(await AudioEncoder.isConfigSupported(c).catch(() => ({}))).supported) return null;
  const packets = [], rate = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000].indexOf(audio.sampleRate); let bad = null; if (rate < 0) return null;
  const enc = new AudioEncoder({ output: k => { const data = new Uint8Array(k.byteLength); k.copyTo(data); packets.push({ data, t: Math.max(0, k.timestamp), d: k.duration || 1024 / audio.sampleRate * 1e6 }); }, error: e => (bad = e) }); enc.configure(c);
  const L = audio.getChannelData(0), R = audio.getChannelData(1), N = 4800; for (let i = 0; i < L.length; i += N) { const n = Math.min(N, L.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n)); d.set(R.subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: audio.sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / audio.sampleRate * 1e6), data: d }); enc.encode(a); a.close(); }
  try { await enc.flush(); enc.close(); } catch (e) { bad = e; } return bad || !packets.length ? null : { head: new Uint8Array([2 << 3 | rate >> 1, (rate & 1) << 7 | 2 << 3]), packets };
}

export async function exportMp4(film, audio, onProgress = () => {}, { w = 1080, h = 1920, fps = 30, bitrate = 3_600_000 } = {}) {
  if (!('VideoEncoder' in window)) throw new Error('no WebCodecs');
  let vcfg = null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) { const c = { codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } }; if ((await VideoEncoder.isConfigSupported(c)).supported) { vcfg = c; break; } }
  if (!vcfg) throw new Error('no H.264');
  const sound = audio && await track(audio), mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', video: { codec: 'avc', width: w, height: h, frameRate: fps }, ...(sound ? { audio: { codec: 'aac', sampleRate: audio.sampleRate, numberOfChannels: 2 } } : {}) });
  let err = null; const fail = e => (err = e);
  let k = 0; const say = until => { for (; sound && k < sound.packets.length && sound.packets[k].t <= until; k++) { const p = sound.packets[k]; mux.addAudioChunkRaw(p.data, 'key', Math.round(p.t), Math.round(p.d), k ? undefined : { decoderConfig: { codec: 'mp4a.40.2', sampleRate: audio.sampleRate, numberOfChannels: 2, description: sound.head } }); } }; // 声音跟着画面穿插写，边读边播才不卡
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', { alpha: false });
  const enc = new VideoEncoder({ output: (f, m) => { say(f.timestamp); mux.addVideoChunk(f, m); }, error: fail }); enc.configure(vcfg);
  const total = Math.ceil(film.dur * fps);
  for (let i = 0; i < total; i++) {
    if (err) throw err; film.draw(c, i / fps); const f = new VideoFrame(cv, { timestamp: Math.round(i / fps * 1e6), duration: Math.round(1e6 / fps) }); enc.encode(f, { keyFrame: i === 0 }); f.close(); // 整张重存一次，底布的织纹就会抖一下；只有开头存整张，画面才不会隔两秒闪一次
    while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 2)); if (i % 6 === 0) { onProgress(i / total); await new Promise(r => setTimeout(r)); }
  }
  await enc.flush(); enc.close(); if (err) throw err; say(Infinity); mux.finalize(); onProgress(1); return Object.assign(new Blob([mux.target.buffer], { type: 'video/mp4' }), { silent: !sound });
}
