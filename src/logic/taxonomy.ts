import type { Cut } from '../three/garment';
import type { AccKind } from '../three/accessories';
import type { Fabric } from '../three/viewer';
export type Cat = 'top' | 'bottom' | 'dress' | 'outer' | 'shoes' | 'bag' | 'hat' | 'eyewear' | 'socks' | 'acc';
export const CATS: Record<Cat, string> = { top: '上衣', bottom: '裤子和半裙', dress: '连衣裙', outer: '外套', shoes: '鞋子', bag: '包包', hat: '帽子', eyewear: '眼镜', socks: '袜子', acc: '配饰' };
export interface TypeDef { name: string; cat: Cat; en: string; cut?: Cut; acc?: AccKind; fabric?: Fabric; warm: number; formal: number; height?: number }
const c = (kind: Cut['kind'], neck: Cut['neck'], sleeve: number, length: number, ease: number, flare = 0, sleeveEase = .4): Cut => ({ kind, neck, sleeve, length, ease, flare, sleeveEase });
export const TYPES: Record<string, TypeDef> = {
  tee: { name: 'T 恤', cat: 'top', en: 'a short sleeve t-shirt', cut: c('top', 'crew', .3, .92, .38, 0, .5), warm: 1, formal: 1 },
  longtee: { name: '长袖上衣', cat: 'top', en: 'a long sleeve t-shirt top', cut: c('top', 'crew', 1, .9, .32, 0, .3), warm: 2, formal: 1 },
  tank: { name: '背心', cat: 'top', en: 'a sleeveless tank top', cut: c('top', 'scoop', 0, .85, .18), warm: 0, formal: 1 },
  cami: { name: '吊带', cat: 'top', en: 'a camisole with thin straps', cut: c('top', 'strap', 0, .75, .15), fabric: 'satin', warm: 0, formal: 2 },
  shirt: { name: '长袖衬衫', cat: 'top', en: 'a long sleeve button-up shirt with collar', cut: c('top', 'collar', 1, 1, .4, 0, .4), warm: 2, formal: 3 },
  shortshirt: { name: '短袖衬衫', cat: 'top', en: 'a short sleeve button-up shirt with collar', cut: c('top', 'collar', .36, .95, .45, 0, .6), warm: 1, formal: 2 },
  blouse: { name: '女式衬衫', cat: 'top', en: 'a women\'s blouse', cut: c('top', 'v', .9, .85, .4, .1, .55), fabric: 'satin', warm: 1, formal: 3 },
  polo: { name: 'Polo 衫', cat: 'top', en: 'a polo shirt', cut: c('top', 'collar', .32, .92, .32, 0, .4), warm: 1, formal: 2 },
  sweater: { name: '毛衣', cat: 'top', en: 'a knitted sweater pullover', cut: c('top', 'crew', 1, .88, .5, -.1, .5), fabric: 'knit', warm: 3, formal: 2 },
  turtleneck: { name: '高领衫', cat: 'top', en: 'a turtleneck sweater', cut: c('top', 'turtle', 1, .85, .22, 0, .2), fabric: 'knit', warm: 3, formal: 3 },
  sweatshirt: { name: '卫衣', cat: 'top', en: 'a crewneck sweatshirt', cut: c('top', 'crew', 1, .92, .58, -.1, .6), warm: 3, formal: 1 },
  hoodie: { name: '连帽卫衣', cat: 'top', en: 'a hoodie with a hood', cut: c('top', 'hood', 1, .95, .62, -.1, .6), warm: 3, formal: 1 },
  vest: { name: '马甲', cat: 'outer', en: 'a sleeveless vest waistcoat gilet', cut: c('top', 'v', 0, .9, .35), warm: 2, formal: 2 },
  cardigan: { name: '开衫', cat: 'outer', en: 'a cardigan', cut: { ...c('top', 'v', 1, .95, .45, 0, .5), open: true }, fabric: 'knit', warm: 2, formal: 2 },
  jacket: { name: '夹克', cat: 'outer', en: 'a casual jacket', cut: c('top', 'collar', 1, .85, .55, 0, .55), warm: 3, formal: 2 },
  denimjacket: { name: '牛仔外套', cat: 'outer', en: 'a denim jacket', cut: c('top', 'collar', 1, .78, .5, 0, .5), fabric: 'denim', warm: 3, formal: 1 },
  leatherjacket: { name: '皮衣', cat: 'outer', en: 'a leather biker jacket', cut: c('top', 'collar', 1, .75, .42, 0, .42), fabric: 'leather', warm: 3, formal: 2 },
  blazer: { name: '西装外套', cat: 'outer', en: 'a blazer suit jacket', cut: { ...c('top', 'v', 1, 1.05, .42, 0, .38), open: true }, fabric: 'wool', warm: 2, formal: 4 },
  coat: { name: '大衣', cat: 'outer', en: 'a long wool coat or trench coat', cut: { ...c('top', 'collar', 1, 1.85, .55, .15, .55), open: true }, fabric: 'wool', warm: 4, formal: 3 },
  puffer: { name: '羽绒服', cat: 'outer', en: 'a quilted puffer down jacket', cut: c('top', 'hood', 1, 1, .85, 0, .85), fabric: 'puffer', warm: 5, formal: 1 },
  dress: { name: '连衣裙', cat: 'dress', en: 'a dress', cut: c('dress', 'scoop', .28, 1.85, .25, .35, .4), warm: 1, formal: 3 },
  slipdress: { name: '吊带裙', cat: 'dress', en: 'a slip dress with spaghetti straps', cut: c('dress', 'strap', 0, 2.2, .15, .2), fabric: 'satin', warm: 0, formal: 3 },
  maxidress: { name: '长裙', cat: 'dress', en: 'a long maxi dress evening gown', cut: c('dress', 'v', .3, 2.8, .25, .45, .4), warm: 1, formal: 4 },
  jeans: { name: '牛仔裤', cat: 'bottom', en: 'blue denim jeans', cut: c('pants', 'crew', 0, 1, .32), fabric: 'denim', warm: 2, formal: 1 },
  trousers: { name: '西裤', cat: 'bottom', en: 'formal dress trousers slacks', cut: c('pants', 'crew', 0, 1, .4), fabric: 'wool', warm: 2, formal: 4 },
  casualpants: { name: '休闲裤', cat: 'bottom', en: 'casual cotton pants chinos', cut: c('pants', 'crew', 0, 1, .4), warm: 2, formal: 2 },
  sweatpants: { name: '运动裤', cat: 'bottom', en: 'sweatpants joggers', cut: c('pants', 'crew', 0, 1, .55, -.3), warm: 3, formal: 0 },
  widepants: { name: '阔腿裤', cat: 'bottom', en: 'wide leg pants palazzo', cut: c('pants', 'crew', 0, 1, .7, .55), warm: 2, formal: 3 },
  leggings: { name: '紧身裤', cat: 'bottom', en: 'tight leggings', cut: c('pants', 'crew', 0, .97, 0), warm: 2, formal: 0 },
  shorts: { name: '短裤', cat: 'bottom', en: 'shorts', cut: c('pants', 'crew', 0, .28, .5, .1), warm: 0, formal: 1 },
  skirt: { name: '半身裙', cat: 'bottom', en: 'a flared skirt', cut: c('skirt', 'crew', 0, 1.8, .15, .7), warm: 1, formal: 2 },
  pencilskirt: { name: '包臀裙', cat: 'bottom', en: 'a straight pencil skirt', cut: c('skirt', 'crew', 0, 1.9, .1, 0), warm: 1, formal: 3 },
  miniskirt: { name: '短裙', cat: 'bottom', en: 'a mini skirt', cut: c('skirt', 'crew', 0, 1.35, .15, .5), warm: 0, formal: 1 },
  sneakers: { name: '运动鞋', cat: 'shoes', en: 'sneakers trainers sport shoes', acc: 'sneaker', warm: 2, formal: 1 },
  boots: { name: '靴子', cat: 'shoes', en: 'boots', acc: 'boot', fabric: 'leather', warm: 4, formal: 2 },
  leathershoes: { name: '皮鞋', cat: 'shoes', en: 'leather shoes loafers oxfords', acc: 'loafer', fabric: 'leather', warm: 2, formal: 4 },
  flats: { name: '平底鞋', cat: 'shoes', en: 'women\'s ballet flats', acc: 'loafer', warm: 1, formal: 2 },
  heels: { name: '高跟鞋', cat: 'shoes', en: 'high heels stiletto pumps', acc: 'heel', warm: 1, formal: 4 },
  sandals: { name: '凉鞋拖鞋', cat: 'shoes', en: 'sandals slippers flip flops', acc: 'sandal', warm: 0, formal: 1 },
  handbag: { name: '手提包', cat: 'bag', en: 'a handbag tote bag', acc: 'handbag', warm: 0, formal: 3 },
  crossbody: { name: '斜挎包', cat: 'bag', en: 'a crossbody shoulder bag with strap', acc: 'crossbody', warm: 0, formal: 2 },
  backpack: { name: '双肩包', cat: 'bag', en: 'a backpack', acc: 'backpack', warm: 0, formal: 1 },
  cap: { name: '鸭舌帽', cat: 'hat', en: 'a baseball cap', acc: 'cap', warm: 1, formal: 0 },
  beanie: { name: '毛线帽', cat: 'hat', en: 'a knitted beanie winter hat', acc: 'beanie', warm: 4, formal: 0 },
  bucket: { name: '渔夫帽', cat: 'hat', en: 'a bucket hat', acc: 'bucket', warm: 1, formal: 0 },
  widebrim: { name: '宽檐帽', cat: 'hat', en: 'a wide brim fedora or straw hat', acc: 'widebrim', warm: 1, formal: 2 },
  glasses: { name: '眼镜', cat: 'eyewear', en: 'eyeglasses with clear lenses', acc: 'glasses', warm: 0, formal: 2 },
  sunglasses: { name: '太阳镜', cat: 'eyewear', en: 'dark sunglasses', acc: 'glasses', warm: 0, formal: 1 },
  socks: { name: '袜子', cat: 'socks', en: 'socks', acc: 'socks', warm: 2, formal: 1, height: .3 },
  scarf: { name: '围巾', cat: 'acc', en: 'a scarf', acc: 'scarf', fabric: 'wool', warm: 4, formal: 2 },
  necklace: { name: '项链', cat: 'acc', en: 'a necklace', acc: 'necklace', warm: 0, formal: 3 },
  earring: { name: '耳环', cat: 'acc', en: 'earrings', acc: 'earring', warm: 0, formal: 3 },
  watch: { name: '手表', cat: 'acc', en: 'a wrist watch', acc: 'watch', warm: 0, formal: 3 },
  belt: { name: '皮带', cat: 'acc', en: 'a leather belt', acc: 'belt', warm: 0, formal: 2 },
  tie: { name: '领带', cat: 'acc', en: 'a necktie', acc: 'tie', warm: 0, formal: 4 },
};
export const STYLES: Record<string, [string, string]> = { casual: ['休闲', 'casual everyday clothing'], minimal: ['简约', 'minimalist plain clothing'], sport: ['运动', 'athletic sportswear'], street: ['街头', 'streetwear with bold graphics'], office: ['通勤', 'office business clothing'], formal: ['正式', 'elegant formal wear'], sweet: ['甜美', 'cute sweet feminine clothing with ruffles or bows'], vintage: ['复古', 'vintage retro clothing'], boho: ['度假', 'bohemian holiday beach clothing'] };
export const SEASONS: Record<string, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
export const OCCASIONS: Record<string, string> = { daily: '日常', work: '上班', date: '约会', party: '聚会', formal: '正式场合', sport: '运动', travel: '旅行', home: '居家' };
export const FABRICS: Record<Fabric, [string, string]> = { cotton: ['棉质', 'smooth cotton jersey fabric'], knit: ['针织', 'knitted wool yarn texture'], denim: ['牛仔', 'denim fabric'], leather: ['皮革', 'shiny leather'], satin: ['缎面', 'silky satin fabric'], wool: ['毛呢', 'thick wool felt tweed fabric'], puffer: ['羽绒', 'quilted padded nylon'], sheer: ['薄纱', 'sheer transparent chiffon'] };
export const PATTERNS: Record<string, [string, string]> = { plain: ['纯色', 'plain solid color clothing without pattern'], stripe: ['条纹', 'striped clothing'], check: ['格纹', 'plaid checkered clothing'], floral: ['花卉', 'floral print clothing'], dot: ['波点', 'polka dot clothing'], graphic: ['印花图案', 'clothing with a graphic print or logo text'], geo: ['几何花纹', 'clothing with an abstract geometric pattern'], block: ['撞色', 'color block clothing with large color panels'] };
export const NECKS: Record<Cut['neck'], [string, string]> = { crew: ['圆领', 'a top with a round crew neck'], v: ['V 领', 'a top with a deep v-neck'], scoop: ['大圆领', 'a top with a wide scoop neckline'], turtle: ['高领', 'a turtleneck'], collar: ['衬衫领', 'a top with a pointed shirt collar'], hood: ['连帽', 'a top with a hood'], strap: ['吊带', 'a top with thin shoulder straps'] };
export const BRANDS = ['Nike', 'Adidas', 'Puma', 'Uniqlo', 'Zara', 'H&M', "Levi's", 'Converse', 'Vans', 'New Balance', 'The North Face', 'Champion', 'Gucci', 'Louis Vuitton', 'Chanel', 'Lacoste', 'Ralph Lauren', 'Tommy Hilfiger', 'Calvin Klein', 'Under Armour', 'Fila', 'Dior', 'Prada', 'Burberry', 'Supreme'];
export const PERSON = ['a photo of a person wearing clothes', 'clothes laid flat or hanging without any person'];
export const JUNK = ['a photo of food, scenery, furniture, animal or document', 'a photo of a clothing or fashion item'];
