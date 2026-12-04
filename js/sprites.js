// 像素精灵：用字符画定义，运行时生成 canvas
function mk(rows, pal) {
  const h = rows.length;
  let w = 0;
  for (const r of rows) w = Math.max(w, r.length);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const col = pal[rows[y][x]];
      if (!col) continue;
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// 生成尸体版本：上下翻转并褪色
function deadVersion(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.translate(0, src.height);
  g.scale(1, -1);
  g.drawImage(src, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const a = (d[i] + d[i + 1] + d[i + 2]) / 3;
    d[i] = a * 0.75 + 40; d[i + 1] = a * 0.7 + 28; d[i + 2] = a * 0.55 + 18;
  }
  g.putImageData(im, 0, 0);
  return c;
}

export const SPR = {};

export function buildSprites() {
  SPR.mushroom = mk([
    '.....rrrrrr.....',
    '...rrRRrrrwrr...',
    '..rRRwwRrrrrrr..',
    '.rRRRwwRrrrwwrr.',
    '.rRRRRRrrrrwwrr.',
    'rrRwwRrrrrrrrrrr',
    'rrRwwRrrrwwrrrrr',
    'rrrRRrrrrwwrrrrr',
    '.ddddddddddddd..',
    '..gdgdgdgdgdg...',
    '.....cssssc.....',
    '.....cssssc.....',
    '.....cssssc.....',
    '....ccsssscc....',
    '...ccssssssccc..',
    '................',
  ], { r: '#9a5cdb', R: '#c48cff', w: '#f4ecff', d: '#5e3a8c', g: '#7d5bb0', c: '#b8a98a', s: '#efe4c8' });

  const ant = { k: '#1c1210', h: '#3a2418', H: '#6a4430', l: '#2a1a14', e: '#e8d070' };
  SPR.ant = [mk([
    '.........k',
    '........k.',
    '.tt..bb.hh',
    'tTtt.bbhHe',
    'tttt.bbhhh',
    '.l.l..l.l.',
    'l...l.l..l',
  ], { ...ant, t: '#2a1a14', T: '#5a3a28', b: '#2a1a14' }), mk([
    '........k.',
    '.........k',
    '.tt..bb.hh',
    'tTtt.bbhHe',
    'tttt.bbhhh',
    '..l.l.l..l',
    '.l..l..l..',
  ], { ...ant, t: '#2a1a14', T: '#5a3a28', b: '#2a1a14' })];

  const bt = { s: '#2d5d6e', S: '#5fb3c4', h: '#1c2a30', g: '#14202a', l: '#14202a', e: '#f0e060' };
  SPR.beetle = [mk([
    '............',
    '...ssssss...',
    '..sSSssssss.',
    '.sSSsssssssh',
    '.ssssssssshe',
    '..gggggggghh',
    '..l..l..l...',
    '.l..l..l..l.',
  ], bt), mk([
    '............',
    '...ssssss...',
    '..sSSssssss.',
    '.sSSsssssssh',
    '.ssssssssshe',
    '..gggggggghh',
    '...l..l..l..',
    '..l..l..l...',
  ], bt)];

  const sl = { o: '#c9b26a', s: '#a68a3c', S: '#d6be72', d: '#6e5a24', e: '#1a1a10' };
  SPR.slug = [mk([
    '...........o.o',
    '............oo',
    '.......sssssse',
    '..ssSSssssssss',
    '.sSSSssssssss.',
    'dddddddddddd..',
  ], sl), mk([
    '..........o.o.',
    '...........oo.',
    '......sssssse.',
    '.ssSSsssssssss',
    'sSSSsssssssss.',
    'ddddddddddddd.',
  ], sl)];

  const bo = { b: '#4a2c1c', B: '#7a4a2c', e: '#ff4030', n: '#c08a6a', w: '#f0eadc', t: '#f0eadc', l: '#3a2214', k: '#1a0f08', m: '#a86a3c' };
  SPR.boar = [mk([
    '....m..m..m.......',
    '...bbbbbbbbbb.....',
    '..bBBBBBBBBBBbb...',
    '.bBBBBBBBBBBBBbbb.',
    'bbBBBBBBBBBBBBbbe.',
    'bBBBBBBBBBBBBBBbbb',
    'bBBBBBBBBBBBBBbbnn',
    '.bBBBBBBBBBBBBbbbn',
    '..bbbbbbbbbbbbbwt.',
    '..ll.ll....ll.ll..',
    '..ll.ll....ll.ll..',
    '..kk.kk....kk.kk..',
  ], bo), mk([
    '....m..m..m.......',
    '...bbbbbbbbbb.....',
    '..bBBBBBBBBBBbb...',
    '.bBBBBBBBBBBBBbbb.',
    'bbBBBBBBBBBBBBbbe.',
    'bBBBBBBBBBBBBBBbbb',
    'bBBBBBBBBBBBBBbbnn',
    '.bBBBBBBBBBBBBbbbn',
    '..bbbbbbbbbbbbbwt.',
    '...ll.ll..ll.ll...',
    '...ll.ll..ll.ll...',
    '...kk.kk..kk.kk...',
  ], bo)];

  for (const k of ['ant', 'beetle', 'slug', 'boar']) SPR[k + '_dead'] = deadVersion(SPR[k][0]);

  // 食物
  SPR.leaves = mk([
    '...oo.....',
    '.oOoyo.r..',
    'oOoyoorRr.',
    '.yoOoorrr.',
    '..oyoO.r..',
    '...oo.....',
  ], { o: '#9a5a26', O: '#c4823a', y: '#d8a848', r: '#7a3a1e', R: '#a8502a' });
  SPR.log = mk([
    '................',
    '.bbbbbbbbbbbbb..',
    'bBmBbbBbbmBbbcCc',
    'bbbbBbbmbbbbbcrc',
    'bBbbbbBbbbBbbcCc',
    '.bbbbbbbbbbbbb..',
    '..m....m........',
  ], { b: '#4e3420', B: '#6e4a2c', m: '#5f8a3a', c: '#8a6a44', C: '#a8865a', r: '#5a3e24' });
  SPR.dbeetle = deadVersion(SPR.beetle[0]);
  SPR.mouse = mk([
    '............',
    '..ee........',
    '.mmmmmmm....',
    'mxmmmmmmmt..',
    '.mmmmmmmm.tt',
    '..p..p......',
  ], { m: '#8a8078', e: '#c0a0a0', x: '#2a2020', t: '#c09a90', p: '#c09a90' });
  SPR.bird = mk([
    '....fff.....',
    '..ffFfff....',
    '.kfffffffff.',
    'yfffFffff...',
    '.ffffff.....',
    '..l..l......',
  ], { f: '#7a6a5a', F: '#a89078', k: '#1a1410', y: '#d0a040', l: '#a07a50' });
  SPR.crystal = mk([
    '...c....',
    '..cCc...',
    '..cCc.c.',
    '.ccCccCc',
    '.cCCccCc',
    'rrcCcccr',
    'rrrrrrrr',
  ], { c: '#3fa8a0', C: '#9ff0e0', r: '#4a4038' });
  SPR.dew = mk([
    '..w...',
    '.wBw..',
    '.bBBb.',
    'bBwBBb',
    'bBBBBb',
    '.bbbb.',
  ], { w: '#ffffff', B: '#8fd8ff', b: '#4a9ad0' });

  // 地形装饰
  SPR.tree = mk([
    '.....gggggg.....',
    '...ggGGggGggg...',
    '..gGGggggGGggg..',
    '.ggGgggGgggggGg.',
    '.gggggGGggggggg.',
    'ggGgggggggGggggd',
    'gggggGgggggggggd',
    '.ggggggggggggdd.',
    '.dgggggggggdddd.',
    '..ddddggdddddd..',
    '....dddbbddd....',
    '......bBbb......',
    '......bBbb......',
    '.....bbBbbb.....',
    '....r.....r.....',
  ], { g: '#1f4a2a', G: '#2f6a38', d: '#163620', b: '#4a3222', B: '#6a4830', r: '#3a2a1a' });
  SPR.rock = mk([
    '................',
    '................',
    '................',
    '.....rrrrr......',
    '...rrRRRrrrr....',
    '..rRRRrrrrrrr...',
    '..rRrrrrrrrrrd..',
    '.rrrrrrrrrrrrdd.',
    '.rrrrrrmrrrrddd.',
    '.drrrrrrrrrdddd.',
    '..ddddddddddddd.',
    '....ssssssss....',
  ], { r: '#7a7c84', R: '#a6a8b0', d: '#55565e', m: '#5f8a3a', s: '#1e3424' });
}
