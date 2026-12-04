// 图片素材加载。素材由 tools/build_assets.py 生成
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
  try { await document.fonts.load('16px Silkscreen'); } catch (e) { /* 字体加载失败就用系统字体 */ }
}
