// 放影片、存视频的时候，别让屏幕自己黑。iPhone 默认 30 秒没人碰就锁屏，影片会断，视频会存不完
const want = new Set(); let lock = null, asking = false;
const off = () => { const l = lock; lock = null; l?.release().catch(() => {}); };
async function ask() {
  if (asking || lock || !want.size || document.hidden || !navigator.wakeLock) return; asking = true;
  try { const l = await navigator.wakeLock.request('screen'); lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); if (!want.size) off(); } catch {} asking = false;
}
export function awake(why, on) { if (want.has(why) === on) return; on ? want.add(why) : want.delete(why); want.size ? ask() : off(); }
document.addEventListener('visibilitychange', ask); document.addEventListener('pointerup', ask); // 切出去会被收走，回来再要一次
