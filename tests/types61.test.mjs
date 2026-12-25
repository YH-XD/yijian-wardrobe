import test from 'node:test';
import assert from 'node:assert/strict';
import { mappedType } from '../src/logic/external-record.ts';
import { TYPES } from '../src/logic/taxonomy.ts';
// Gemini 助手会写的 61 种款式，以及每一种在衣见里变成什么。空白代表要用户自己选分类。
const want = {
  Tops: { 'T-Shirt': 'tee', 'Polo Shirt': 'polo', Shirt: 'shirt', Blouse: 'blouse', 'Tank Top': 'tank', Sweater: 'sweater', Knitwear: 'sweater' },
  Bottoms: { Pants: 'casualpants', Shorts: 'shorts', Jeans: 'jeans', 'Denim Shorts': 'shorts', 'Cotton Pants': 'casualpants', Sweatpants: 'sweatpants', Joggers: 'sweatpants', 'Formal Trousers': 'trousers', Leggings: 'leggings', Skirt: 'skirt' },
  Dresses: { 'Mini Dress': 'dress', 'Midi Dress': 'dress', 'Maxi Dress': 'maxidress', 'Casual Dress': 'dress', 'Formal Dress': 'dress' },
  Outerwear: { Jacket: 'jacket', Hoodie: 'hoodie', Blazer: 'blazer', Coat: 'coat', Cardigan: 'cardigan', Windbreaker: 'jacket', 'Puffer Jacket': 'puffer' },
  Shoes: { Sneakers: 'sneakers', 'Running Shoes': 'sneakers', 'Formal Shoes': 'leathershoes', Loafers: 'leathershoes', Sandals: 'sandals', Slippers: 'sandals', Boots: 'boots', 'High Heels': 'heels' },
  Bags: { Handbag: 'handbag', Backpack: 'backpack', 'Shoulder Bag': 'crossbody', 'Crossbody Bag': 'crossbody', 'Tote Bag': 'handbag', Clutch: 'handbag' },
  Hats: { 'Baseball Cap': 'cap', 'Bucket Hat': 'bucket', Beanie: 'beanie', Fedora: 'widebrim', Visor: '' },
  Eyewear: { Glasses: 'glasses', Sunglasses: 'sunglasses' },
  Accessories: { Watch: 'watch', Belt: 'belt', Necklace: 'necklace', Bracelet: '', Earrings: 'earring', Ring: '', Scarf: 'scarf', Tie: 'tie' },
  Socks: { 'Ankle Socks': 'socks', 'Crew Socks': 'socks', 'Long Socks': 'socks' },
};
const row = (Category, Subcategory, more = {}) => ({ Category, Subcategory, 'Sleeve Length': '', 'Garment Length': '', ...more });
const all = Object.entries(want).flatMap(([c, l]) => Object.entries(l).map(([s, t]) => [c, s, t]));
test('the agreed list has 61 styles', () => assert.equal(all.length, 61));
for (const [c, s, t] of all) test(`${c} / ${s} → ${t ? TYPES[t].name : '请用户选分类'}`, () => assert.equal(mappedType(row(c, s), TYPES), t));
test('crossing groups is allowed for hoodies only', () => {
  assert.equal(mappedType(row('Tops', 'Hoodie'), TYPES), 'hoodie');
  for (const [c, s] of [['Outerwear', 'Sweater'], ['Tops', 'Jacket'], ['Bottoms', 'Hoodie'], ['Outerwear', 'T-Shirt'], ['Other / Needs Review', 'T-Shirt'], ['', 'Hoodie']]) assert.equal(mappedType(row(c, s), TYPES), '', c + '/' + s);
});
test('sleeve and length still refine the type', () => {
  assert.equal(mappedType(row('Tops', 'Shirt', { 'Sleeve Length': 'Short Sleeve' }), TYPES), 'shortshirt');
  assert.equal(mappedType(row('Bottoms', 'Cotton Pants', { 'Garment Length': 'Short' }), TYPES), 'shorts');
  assert.equal(mappedType(row('Dresses', 'Formal Dress', { 'Garment Length': 'Maxi' }), TYPES), 'maxidress');
});
