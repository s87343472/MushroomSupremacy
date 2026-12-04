// 地图生成、寻路、地形绘制
import { SPR } from './sprites.js';

export const W = 72, H = 72;
export const T = { GRASS: 0, MOSS: 1, PATH: 2, ROCK: 3, WATER: 4, TREE: 5, LITTER: 6 };

export function rng(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function blocked(t) { return t === T.ROCK || t === T.WATER || t === T.TREE; }
export function inMap(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }

// 三关配置：时长、地形、怪物节奏
export const STAGES = [
  {
    name: '森林边缘', desc: '稀疏的林地，兵蚁沿着小径巡逻。', dur: 240,
    moss: 10, litter: 6, ponds: 2, trees: 70, rocks: 40, loops: 3, food: 52, foodEvery: 6,
    foodW: { leaves: 5, dew: 2, dbeetle: 2, mouse: 1, crystal: 0.6, log: 1, bird: 0.6 },
    spawn: { ant0: 3, beetle0: 1, slug0: 0, antEvery: 45, antMax: 8, beetleAt: [90, 170], slugAt: [] },
  },
  {
    name: '腐木林', desc: '倒木遍地，食物丰富，巨蛞蝓在暗处游荡。', dur: 300,
    moss: 8, litter: 16, ponds: 1, trees: 110, rocks: 35, loops: 4, food: 60, foodEvery: 5,
    foodW: { log: 4, leaves: 4, dbeetle: 2, mouse: 1.2, crystal: 0.8, dew: 1.2, bird: 0.8 },
    spawn: { ant0: 4, beetle0: 2, slug0: 0, antEvery: 40, antMax: 11, beetleAt: [60, 140, 220], slugAt: [100, 200] },
  },
  {
    name: '森林深处', desc: '古老的苔藓之地。野猪王会在后半段闯入。', dur: 360,
    moss: 18, litter: 8, ponds: 3, trees: 150, rocks: 50, loops: 4, food: 62, foodEvery: 5,
    foodW: { leaves: 3, log: 3, dbeetle: 2, mouse: 1.5, bird: 1.2, crystal: 1, dew: 1.2 },
    spawn: { ant0: 4, beetle0: 3, slug0: 1, antEvery: 35, antMax: 13, beetleAt: [60, 120, 180, 240], slugAt: [90, 180, 270], bossAt: 230 },
  },
];

export function generate(seed, stage, nSites) {
  const R = rng(seed);
  const map = new Uint8Array(W * H);
  const id = (x, y) => y * W + x;

  function blob(type, count, rmin, rmax, only) {
    for (let k = 0; k < count; k++) {
      const cx = 4 + R() * (W - 8), cy = 4 + R() * (H - 8);
      const r = rmin + R() * (rmax - rmin);
      for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
        for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
          if (!inMap(x, y)) continue;
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + (R() - 0.5) * 1.6;
          if (d < r && (only == null || only.includes(map[id(x, y)]))) map[id(x, y)] = type;
        }
      }
    }
  }

  blob(T.MOSS, stage.moss, 2.5, 6, null);
  blob(T.LITTER, stage.litter, 2, 4, [T.GRASS, T.MOSS]);
  blob(T.WATER, stage.ponds, 2.5, 4.5, null);
  for (let i = 0; i < stage.trees; i++) {
    const x = 2 + Math.floor(R() * (W - 4)), y = 2 + Math.floor(R() * (H - 4));
    if (map[id(x, y)] !== T.WATER) map[id(x, y)] = T.TREE;
  }
  for (let i = 0; i < stage.rocks; i++) {
    const x = 2 + Math.floor(R() * (W - 4)), y = 2 + Math.floor(R() * (H - 4));
    if (map[id(x, y)] !== T.WATER) map[id(x, y)] = T.ROCK;
  }
  // 边界是密林
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) map[id(x, y)] = T.TREE;
  }

  // 兽径：几条环形巡逻路线
  const loops = [];
  for (let k = 0; k < stage.loops; k++) {
    const cx = 14 + R() * (W - 28), cy = 14 + R() * (H - 28);
    const n = 5, pts = [];
    const a0 = R() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2 + (R() - 0.5) * 0.6;
      const r = 6 + R() * 7;
      pts.push([
        Math.max(3, Math.min(W - 4, Math.round(cx + Math.cos(a) * r))),
        Math.max(3, Math.min(H - 4, Math.round(cy + Math.sin(a) * r))),
      ]);
    }
    const full = [];
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const mid = [
        Math.max(3, Math.min(W - 4, Math.round((a[0] + b[0]) / 2 + (R() - 0.5) * 6))),
        Math.max(3, Math.min(H - 4, Math.round((a[1] + b[1]) / 2 + (R() - 0.5) * 6))),
      ];
      for (const [s, e] of [[a, mid], [mid, b]]) {
        const p = carvePath(map, s[0], s[1], e[0], e[1]);
        if (p) for (const q of p) full.push(q);
      }
    }
    for (const [x, y] of full) map[id(x, y)] = T.PATH;
    if (full.length > 8) loops.push(full);
  }

  // 落点候选
  const sites = [];
  let tries = 0;
  while (sites.length < nSites && tries < 4000) {
    tries++;
    const x = 6 + Math.floor(R() * (W - 12)), y = 6 + Math.floor(R() * (H - 12));
    const t = map[id(x, y)];
    if (blocked(t) || t === T.PATH) continue;
    const minD = tries < 2500 ? 15 : 10;
    if (sites.some(s => Math.hypot(s.x - x, s.y - y) < minD)) continue;
    sites.push({ x, y });
  }

  return { map, loops, sites };
}

// 挖兽径用：只避开水，可以穿过树和石头
function carvePath(map, sx, sy, tx, ty) {
  return bfs(map, sx, sy, tx, ty, (t, x, y) => t !== T.WATER && x > 1 && y > 1 && x < W - 2 && y < H - 2, false);
}

const prev = new Int32Array(W * H);
const queue = new Int32Array(W * H);

function bfs(map, sx, sy, tx, ty, ok, diag) {
  sx |= 0; sy |= 0; tx |= 0; ty |= 0;
  if (!inMap(sx, sy) || !inMap(tx, ty)) return null;
  if (sx === tx && sy === ty) return [[tx, ty]];
  prev.fill(-1);
  const s = sy * W + sx, t = ty * W + tx;
  let qh = 0, qt = 0;
  queue[qt++] = s; prev[s] = s;
  const dirs = diag
    ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
    : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (qh < qt) {
    const c = queue[qh++];
    if (c === t) break;
    const cx = c % W, cy = (c / W) | 0;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (!inMap(nx, ny)) continue;
      const n = ny * W + nx;
      if (prev[n] !== -1) continue;
      if (!ok(map[n], nx, ny)) continue;
      if (dx && dy && (!ok(map[cy * W + nx], nx, cy) || !ok(map[ny * W + cx], cx, ny))) continue;
      prev[n] = c;
      queue[qt++] = n;
    }
  }
  if (prev[t] === -1) return null;
  const out = [];
  let c = t;
  while (c !== s) { out.push([c % W, (c / W) | 0]); c = prev[c]; }
  out.reverse();
  return out;
}

// 怪物寻路：返回格子中心点序列
export function findPath(map, sx, sy, tx, ty) {
  const p = bfs(map, Math.floor(sx), Math.floor(sy), Math.floor(tx), Math.floor(ty), t => !blocked(t), true);
  if (!p) return null;
  return p.map(([x, y]) => [x + 0.5, y + 0.5]);
}

// 地形贴图：每格 16 像素
export function paintTerrain(map, seed) {
  const R = rng(seed ^ 0x51ed);
  const c = document.createElement('canvas');
  c.width = W * 16; c.height = H * 16;
  const g = c.getContext('2d');
  const pick = a => a[Math.floor(R() * a.length)];
  const dots = (x, y, cols, n, size = 1) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = pick(cols);
      g.fillRect(x * 16 + Math.floor(R() * (16 - size + 1)), y * 16 + Math.floor(R() * (16 - size + 1)), size, size);
    }
  };
  const grass = (x, y) => {
    g.fillStyle = pick(['#2c4f33', '#2e5235', '#2a4a30']);
    g.fillRect(x * 16, y * 16, 16, 16);
    dots(x, y, ['#3b6a40', '#24432a', '#33603a'], 10);
    if (R() < 0.08) { // 发光蕨
      const px = x * 16 + 3 + Math.floor(R() * 9), py = y * 16 + 3 + Math.floor(R() * 9);
      g.fillStyle = '#3fa58f'; g.fillRect(px, py + 1, 1, 3); g.fillRect(px - 1, py + 1, 1, 1); g.fillRect(px + 1, py + 2, 1, 1);
      g.fillStyle = '#7ff0d4'; g.fillRect(px, py, 1, 1);
    }
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map[y * W + x];
    if (t === T.MOSS) {
      g.fillStyle = pick(['#3b6f3a', '#3d723c', '#386a37']);
      g.fillRect(x * 16, y * 16, 16, 16);
      dots(x, y, ['#4f8f45', '#336233', '#5a9a4a'], 14, 2);
      if (R() < 0.15) dots(x, y, ['#b8f27a'], 1);
    } else if (t === T.PATH) {
      g.fillStyle = pick(['#5a4630', '#5d4832', '#574330']);
      g.fillRect(x * 16, y * 16, 16, 16);
      dots(x, y, ['#6a543a', '#4b3a28'], 12);
      if (R() < 0.3) dots(x, y, ['#8a8278'], 2);
      if (R() < 0.12) { // 脚印
        g.fillStyle = '#3e2f20';
        const px = x * 16 + 4 + Math.floor(R() * 7), py = y * 16 + 4 + Math.floor(R() * 7);
        g.fillRect(px, py, 2, 1); g.fillRect(px + 3, py + 2, 2, 1);
      }
    } else if (t === T.WATER) {
      g.fillStyle = '#1f3f63';
      g.fillRect(x * 16, y * 16, 16, 16);
      dots(x, y, ['#2b5684', '#1a3555'], 10);
      if (R() < 0.4) { g.fillStyle = '#5f8fbf'; g.fillRect(x * 16 + 3 + Math.floor(R() * 8), y * 16 + 3 + Math.floor(R() * 10), 4, 1); }
    } else if (t === T.LITTER) {
      grass(x, y);
      dots(x, y, ['#8a5a2b', '#a8733a', '#6e4422', '#7a6a2a'], 9, 2);
    } else {
      grass(x, y);
    }
  }
  // 树和石头最后画，允许略微溢出
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map[y * W + x];
    if (t === T.TREE) g.drawImage(SPR.tree, x * 16, y * 16);
    else if (t === T.ROCK) g.drawImage(SPR.rock, x * 16, y * 16);
  }
  return c;
}
