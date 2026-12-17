// 地图生成、寻路、地形绘制
import { IMG } from './sprites.js';
import { applySeason, LOOK } from './seasons.js';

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
// ---------- 关卡：15 关，三片森林各 5 关，第 5/10/15 关有 Boss ----------
export const STAGE_COUNT = 40;
export const PER_BIOME = 8;
const BIOMES = [
  { id: 'edge', name: '森林边缘', desc: '稀疏的林地，林间小鬼沿着兽径巡逻。',
    moss: 10, litter: 6, ponds: 2, trees: 70, rocks: 40, loops: 3, food: 52, foodEvery: 6,
    foodW: { leaves: 5, dew: 2, dbeetle: 2, mouse: 1, crystal: 0.6, log: 1, bird: 0.6, scroll: 0.3 } },
  { id: 'rot', name: '腐木林', desc: '倒木遍地，食物丰富，苔藓史莱姆在暗处游荡。',
    moss: 8, litter: 16, ponds: 1, trees: 110, rocks: 35, loops: 4, food: 60, foodEvery: 5,
    foodW: { log: 4, leaves: 4, dbeetle: 2, mouse: 1.2, crystal: 0.8, dew: 1.2, bird: 0.8, scroll: 0.4 } },
  { id: 'deep', name: '森林深处', desc: '古老的苔藓之地，地下藏着会破坏菌丝的东西。',
    moss: 18, litter: 8, ponds: 3, trees: 150, rocks: 50, loops: 4, food: 62, foodEvery: 5,
    foodW: { leaves: 3, log: 3, dbeetle: 2, mouse: 1.5, bird: 1.2, crystal: 1, dew: 1.2, scroll: 0.5 } },
  { id: 'swamp', name: '迷雾沼泽', desc: '水塘连片，浓雾里什么都看不清，能落脚的地方很少。',
    moss: 14, litter: 4, ponds: 7, trees: 90, rocks: 30, loops: 4, food: 64, foodEvery: 5,
    foodW: { leaves: 3, log: 3, dbeetle: 2, mouse: 2, bird: 1, crystal: 1, dew: 2, scroll: 0.5 } },
  { id: 'ancient', name: '菌王古林', desc: '真菌统治过的古老森林，紫色水晶在黑暗里发光，最后的守卫在这里等你。',
    moss: 20, litter: 6, ponds: 2, trees: 170, rocks: 60, loops: 5, food: 66, foodEvery: 5,
    foodW: { leaves: 2, log: 3, dbeetle: 2, mouse: 2, bird: 1.5, crystal: 1.5, dew: 1.2, scroll: 0.6 } },
];

// 生成第 i 关（从 0 开始）的配置
export function stageConfig(i) {
  const b = BIOMES[Math.min(BIOMES.length - 1, Math.floor(i / PER_BIOME))];
  const n = i + 1;
  const dur = Math.min(600, 360 + 30 * Math.floor(i / 5)); // 6 分钟起，每 5 关 +0.5 分钟，最多 10 分钟
  // 数值方案 v4：前 5 关爬升快、潜伏期短；6~15 关每关 +0.15；15 关后与原曲线相同
  const grace = i === 0 ? 150 : i <= 4 ? 75 : 90;       // 潜伏期（苟着、搅局起手更长）
  const diff = i <= 4 ? 1 + i * 0.4 : i <= 15 ? 2.6 + (i - 4) * 0.15 : 1 + 15 * 0.22 + (i - 15) * 0.13; // 怪物强度
  const boss = n % 5 === 0;
  const cap = (v, m) => Math.min(m, v);                 // 同屏数量上限，后期靠属性变强
  const hard = n > 10;                                  // 11 关起出现能破坏菌丝的敌人
  const ev = [];
  ev.push({ t: 30, type: 'supply' });
  if (i >= 1) ev.push({ t: Math.round(grace * 0.6), type: 'drought', dur: 25 + Math.min(20, i * 2) });
  // 虫潮：潜伏期结束后每 60~70 秒一波，越来越大
  let k = 0;
  const fbAt = Math.min(i, 4) * 1.5 + Math.max(0, i - 4) * 0.7;
  for (let t = grace + (i <= 4 ? 10 : 15); t < dur - 25; t += 55 - Math.min(15, i)) {
    ev.push({ t, type: 'wave', fb: cap(4 + Math.floor(fbAt) + k * 2, 18), fs: cap(Math.floor((i + k) / 2), 9), fg: i >= 5 ? cap(Math.floor((i - 3 + k) / 4), 4) : 0, fire: n >= 11 ? cap(1 + Math.floor(k / 2), 3) : 0,
      thunder: n >= 12 ? cap(1 + Math.floor(k / 3), 3) : 0, acid: n >= 13 ? cap((k % 2 === 0 ? 1 : 0) + Math.floor(k / 3), 3) : 0, slash: n >= 14 ? cap(1 + Math.floor(k / 3), 3) : 0 });
    k++;
  }
  if (i >= 1) ev.push({ t: Math.round(grace + (dur - grace) * 0.35), type: 'march', n: cap(5 + i, 16) });
  if (i >= 2 && !boss) ev.push({ t: Math.round(dur * 0.75), type: 'elite', kind: i < 7 ? 'beetleKing' : i % 2 ? 'slugKing' : 'beetleKing' });
  if (boss) ev.push({ t: Math.round(dur * 0.6), type: 'boss' });
  ev.push({ t: Math.round(dur * 0.55), type: 'supply' });
  if (hard) { ev.push({ t: Math.round(grace + 40), type: 'mole', n: cap(3 + Math.floor((n - 11) / 2), 8) }); ev.push({ t: Math.round(dur * 0.8), type: 'mole', n: cap(4 + Math.floor((n - 11) / 2), 9) }); }
  ev.sort((a, c) => a.t - c.t);
  return applySeason({
    ...b, n, name: b.name + ' · 第 ' + n + ' 关', biome: b.name, dur, grace, diff, boss, hard, final: n === STAGE_COUNT,
    hives: cap(1 + Math.floor(i / 3), 6), hiveHp: 260 * diff, hiveEvery: Math.max(18, 34 - i),
    specials: ['火甲虫', '雷角甲', '腐蚀史莱姆', '刃螳螂'].slice(0, hard ? Math.min(4, n - 10) : 0),
    events: ev,
    spawn: { ant0: 3 + Math.min(4, Math.floor(i / 2)), beetle0: cap(1 + Math.floor(i / 3), 5), slug0: i >= 5 ? 1 : 0,
      antEvery: Math.max(25, 45 - i * 2), antMax: cap(8 + i, 18), beetleEvery: Math.max(40, 80 - i * 3), beetleMax: cap(3 + Math.floor(i / 2), 9), slugEvery: i >= 4 ? Math.max(60, 120 - i * 4) : 0, slugMax: cap(1 + Math.floor(i / 4), 5) },
  }, i);
}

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
        const p = meander(map, R, s[0], s[1], e[0], e[1]);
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

// 蜿蜒的兽径：朝目标走，带惯性和随机摆动；走不通再退回寻路
function meander(map, R, sx, sy, tx, ty) {
  const ok = (x, y) => x > 2 && y > 2 && x < W - 3 && y < H - 3 && map[y * W + x] !== T.WATER;
  let x = sx, y = sy, px = 0, py = 0;
  const out = [];
  for (let step = 0; step < 300; step++) {
    if (x === tx && y === ty) return out;
    const gx = tx - x, gy = ty - y, gl = Math.hypot(gx, gy);
    let best = null, bs = -1e9;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny)) continue;
      if (dx && dy && (!ok(x + dx, y) || !ok(x, y + dy))) continue;
      const l = Math.hypot(dx, dy);
      const sc = (dx * gx + dy * gy) / (l * gl) * 1.3 + (dx * px + dy * py) / l * 0.5 + R() * 0.9;
      if (sc > bs) { bs = sc; best = [dx, dy]; }
    }
    if (!best) break;
    x += best[0]; y += best[1]; px = best[0]; py = best[1];
    out.push([x, y]);
  }
  const rest = carvePath(map, x, y, tx, ty);
  return rest ? out.concat(rest) : out;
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
// biome：edge 森林边缘（明亮翠绿）、rot 腐木林（褐色、倒木遍地）、deep 森林深处（幽暗、发光菌和水晶）
export function paintTerrain(map, seed, loops, biome = 'edge', season = null) {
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
  g.fillStyle = { edge: 'rgba(4,12,8,0.18)', rot: 'rgba(70,40,12,0.32)', deep: 'rgba(6,16,42,0.36)', swamp: 'rgba(28,40,18,0.42)', ancient: 'rgba(32,10,48,0.42)' }[biome];
  g.fillRect(0, 0, c.width, c.height);

  // 苔藓光晕：只画一次，后面复用
  const mossGlow = document.createElement('canvas');
  mossGlow.width = mossGlow.height = Math.ceil(K * 2.2);
  { const mg = mossGlow.getContext('2d'), c0 = K * 1.1, gr = mg.createRadialGradient(c0, c0, 0, c0, c0, c0);
    const mc = biome === 'deep' ? '90,200,220' : biome === 'rot' ? '170,190,80' : biome === 'swamp' ? '140,170,90' : biome === 'ancient' ? '190,130,240' : '130,220,100';
    gr.addColorStop(0, 'rgba(' + mc + ',0.16)'); gr.addColorStop(1, 'rgba(' + mc + ',0)'); mg.fillStyle = gr; mg.fillRect(0, 0, c0 * 2, c0 * 2); }

  const blobAt = (x, y, r, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc((x + 0.5) * K + (R() - 0.5) * 6, (y + 0.5) * K + (R() - 0.5) * 6, r * K, 0, Math.PI * 2);
    g.fill();
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map[y * W + x];
    if (t === T.MOSS) {
      g.drawImage(mossGlow, (x + 0.5) * K - K * 1.1, (y + 0.5) * K - K * 1.1);
      if (R() < 0.35) { g.fillStyle = pick(['#b8f27a', '#7ff0d4']); g.fillRect(x * K + R() * K, y * K + R() * K, 2, 2); }
    } else if (t === T.LITTER) {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = pick(['#8a5a2b', '#a8733a', '#6e4422', '#9a7a32']);
        g.fillRect(x * K + R() * (K - 4), y * K + R() * (K - 4), 4, 3);
      }
    }
  }
  // 兽径：连续的泥土小路
  const pathCurves = () => {
    g.beginPath();
    for (const lp of loops) {
      const pts = lp.map(([x, y]) => [(x + 0.5) * K, (y + 0.5) * K]);
      if (pts.length < 3) continue;
      g.moveTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k], b = pts[(k + 1) % pts.length];
        // 相邻点跳得太远（两段路线拼接处）就断开，不画横穿的直线
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > K * 1.6) { g.lineTo(a[0], a[1]); g.moveTo(b[0], b[1]); continue; }
        g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
    }
  };
  g.lineCap = 'round'; g.lineJoin = 'round';
  pathCurves(); g.strokeStyle = 'rgba(40,30,18,0.4)'; g.lineWidth = K * 1.05; g.stroke();
  pathCurves(); g.strokeStyle = '#56402a'; g.lineWidth = K * 0.66; g.stroke();
  pathCurves(); g.strokeStyle = 'rgba(125,98,64,0.3)'; g.lineWidth = K * 0.24; g.stroke();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (map[y * W + x] !== T.PATH) continue;
    for (let i = 0; i < 4; i++) { g.fillStyle = pick(['#735a3e', '#4a3826', '#8a8278']); g.fillRect(x * K + R() * (K - 2), y * K + R() * (K - 2), 2, 2); }
    if (R() < 0.15) { g.fillStyle = '#3a2c1c'; const px = x * K + 8 + R() * 14, py = y * K + 8 + R() * 14; g.fillRect(px, py, 4, 2); g.fillRect(px + 6, py + 4, 4, 2); }
  }
  // 水塘
  const isW = (x, y) => inMap(x, y) && map[y * W + x] === T.WATER;
  // 水塘：在小图上做蒙版和模糊，再放大画上去，避免在大图上做模糊太慢
  const Q = 8, wm = document.createElement('canvas');
  wm.width = W * Q; wm.height = H * Q;
  const wg = wm.getContext('2d');
  wg.filter = 'blur(' + Q * 0.45 + 'px)';
  wg.fillStyle = '#000';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isW(x, y)) wg.fillRect(x * Q, y * Q, Q, Q);
  wg.filter = 'none';
  const wd = wg.getImageData(0, 0, wm.width, wm.height), dd = wd.data;
  for (let k = 3; k < dd.length; k += 4) {
    const a = dd[k];
    if (a > 150) { dd[k - 3] = 19; dd[k - 2] = 48; dd[k - 1] = 74; dd[k] = 255; }
    else if (a > 95) { dd[k - 3] = 44; dd[k - 2] = 58; dd[k - 1] = 34; dd[k] = 255; }
    else dd[k] = 0;
  }
  wg.putImageData(wd, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(wm, 0, 0, W * K, H * K);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (map[y * W + x] !== T.WATER) continue;
    if (isW(x - 1, y) && isW(x + 1, y) && isW(x, y - 1) && isW(x, y + 1)) blobAt(x, y, 0.5, 'rgba(40,90,130,0.5)');
    if (R() < 0.5) { g.fillStyle = 'rgba(140,200,240,0.45)'; g.fillRect(x * K + 6 + R() * 14, y * K + 6 + R() * 20, 8, 2); }
  }
  // 腐木林：满地落叶和野生小蘑菇
  if (biome === 'rot') {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const t = map[y * W + x];
      if (blocked(t) || t === T.WATER) continue;
      if (R() < 0.35) for (let i = 0; i < 4; i++) { g.fillStyle = pick(['#9a5a26', '#b8742e', '#7a4420', '#c08a3a']); g.fillRect(x * K + R() * (K - 4), y * K + R() * (K - 4), 4, 3); }
      if (t !== T.PATH && R() < 0.05) {
        const px = x * K + 6 + R() * 18, py = y * K + 10 + R() * 14, col = pick(['#b91c1c', '#c2410c', '#a16207']);
        for (let i = 0; i < 1 + Math.floor(R() * 3); i++) {
          const ox = px + i * 5, oy = py + (i % 2) * 3;
          g.fillStyle = '#e7dcc0'; g.fillRect(ox + 1, oy + 2, 2, 4);
          g.fillStyle = col; g.fillRect(ox - 1, oy, 6, 3);
          g.fillStyle = '#fde68a'; g.fillRect(ox, oy, 1, 1);
        }
      }
    }
  }
  // 发光蕨（装饰）
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const t = map[y * W + x];
    if ((t === T.GRASS || t === T.MOSS) && R() < 0.035) {
      const h = 18 + R() * 8, w = h * IMG.fern.width / IMG.fern.height;
      g.drawImage(IMG.fern, x * K + R() * (K - w), y * K + K - h, w, h);
    }
  }
  const glows = [];
  // 障碍物：按行从上到下画，后画的压住前面的
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map[y * W + x];
    if (t === T.TREE) {
      const edge = x < 2 || y < 2 || x >= W - 2 || y >= H - 2;
      const img = !edge && R() < (biome === 'rot' ? 0.45 : 0.2) ? IMG.moss_stump : IMG.dense_bush;
      const w = (edge ? 50 : 44 + R() * 8), h = w * img.height / img.width;
      g.drawImage(img, x * K + K / 2 - w / 2 + (R() - 0.5) * 4, y * K + K - h + 6, w, h);
    } else if (t === T.ROCK) {
      // 腐木林的石头多半是倒木，森林深处的多半是水晶
      const kind = biome === 'rot' && R() < 0.55 ? 'log' : (biome === 'deep' || biome === 'ancient') && R() < 0.45 ? 'crystal' : biome === 'swamp' && R() < 0.4 ? 'log' : 'rock';
      const img = kind === 'log' ? IMG.rotting_plant : kind === 'crystal' ? IMG.crystal_shard : IMG.moss_rock;
      const w = kind === 'log' ? 46 + R() * 8 : kind === 'crystal' ? 26 + R() * 6 : 34 + R() * 6, h = w * img.height / img.width;
      if (kind === 'crystal') glows.push([x * K + K / 2, y * K + K / 2, biome === 'ancient' ? 'rgba(192,132,252,' : 'rgba(94,234,212,']);
      g.drawImage(img, x * K + K / 2 - w / 2, y * K + K - h + 3, w, h);
    }
  }
  // 森林深处：整体压暗，再点上发光的小蘑菇和水晶光
  // 迷雾沼泽：水面浮萍、整片薄雾
  if (biome === 'swamp') {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (map[y * W + x] !== T.WATER || R() > 0.45) continue;
      const px = x * K + 4 + R() * 20, py = y * K + 4 + R() * 20;
      g.fillStyle = '#3f6212'; g.beginPath(); g.arc(px, py, 4 + R() * 3, 0.4, 6.0); g.lineTo(px, py); g.fill();
      if (R() < 0.25) { g.fillStyle = '#f9a8d4'; g.fillRect(px - 1, py - 2, 3, 3); }
    }
    for (let k = 0; k < 60; k++) {
      const x = R() * c.width, y = R() * c.height, r = 60 + R() * 120, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(200,215,190,0.07)'); gr.addColorStop(1, 'rgba(200,215,190,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  if (biome === 'deep' || biome === 'ancient') {
    g.fillStyle = biome === 'ancient' ? 'rgba(20,6,30,0.16)' : 'rgba(8,14,36,0.14)';
    g.fillRect(0, 0, c.width, c.height);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const t = map[y * W + x];
      if (blocked(t) || t === T.PATH || R() > 0.05) continue;
      const px = x * K + 6 + R() * 18, py = y * K + 10 + R() * 14, col = biome === 'ancient' ? pick(['#c084fc', '#e879f9', '#a78bfa']) : pick(['#67e8f9', '#a78bfa', '#5eead4']);
      glows.push([px + 4, py + 2, col === '#a78bfa' ? 'rgba(167,139,250,' : 'rgba(103,232,249,']);
      for (let i = 0; i < 1 + Math.floor(R() * 3); i++) {
        const ox = px + i * 5, oy = py + (i % 2) * 3;
        g.fillStyle = '#c7d2fe'; g.fillRect(ox + 1, oy + 2, 2, 4);
        g.fillStyle = col; g.fillRect(ox - 1, oy, 6, 3);
        g.fillStyle = '#ffffff'; g.fillRect(ox, oy, 1, 1);
      }
    }
    for (const [x, y, rgb] of glows) {
      const gr = g.createRadialGradient(x, y, 1, x, y, 22);
      gr.addColorStop(0, rgb + '0.35)'); gr.addColorStop(1, rgb + '0)');
      g.fillStyle = gr; g.fillRect(x - 22, y - 22, 44, 44);
    }
  }
  if (season) paintSeason(g, map, season, c.width, c.height, K, R);
  return c;
}

// 季节换色：整张地图罩一层季节色，冬天再在空地上撒几片积雪（只影响画面）
function paintSeason(g, map, season, cw, ch, K, R) {
  const L = LOOK[season];
  if (!L) return;
  g.fillStyle = L.tint;
  g.fillRect(0, 0, cw, ch);
  if (season === 'winter') {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const t = map[y * W + x];
      if (t === T.WATER) { if (R() < 0.6) { g.fillStyle = 'rgba(225,240,255,0.35)'; g.fillRect(x * K + 2, y * K + 2, K - 4, K - 4); } continue; }
      if (blocked(t) || R() > 0.22) continue;
      g.fillStyle = 'rgba(248,252,255,0.55)';
      g.beginPath(); g.ellipse(x * K + K / 2 + (R() - 0.5) * 14, y * K + K / 2 + (R() - 0.5) * 14, 6 + R() * 8, 3 + R() * 4, 0, 0, Math.PI * 2); g.fill();
    }
  } else if (season === 'autumn') {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const t = map[y * W + x];
      if (blocked(t) || R() > 0.3) continue;
      for (let k = 0; k < 3; k++) { g.fillStyle = ['#c2410c', '#ea580c', '#b45309', '#d97706'][Math.floor(R() * 4)]; g.fillRect(x * K + R() * (K - 4), y * K + R() * (K - 4), 4, 3); }
    }
  } else if (season === 'spring') {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const t = map[y * W + x];
      if ((t !== T.GRASS && t !== T.MOSS) || R() > 0.04) continue;
      const px = x * K + 4 + R() * (K - 8), py = y * K + 4 + R() * (K - 8);
      g.fillStyle = ['#f9a8d4', '#fde68a', '#ffffff'][Math.floor(R() * 3)];
      g.fillRect(px - 2, py, 2, 2); g.fillRect(px + 2, py, 2, 2); g.fillRect(px, py - 2, 2, 2); g.fillRect(px, py + 2, 2, 2);
      g.fillStyle = '#fbbf24'; g.fillRect(px, py, 2, 2);
    }
  }
}
