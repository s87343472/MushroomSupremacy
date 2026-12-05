// 用代码绘制的像素素材：地上菇、Boss 王冠
// 先在 32×32 的格子上作画（深色描边 + 三层明暗），再按最近邻放大 3 倍，保持像素清晰
const N = 32, UP = 3, OUTLINE = '#1e1226';

function grid() { return Array.from({ length: N }, () => new Array(N).fill(null)); }
const put = (g, x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < N && y < N && c) g[y][x] = c; };

// 圆顶菌盖：pal = [暗, 中, 亮, 高光]；flat 控制底部被切平的位置
function cap(g, cx, cy, rx, ry, pal, flat = 0.35) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    if (nx * nx + ny * ny > 1 || ny > flat) continue;
    const v = -nx * 0.55 - ny * 0.8;
    const c = ny > flat - 0.18 ? pal[0] : v > 0.75 ? pal[3] : v > 0.2 ? pal[2] : v > -0.45 ? pal[1] : pal[0];
    put(g, x, y, c);
  }
}
// 圆形（马勃）
function ball(g, cx, cy, r, pal) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    const nx = (x + 0.5 - cx) / r, ny = (y + 0.5 - cy) / r;
    if (nx * nx + ny * ny > 1) continue;
    const v = -nx * 0.6 - ny * 0.7;
    put(g, x, y, v > 0.7 ? pal[3] : v > 0.15 ? pal[2] : v > -0.5 ? pal[1] : pal[0]);
  }
}
// 菌柄
function stem(g, cx, top, bottom, hw, pal = ['#b9a37c', '#e9dcbc', '#fff6df']) {
  for (let y = top; y <= bottom; y++) {
    const w = hw + (y > bottom - 2 ? 1 : 0);
    for (let x = Math.round(cx - w); x <= Math.round(cx + w - 1); x++) {
      const t = (x - (cx - w)) / (2 * w);
      put(g, x, y, t < 0.3 ? pal[2] : t < 0.75 ? pal[1] : pal[0]);
    }
  }
}
function eyes(g, cx, y, gap = 3, style = 'dot') {
  for (const s of [-1, 1]) {
    const x = cx + s * gap - (s > 0 ? 1 : 0);
    if (style === 'spiral') { put(g, x - 1, y, '#3b0764'); put(g, x, y - 1, '#3b0764'); put(g, x + 1, y, '#3b0764'); put(g, x, y + 1, '#3b0764'); put(g, x, y, '#f0abfc'); continue; }
    if (style === 'cross') { put(g, x - 1, y - 1, '#4b5563'); put(g, x + 1, y + 1, '#4b5563'); put(g, x + 1, y - 1, '#4b5563'); put(g, x - 1, y + 1, '#4b5563'); continue; }
    put(g, x, y, '#1e1226'); put(g, x, y + 1, '#1e1226'); put(g, x + (s > 0 ? -1 : 1), y, '#1e1226'); put(g, x + (s > 0 ? -1 : 1), y + 1, '#1e1226');
    put(g, x + (s > 0 ? -1 : 0), y, '#ffffff');
    if (style === 'angry') { put(g, x - s, y - 2, '#1e1226'); put(g, x, y - 2, '#1e1226'); put(g, x + s, y - 1, '#1e1226'); }
  }
}
function spots(g, list, col, col2) {
  for (const [x, y, r] of list) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r + 0.5) continue;
    if (g[y + dy] && g[y + dy][x + dx]) put(g, x + dx, y + dy, dx + dy < 0 && col2 ? col2 : col);
  }
}
// 描边：空白且挨着实心像素的格子涂成描边色
function outline(g, col = OUTLINE) {
  const o = grid();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (g[y][x]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const v = g[y + dy] && g[y + dy][x + dx];
      if (v && v !== 'mist') { o[y][x] = col; break; }
    }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (o[y][x]) g[y][x] = o[y][x];
}
function toCanvas(g, extra) {
  const c = document.createElement('canvas');
  c.width = c.height = N * UP;
  const x = c.getContext('2d');
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
    const v = g[y][i];
    if (!v || v === 'mist') continue;
    x.fillStyle = v; x.fillRect(i * UP, y * UP, UP, UP);
  }
  if (extra) extra(x);
  return c;
}

// ---------- 各种地上菇 ----------
const PAL = {
  pink: ['#7a1f6e', '#c0399f', '#e879c8', '#ffd1f0'],
  orange: ['#8a3b0c', '#dd6a1a', '#fb9a3c', '#ffe0b0'],
  green: ['#2f5a16', '#5c9a2a', '#93d24e', '#e2ffb8'],
  violet: ['#3b1675', '#6d34c4', '#a374f0', '#e8dbff'],
  pinkV: ['#701a52', '#c2338a', '#f06bbf', '#ffd6f2'],
  brown: ['#4a2a12', '#7c4a22', '#ad7440', '#f0caa0'],
  cyan: ['#1b6b80', '#38b6cf', '#8ae9f7', '#f0feff'],
  stone: ['#4a4038', '#7a6c5c', '#a39480', '#e0d4c0'],
  ghost: ['#8b84a6', '#c9c3e0', '#e9e5fa', '#ffffff'],
};

function receiver() {
  const g = grid();
  stem(g, 16, 18, 27, 3);
  cap(g, 16, 17, 9, 8, PAL.pink);
  spots(g, [[12, 13, 1], [19, 12, 1], [16, 15, 1], [21, 16, 0]], '#7ee8fa', '#d9fbff');
  eyes(g, 16, 21, 2);
  put(g, 15, 24, '#a8506a'); put(g, 16, 24, '#a8506a');
  outline(g);
  return toCanvas(g);
}

function shooter() {
  const g = grid();
  stem(g, 16, 19, 29, 4);
  cap(g, 16, 18, 11, 9, PAL.orange);
  // 头顶的孢子炮管
  for (let y = 4; y <= 11; y++) for (let x = 13; x <= 19; x++) put(g, x, y, x < 15 ? '#fcd9a8' : x < 18 ? '#e88a3a' : '#9a4512');
  for (let x = 12; x <= 20; x++) { put(g, x, 4, '#9a4512'); put(g, x, 5, '#fb9a3c'); }
  for (let x = 14; x <= 18; x++) put(g, x, 4, '#2a120a');
  spots(g, [[9, 15, 1], [23, 15, 1], [12, 12, 0], [21, 12, 0]], '#ffe7a3');
  eyes(g, 16, 23, 3, 'angry');
  put(g, 15, 27, '#7c2d12'); put(g, 16, 27, '#7c2d12'); put(g, 17, 27, '#7c2d12');
  outline(g);
  return toCanvas(g);
}

function fog() {
  const g = grid();
  stem(g, 16, 24, 29, 3, ['#6b7f3a', '#9bb15a', '#c7d98a']);
  ball(g, 16, 17, 10, PAL.green);
  // 气孔
  for (const [x, y] of [[12, 12], [17, 10], [21, 14], [13, 18], [19, 19], [16, 15], [10, 15]]) { put(g, x, y, '#1f3a0c'); put(g, x + 1, y, '#2f5a16'); }
  eyes(g, 16, 21, 3);
  outline(g);
  return toCanvas(g, x => {
    // 冒出的毒雾
    x.fillStyle = 'rgba(160,240,120,0.55)';
    for (const [cx, cy, r] of [[8, 5, 2.5], [14, 3, 2], [22, 4, 3], [27, 8, 2]]) { x.beginPath(); x.arc(cx * UP, cy * UP, r * UP, 0, 6.28); x.fill(); }
  });
}

function halluc() {
  const g = grid();
  stem(g, 16, 20, 29, 2, ['#a08aa6', '#ddd0e4', '#fbf4ff']);
  // 高尖帽：从尖顶到帽檐逐行变宽，带交替条纹
  for (let y = 3; y <= 21; y++) {
    const t = (y - 3) / 18, hw = 1 + Math.pow(t, 0.8) * 10;
    for (let x = Math.round(16 - hw); x <= Math.round(16 + hw); x++) {
      const stripe = Math.floor((y + (x - 16) * 0.35) / 3) % 2 === 0;
      const side = (x - 16) / hw;
      const pal = stripe ? PAL.violet : PAL.pinkV;
      put(g, x, y, y > 19 ? pal[0] : side < -0.4 ? pal[2] : side < 0.5 ? pal[1] : pal[0]);
    }
  }
  put(g, 16, 2, '#ffd6f2'); put(g, 16, 3, '#ffd6f2');
  eyes(g, 16, 24, 3, 'spiral');
  outline(g);
  return toCanvas(g);
}

function bind() {
  const g = grid();
  // 藤蔓：从底部两侧卷出来
  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    for (const s of [-1, 1]) {
      const x = 16 + s * (4 + t * 11), y = 28 - Math.sin(t * Math.PI * 1.6) * 9 - t * 4;
      put(g, x, y, t > 0.85 ? '#a3e635' : '#4d7c0f');
      put(g, x, y + 1, '#365314');
    }
  }
  for (const [x, y] of [[6, 18], [25, 18], [9, 25], [23, 25]]) { put(g, x, y, '#84cc16'); put(g, x + 1, y, '#a3e635'); put(g, x, y - 1, '#a3e635'); }
  stem(g, 16, 18, 29, 3, ['#7a5a3a', '#b08860', '#dcc09a']);
  cap(g, 16, 16, 10, 8, PAL.brown);
  spots(g, [[11, 12, 1], [20, 11, 1], [15, 14, 0]], '#d9b37f');
  eyes(g, 16, 21, 2, 'angry');
  outline(g);
  return toCanvas(g);
}

function glow() {
  const g = grid();
  stem(g, 16, 18, 30, 4, ['#7fb8c4', '#cdeef4', '#ffffff']);
  cap(g, 16, 16, 13, 12, PAL.cyan, 0.3);
  spots(g, [[9, 12, 2], [16, 8, 2], [23, 12, 2], [12, 17, 1], [20, 17, 1]], '#ffffff', '#ffffff');
  eyes(g, 16, 23, 3);
  put(g, 15, 26, '#2a8aa0'); put(g, 16, 27, '#2a8aa0'); put(g, 17, 26, '#2a8aa0');
  outline(g, '#0f3a46');
  return toCanvas(g);
}

function trap() {
  const g = grid();
  // 扁平的马勃，半埋在落叶里
  for (let y = 16; y <= 27; y++) for (let x = 4; x <= 27; x++) {
    const nx = (x + 0.5 - 16) / 12, ny = (y + 0.5 - 24) / 8;
    if (nx * nx + ny * ny > 1 || y > 26) continue;
    const v = -nx * 0.5 - ny * 0.9;
    put(g, x, y, v > 0.6 ? PAL.stone[3] : v > 0.1 ? PAL.stone[2] : v > -0.4 ? PAL.stone[1] : PAL.stone[0]);
  }
  for (const [x, y] of [[11, 21], [16, 19], [21, 21], [14, 23], [19, 23]]) { put(g, x, y, '#3a3028'); }
  // 盖在上面的落叶
  const leaf = (cx, cy, col, col2) => { for (let i = -3; i <= 3; i++) { put(g, cx + i, cy + Math.abs(i) * 0.3, col); if (Math.abs(i) < 3) put(g, cx + i, cy + 1, col2); } };
  leaf(9, 17, '#c2410c', '#9a3412'); leaf(20, 16, '#65a30d', '#3f6212'); leaf(15, 15, '#ca8a04', '#a16207');
  // 从缝里偷看的眼睛
  put(g, 13, 25, '#fde047'); put(g, 18, 25, '#fde047'); put(g, 14, 25, '#1e1226'); put(g, 19, 25, '#1e1226');
  for (let x = 2; x <= 29; x++) if (!g[27][x] && x % 2) put(g, x, 27, '#3f2d1c');
  outline(g);
  return toCanvas(g);
}

function decoy() {
  const g = grid();
  stem(g, 16, 19, 28, 4, ['#a7a3bd', '#dcd8ee', '#ffffff']);
  cap(g, 16, 17, 11, 9, PAL.ghost);
  spots(g, [[11, 13, 1], [20, 12, 1], [16, 15, 1]], '#b9b4d6');
  eyes(g, 16, 22, 3, 'cross');
  outline(g, '#6b6488');
  return toCanvas(g);
}

// Boss 王冠（画在 Boss 头上）
function crown(gold = ['#7c4a03', '#d4a017', '#fcd34d', '#fff7c2'], gem = '#ef4444') {
  const g = grid();
  // 底座
  for (let y = 18; y <= 22; y++) for (let x = 6; x <= 25; x++) { const t = (x - 6) / 19; put(g, x, y, y > 20 ? gold[0] : t < 0.3 ? gold[2] : t < 0.75 ? gold[1] : gold[0]); }
  // 五个尖角：越往上越窄
  for (const p of [7, 11.5, 16, 20.5, 25]) for (let y = 10; y < 18; y++) {
    const hw = (y - 10) * 0.45;
    for (let x = Math.round(p - hw); x <= Math.round(p + hw); x++) put(g, x, y, x <= p ? gold[2] : gold[1]);
  }
  for (const p of [11, 16, 21]) put(g, p, 19, gem);
  for (const p of [7, 16, 25]) put(g, p, 9, gold[3]);
  outline(g);
  return toCanvas(g);
}

// 虫巢：土丘 + 几个洞口 + 洞里发红光的眼睛 + 顶上的甲壳尖刺
function hive() {
  const g = grid();
  const dirt = ['#3a2414', '#6b4426', '#946038', '#c08a5a'];
  for (let y = 6; y <= 29; y++) for (let x = 2; x <= 29; x++) {
    const nx = (x + 0.5 - 16) / 14, ny = (y + 0.5 - 29) / 23;
    if (nx * nx + ny * ny > 1 || y > 29) continue;
    const v = -nx * 0.5 - ny * 0.6 + (((x * 7 + y * 13) % 5) - 2) * 0.06;
    put(g, x, y, v > 0.75 ? dirt[3] : v > 0.35 ? dirt[2] : v > -0.1 ? dirt[1] : dirt[0]);
  }
  // 甲壳尖刺
  for (const [px, top] of [[10, 5], [16, 2], [22, 5]]) for (let y = top; y < top + 7; y++) {
    const hw = (y - top) * 0.35;
    for (let x = Math.round(px - hw); x <= Math.round(px + hw); x++) put(g, x, y, x <= px ? '#7f1d1d' : '#450a0a');
  }
  // 洞口和红眼
  for (const [cx, cy, r] of [[11, 18, 2.5], [21, 17, 2], [16, 24, 3]]) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + ((y - cy) * 1.3) ** 2 <= r * r) put(g, x, y, '#140a06');
    put(g, cx - 1, cy, '#ef4444'); put(g, cx + 1, cy, '#ef4444'); put(g, cx - 1, cy - 1, '#fca5a5');
  }
  outline(g, '#1a0d06');
  return toCanvas(g);
}

export function buildArt(IMG) {
  IMG.hive = hive();
  IMG.sh_receiver = receiver();
  IMG.sh_shooter = shooter();
  IMG.sh_fog = fog();
  IMG.sh_halluc = halluc();
  IMG.sh_bind = bind();
  IMG.sh_glow = glow();
  IMG.sh_trap = trap();
  IMG.sh_decoy = decoy();
  IMG.crown = crown();
  IMG.crown_slime = crown(['#3f3f46', '#a1a1aa', '#e4e4e7', '#ffffff'], '#a855f7');
}
