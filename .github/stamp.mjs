// 上线前给每个程序文件的地址加上版本号。不加的话，手机会把旧文件留十分钟，新旧还可能混着用。只在发布时跑，仓库里的源码不变
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const v = process.argv[2], app = process.argv[3] || 'app'; if (!/^[\w-]+$/.test(v || '')) throw new Error('缺版本号');
const swap = (f, ...subs) => { const p = `${app}/${f}`, a = fs.readFileSync(p, 'utf8'); let b = a; for (const [x, y] of subs) b = b.replace(x, y); fs.writeFileSync(p, b); return b !== a; };
let n = 0; for (const f of fs.readdirSync(`${app}/js`)) if (f.endsWith('.js') && swap(`js/${f}`, [/((?:from|import)\s*\(?\s*)(['"`])(\.{1,2}\/[^'"`?\n]+\.m?js)\2/g, `$1$2$3?v=${v}$2`])) n++;
if (!swap('index.html', ['data-v=""', `data-v="${v}"`], [/((?:href|src)=")((?:js|fonts)\/[^"?]+\.(?:js|css)|style\.css)"/g, `$1$2?v=${v}"`])) throw new Error('首页没换上');
// 图片也要带编号，不然新程序会配上手机里存着的旧图片（纸会变黑）。编号跟着图片内容走：图片没换，就不用重新下载
const pics = fs.readdirSync(`${app}/img`, { recursive: true }).map(String).filter(f => f.endsWith('.webp')).sort(), sum = createHash('sha1'); for (const f of pics) sum.update(f.replaceAll('\\', '/')).update(fs.readFileSync(`${app}/img/${f}`));
const h = sum.digest('hex').slice(0, 8), pic = [/(\bimg\/(?:\$\{[^}]*\}|[\w/-])+\.webp)(?=['"`)])/g, `$1?v=${h}`], hit = ['js/art.js', 'js/wrap.js', 'js/main.js', 'js/sheet.js', 'style.css'].filter(f => !swap(f, pic)); if (hit.length) throw new Error('图片没带上编号：' + hit);
fs.writeFileSync(`${app}/v.txt`, v); console.log(`版本 ${v}，改了 ${n} 个程序文件，图片编号 ${h}`);
