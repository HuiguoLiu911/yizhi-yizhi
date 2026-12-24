// 花的目录：都是现在花店里常见、买得到的品种。照片来自 Unsplash，授权见 素材来源.md。
// size：在花束里花头的半径（舞台宽 1080）；role：主花 / 线条 / 填充；note：它在曲子里的音（MIDI）；swap：缺货时花店可以换什么。
import { GEO } from './geo.js';

const F = (id, cn, en, role, size, note, line, swap) => ({ id, cn, en, role, size, note, line, swap, g: GEO[id] });

export const FLOWERS = [
  F('ranunculus', '洋牡丹', 'Ranunculus, blush pink', 'main', 116, 74, '花瓣有上百层，每天多开一圈。', '粉色小玫瑰或粉色洋桔梗'),
  F('poppy', '虞美人', 'Iceland poppy, coral', 'main', 118, 77, '花瓣薄得能透光，风一吹就抖。', '珊瑚色洋牡丹或银莲花'),
  F('rosecream', '奶油玫瑰', 'Rose, cream', 'main', 122, 69, '颜色像刚化开的奶油，跟谁都配。', '香槟色玫瑰'),
  F('euca', '尤加利叶', 'Eucalyptus', 'fill', 200, 86, '闻起来凉凉的，干了也好看。', '小叶尤加利'),
  F('peony', '芍药', 'Peony, magenta', 'main', 138, 62, '开得最满的一种，一枝就能站住中间。', '玫红色花园玫瑰，用三枝顶一枝'),
  F('tulip', '郁金香', 'Tulip, pink', 'main', 74, 71, '插进水里还会接着长高。', '粉色洋牡丹'),
  F('delph', '大飞燕', 'Delphinium, violet blue', 'line', 205, 81, '花店里少有的真蓝色。', '蓝色绣球或小飞燕'),
  F('gyps', '满天星', 'Gypsophila', 'fill', 178, 88, '细得快看不见，放进去就松下来了。', '蕾丝花'),
  F('anemone', '银莲花', 'Anemone, pink', 'main', 108, 72, '中间一圈深色的蕊，像眨了一下眼。', '粉色洋牡丹'),
  F('hydpurple', '紫绣球', 'Hydrangea, purple', 'main', 134, 60, '一朵就是一小片，最能撑满。', '蓝色绣球'),
  F('rosered', '红玫瑰', 'Rose, red', 'main', 104, 67, '不用解释的那一种。', '酒红色玫瑰'),
  F('lisianthus', '洋桔梗', 'Lisianthus, blush', 'main', 114, 76, '看着像玫瑰，但是没有刺。', '浅粉色玫瑰'),
  F('calla', '彩色马蹄莲', 'Calla lily, flame', 'line', 150, 79, '一片花瓣卷起来，就是一整朵。', '橙红色马蹄莲或郁金香'),
  F('silver', '银叶尤加利', 'Eucalyptus, silver', 'line', 168, 81, '像落了一层霜，配粉色最好看。', '普通尤加利叶'),
  F('rosepink', '粉玫瑰', 'Rose, pink', 'main', 116, 73, '边上那片花瓣往下翻，像在点头。', '粉色花园玫瑰'),
  F('sunflower', '向日葵', 'Sunflower', 'main', 138, 66, '一进门最先看见的就是它。', '橙黄色非洲菊'),
  F('hydgreen', '绿绣球', 'Hydrangea, lime green', 'main', 144, 64, '还没变色的绣球，看着很清爽。', '绿色乒乓菊或雪球花'),
  F('dahlia', '粉大丽花', 'Dahlia, pink', 'main', 128, 78, '每片花瓣都卷成一个小筒。', '粉色乒乓菊'),
  F('stock', '紫罗兰', 'Stock, pale pink', 'line', 172, 83, '香味像丁香，傍晚更浓。', '浅粉色金鱼草'),
  F('peonyw', '奶白芍药', 'Peony, ivory blush', 'main', 150, 57, '近看才看得出边上那一点粉。', '白粉色芍药或洋桔梗'),
  F('lavender', '薰衣草', 'Lavender', 'fill', 158, 84, '放在枕头边上，能香好几个月。', '迷迭香或小飞燕'),
  F('roseyellow', '黄玫瑰', 'Rose, soft yellow', 'main', 88, 80, '小小一朵，颜色像早上的光。', '香槟色玫瑰'),
  F('hydantique', '复古绣球', 'Hydrangea, antique', 'main', 142, 62, '秋天才有的颜色，说不清是红还是绿。', '灰粉色绣球'),
  F('gerbera', '非洲菊', 'Gerbera, yellow', 'main', 118, 70, '小孩画花，画的都是它。', '小号向日葵'),
  F('dahliared', '红大丽花', 'Dahlia, red', 'main', 132, 59, '颜色很重，一束里放一枝就够。', '红色非洲菊'),
  F('carnation', '小康乃馨', 'Spray carnation, red', 'fill', 140, 76, '最耐放的，两个星期都不谢。', '红色或粉色多头康乃馨'),
].map((f, i) => ({ ...f, i }));

export const byId = Object.fromEntries(FLOWERS.map(f => [f.id, f]));
export const N = FLOWERS.length;
