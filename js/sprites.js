// 图片素材加载。素材由 tools/build_assets.py 生成
import { buildArt } from './art.js';
export const IMG = {};
export const ANIM = {};

const STATIC = ['animal_carcass', 'beetle', 'berry', 'crystal_shard', 'dense_bush', 'fern', 'forest_guardian', 'imp',
  'mana_ore', 'moss_rock', 'moss_stump', 'mushroom_player', 'potion', 'rotting_plant', 'scroll', 'slime'];
const ANIMS = ['mushroom_anim', 'imp_anim', 'beetle_anim', 'slime_anim'];

function load(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('加载失败：' + src));
    im.src = src;
  });
}

// 尸体：上下翻转并褪成灰褐色
function deadVersion(src, sx = 0, sw = src.width) {
  const c = document.createElement('canvas');
  c.width = sw; c.height = src.height;
  const g = c.getContext('2d');
  g.translate(0, src.height);
  g.scale(1, -1);
  g.drawImage(src, sx, 0, sw, src.height, 0, 0, sw, src.height);
  const im = g.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const a = (d[i] + d[i + 1] + d[i + 2]) / 3;
    d[i] = a * 0.7 + 40; d[i + 1] = a * 0.65 + 30; d[i + 2] = a * 0.5 + 20;
  }
  g.putImageData(im, 0, 0);
  return c;
}

function tint(src, f) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [r, gg, b] = f(d[i], d[i + 1], d[i + 2]);
    d[i] = Math.min(255, r); d[i + 1] = Math.min(255, gg); d[i + 2] = Math.min(255, b);
  }
  g.putImageData(im, 0, 0);
  return c;
}

// 只给蘑菇盖（洋红色部分）换色，用于本体进化外观
export function tintCap(src, rgb) {
  return tint(src, (r, g, b) => {
    if (r > 110 && b > 110 && g < 120) { const l = (r + b) / 510 * 1.25; return [rgb[0] * l, rgb[1] * l, rgb[2] * l]; }
    return [r, g, b];
  });
}

export async function loadAssets(onProgress) {
  const meta = await (await fetch('assets/meta.json')).json();
  const jobs = [
    ...STATIC.map(n => ['assets/' + n + '.png', n]),
    ...ANIMS.map(n => ['assets/' + n + '.png', n]),
    ['assets/mossy_floor.jpg', 'floor'],
  ];
  let done = 0;
  await Promise.all(jobs.map(async ([src, name]) => {
    IMG[name] = await load(src);
    done++;
    if (onProgress) onProgress(done / jobs.length);
  }));
  for (const n of ANIMS) ANIM[n] = { img: IMG[n], ...meta[n] };
  IMG.beetle_dead = deadVersion(IMG.beetle);
  IMG.ant_dead = deadVersion(IMG.imp);
  IMG.slug_dead = deadVersion(IMG.slime);
  IMG.boar_dead = deadVersion(IMG.forest_guardian);
  // 噬菌虫：用现有素材重新上色
  const fb = (r, g, b) => [g * 1.05 + 25, b * 0.45 + r * 0.3, r * 0.45];
  const fs = (r, g, b) => [g * 0.95 + 30, g * 0.55 + 10, b * 0.3];
  ANIM.fbeetle_anim = { ...ANIM.beetle_anim, img: tint(IMG.beetle_anim, fb) };
  ANIM.fslug_anim = { ...ANIM.slime_anim, img: tint(IMG.slime_anim, fs) };
  IMG.fbeetle_dead = deadVersion(tint(IMG.beetle, fb));
  IMG.fslug_dead = deadVersion(tint(IMG.slime, fs));
  IMG.fbig_dead = IMG.fslug_dead;
  IMG.beetleKing_dead = IMG.beetle_dead;
  IMG.slugKing_dead = IMG.slug_dead;
  IMG.bigLog = IMG.rotting_plant;
  // 火甲虫：11 关起出现，会烧断菌丝
  ANIM.burner_anim = { ...ANIM.beetle_anim, img: tint(IMG.beetle_anim, (r, g, b) => [g * 1.2 + 50, g * 0.45, 15]) };
  IMG.burner_dead = deadVersion(tint(IMG.beetle, (r, g, b) => [g * 1.2 + 50, g * 0.45, 15]));
  // 雷角甲（黄）、腐蚀史莱姆（紫绿）、刃螳螂（钢红）
  const th = (r, g, b) => [g * 1.1 + 70, g * 1.0 + 45, b * 0.2];
  const ac = (r, g, b) => [r * 0.4 + g * 0.45 + 40, g * 0.55 + 10, g * 0.85 + 50];
  const sl = (r, g, b) => [r * 0.6 + g * 0.5 + 70, g * 0.3 + 20, b * 0.5 + 45];
  ANIM.thunder_anim = { ...ANIM.beetle_anim, img: tint(IMG.beetle_anim, th) };
  ANIM.acid_anim = { ...ANIM.slime_anim, img: tint(IMG.slime_anim, ac) };
  ANIM.slash_anim = { ...ANIM.imp_anim, img: tint(IMG.imp_anim, sl) };
  IMG.thunder_dead = deadVersion(tint(IMG.beetle, th));
  IMG.acid_dead = deadVersion(tint(IMG.slime, ac));
  IMG.slasher_dead = deadVersion(tint(IMG.imp, sl));
  // Boss：蕈甲女王（紫金）、腐沼之王（墨绿）
  const qn = (r, g, b) => [g * 0.85 + 70, g * 0.5 + 25, b * 0.8 + 70];
  const sw = (r, g, b) => [g * 0.28 + 25, g * 0.5 + 20, g * 0.22 + 20];
  ANIM.queen_anim = { ...ANIM.beetle_anim, img: tint(IMG.beetle_anim, qn) };
  ANIM.swamp_anim = { ...ANIM.slime_anim, img: tint(IMG.slime_anim, sw) };
  IMG.queen_dead = deadVersion(tint(IMG.beetle, qn));
  IMG.swamp_dead = deadVersion(tint(IMG.slime, sw));
  // 代码绘制的地上菇和 Boss 王冠
  buildArt(IMG);
  try { await document.fonts.load('16px Silkscreen'); } catch (e) { /* 字体加载失败就用系统字体 */ }
}
