// 逐帧导出 MP4（H.264 + AAC），在浏览器里完成，不上传任何东西。
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';

export async function exportMp4(film, audio, onProgress = () => {}, { w = 1080, h = 1920, fps = 30, bitrate = 3_600_000 } = {}) {
  if (!('VideoEncoder' in window)) throw new Error('no WebCodecs');
  let vcfg = null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) { const c = { codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } }; if ((await VideoEncoder.isConfigSupported(c)).supported) { vcfg = c; break; } }
  if (!vcfg) throw new Error('no H.264');
  let acfg = null;
  if (audio && 'AudioEncoder' in window) for (const [codec, name] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) { const c = { codec, sampleRate: audio.sampleRate, numberOfChannels: 2, bitrate: 160_000 }; if ((await AudioEncoder.isConfigSupported(c)).supported) { acfg = { c, name }; break; } }
  const mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', video: { codec: 'avc', width: w, height: h, frameRate: fps }, ...(acfg ? { audio: { codec: acfg.name, sampleRate: audio.sampleRate, numberOfChannels: 2 } } : {}) });
  let err = null; const fail = e => (err = e);
  if (acfg) {
    const enc = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: fail }); enc.configure(acfg.c);
    const L = audio.getChannelData(0), R = audio.getChannelData(1), N = 4800;
    for (let i = 0; i < L.length; i += N) { const n = Math.min(N, L.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n)); d.set(R.subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: audio.sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / audio.sampleRate * 1e6), data: d }); enc.encode(a); a.close(); }
    await enc.flush(); enc.close();
  }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', { alpha: false });
  const enc = new VideoEncoder({ output: (k, m) => mux.addVideoChunk(k, m), error: fail }); enc.configure(vcfg);
  const total = Math.ceil(film.dur * fps);
  for (let i = 0; i < total; i++) {
    if (err) throw err; film.draw(c, i / fps); const f = new VideoFrame(cv, { timestamp: Math.round(i / fps * 1e6), duration: Math.round(1e6 / fps) }); enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close();
    while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 2)); if (i % 6 === 0) { onProgress(i / total); await new Promise(r => setTimeout(r)); }
  }
  await enc.flush(); enc.close(); if (err) throw err; mux.finalize(); onProgress(1); return Object.assign(new Blob([mux.target.buffer], { type: 'video/mp4' }), { silent: !acfg });
}
