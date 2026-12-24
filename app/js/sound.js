// 声音的开关。手机上有三道坎：要真的点过才许出声；iPhone 开着静音时，网页合成的声音会被压掉；
// 切出去再回来，声音系统嘴上说“在放”，时钟其实停了。这里一道一道过。
import { makeBus, readyKeys } from './music.js';
export let ac = null, bus = null;
let seen = -1, seenAt = 0, kicks = 0, kickAt = 0, hush = null; const now = () => performance.now();

function build() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} // iOS 17 起：告诉手机这是在放东西，静音键不管它
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); bus = makeBus(ac); readyKeys(ac); } catch { ac = bus = null; } seen = -1; seenAt = now(); kicks = 0;
}
/** 更老的 iPhone 没有上面那个开关：循环放一段听不见的声音，效果一样 */
function oldPhone() {
  if (navigator.audioSession || !(/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))) return;
  if (!hush) { const n = 4000, v = new DataView(new ArrayBuffer(44 + n)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true); for (let i = 0; i < n; i++) v.setUint8(44 + i, 128); hush = new Audio(URL.createObjectURL(new Blob([v], { type: 'audio/wav' }))); hush.loop = true; hush.setAttribute('playsinline', ''); }
  if (hush.paused) hush.play().catch(() => {});
}
/** 声音的时钟是不是真的在走。每一帧问一次 */
export function alive() {
  if (!ac || ac.state !== 'running') return false; const t = ac.currentTime; if (t !== seen) { seen = t; seenAt = now(); kicks = 0; }
  const d = now() - seenAt; if (d > 700 && kicks < 3 && now() - kickAt > 900 && !document.hidden) kick(); return d < 300;
}
function kick() { kicks++; kickAt = now(); const a = ac; a.suspend().then(() => new Promise(r => setTimeout(r, 60))).then(() => a.resume()).catch(() => {}); } // 停住了：先暂停，再叫起来
/** 手点到的时候叫一次。叫不醒就换一个新的 */
export function wake() {
  oldPhone(); if (!ac || ac.state === 'closed') build(); else if (ac.state === 'running' && !alive() && kicks >= 2) { const old = ac; build(); old.close().catch(() => {}); }
  if (ac && ac.state !== 'running') ac.resume().catch(() => {}); // iPhone 被电话打断后是 interrupted，也要叫
}
for (const e of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(e, () => { if (ac) wake(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) { ac.suspend().catch(() => {}); hush?.pause(); } else { kicks = 0; seenAt = now(); ac.resume().catch(() => {}); } }); // 切走就停，回来接着放
