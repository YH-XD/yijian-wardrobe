// 固定名称：和 Gemini 助手那边必须一模一样，改一个字两边就对不上。其他文件只从这里引用。
// tests/drive-names.test.mjs 会逐字检查这份名单。
export const ROOT_NAME = 'YIJIAN - Digital Wardrobe';
export const SHEET_NAME = 'Wardrobe Database';
export const FOLDERS = ['00 - Inbox', '01 - Tops', '02 - Bottoms', '03 - Dresses', '04 - Outerwear', '05 - Shoes', '06 - Bags', '07 - Hats', '08 - Eyewear', '09 - Accessories', '10 - Socks', '11 - Wishlist', '12 - Original Photos', '13 - My Outfits', '14 - My Avatar', '15 - Virtual Try-On'] as const;
export const INBOX = FOLDERS[0], ORIGINALS = FOLDERS[12];
/** 只读放衣服的文件夹；13 到 15 是搭配和人像，不读 */
export const READABLE: readonly string[] = FOLDERS.slice(0, 13);
/** 早期的文件夹用长横线，读取时当成同一个名字 */
export const plainDash = (name: string) => name.trim().replace(/[—–]/g, '-');
export const OLD_ROOT_NAME = ROOT_NAME.replace('-', '—');
