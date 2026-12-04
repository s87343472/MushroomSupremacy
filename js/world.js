// 地图生成、寻路、地形绘制
import { IMG } from './sprites.js';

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
    name: '森林边缘', desc: '稀疏的林地，林间小鬼沿着兽径巡逻。', dur: 240,
    moss: 10, litter: 6, ponds: 2, trees: 70, rocks: 40, loops: 3, food: 52, foodEvery: 6,
    foodW: { leaves: 5, dew: 2, dbeetle: 2, mouse: 1, crystal: 0.6, log: 1, bird: 0.6, scroll: 0.3 },
    spawn: { ant0: 3, beetle0: 1, slug0: 0, antEvery: 45, antMax: 8, beetleAt: [90, 170], slugAt: [] },
  },
  {
    name: '腐木林', desc: '倒木遍地，食物丰富，苔藓史莱姆在暗处游荡。', dur: 300,
    moss: 8, litter: 16, ponds: 1, trees: 110, rocks: 35, loops: 4, food: 60, foodEvery: 5,
    foodW: { log: 4, leaves: 4, dbeetle: 2, mouse: 1.2, crystal: 0.8, dew: 1.2, bird: 0.8, scroll: 0.4 },
    spawn: { ant0: 4, beetle0: 2, slug0: 0, antEvery: 40, antMax: 11, beetleAt: [60, 140, 220], slugAt: [100, 200] },
  },
  {
    name: '森林深处', desc: '古老的苔藓之地。森林守卫会在后半段苏醒。', dur: 360,
    moss: 18, litter: 8, ponds: 3, trees: 150, rocks: 50, loops: 4, food: 62, foodEvery: 5,
    foodW: { leaves: 3, log: 3, dbeetle: 2, mouse: 1.5, bird: 1.2, crystal: 1, dew: 1.2, scroll: 0.5 },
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

// 地形贴图：画布按每格 32 像素绘制（2 倍精度），渲染时缩放到每格 16 世界像素
export function paintTerrain(map, seed) {
  const R = rng(seed ^ 0x51ed);
  const K = 32;
  const c = document.createElement('canvas');
  c.width = W * K; c.height = H * K;
  const g = c.getContext('2d');
  const pick = a => a[Math.floor(R() * a.length)];

  // 苔藓地面纹理铺满
  const pat = g.createPattern(IMG.floor, 'repeat');
  pat.setTransform(new DOMMatrix().scale(0.6));
  g.fillStyle = pat;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(4,12,8,0.18)';
  g.fillRect(0, 0, c.width, c.height);

  const blobAt = (x, y, r, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc((x + 0.5) * K + (R() - 0.5) * 6, (y + 0.5) * K + (R() - 0.5) * 6, r * K, 0, Math.PI * 2);
    g.fill();
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map[y * W + x];
    if (t === T.MOSS) {
      const cx = (x + 0.5) * K, cy = (y + 0.5) * K, gr = g.createRadialGradient(cx, cy, 0, cx, cy, K * 1.1);
      gr.addColorStop(0, 'rgba(130,220,100,0.16)'); gr.addColorStop(1, 'rgba(130,220,100,0)');
      g.fillStyle = gr; g.fillRect(cx - K * 1.1, cy - K * 1.1, K * 2.2, K * 2.2);
      if (R() < 0.35) { g.fillStyle = pick(['#b8f27a', '#7ff0d4']); g.fillRect(x * K + R() * K, y * K + R() * K, 2, 2); }
    } else if (t === T.LITTER) {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = pick(['#8a5a2b', '#a8733a', '#6e4422', '#9a7a32']);
        g.fillRect(x * K + R() * (K - 4), y * K + R() * (K - 4), 4, 3);
      }
    }
  }
  // 兽径：连续的泥土小路
  const isPath = (x, y) => inMap(x, y) && map[y * W + x] === T.PATH;
  const pathLines = () => {
    g.beginPath();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!isPath(x, y)) continue;
      const cx = (x + 0.5) * K, cy = (y + 0.5) * K;
      g.moveTo(cx, cy); g.lineTo(cx + 0.1, cy);
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        if (!isPath(x + dx, y + dy)) continue;
        if (dx && dy && (isPath(x + dx, y) || isPath(x, y + dy))) continue;
        g.moveTo(cx, cy); g.lineTo(cx + dx * K, cy + dy * K);
      }
    }
  };
  g.lineCap = 'round'; g.lineJoin = 'round';
  pathLines(); g.strokeStyle = 'rgba(40,30,18,0.45)'; g.lineWidth = K * 1.0; g.stroke();
  pathLines(); g.strokeStyle = '#5a432c'; g.lineWidth = K * 0.62; g.stroke();
  pathLines(); g.strokeStyle = 'rgba(120,95,62,0.35)'; g.lineWidth = K * 0.25; g.stroke();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (map[y * W + x] !== T.PATH) continue;
    for (let i = 0; i < 4; i++) { g.fillStyle = pick(['#735a3e', '#4a3826', '#8a8278']); g.fillRect(x * K + R() * (K - 2), y * K + R() * (K - 2), 2, 2); }
    if (R() < 0.15) { g.fillStyle = '#3a2c1c'; const px = x * K + 8 + R() * 14, py = y * K + 8 + R() * 14; g.fillRect(px, py, 4, 2); g.fillRect(px + 6, py + 4, 4, 2); }
  }
  // 水塘
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map[y * W + x] === T.WATER) { g.fillStyle = '#13304a'; g.fillRect(x * K - 3, y * K - 3, K + 6, K + 6); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (map[y * W + x] !== T.WATER) continue;
    blobAt(x, y, 0.55, '#1d4466');
    if (R() < 0.5) { g.fillStyle = 'rgba(140,200,240,0.45)'; g.fillRect(x * K + 6 + R() * 14, y * K + 6 + R() * 20, 8, 2); }
  }
  // 发光蕨（装饰）
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const t = map[y * W + x];
    if ((t === T.GRASS || t === T.MOSS) && R() < 0.035) {
      const h = 18 + R() * 8, w = h * IMG.fern.width / IMG.fern.height;
      g.drawImage(IMG.fern, x * K + R() * (K - w), y * K + K - h, w, h);
    }
  }
  // 障碍物：按行从上到下画，后画的压住前面的
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map[y * W + x];
    if (t === T.TREE) {
      const edge = x < 2 || y < 2 || x >= W - 2 || y >= H - 2;
      const img = !edge && R() < 0.2 ? IMG.moss_stump : IMG.dense_bush;
      const w = (edge ? 50 : 44 + R() * 8), h = w * img.height / img.width;
      g.drawImage(img, x * K + K / 2 - w / 2 + (R() - 0.5) * 4, y * K + K - h + 6, w, h);
    } else if (t === T.ROCK) {
      const w = 34 + R() * 6, h = w * IMG.moss_rock.height / IMG.moss_rock.width;
      g.drawImage(IMG.moss_rock, x * K + K / 2 - w / 2, y * K + K - h + 3, w, h);
    }
  }
  return c;
}
