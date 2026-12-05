// 核心玩法：菌丝网络、迷雾、食物、怪物、关卡流程、渲染、输入
import { W, H, T, STAGES, blocked, inMap, generate, findPath, paintTerrain, rng } from './world.js';
import { IMG, ANIM } from './sprites.js';
import { rank } from './meta.js';

export const hooks = { toast() {}, levelUp() {}, stageClear() {}, end() {}, site() {}, sfx() {}, buzz() {} };
export const settings = { hiRes: true };
export let G = null;

let R = Math.random;
let canvas, ctx, dpr = 1, vw = 0, vh = 0;
let fogCanvas, fogCtx, fogImg, matCanvas, matCtx, matImg;

export const SOIL_EXP = 0.3, SOIL_HEAL = 0.3;

export function needExp(lv) { return Math.round(12 + 9 * Math.pow(lv, 1.42)); }

// ---------- 数据表 ----------
const FOOD = {
  leaves: { name: '腐烂浆果', spr: 'berry', nut: 14, rate: 1, r: 0.45 },
  log: { name: '腐木', spr: 'rotting_plant', nut: 46, rate: 0.7, r: 0.65 },
  dbeetle: { name: '甲虫尸体', spr: 'beetle_dead', nut: 26, rate: 1, r: 0.5, skill: ['shell', 0.15] },
  mouse: { name: '兽骨残骸', spr: 'animal_carcass', nut: 50, rate: 1, r: 0.6 },
  bird: { name: '魔力矿石', spr: 'mana_ore', nut: 40, rate: 0.8, r: 0.5, skill: ['glow', 0.2] },
  crystal: { name: '晶石碎片', spr: 'crystal_shard', nut: 30, rate: 0.8, r: 0.45, skill: ['poison', 0.2] },
  dew: { name: '遗落药剂', spr: 'potion', nut: 10, rate: 1.5, r: 0.4, skill: ['dew', 0.3] },
  scroll: { name: '古旧卷轴', spr: 'scroll', nut: 16, rate: 1, r: 0.45, skill: ['random', 0.5] },
};

// 世界像素宽度（1 格 = 16）
const FW = { berry: 13, rotting_plant: 22, beetle_dead: 16, animal_carcass: 22, mana_ore: 15, crystal_shard: 13, potion: 10, scroll: 13,
  ant_dead: 12, slug_dead: 17, boar_dead: 30, fbeetle_dead: 14, fslug_dead: 17, fbig_dead: 24, beetleKing_dead: 24, slugKing_dead: 28, bigLog: 34 };

const MT = {
  ant: { name: '林间小鬼', anim: 'imp_anim', size: 14, hp: 10, speed: 1.7, tier: 1, sense: 2.6, notice: 0.3, chew: 0.45, bite: 3, biteCd: 1, cut: 4, nut: 18 },
  beetle: { name: '甲虫', anim: 'beetle_anim', size: 18, hp: 28, speed: 1.15, tier: 2, sense: 3, notice: 0.32, chew: 0.6, bite: 6, biteCd: 1.1, nut: 40, roam: true },
  slug: { name: '苔藓史莱姆', anim: 'slime_anim', size: 18, hp: 50, speed: 0.6, tier: 3, sense: 3.8, notice: 0.5, chew: 0.35, bite: 10, biteCd: 1.3, nut: 70, roam: true },
  // 噬菌虫潮：专吃蘑菇，循着气味主动搜寻菌丝、菌毯和本体
  fbeetle: { name: '蕈甲', anim: 'fbeetle_anim', size: 14, hp: 12, speed: 1.8, tier: 1, sense: 99, notice: 1, chew: 0.35, bite: 3, biteCd: 1, nut: 20, seeker: true },
  fslug: { name: '噬菌蛞蝓', anim: 'fslug_anim', size: 17, hp: 35, speed: 0.95, tier: 2, sense: 99, notice: 1, chew: 0.3, bite: 7, biteCd: 1.1, nut: 45, seeker: true },
  fbig: { name: '巨型噬菌蛞蝓', anim: 'fslug_anim', size: 25, hp: 90, speed: 0.8, tier: 3, sense: 99, notice: 1, chew: 0.25, bite: 12, biteCd: 1.2, nut: 110, seeker: true },
  // 精英：会主动找你，打死后尸体必出一项特殊能力
  beetleKing: { name: '甲虫王', anim: 'beetle_anim', size: 27, hp: 140, speed: 1.1, tier: 3, sense: 99, notice: 1, chew: 0.4, bite: 10, biteCd: 1.1, nut: 160, seeker: true, elite: true },
  slugKing: { name: '史莱姆王', anim: 'slime_anim', size: 31, hp: 220, speed: 0.7, tier: 4, sense: 99, notice: 1, chew: 0.3, bite: 14, biteCd: 1.3, nut: 220, seeker: true, elite: true },
  boar: { name: '森林守卫', img: 'forest_guardian', size: 32, hp: 260, speed: 1.2, tier: 5, sense: 99, notice: 1, chew: 0, bite: 12, biteCd: 1.2, nut: 200, boss: true },
};

// bio：现实中真菌的对应现象，显示在升级卡片上
export const UPGRADES = [
  { id: 'hp', name: '厚实菌盖', desc: '生命上限 +20，并回复 20', max: 8, apply: P => { P.maxHp += 20; P.hp += 20; } },
  { id: 'grow', name: '疾速生长', desc: '菌丝生长速度 +25%', max: 5, apply: P => { P.grow *= 1.25; } },
  { id: 'reach', name: '长程菌丝', desc: '菌丝长度 +1.5 格', max: 5, apply: P => { P.reach += 1.5; } },
  { id: 'cost', name: '节约分裂', desc: '分裂消耗 -1.5 生命', max: 3, apply: P => { P.cost = Math.max(2, P.cost - 1.5); } },
  { id: 'stealth', name: '潜伏', desc: '隐蔽 +10%，更难被发现', max: 5, apply: P => { P.stealth = Math.min(0.8, P.stealth + 0.1); } },
  { id: 'absorb', name: '高效分解', desc: '吸收速度 +30%', max: 5, apply: P => { P.absorb *= 1.3; } },
  { id: 'regen', name: '自愈', desc: '每秒回复 0.4 生命', max: 4, apply: P => { P.regen += 0.4; } },
  { id: 'sight', name: '菌丝感知', desc: '视野半径 +1', max: 3, apply: P => { P.sight += 1; } },
  { id: 'precise', name: '精准生长', desc: '菌丝停在你松手的位置，不再一路长到底', max: 1, minLv: 3, apply: P => { P.precise = true; } },
  { id: 'split', name: '多重分裂', desc: '一次能放出的菌丝 +1 根（放之前可选根数）', max: 2, minLv: 5, req: P => P.precise, apply: P => { P.maxSplit += 1; } },
  { id: 'smoke', name: '马勃孢子云', desc: '孢子云冷却 -20%，范围 +2', max: 3, apply: P => { P.smokeCd *= 0.8; P.smokeR += 2; },
    bio: '马勃被踩到时会喷出一团烟雾似的孢子' },
  { id: 'whiteRot', name: '白腐分解', desc: '腐木、残骸、尸体的吸收速度翻倍', max: 1, minLv: 2, apply: P => { P.whiteRot = true; },
    bio: '白腐菌是极少数能分解木质素的生物，倒木是它的大餐' },
  { id: 'poison', name: '抗生毒素', desc: '啃食菌丝的生物会中毒掉血', max: 2, minLv: 2, apply: P => { P.poison += 1; },
    bio: '青霉等真菌会分泌抗生素，抑制周围的竞争者' },
  { id: 'fusion', name: '菌丝融合', desc: '菌丝碰到别的菌丝会连通成网，一处被啃断，只要还有别的路连着就不会枯萎', max: 1, minLv: 3, apply: P => { P.fusion = true; },
    bio: '同一株真菌的菌丝相遇会融合，整片菌丝体连成一张网' },
  { id: 'myco', name: '菌根共生', desc: '菌丝碰到树木就能和它交换养分，每连上一棵树，持续获得经验和生命', max: 2, minLv: 3, apply: P => { P.myco += 1; },
    bio: '九成以上的植物都和真菌共生：真菌给树送水和矿物质，树回馈糖分' },
  { id: 'bind', name: '捕虫菌环', desc: '菌丝缠住踩上来的活物并慢慢吸干（缠绕力 +1）', max: 5, minLv: 4, apply: P => { P.bind += 1; },
    bio: '节丛孢菌会用菌丝圈套住路过的线虫，再把它消化掉' },
  { id: 'foxfire', name: '狐火', desc: '菌丝发出幽光：视野 +1，并不时引来附近的小型生物。有捕虫菌环时，这就是送上门的食物', max: 1, minLv: 4, apply: P => { P.foxfire = true; P.sight += 1; },
    bio: '小菇属等真菌会在夜里发绿光，吸引昆虫来帮它传播孢子' },
  { id: 'sclerotium', name: '菌核', desc: '每关一次：受到致命伤害时缩成菌核休眠，保住 40% 生命并震退周围的生物', max: 1, minLv: 4, apply: P => { P.sclerotium = true; },
    bio: '环境恶劣时，菌丝会缩成坚硬的菌核休眠，熬过冬天再重新长出来' },
  { id: 'mat', name: '菌毯', desc: '菌丝覆盖的地面会慢慢织成菌毯：加土壤养分、加速吸收、拖慢怪物。但怪物一踩上就会发现你', max: 1, minLv: 5, apply: P => { P.mat = true; },
    bio: '落叶层下的菌丝会织成一层白色菌膜，铺满整片地面' },
  { id: 'matSpread', name: '菌毯蔓延', desc: '菌毯铺开速度 +50%', max: 2, minLv: 5, req: P => P.mat, apply: P => { P.matRate *= 1.5; } },
  { id: 'matRot', name: '腐蚀菌毯', desc: '站在菌毯上的生物每秒掉 3 点血，并转化为你的经验', max: 3, minLv: 6, req: P => P.mat, apply: P => { P.matDot += 3; } },
  { id: 'sporeShot', name: '孢子弹射', desc: '解锁新技能：把孢子弹到远处（已探索过的地方），长出一个新的小蘑菇，可以从它继续放菌丝', max: 1, minLv: 5, apply: P => { P.sporeShot = true; },
    bio: '很多蘑菇会把孢子弹射出去，随风落到远处萌发出新的菌落' },
  { id: 'cord', name: '菌索', desc: '解锁粗壮菌索：消耗翻倍，很难被啃断，缠绕力额外 +1', max: 1, minLv: 6, apply: P => { P.cordUnlocked = true; },
    bio: '蜜环菌会把菌丝拧成鞋带一样的菌索，能延伸好几米去找木头' },
  { id: 'carry', name: '携孢传播', desc: '啃过你菌丝的生物会沾上孢子，12 秒后在它走到的地方长出分株小蘑菇', max: 1, minLv: 2, apply: P => { P.carry = true; },
    bio: '松露靠动物吃掉、鬼笔靠臭味招苍蝇——很多真菌让动物替它把孢子带去远方' },
  { id: 'fragment', name: '断丝再生', desc: '被啃断、失去连接的菌丝（5 段以上）不会枯萎，而是自成一株继续活下去', max: 1, minLv: 3, apply: P => { P.fragment = true; },
    bio: '菌丝断成几截，每一截都能独立长成新个体，这是真菌最常见的无性繁殖' },
  { id: 'fruit', name: '出菇', desc: '菌丝网上会不时冒出新的子实体（小蘑菇），成为新的根并探明周围；下雨时冒得更快', max: 2, minLv: 3, apply: P => { P.fruit += 1; },
    bio: '下过雨、养分足时，地下的菌丝会冒出蘑菇。蘑菇其实是真菌的“花”，专门用来散播孢子' },
  { id: 'ring', name: '仙女环', desc: '每 30 秒，本体自动向四周免费长出一圈菌丝', max: 2, minLv: 4, apply: P => { P.ring += 1; },
    bio: '草地上一圈圈的“蘑菇圈”，是地下菌丝从中心向四周均匀扩张留下的痕迹' },
  { id: 'dikaryon', name: '双核菌丝', desc: '每有一个分株和本体连成一体，生长和吸收速度 +10%（最多 +50%）', max: 1, minLv: 5, req: P => P.fusion, apply: P => { P.dikaryon = true; },
    bio: '两株相容的菌丝融合后成为双核菌丝，只有这样才能长出蘑菇、完成有性繁殖' },
  { id: 'conidia', name: '分生孢子', desc: '孢子弹射的冷却和生命消耗减半', max: 1, minLv: 5, req: P => P.sporeShot, apply: P => { P.sporeCheap = true; },
    bio: '霉菌靠大量无性孢子繁殖，一个菌落能产出上亿个' },
  { id: 'wind', name: '风媒孢子', desc: '孢子弹射距离 +8 格', max: 1, minLv: 5, req: P => P.sporeShot, apply: P => { P.sporeRange += 8; },
    bio: '蘑菇孢子极轻，能随风飘出好几公里' },
  { id: 'cordyceps', name: '虫草寄生', desc: '被你杀死的生物，尸体上会长出新的小蘑菇，并喷出孢子震晕周围的生物', max: 1, minLv: 6, req: P => P.bind > 0 || P.poison > 0 || P.matDot > 0 || P.carry, apply: P => { P.cordyceps = true; },
    bio: '虫草真菌会侵入昆虫体内，最后从它的尸体上长出子实体' },
];

// ---------- 构筑：起手流派 + 特性槽 + 同类优先 ----------
// 通用强化不占特性槽；其余每种能力占 1 个槽，一局最多 SLOT_MAX 种
const COMMON = new Set(['hp', 'grow', 'reach', 'cost', 'stealth', 'absorb', 'regen', 'sight', 'precise', 'split', 'smoke']);
export const SLOT_MAX = 6;
export const TAGS = { hunt: '捕猎', spread: '扩张', spore: '繁殖', sustain: '续航' };
const TAG_OF = {
  bind: 'hunt', poison: 'hunt', foxfire: 'hunt', matRot: 'hunt', cordyceps: 'hunt',
  mat: 'spread', matSpread: 'spread', cord: 'spread', fusion: 'spread', ring: 'spread',
  sporeShot: 'spore', conidia: 'spore', wind: 'spore', fruit: 'spore', dikaryon: 'spore', carry: 'spore', fragment: 'spore',
  myco: 'sustain', sclerotium: 'sustain', whiteRot: 'sustain',
};
export function tagOf(id) { return TAG_OF[id]; }
export function isSpecial(id) { return !COMMON.has(id); }
export function slotsUsed(P) { return Object.keys(P.taken).filter(isSpecial).length; }
export function slotMax(P) { return SLOT_MAX + (P.slotBonus || 0); }

// 起手流派：只决定起点，之后什么都能学
export const STRAINS = [
  { id: 'hide', name: '苟着', fungus: '松露', tag: 'spore',
    desc: '藏在地下慢慢长大，敌人很难发现你。适合新手。',
    trait: '天生：隐蔽 +20%，分裂消耗 -1 生命',
    bio: '松露一辈子长在地下，只有成熟时的气味才会引来动物。',
    apply: P => { P.stealth += 0.2; P.cost -= 1; } },
  { id: 'brute', name: '莽夫', fungus: '侧耳（平菇）', tag: 'hunt',
    desc: '菌丝就是陷阱，开局就能缠住小虫吃掉，但动静大。',
    trait: '天生：捕虫菌环 1 级，生命上限 +15，隐蔽 -10%',
    bio: '平菇会分泌毒滴麻痹线虫，再用菌丝把它们消化掉。',
    apply: P => { P.bind += 1; P.taken.bind = 1; P.maxHp += 15; P.stealth = Math.max(0, P.stealth - 0.1); } },
  { id: 'healer', name: '奶妈', fungus: '蜜环菌', tag: 'sustain',
    desc: '和树木共生、扎根回血，越拖越稳。',
    trait: '天生：菌根共生 1 级，土壤回血翻倍',
    bio: '蜜环菌是地球上最大的生物之一，一株能在地下蔓延近 10 平方公里。',
    apply: P => { P.myco = 1; P.taken.myco = 1; P.soilHeal = 2; } },
];

const SKILLS = {
  shell: { name: '甲壳', desc: '本体受到的伤害 -30%', apply: P => { P.armor = Math.min(0.6, P.armor + 0.3); } },
  dew: { name: '露珠护盾', desc: '抵挡一次啃咬，30 秒后恢复', apply: P => { P.dew = true; P.shield = true; } },
  glow: { name: '荧光菌丝', desc: '视野 +1，吸收 +15%', apply: P => { P.sight += 1; P.absorb *= 1.15; } },
  poison: { name: '抗生毒素', desc: '啃食菌丝的生物会中毒掉血', apply: P => { P.poison += 1; } },
};

// ---------- 局与关卡 ----------
export function newRun(strainId = 'hide') {
  const strain = STRAINS.find(x => x.id === strainId) || STRAINS[0];
  const P = {
    maxHp: 50 + rank('b_hp') * 6, hp: 0,
    cost: 6 - rank('b_cost') * 0.25,
    grow: 1.5 * (1 + rank('b_grow') * 0.04),
    reach: 5 + rank('b_reach') * 0.25,
    sight: 2.5 + rank('s_sight') * 0.1,
    absorb: 2.6 * (1 + rank('b_absorb') * 0.04),
    stealth: 0,
    regen: rank('c_regen') * 0.1, bind: rank('h_start'), poison: 0, armor: 0,
    smokeCd: 30 * (1 - rank('c_smoke') * 0.06), smokeR: 5,
    // 天赋带来的倍率
    soilMul: 1 + rank('b_soil') * 0.1, bindMul: 1 + rank('h_bind') * 0.1, poisonMul: 1 + rank('h_poison') * 0.15,
    corpseMul: 1 + rank('h_corpse') * 0.1, chewMul: 1 + rank('s_tough') * 0.1, mycoMul: 1 + rank('s_tree') * 0.15,
    sporeCdMul: 1 - rank('p_spore') * 0.06, fruitMul: 1 - rank('p_fruit') * 0.08, healMul: 1 + rank('c_heal') * 0.1,
    slotBonus: rank('c_slot'), tagLuck: { hunt: rank('h_luck'), spread: rank('s_luck'), spore: rank('p_luck'), sustain: rank('c_luck') },
    precise: false, maxSplit: 1, cordUnlocked: false,
    dew: false, shield: false, shieldT: 0,
    level: 1, exp: 0, kills: 0, taken: {}, skills: [],
    mat: false, matRate: 0.35 * (1 + rank('s_mat') * 0.1), matDot: 0,
    whiteRot: false, fusion: false, myco: 0, foxfire: false, sclerotium: false, sporeShot: false, cordyceps: false, invulT: 0,
    carry: false, fragment: false, fruit: 0, ring: 0, dikaryon: false, sporeCheap: false, sporeRange: 14,
  };
  strain.apply(P);
  P.hp = P.maxHp;
  G = { strain, P, stage: 0, totalTime: 0, pendingLv: 0, modal: false, paused: false, over: false, S: null, split: 1, grade: 1, win: false };
  startStage(0);
}

export function startStage(i) {
  G.stage = i;
  const cfg = STAGES[i];
  const seed = (Math.random() * 1e9) | 0;
  const nSites = 4 + rank('b_sites');
  const w = generate(seed, cfg, nSites);
  R = rng(seed ^ 0x9e3779b9);
  const S = {
    cfg, map: w.map, loops: w.loops, sites: w.sites,
    terrain: paintTerrain(w.map, seed, w.loops),
    phase: 'site', time: 0,
    explored: new Uint8Array(W * H), lit: new Uint8Array(W * H),
    pathDist: pathDistance(w.map),
    nodes: [], grid: Array.from({ length: W * H }, () => []), branches: [],
    foods: [], monsters: [], parts: [], floaters: [],
    lightDirty: true, fogDirty: true,
    foodT: 0, antT: 0, bi: 0, si: 0, bossOut: false, smokeT: 0,
    aim: null, sel: -1, chewMsgT: 0,
    mat: new Float32Array(W * H), matCount: 0, matT: 0,
    occ: new Uint8Array(W * H), territory: 0, passable: w.map.filter(t => !blocked(t)).length, trees: 0,
    ei: 0, phaseI: -1, warned: false, overtime: false, otT: 0, otN: 0, drought: 0, moleLeft: 0, moleT: 0, moles: [], ping: null,
    lureT: 8, sporeT: 0, fruitT: 25, ringT: 30, dika: 0, dikaT: 0, rainT: 60 + Math.random() * 40, rain: 0, scleroUsed: false,
  };
  G.S = S;
  fogCanvas = document.createElement('canvas');
  fogCanvas.width = W; fogCanvas.height = H;
  fogCtx = fogCanvas.getContext('2d');
  fogImg = fogCtx.createImageData(W, H);
  matCanvas = document.createElement('canvas');
  matCanvas.width = W; matCanvas.height = H;
  matCtx = matCanvas.getContext('2d');
  matImg = matCtx.createImageData(W, H);
  for (let k = 0; k < cfg.food; k++) spawnFood(true);
  // 每个落点附近至少有两处食物，选点只在“多与险”之间取舍
  for (const st of S.sites) {
    let have = S.foods.filter(f => Math.hypot(f.x - st.x - 0.5, f.y - st.y - 0.5) <= 6).length;
    for (let t = 0; t < 40 && have < 2; t++) {
      const a = R() * Math.PI * 2, d = 2.5 + R() * 3.5;
      const x = Math.floor(st.x + 0.5 + Math.cos(a) * d), y = Math.floor(st.y + 0.5 + Math.sin(a) * d);
      if (!inMap(x, y) || blocked(S.map[y * W + x])) continue;
      const type = R() < 0.6 ? 'leaves' : 'dew', F = FOOD[type];
      S.foods.push({ type, spr: F.spr, name: F.name, x: x + 0.5, y: y + 0.5, nut: F.nut, max: F.nut, rate: F.rate, r: F.r, skill: F.skill, anchor: -1, seen: false, sparkT: 0 });
      have++;
    }
  }
  for (const s of S.sites) reveal(s.x + 0.5, s.y + 0.5, 7);
  updateFog();
  fitMap();
}

function pathDistance(map) {
  const d = new Int16Array(W * H).fill(999);
  const q = [];
  for (let i = 0; i < W * H; i++) if (map[i] === T.PATH) { d[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const c = q[h], x = c % W, y = (c / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inMap(nx, ny)) continue;
      const n = ny * W + nx;
      if (d[n] > d[c] + 1) { d[n] = d[c] + 1; q.push(n); }
    }
  }
  return d;
}

function reveal(x, y, r) {
  const S = G.S;
  for (let ty = Math.floor(y - r); ty <= y + r; ty++) for (let tx = Math.floor(x - r); tx <= x + r; tx++) {
    if (!inMap(tx, ty)) continue;
    if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= r) S.explored[ty * W + tx] = 1;
  }
  for (const f of S.foods) if (Math.hypot(f.x - x, f.y - y) <= r) f.seen = true;
}

// 土壤肥力：本体周围 2 格的地形，落叶和苔藓更肥
function soilAt(x, y) {
  const S = G.S;
  let sum = 0, n = 0;
  for (let ty = y - 2; ty <= y + 2; ty++) for (let tx = x - 2; tx <= x + 2; tx++) {
    if (!inMap(tx, ty)) continue;
    const t = S.map[ty * W + tx];
    if (blocked(t)) continue;
    sum += t === T.LITTER ? 1.5 : t === T.MOSS ? 1.25 : t === T.PATH ? 0.6 : 1;
    n++;
  }
  return n ? sum / n : 1;
}

export function soilLabel(v) { return v >= 1.2 ? '肥沃' : v >= 1.0 ? '一般' : '贫瘠'; }

export function siteInfo(i) {
  const S = G.S, s = S.sites[i];
  let food = 0, moss = 0, cells = 0, near = 999;
  for (const f of S.foods) if (Math.hypot(f.x - s.x - 0.5, f.y - s.y - 0.5) <= 6) food++;
  for (let y = s.y - 6; y <= s.y + 6; y++) for (let x = s.x - 6; x <= s.x + 6; x++) {
    if (!inMap(x, y) || Math.hypot(x - s.x, y - s.y) > 6) continue;
    const t = S.map[y * W + x];
    if (blocked(t)) continue;
    cells++;
    if (t === T.MOSS) moss++;
    if (t === T.PATH) near = Math.min(near, Math.round(Math.hypot(x - s.x, y - s.y)));
  }
  return { food, moss: Math.round(moss / Math.max(1, cells) * 100), near, soil: soilAt(s.x, s.y) };
}

export function selectSite(i) { G.S.sel = i; }

export function rootAt(i) {
  const S = G.S, s = S.sites[i];
  S.phase = 'play';
  S.soil = soilAt(s.x, s.y);
  S.time = 0;
  S.sel = -1;
  addNode(s.x + 0.5, s.y + 0.5, -1, 1);
  const sp = S.cfg.spawn;
  for (let k = 0; k < sp.ant0; k++) spawnMonster('ant');
  for (let k = 0; k < sp.beetle0; k++) spawnMonster('beetle');
  for (let k = 0; k < sp.slug0; k++) spawnMonster('slug');
  if (G.stage === 0 && rank('b_lv')) { G.P.level += rank('b_lv'); G.pendingLv += rank('b_lv'); }
  G.cam = { x: s.x + 0.5, y: s.y + 0.5 };
  G.zoom = defaultZoom();
  S.lightDirty = true;
}

// ---------- 菌丝 ----------
function addNode(x, y, parent, grade) {
  const S = G.S;
  const n = { i: S.nodes.length, x, y, parent, grade, alive: true, wither: 0, born: S.time, children: [], links: [] };
  S.nodes.push(n);
  if (parent >= 0) S.nodes[parent].children.push(n.i);
  // 菌丝融合：和附近别的菌丝连通
  if (G.P.fusion && parent >= 0) {
    const pp = S.nodes[parent].parent;
    for (let ty = Math.floor(y) - 1; ty <= Math.floor(y) + 1; ty++) for (let tx = Math.floor(x) - 1; tx <= Math.floor(x) + 1; tx++) {
      if (!inMap(tx, ty) || n.links.length >= 2) continue;
      for (const k of S.grid[ty * W + tx]) {
        const o = S.nodes[k];
        if (k === parent || k === pp || !live(o) || o.links.length >= 3) continue;
        if (Math.hypot(o.x - x, o.y - y) > 0.6) continue;
        n.links.push(k); o.links.push(n.i);
        burst(x, y, '#9ff8e0', 3);
        break;
      }
    }
  }
  S.grid[Math.floor(y) * W + Math.floor(x)].push(n.i);
  S.lightDirty = true;
  return n;
}

function removeFromGrid(n) {
  const cell = G.S.grid[Math.floor(n.y) * W + Math.floor(n.x)];
  const k = cell.indexOf(n.i);
  if (k >= 0) cell.splice(k, 1);
}

const live = n => n && n.alive && n.wither <= 0;

// 从所有根（本体和分株）出发，沿菌丝和融合连接找连通部分；连不上的开始枯萎
function reconnect() {
  const S = G.S;
  const seen = new Uint8Array(S.nodes.length);
  const st = [];
  for (const n of S.nodes) if (isRoot(n) && live(n)) { seen[n.i] = 1; st.push(n.i); }
  flood(seen, st);
  if (G.P.fragment) {
    // 断丝再生：足够长的断片自成一株
    for (const n of S.nodes) {
      if (!live(n) || seen[n.i]) continue;
      const comp = [n.i], st2 = [n.i];
      const tmp = new Uint8Array(S.nodes.length);
      tmp[n.i] = 1;
      while (st2.length) { const c = S.nodes[st2.pop()]; for (const k of neighbors(c)) if (!tmp[k] && !seen[k] && live(S.nodes[k])) { tmp[k] = 1; comp.push(k); st2.push(k); } }
      for (const k of comp) seen[k] = 1;
      if (comp.length >= 5) {
        const r = S.nodes[comp[Math.floor(comp.length / 2)]];
        r.root = true; r.outpost = true;
        burst(r.x, r.y, '#f0abfc', 10);
        hooks.toast('断开的菌丝自成一株，活了下来');
      } else for (const k of comp) seen[k] = 0;
    }
  }
  for (const n of S.nodes) if (live(n) && !seen[n.i]) n.wither = 2.5;
}

function isRoot(n) { return n.parent < 0 || n.root; }
function neighbors(n) { return n.parent >= 0 ? [n.parent, ...n.children, ...n.links] : [...n.children, ...n.links]; }
function flood(seen, st) {
  const S = G.S;
  while (st.length) {
    const n = S.nodes[st.pop()];
    for (const k of neighbors(n)) if (!seen[k] && live(S.nodes[k])) { seen[k] = 1; st.push(k); }
  }
}

// 双核菌丝：和本体连成一体的分株数量
function countDikaryon() {
  const S = G.S;
  const seen = new Uint8Array(S.nodes.length);
  seen[0] = 1;
  flood(seen, [0]);
  let c = 0;
  for (const n of S.nodes) if (n.i !== 0 && n.outpost && live(n) && seen[n.i]) c++;
  return Math.min(5, c);
}

// 出菇：在离本体较远、附近没有分株的菌丝上冒出子实体
function sproutFruit() {
  const S = G.S, c = S.nodes[0];
  const cand = S.nodes.filter(n => live(n) && !n.outpost && n.i !== 0 && Math.hypot(n.x - c.x, n.y - c.y) >= 4 &&
    !S.nodes.some(o => o.outpost && live(o) && Math.hypot(o.x - n.x, o.y - n.y) < 4));
  if (!cand.length) return;
  const n = cand[Math.floor(R() * cand.length)];
  n.root = true; n.outpost = true;
  reveal(n.x, n.y, 6);
  S.lightDirty = true;
  burst(n.x, n.y, '#f0abfc', 12);
  hooks.toast('菌丝上冒出了一朵新蘑菇');
}

// 仙女环：本体向四周免费长出一圈菌丝
function fairyRing() {
  const S = G.S, P = G.P, c = S.nodes[0];
  const n = 5 + P.ring, len = P.reach * 0.7, a0 = R() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * Math.PI * 2, r = rayEnd(c.x, c.y, Math.cos(a), Math.sin(a), len);
    if (r.len >= 0.5) S.branches.push({ last: 0, x: c.x, y: c.y, dx: Math.cos(a), dy: Math.sin(a), remain: r.len, acc: 0, grade: 1 });
  }
}

// 新的根：孢子弹射或虫草寄生长出的小蘑菇
function plantOutpost(x, y) {
  const S = G.S;
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!inMap(tx, ty) || blocked(S.map[ty * W + tx])) return null;
  const n = addNode(tx + 0.5, ty + 0.5, -1, 1);
  n.outpost = true;
  burst(n.x, n.y, '#f0abfc', 14);
  return n;
}

function killNode(n, chewed) {
  const S = G.S;
  if (!n.alive || n.i === 0) return;
  n.alive = false;
  removeFromGrid(n);
  if (chewed) {
    damageCore(1, null, true);
    burst(n.x, n.y, '#ff6a5a', 6);
    hooks.sfx('chew');
    if (S.chewMsgT <= 0) { hooks.toast('菌丝被啃断了！'); S.chewMsgT = 6; }
  }
  if (n.outpost) hooks.toast('一个分株小蘑菇被吃掉了');
  reconnect();
  S.branches = S.branches.filter(b => live(S.nodes[b.last]));
  S.lightDirty = true;
}

function rayEnd(x, y, dx, dy, len) {
  const S = G.S;
  let px = x, py = y, d = 0, hit = false;
  while (d + 0.5 <= len + 1e-6) {
    const nx = px + dx * 0.5, ny = py + dy * 0.5;
    const tx = Math.floor(nx), ty = Math.floor(ny);
    if (!inMap(tx, ty) || blocked(S.map[ty * W + tx])) { hit = true; break; }
    px = nx; py = ny; d += 0.5;
  }
  return { x: px, y: py, len: d, hit };
}

// 预览：按当前能力算出本次要长出的几条菌丝
export function planBranches(from, tx, ty) {
  const P = G.P;
  const dx = tx - from.x, dy = ty - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.6) return null;
  const base = Math.atan2(dy, dx);
  const n = Math.min(G.split, P.maxSplit);
  const offs = n === 1 ? [0] : n === 2 ? [-0.22, 0.22] : [-0.38, 0, 0.38];
  const len = P.precise ? Math.min(dist, P.reach) : P.reach;
  const grade = P.cordUnlocked ? G.grade : 1;
  const cost = P.cost * (grade === 2 ? 2 : 1) * n;
  const rays = offs.map(o => {
    const a = base + o;
    return { dx: Math.cos(a), dy: Math.sin(a), ...rayEnd(from.x, from.y, Math.cos(a), Math.sin(a), len) };
  });
  return { rays, cost, grade, ok: P.hp > cost && rays.some(r => r.len >= 0.5) };
}

export function __start(a,b,c){ return startBranches(a,b,c); }
function startBranches(from, tx, ty) {
  const S = G.S, P = G.P;
  const plan = planBranches(from, tx, ty);
  if (!plan) return;
  if (!plan.ok) { hooks.toast(P.hp <= plan.cost ? '生命不足，无法分裂菌丝' : '这个方向长不过去'); return; }
  P.hp -= plan.cost;
  hooks.sfx('grow');
  floater(from.x, from.y - 0.6, '-' + fmt(plan.cost), '#ff8a7a');
  for (const r of plan.rays) {
    if (r.len < 0.5) continue;
    S.branches.push({ last: from.i, x: from.x, y: from.y, dx: r.dx, dy: r.dy, remain: r.len, acc: 0, grade: plan.grade });
  }
}

function growBranches(dt) {
  const S = G.S, P = G.P;
  for (const b of S.branches) {
    const t = S.map[Math.floor(b.y) * W + Math.floor(b.x)];
    const mod = t === T.MOSS ? 1.3 : t === T.LITTER ? 1.1 : 1;
    b.acc += P.grow * mod * dt * (b.grade === 2 ? 0.8 : 1) * (1 + S.dika * 0.1) * (S.rain > 0 ? 1.5 : 1) * (S.drought > 0 ? 0.7 : 1);
    while (b.acc >= 0.5 && b.remain > 0) {
      b.acc -= 0.5;
      const nx = b.x + b.dx * 0.5, ny = b.y + b.dy * 0.5;
      const tx = Math.floor(nx), ty = Math.floor(ny);
      if (!inMap(tx, ty) || blocked(S.map[ty * W + tx])) { b.remain = 0; break; }
      // 菌丝节点带一点左右摆动，看起来更像真菌而不是直线
      b.wob = (b.wob || 0) * 0.6 + (R() - 0.5) * 0.22;
      const n = addNode(nx - b.dy * b.wob, ny + b.dx * b.wob, b.last, b.grade);
      b.last = n.i; b.x = nx; b.y = ny; b.remain -= 0.5;
    }
  }
  S.branches = S.branches.filter(b => b.remain > 0);
}

function nearestNode(x, y, r) {
  const S = G.S;
  let best = null, bd = r;
  for (let ty = Math.floor(y - r); ty <= y + r; ty++) for (let tx = Math.floor(x - r); tx <= x + r; tx++) {
    if (!inMap(tx, ty)) continue;
    for (const i of S.grid[ty * W + tx]) {
      const n = S.nodes[i];
      if (!live(n)) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bd) { bd = d; best = n; }
    }
  }
  return best;
}

function computeLight() {
  const S = G.S, P = G.P;
  S.lit.fill(0);
  let newTiles = 0;
  for (const n of S.nodes) {
    if (!live(n)) continue;
    const r = n.i === 0 ? P.sight + 1.5 : n.outpost ? P.sight + 0.8 : P.sight;
    for (let ty = Math.floor(n.y - r); ty <= n.y + r; ty++) for (let tx = Math.floor(n.x - r); tx <= n.x + r; tx++) {
      if (!inMap(tx, ty)) continue;
      const k = ty * W + tx;
      if (S.lit[k]) continue;
      if ((tx + 0.5 - n.x) ** 2 + (ty + 0.5 - n.y) ** 2 <= r * r) { S.lit[k] = 1; if (!S.explored[k]) { S.explored[k] = 1; newTiles++; } }
    }
  }
  for (const f of S.foods) if (S.lit[Math.floor(f.y) * W + Math.floor(f.x)]) f.seen = true;
  // 探索奖励：第一次照亮的地面给少量经验
  if (newTiles && S.phase === 'play') gainExp(newTiles * 0.05);
  // 菌根：统计菌丝紧挨着的树
  S.occ.fill(0);
  const trees = new Set();
  for (const n of S.nodes) {
    if (!live(n)) continue;
    for (let ty = Math.floor(n.y - 1.3); ty <= n.y + 1.3; ty++) for (let tx = Math.floor(n.x - 1.3); tx <= n.x + 1.3; tx++) {
      if (!inMap(tx, ty)) continue;
      const k = ty * W + tx, t = S.map[k];
      if (t === T.TREE) { if (P.myco && Math.hypot(tx + 0.5 - n.x, ty + 0.5 - n.y) < 1.1 && tx > 1 && ty > 1 && tx < W - 2 && ty < H - 2) trees.add(k); continue; }
      if (blocked(t)) continue;
      if ((tx + 0.5 - n.x) ** 2 + (ty + 0.5 - n.y) ** 2 <= 1.69) S.occ[k] = 1;
    }
  }
  S.trees = Math.min(12, trees.size);
  S.treeSet = trees;
  updateTerritory();
  S.lightDirty = false;
  updateFog();
}

function updateTerritory() {
  const S = G.S;
  let c = 0;
  // 领地 = 被菌丝照亮的可通行地面（菌毯也算）
  for (let k = 0; k < W * H; k++) if ((S.lit[k] || S.mat[k] >= 1) && !blocked(S.map[k])) c++;
  S.territory = c / S.passable;
}

function updateFog() {
  const S = G.S, d = fogImg.data;
  for (let k = 0; k < W * H; k++) {
    d[k * 4] = 5; d[k * 4 + 1] = 7; d[k * 4 + 2] = 12;
    d[k * 4 + 3] = S.lit[k] ? 0 : S.explored[k] ? 125 : 250;
  }
  fogCtx.putImageData(fogImg, 0, 0);
}

// ---------- 食物 ----------
function spawnFood(initial) {
  const S = G.S, w = S.cfg.foodW;
  let sum = 0;
  for (const k in w) sum += w[k];
  let r = R() * sum, type = 'leaves';
  for (const k in w) { r -= w[k]; if (r <= 0) { type = k; break; } }
  for (let t = 0; t < 60; t++) {
    const x = 2 + Math.floor(R() * (W - 4)), y = 2 + Math.floor(R() * (H - 4));
    const k = y * W + x;
    if (blocked(S.map[k])) continue;
    if (S.pathDist[k] > 3 && R() < 0.45) continue; // 兽径附近食物更多
    const fx = x + 0.2 + R() * 0.6, fy = y + 0.2 + R() * 0.6;
    if (S.foods.some(f => Math.hypot(f.x - fx, f.y - fy) < 1.2)) continue;
    const F = FOOD[type];
    S.foods.push({ type, spr: F.spr, name: F.name, x: fx, y: fy, nut: F.nut, max: F.nut, rate: F.rate, r: F.r, skill: F.skill, anchor: -1, seen: !initial && !!S.lit[k], sparkT: 0 });
    return;
  }
}

function absorbFood(dt) {
  const S = G.S, P = G.P;
  for (const f of S.foods) {
    if (f.anchor < 0 || !live(S.nodes[f.anchor])) {
      f.anchor = -1;
      const n = nearestNode(f.x, f.y, f.r + 0.4);
      if (n) f.anchor = n.i;
    }
    if (f.anchor < 0) continue;
    const rot = P.whiteRot && (f.spr === 'rotting_plant' || f.spr === 'animal_carcass' || f.type === 'corpse') ? 2 : 1;
    const amt = Math.min(f.nut, P.absorb * (S.drought > 0 ? 0.5 : 1) * (1 + S.dika * 0.1) * f.rate * rot * (onMat(f.x, f.y) ? 1.5 : 1) * dt);
    f.nut -= amt;
    gainExp(amt);
    heal(amt * 0.5 * P.healMul);
    f.sparkT -= dt;
    if (f.sparkT <= 0) {
      f.sparkT = 0.18;
      S.parts.push({ x: f.x + (R() - 0.5) * 0.6, y: f.y + (R() - 0.5) * 0.4, vx: 0, vy: -0.6, life: 0.8, max: 0.8, col: '#9dff8a', size: 1 });
    }
    if (f.nut <= 0) {
      f.dead = true;
      burst(f.x, f.y, '#c8ff9a', 8);
      hooks.sfx('eat');
      if (f.skill && R() < f.skill[1]) grantSkill(f.skill[0]);
    }
  }
  S.foods = S.foods.filter(f => !f.dead);
}

function grantSkill(id) {
  if (id === 'random') { const ks = Object.keys(SKILLS); id = ks[Math.floor(R() * ks.length)]; }
  const P = G.P, s = SKILLS[id];
  s.apply(P);
  P.skills.push(s.name);
  hooks.toast('获得特殊能力：' + s.name + '（' + s.desc + '）', 4);
}

function gainExp(a) {
  const P = G.P;
  P.exp += a;
  while (P.exp >= needExp(P.level)) {
    P.exp -= needExp(P.level);
    P.level++;
    G.pendingLv++;
  }
}

function heal(a) { const P = G.P; P.hp = Math.min(P.maxHp, P.hp + a); }

function damageCore(dmg, m, silent) {
  const P = G.P, S = G.S;
  if (P.invulT > 0) return;
  if (!silent && P.shield) {
    P.shield = false; P.shieldT = 30;
    if (m) m.stun = 1.5;
    hooks.toast('露珠护盾挡下了一次啃咬');
    burst(S.nodes[0].x, S.nodes[0].y, '#8fd8ff', 12);
    return;
  }
  const d = dmg * (silent ? 1 : 1 - P.armor);
  P.hp -= d;
  if (!silent) { floater(S.nodes[0].x, S.nodes[0].y - 0.8, '-' + fmt(d), '#ff5a4a'); G.hurtT = 0.3; hooks.sfx('hurt'); hooks.buzz(40); }
}

// ---------- 升级 ----------
// ---------- 关卡阶段：探索 → 扩张 → 对抗 → 称霸 ----------
export const PHASES = [
  { name: '探索', at: 0, tip: '探索：先摸清周围，找到食物，避开兽径' },
  { name: '扩张', at: 0.2, tip: '扩张：把菌丝铺开，抢占领地' },
  { name: '对抗', at: 0.5, tip: '对抗：虫潮和精英要来了，守住你的菌网' },
  { name: '称霸', at: 0.85, tip: '称霸：守住领地，撑到时间结束就占领这片森林' },
];
export function phaseOf(S) { let k = 0; for (let i = 0; i < PHASES.length; i++) if (S.time >= S.cfg.dur * PHASES[i].at) k = i; return k; }

// ---------- 关卡事件 ----------
const EVENT_NAME = { wave: '噬菌虫潮', march: '小鬼行军', drought: '干旱', mole: '鼹鼠拱土', elite: '精英来袭', supply: '大树倒下', boss: '森林守卫苏醒' };

export function nextEvent() {
  const S = G && G.S;
  if (!S || !S.cfg.events) return null;
  const e = S.cfg.events[S.ei];
  if (!e) return null;
  return { name: e.type === 'elite' ? MT[e.kind].name + '来袭' : EVENT_NAME[e.type], in: e.t - S.time };
}

function updateEvents(dt) {
  const S = G.S, ev = S.cfg.events || [];
  const ph = phaseOf(S);
  if (ph !== S.phaseI) { S.phaseI = ph; if (ph > 0 || S.time < 1) { hooks.toast('第 ' + (ph + 1) + ' 阶段 · ' + PHASES[ph].tip, 4); hooks.sfx('level'); } }
  const e = ev[S.ei];
  if (e && !S.warned && S.time >= e.t - 6 && e.type !== 'supply') {
    S.warned = true;
    const warn = { wave: '地下传来窸窣声……一群噬菌虫正循着气味爬来！', march: '远处传来整齐的脚步声，小鬼们要行军穿过森林了', drought: '空气越来越干，干旱要来了', mole: '地面在微微颤动……有东西在地下拱土', elite: '有个大家伙闻到了你的味道', boss: '整片森林都在震动……' }[e.type];
    if (warn) { hooks.toast(warn, 4); hooks.sfx('wave'); hooks.buzz(100); }
  }
  if (e && S.time >= e.t) { S.ei++; S.warned = false; runEvent(e); }
  // 加时：时间到了领地还没达标，每 30 秒来一波
  if (S.overtime) {
    S.otT -= dt;
    if (S.otT <= 0) { S.otT = 30; S.otN++; runEvent({ type: 'wave', fb: 3 + S.otN * 2, fs: 1 + S.otN, fg: S.otN > 2 ? 1 : 0 }); }
  }
  if (S.drought > 0) { S.drought -= dt; if (S.drought <= 0) hooks.toast('干旱结束了'); }
  // 鼹鼠：预警圈 2.5 秒后拱翻那一片菌丝
  if (S.moleLeft > 0) { S.moleT -= dt; if (S.moleT <= 0) { S.moleT = 6; S.moleLeft--; startMole(); } }
  for (const mo of S.moles) {
    mo.t -= dt;
    if (mo.t <= 0 && !mo.done) {
      mo.done = true;
      for (const n of S.nodes) if (live(n) && n.i !== 0 && Math.hypot(n.x - mo.x, n.y - mo.y) < 1.8) killNode(n, true);
      const c = S.nodes[0];
      if (Math.hypot(c.x - mo.x, c.y - mo.y) < 1.8) damageCore(12, null);
      burst(mo.x, mo.y, '#8a6a44', 22);
      hooks.buzz(80);
    }
  }
  S.moles = S.moles.filter(mo => mo.t > -0.6);
}

function runEvent(e) {
  const S = G.S;
  if (e.type === 'wave') {
    for (const [k, n] of [['fbeetle', e.fb || 0], ['fslug', e.fs || 0], ['fbig', e.fg || 0]]) for (let i = 0; i < n; i++) spawnMonster(k);
    hooks.toast('噬菌虫潮来了！屏幕边缘的红色箭头是它们的方向', 4);
    hooks.sfx('wave');
  } else if (e.type === 'march') {
    startMarch(e.n);
  } else if (e.type === 'drought') {
    S.drought = e.dur;
    hooks.toast('干旱！' + e.dur + ' 秒内吸收减半、土壤没有养分、菌丝长得慢', 4);
  } else if (e.type === 'mole') {
    S.moleLeft = e.n; S.moleT = 0;
  } else if (e.type === 'elite') {
    spawnMonster(e.kind);
    hooks.toast(MT[e.kind].name + '来了！打倒它会掉落一项特殊能力', 4);
    hooks.sfx('wave');
  } else if (e.type === 'supply') {
    dropSupply();
  } else if (e.type === 'boss') {
    if (!S.bossOut) { S.bossOut = true; spawnMonster('boar'); hooks.toast('森林守卫苏醒了！击倒它就能直接称霸', 5); }
  }
}

function startMole() {
  const S = G.S, c = S.nodes[0];
  const cand = S.nodes.filter(n => live(n) && n.i !== 0 && Math.hypot(n.x - c.x, n.y - c.y) > 2.5);
  if (!cand.length) return;
  const n = cand[Math.floor(R() * cand.length)];
  S.moles.push({ x: n.x, y: n.y, t: 2.5 });
}

// 行军：一队小鬼从地图一侧横穿到另一侧，踩断路上的菌丝
function startMarch(n) {
  const S = G.S, c = S.nodes[0];
  const horiz = R() < 0.5, dir = R() < 0.5 ? 1 : -1;
  const across = horiz ? c.y : c.x;
  for (let i = 0; i < n; i++) {
    const off = (i - n / 2) * 1.2 + (R() - 0.5) * 2;
    let sx, sy, tx, ty;
    if (horiz) { sy = ty = Math.max(3, Math.min(H - 4, across + off)); sx = dir > 0 ? 3 : W - 4; tx = dir > 0 ? W - 4 : 3; }
    else { sx = tx = Math.max(3, Math.min(W - 4, across + off)); sy = dir > 0 ? 3 : H - 4; ty = dir > 0 ? H - 4 : 3; }
    const path = findPath(S.map, sx, sy, tx, ty);
    if (!path) continue;
    const mt = MT.ant;
    S.monsters.push({
      type: 'ant', x: sx + 0.5, y: sy + 0.5, hp: mt.hp, maxHp: mt.hp, state: 'march', path, march: true,
      loop: null, li: 0, dir: 1, wait: 0, noticeT: 9, anim: R() * 2, face: 1, stun: i * 0.35, chews: 0, target: null,
      biteT: 0, bindCheck: 0, bound: false, held: false, power: 0, flash: 0, poisonT: 0, alertT: 0, repath: 0,
    });
  }
  hooks.toast('小鬼行军！它们会踩断路上的菌丝', 4);
}

// 补给：远处倒下一棵大树，是一大块腐木
function dropSupply() {
  const S = G.S, c = S.nodes[0];
  for (let t = 0; t < 200; t++) {
    const a = R() * Math.PI * 2, d = 9 + R() * 10;
    const x = Math.floor(c.x + Math.cos(a) * d), y = Math.floor(c.y + Math.sin(a) * d);
    if (!inMap(x, y) || blocked(S.map[y * W + x])) continue;
    S.foods.push({ type: 'bigLog', spr: 'bigLog', name: '倒下的大树', x: x + 0.5, y: y + 0.5, nut: 160, max: 160, rate: 1.2, r: 0.9, anchor: -1, seen: true, sparkT: 0, skill: ['random', 0.3] });
    reveal(x + 0.5, y + 0.5, 2);
    S.lightDirty = true;
    S.ping = { x: x + 0.5, y: y + 0.5, t: 8 };
    hooks.toast('远处有一棵大树倒下了，那是一大块腐木（地图上闪烁的位置）', 4);
    return;
  }
}

export function pickUpgrades(k) {
  const P = G.P;
  const full = slotsUsed(P) >= slotMax(P);
  const pool = UPGRADES.filter(u => (P.taken[u.id] || 0) < u.max && P.level >= (u.minLv || 0) && (!u.req || u.req(P)) &&
    (!isSpecial(u.id) || P.taken[u.id] || !full));
  // 同类优先：已经学过的类别更容易刷出来
  const tagCount = {};
  for (const id in P.taken) if (TAG_OF[id]) tagCount[TAG_OF[id]] = (tagCount[TAG_OF[id]] || 0) + 1;
  if (G.strain) tagCount[G.strain.tag] = (tagCount[G.strain.tag] || 0) + 1;
  const weight = u => TAG_OF[u.id] ? 1 + 1.2 * (tagCount[TAG_OF[u.id]] || 0) + 0.8 * (P.tagLuck[TAG_OF[u.id]] || 0) : 1.4;
  const out = [];
  while (out.length < k && pool.length) {
    let sum = 0;
    for (const u of pool) sum += weight(u);
    let r = R() * sum, i = 0;
    for (; i < pool.length - 1; i++) { r -= weight(pool[i]); if (r <= 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  // 前三次升级：还没有攻击手段时，保证至少有一个攻击技能可选，否则扛不住第一波虫潮
  G.offerN = (G.offerN || 0) + 1;
  const ATTACK = ['bind', 'poison'];
  if (G.offerN <= 3 && !P.bind && !P.poison && !out.some(u => ATTACK.includes(u.id))) {
    const cand = UPGRADES.filter(u => ATTACK.includes(u.id) && (P.taken[u.id] || 0) < u.max);
    if (cand.length) out[Math.max(0, Math.min(out.length, k) - 1)] = cand[Math.floor(R() * cand.length)];
  }
  return out;
}

export function chooseUpgrade(u) {
  const P = G.P;
  u.apply(P);
  P.taken[u.id] = (P.taken[u.id] || 0) + 1;
  P.hp = Math.min(P.hp, P.maxHp);
  G.pendingLv--;
  G.S.lightDirty = true;
}

// ---------- 怪物 ----------
function spawnMonster(type) {
  const S = G.S, mt = MT[type];
  const core = S.nodes[0];
  const m = {
    type, x: 0, y: 0, hp: mt.hp, maxHp: mt.hp, state: 'patrol', loop: null, li: 0, dir: R() < 0.5 ? 1 : -1,
    path: null, wait: 0, noticeT: R() * 0.4, anim: R() * 2, face: 1, stun: 0, chews: 0, target: null,
    biteT: 0, bindCheck: 0, bound: false, held: false, power: 0, flash: 0, poisonT: 0, alertT: 0, repath: 0,
  };
  if (mt.seeker) {
    // 从地图边缘远处爬进来
    for (let t = 0; t < 200; t++) {
      const e = Math.floor(R() * 4), r = 3 + Math.floor(R() * (W - 6)), d = 3 + Math.floor(R() * 3);
      const x = e === 0 ? d : e === 1 ? W - 1 - d : r, y = e === 2 ? d : e === 3 ? H - 1 - d : (e < 2 ? r : r);
      if (blocked(S.map[y * W + x]) || S.lit[y * W + x]) continue;
      if (core && Math.hypot(x - core.x, y - core.y) < 15) continue;
      m.x = x + 0.5; m.y = y + 0.5; m.state = 'seek'; m.repath = R();
      S.monsters.push(m);
      return;
    }
    return;
  }
  if (type === 'ant' && S.loops.length) {
    for (let t = 0; t < 20; t++) {
      m.loop = S.loops[Math.floor(R() * S.loops.length)];
      m.li = Math.floor(R() * m.loop.length);
      const p = m.loop[m.li];
      m.x = p[0] + 0.5; m.y = p[1] + 0.5;
      if (!core || Math.hypot(m.x - core.x, m.y - core.y) > 7) break;
    }
  } else {
    let best = null, bd = -1;
    for (let t = 0; t < (mt.boss ? 300 : 80); t++) {
      const x = 3 + Math.floor(R() * (W - 6)), y = 3 + Math.floor(R() * (H - 6));
      if (blocked(S.map[y * W + x]) || S.lit[y * W + x]) continue;
      const d = core ? Math.hypot(x - core.x, y - core.y) : 99;
      if (mt.boss) { if (d > bd) { bd = d; best = [x, y]; } continue; }
      if (d >= 14) { best = [x, y]; break; }
    }
    if (!best) return;
    m.x = best[0] + 0.5; m.y = best[1] + 0.5;
    if (mt.boss) m.state = 'hunt';
  }
  S.monsters.push(m);
}

function moveTo(m, tx, ty, sp, dt) {
  const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
  if (Math.abs(dx) > 0.05) m.face = dx > 0 ? 1 : -1;
  if (d <= sp * dt) { m.x = tx; m.y = ty; return true; }
  m.x += dx / d * sp * dt; m.y += dy / d * sp * dt;
  return false;
}

function moveAlong(m, sp, dt) {
  if (!m.path || !m.path.length) return true;
  const p = m.path[0];
  if (moveTo(m, p[0], p[1], sp, dt)) m.path.shift();
  return !m.path.length;
}

function terrainNotice(t) { return t === T.MOSS ? 0.45 : t === T.LITTER ? 0.75 : t === T.PATH ? 1.8 : 1; }

function tryNotice(m) {
  const S = G.S, P = G.P, mt = MT[m.type];
  const n = nearestNode(m.x, m.y, mt.sense);
  if (!n) return;
  const d = Math.hypot(n.x - m.x, n.y - m.y);
  let p = mt.notice * (1 - P.stealth) * terrainNotice(S.map[Math.floor(n.y) * W + Math.floor(n.x)]) * (1 - d / mt.sense * 0.6);
  if (S.time - n.born < 2) p *= 1.4;
  if (S.rain > 0) p *= 0.7; // 雨声掩护
  if (n.i === 0) p *= 1.3 + P.level * 0.03;
  if (R() < p) {
    m.state = 'alert'; m.alertT = 0.8; m.target = n;
  }
}

function retarget(m) {
  const n = nearestNode(m.x, m.y, 2);
  if (n) { m.target = n; m.state = 'chase'; m.path = [[n.x, n.y]]; }
  else goReturn(m);
}

function goReturn(m) {
  if (MT[m.type].seeker) { m.state = 'seek'; m.target = null; m.path = null; m.repath = 0; return; }
  m.state = 'return'; m.target = null; m.chews = 0;
  if (m.loop) {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < m.loop.length; i += 2) {
      const d = Math.hypot(m.loop[i][0] + 0.5 - m.x, m.loop[i][1] + 0.5 - m.y);
      if (d < bd) { bd = d; bi = i; }
    }
    m.li = bi;
    m.path = findPath(G.S.map, m.x, m.y, m.loop[bi][0] + 0.5, m.loop[bi][1] + 0.5) || [];
  } else m.path = [];
}

function checkBind(m) {
  const P = G.P;
  m.bound = false; m.power = 0;
  if (P.bind <= 0) return;
  const n = nearestNode(m.x, m.y, 0.6);
  if (n && n.i !== 0) { m.bound = true; m.power = P.bind + (n.grade === 2 ? 1 : 0); }
  else if (onMat(m.x, m.y)) { m.bound = true; m.power = P.bind; }
}

// ---------- 菌毯 ----------
function onMat(x, y) {
  const S = G.S;
  if (!S.mat) return false;
  const tx = Math.floor(x), ty = Math.floor(y);
  return inMap(tx, ty) && S.mat[ty * W + tx] >= 1;
}

// 菌毯从本体向外一格格铺开，只铺在菌丝附近；失去菌丝支撑会慢慢退化
function updateMat(dt) {
  const S = G.S, P = G.P;
  if (!P.mat) return;
  S.matT += dt;
  if (S.matT < 0.25) return;
  const step = S.matT;
  S.matT = 0;
  const core = S.nodes[0];
  const ci = Math.floor(core.y) * W + Math.floor(core.x);
  S.mat[ci] = 1;
  const M = S.mat;
  const full = k => M[k] >= 1;
  let count = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = y * W + x;
    if (k === ci) { count++; continue; }
    if (blocked(S.map[k])) continue;
    const v = M[k];
    const nb = full(k - 1) || full(k + 1) || full(k - W) || full(k + W);
    if (v <= 0 && !nb) continue;
    const support = !!nearestNode(x + 0.5, y + 0.5, 1.3);
    if (support && nb) M[k] = Math.min(1, v + P.matRate * step);
    else if (!support) M[k] = Math.max(0, v - 0.12 * step);
    if (M[k] >= 1) count++;
  }
  for (const m of [20, 50, 100, 200]) if (S.matCount < m && count >= m) hooks.toast('菌毯已覆盖 ' + m + ' 格');
  S.matCount = count;
  const d = matImg.data;
  for (let k = 0; k < W * H; k++) {
    d[k * 4] = 222; d[k * 4 + 1] = 240; d[k * 4 + 2] = 214;
    d[k * 4 + 3] = M[k] >= 1 ? 95 : M[k] * 55;
  }
  matCtx.putImageData(matImg, 0, 0);
  updateTerritory();
}

function damageMon(m, d) {
  m.hp -= d;
  if (m.hp <= 0 && !m.dead) killMonster(m);
}

function killMonster(m) {
  const S = G.S, mt = MT[m.type];
  m.dead = true;
  G.P.kills++;
  burst(m.x, m.y, '#e0c0ff', 14);
  hooks.sfx('kill');
  const nut = mt.nut * G.P.corpseMul;
  if (mt.elite) hooks.toast(mt.name + '倒下了！吃掉它的尸体必定获得一项特殊能力', 4);
  S.foods.push({ type: 'corpse', skill: mt.elite ? ['random', 1] : null, spr: m.type + '_dead', name: mt.name + '尸体', x: m.x, y: m.y, nut, max: nut, rate: 1.2, r: 0.6, anchor: -1, seen: true, sparkT: 0 });
  if (mt.boss) { hooks.toast('森林守卫倒下了！整片森林都在你的菌丝之下。', 5); G.bossDown = true; }
  else if (G.P.cordyceps) {
    if (plantOutpost(m.x, m.y)) {
      for (const o of S.monsters) if (!o.dead && o !== m && Math.hypot(o.x - m.x, o.y - m.y) < 3 && !MT[o.type].boss) { o.stun = 2; goReturn(o); }
      burst(m.x, m.y, '#e9d5ff', 16);
    }
  }
}

function updateMonster(m, dt) {
  const S = G.S, P = G.P, mt = MT[m.type];
  m.anim += dt;
  if (m.flash > 0) m.flash -= dt;
  if (m.carrier > 0) {
    m.carrier -= dt;
    if (m.carrier <= 0) {
      m.carrier = -1;
      if (plantOutpost(m.x, m.y)) { reveal(m.x, m.y, 4); S.lightDirty = true; hooks.toast('孢子从' + mt.name + '身上落下，长出了分株'); }
    }
  }
  if (m.poisonT > 0) { m.poisonT -= dt; damageMon(m, 2.5 * P.poison * P.poisonMul * dt); if (m.dead) return; }
  if (m.stun > 0) { m.stun -= dt; return; }
  m.bindCheck -= dt;
  if (m.bindCheck <= 0) { m.bindCheck = 0.25; checkBind(m); }
  let spMul = 1;
  m.held = false;
  if (m.bound) {
    const d = m.power * 4 * P.bindMul * dt;
    damageMon(m, d);
    gainExp(d * 0.6); heal(d * 0.4);
    if (m.dead) return;
    if (R() < dt * 6) S.parts.push({ x: m.x + (R() - 0.5) * 0.5, y: m.y, vx: 0, vy: -0.5, life: 0.6, max: 0.6, col: '#c79bff', size: 1 });
    if (m.power >= mt.tier) { m.held = true; return; }
    spMul = Math.max(0.25, 1 - m.power / mt.tier * 0.7);
  }
  if (onMat(m.x, m.y)) {
    spMul *= 0.75;
    if (P.matDot) { const d = P.matDot * dt; damageMon(m, d); gainExp(d * 0.5); if (m.dead) return; }
    // 噬菌虫会把脚下的菌毯啃掉
    if (mt.seeker) { const k = Math.floor(m.y) * W + Math.floor(m.x); S.mat[k] = Math.max(0, S.mat[k] - 0.5 * dt); }
    // 踩上菌毯立刻察觉
    else if ((m.state === 'patrol' || m.state === 'return') && !mt.boss) {
      const n = nearestNode(m.x, m.y, 3);
      if (n) { m.state = 'alert'; m.alertT = 0.4; m.target = n; }
    }
  }
  const sp = mt.speed * spMul;
  const core = S.nodes[0];

  if (mt.boss) {
    m.repath -= dt;
    const dc = Math.hypot(core.x - m.x, core.y - m.y);
    if (dc < 1) { m.biteT -= dt; if (m.biteT <= 0) { m.biteT = mt.biteCd; damageCore(mt.bite, m); } return; }
    if (m.repath <= 0 || !m.path || !m.path.length) { m.repath = 2; m.path = findPath(S.map, m.x, m.y, core.x, core.y) || []; m.path.push([core.x, core.y]); }
    moveAlong(m, sp, dt);
    for (const n of [nearestNode(m.x, m.y, 0.6)]) if (n && n.i !== 0) killNode(n, true); // 践踏菌丝
    return;
  }

  switch (m.state) {
    case 'march': {
      if (moveAlong(m, sp * 1.1, dt)) { m.dead = true; break; }
      const n = nearestNode(m.x, m.y, 0.5);
      if (n && n.i !== 0) killNode(n, true);
      break;
    }
    case 'seek': {
      // 循着气味找最近的菌丝
      m.repath -= dt;
      if (m.repath <= 0 || !live(m.target)) {
        m.repath = 1.5;
        let best = null, bd = 1e9;
        for (const n of S.nodes) { if (!live(n)) continue; const d = Math.hypot(n.x - m.x, n.y - m.y); if (d < bd) { bd = d; best = n; } }
        if (!best) break;
        if (best !== m.target || !m.path) {
          m.target = best;
          m.path = findPath(S.map, m.x, m.y, best.x, best.y) || [];
          m.path.push([best.x, best.y]);
        }
      }
      if (moveAlong(m, sp, dt) && m.target && Math.hypot(m.target.x - m.x, m.target.y - m.y) < 0.2) {
        m.state = m.target.i === 0 ? 'bite' : 'chew'; m.chewT = 0;
      }
      break;
    }
    case 'patrol':
    case 'return': {
      m.noticeT -= dt;
      if (m.noticeT <= 0) { m.noticeT = 0.4; tryNotice(m); if (m.state === 'alert') break; }
      if (m.state === 'return') {
        if (moveAlong(m, sp * 0.8, dt)) { m.state = 'patrol'; m.path = null; }
        break;
      }
      if (m.loop) {
        const p = m.loop[m.li];
        if (moveTo(m, p[0] + 0.5, p[1] + 0.5, sp * 0.7, dt)) m.li = (m.li + m.dir + m.loop.length) % m.loop.length;
      } else {
        if (!m.path || !m.path.length) {
          m.wait -= dt;
          if (m.wait <= 0) {
            m.wait = 1 + R() * 2.5;
            const tx = m.x + (R() - 0.5) * 20, ty = m.y + (R() - 0.5) * 20;
            if (inMap(Math.floor(tx), Math.floor(ty)) && !blocked(S.map[Math.floor(ty) * W + Math.floor(tx)])) m.path = findPath(S.map, m.x, m.y, tx, ty) || [];
          }
        } else moveAlong(m, sp * 0.6, dt);
      }
      break;
    }
    case 'alert':
      m.alertT -= dt;
      if (m.alertT <= 0) {
        if (!live(m.target)) { retarget(m); break; }
        m.path = findPath(S.map, m.x, m.y, m.target.x, m.target.y);
        if (!m.path) { goReturn(m); break; }
        m.path.push([m.target.x, m.target.y]);
        m.state = 'chase';
      }
      break;
    case 'chase':
      if (!live(m.target)) { retarget(m); break; }
      if (moveAlong(m, sp, dt)) {
        if (Math.hypot(m.target.x - m.x, m.target.y - m.y) < 0.15) { m.state = m.target.i === 0 ? 'bite' : 'chew'; m.chewT = 0; }
        else m.path = [[m.target.x, m.target.y]];
      }
      break;
    case 'chew': {
      if (!live(m.target)) { retarget(m); break; }
      m.chewT += dt;
      const need = mt.chew * (m.target.grade === 2 ? 3 : 1) * P.chewMul;
      if (m.chewT >= need) {
        const next = S.nodes[m.target.parent];
        killNode(m.target, true);
        m.chews++;
        if (P.poison) { m.poisonT = 3; m.flash = 0.3; }
        if (P.carry && !m.carrier) m.carrier = 12;
        if (mt.cut && m.chews >= mt.cut) { goReturn(m); break; }
        if (live(next)) { m.target = next; m.state = 'chase'; m.path = [[next.x, next.y]]; }
        else goReturn(m);
      }
      break;
    }
    case 'bite':
      if (Math.hypot(core.x - m.x, core.y - m.y) > 0.5) { moveTo(m, core.x, core.y, sp, dt); break; }
      m.biteT -= dt;
      if (m.biteT <= 0) { m.biteT = mt.biteCd; damageCore(mt.bite, m); }
      break;
  }
}

export function useSmoke() {
  const S = G.S, P = G.P;
  if (!S || S.phase !== 'play' || S.smokeT > 0) return;
  S.smokeT = P.smokeCd;
  const core = S.nodes[0];
  for (const m of S.monsters) {
    const near = Math.hypot(m.x - core.x, m.y - core.y) <= P.smokeR;
    const hunting = m.state === 'alert' || m.state === 'chase' || m.state === 'chew' || m.state === 'bite';
    if (near || hunting) {
      m.stun = MT[m.type].boss ? 2 : 3.5;
      if (!MT[m.type].boss) goReturn(m);
    }
  }
  for (let i = 0; i < 50; i++) {
    const a = R() * Math.PI * 2, s = 1 + R() * P.smokeR * 0.8;
    S.parts.push({ x: core.x, y: core.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.2, max: 1.2, col: R() < 0.5 ? '#b48cff' : '#e2d0ff', size: 2 });
  }
  hooks.toast('孢子云！附近的生物暂时迷失了方向');
  hooks.sfx('smoke');
}

// ---------- 主循环 ----------
export function update(dt) {
  if (!G || G.over) return;
  const S = G.S, P = G.P;
  for (const p of S.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
  S.parts = S.parts.filter(p => p.life > 0);
  for (const f of S.floaters) { f.y -= 0.6 * dt; f.life -= dt; }
  S.floaters = S.floaters.filter(f => f.life > 0);
  if (S.phase !== 'play' || G.paused || G.modal) return;

  S.time += dt; G.totalTime += dt;
  if (G.hurtT > 0) G.hurtT -= dt;
  if (S.chewMsgT > 0) S.chewMsgT -= dt;
  if (S.smokeT > 0) S.smokeT -= dt;
  if (P.dew && !P.shield) { P.shieldT -= dt; if (P.shieldT <= 0) { P.shield = true; } }
  heal(P.regen * dt);
  // 土壤养分：一直有，但经验随等级递减，只够保命，升级还得靠外出觅食
  // 每格菌毯都算作根系，养分随面积增加
  if (S.drought <= 0) heal(SOIL_HEAL * P.soilMul * (P.soilHeal || 1) * (S.soil + S.matCount * 0.02) * dt);
  if (S.drought <= 0) gainExp(SOIL_EXP * P.soilMul * (S.soil + S.matCount * 0.03) / P.level * dt);

  if (P.invulT > 0) P.invulT -= dt;
  updateEvents(dt);
  if (S.ping) { S.ping.t -= dt; if (S.ping.t <= 0) S.ping = null; }
  // 下雨：菌丝长得快，雨声掩护，更容易出菇
  if (S.rain > 0) { S.rain -= dt; if (S.rain <= 0) { S.rainT = 70 + R() * 50; hooks.toast('雨停了'); } }
  else if (S.drought <= 0) { S.rainT -= dt; if (S.rainT <= 0) { S.rain = 22; hooks.toast('下雨了：菌丝长得更快，雨声也掩护了你', 3); } }
  if (P.fruit) {
    S.fruitT -= dt * (S.rain > 0 ? 2.5 : 1);
    if (S.fruitT <= 0) { S.fruitT = 30 / P.fruit * P.fruitMul; sproutFruit(); }
  }
  if (P.ring) { S.ringT -= dt; if (S.ringT <= 0) { S.ringT = 30; fairyRing(); } }
  if (P.dikaryon) { S.dikaT -= dt; if (S.dikaT <= 0) { S.dikaT = 1; S.dika = countDikaryon(); } }
  if (S.sporeT > 0) S.sporeT -= dt;
  // 菌根共生：每连上一棵树持续获得养分
  if (P.myco && S.trees) { gainExp(0.1 * P.myco * P.mycoMul * S.trees * dt); heal(0.08 * P.myco * P.mycoMul * S.trees * dt); }
  // 狐火：不时引来附近的小型生物
  if (P.foxfire) {
    S.lureT -= dt;
    if (S.lureT <= 0) {
      S.lureT = 8;
      const cand = S.monsters.filter(m => !m.dead && MT[m.type].tier <= 2 && (m.state === 'patrol' || m.state === 'return'));
      for (const m of cand) {
        const n = nearestNode(m.x, m.y, 10);
        if (n) { m.state = 'alert'; m.alertT = 0.5; m.target = n; break; }
      }
    }
  }
  growBranches(dt);
  for (const n of S.nodes) if (n.alive && n.wither > 0) {
    n.wither -= dt;
    if (n.wither <= 0) { n.alive = false; removeFromGrid(n); S.lightDirty = true; }
  }
  if (S.lightDirty) computeLight();
  updateMat(dt);
  absorbFood(dt);

  const sp = S.cfg.spawn;
  S.antT += dt;
  if (S.antT >= sp.antEvery) { S.antT = 0; if (S.monsters.filter(m => m.type === 'ant' && !m.dead).length < sp.antMax) spawnMonster('ant'); }
  if (S.bi < sp.beetleAt.length && S.time >= sp.beetleAt[S.bi]) { S.bi++; spawnMonster('beetle'); }
  if (S.si < sp.slugAt.length && S.time >= sp.slugAt[S.si]) { S.si++; spawnMonster('slug'); hooks.toast('一只苔藓史莱姆滑进了这片林子……'); }

  S.foodT += dt;
  if (S.foodT >= S.cfg.foodEvery) { S.foodT = 0; if (S.foods.length < S.cfg.food + 20) spawnFood(false); }

  for (const m of S.monsters) if (!m.dead) updateMonster(m, dt);
  S.monsters = S.monsters.filter(m => !m.dead);

  if (P.hp <= 0 && P.sclerotium && !S.scleroUsed) {
    // 菌核休眠：保住一口气
    S.scleroUsed = true;
    P.hp = P.maxHp * 0.4; P.invulT = 3;
    const c = S.nodes[0];
    for (const m of S.monsters) if (Math.hypot(m.x - c.x, m.y - c.y) < 5) { m.stun = 3; if (!MT[m.type].boss) goReturn(m); }
    burst(c.x, c.y, '#fde68a', 24);
    hooks.toast('菌核休眠！你缩成一团熬过了这一击', 3.5);
  }
  if (P.hp <= 0) { P.hp = 0; G.over = true; G.win = false; hooks.end(); return; }
  // 过关：撑到本关时间结束，且领地达标；不达标就进入加时，虫潮不断，直到达标
  const goal = S.cfg.goal;
  if (S.cfg.final && G.bossDown) { G.over = true; G.win = true; hooks.end(); return; }
  if (S.time >= S.cfg.dur) {
    if (S.territory >= goal) {
      if (S.cfg.final) { G.over = true; G.win = true; hooks.end(); return; }
      G.modal = true;
      hooks.stageClear();
      return;
    }
    if (!S.overtime) { S.overtime = true; S.otT = 8; hooks.toast('时间到了，但领地还没达标！加时中，虫潮会越来越多', 5); }
  }
  if (G.pendingLv > 0 && !G.modal) { G.modal = true; hooks.levelUp(); }
}

export function nextStage() {
  const P = G.P;
  P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.5);
  G.modal = false;
  startStage(G.stage + 1);
}

// ---------- 特效 ----------
function burst(x, y, col, n) {
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, s = 0.5 + R() * 1.5;
    G.S.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + R() * 0.3, max: 0.8, col, size: 1 });
  }
}
function floater(x, y, text, col) { G.S.floaters.push({ x, y, text, col, life: 1 }); }
function fmt(v) { return Math.round(v * 10) / 10 + ''; }

// ---------- 相机与渲染 ----------
export function setupCanvas(c) {
  canvas = c;
  ctx = c.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
  attachInput();
}

export function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, settings.hiRes ? 2 : 1);
  vw = window.innerWidth; vh = window.innerHeight;
  canvas.width = Math.floor(vw * dpr); canvas.height = Math.floor(vh * dpr);
  canvas.style.width = vw + 'px'; canvas.style.height = vh + 'px';
  if (G) G.zoom = Math.max(minZoom(), Math.min(4, G.zoom || defaultZoom()));
}

function minZoom() { return Math.min(vw, vh) / (W * 16) * 0.95; }
function defaultZoom() { return Math.max(1.4, Math.min(3, Math.min(vw, vh) / (16 * 13))); }

export function fitMap() {
  G.cam = { x: W / 2, y: H / 2 };
  G.zoom = minZoom();
}

// 选点时把镜头拉近到某个落点；bottomPx 是底部面板挡住的高度
export function viewSite(i, bottomPx) {
  const s = G.S.sites[i];
  G.zoom = Math.max(minZoom(), Math.min(3, Math.min(vw, vh - bottomPx) / (16 * 16)));
  G.cam = { x: s.x + 0.5, y: s.y + 0.5 + bottomPx / 2 / (G.zoom * 16) };
}

function clampCam() {
  G.cam.x = Math.max(0, Math.min(W, G.cam.x));
  G.cam.y = Math.max(0, Math.min(H, G.cam.y));
}

function toWorld(sx, sy) {
  const s = G.zoom * 16;
  return { x: G.cam.x + (sx - vw / 2) / s, y: G.cam.y + (sy - vh / 2) / s };
}
function toScreen(x, y) {
  const s = G.zoom * 16;
  return { x: (x - G.cam.x) * s + vw / 2, y: (y - G.cam.y) * s + vh / 2 };
}

export function render(now) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05070c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!G) return;
  const S = G.S, P = G.P;
  const s = G.zoom * dpr;
  const ox = canvas.width / 2 - G.cam.x * 16 * s, oy = canvas.height / 2 - G.cam.y * 16 * s;
  ctx.setTransform(s, 0, 0, s, ox, oy); // 世界像素坐标：1 格 = 16
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(S.terrain, 0, 0, W * 16, H * 16); // 贴图是 2 倍精度，缩回世界尺寸

  const v0 = toWorld(0, 0), v1 = toWorld(vw, vh);
  const vis = (x, y, m = 2) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  const t = now / 1000;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (P.mat && matCanvas && S.matCount) {
    ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 1.5);
    ctx.drawImage(matCanvas, 0, 0, W * 16, H * 16);
    ctx.globalAlpha = 1;
    // 菌毯上的细小光点
    ctx.fillStyle = 'rgba(200,255,235,0.7)';
    for (let y = Math.max(0, Math.floor(v0.y)); y < Math.min(H, v1.y + 1); y++) for (let x = Math.max(0, Math.floor(v0.x)); x < Math.min(W, v1.x + 1); x++) {
      if (S.mat[y * W + x] < 1) continue;
      const h = (x * 73856093 ^ y * 19349663) >>> 0;
      if (Math.sin(t * 2 + (h % 100)) < 0.3) continue;
      ctx.fillRect(x * 16 + (h % 13) + 1, y * 16 + ((h >> 5) % 13) + 1, 1, 1);
    }
  }
  const shadow = (x, y, rx) => { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.35, 0, 0, Math.PI * 2); ctx.fill(); };

  // 食物
  for (const f of S.foods) {
    if (!f.seen || !vis(f.x, f.y)) continue;
    const img = IMG[f.spr];
    if (!img) continue;
    const w = FW[f.spr] || 14, h = w * img.height / img.width;
    shadow(f.x * 16, f.y * 16 + h * 0.3, w * 0.45);
    ctx.globalAlpha = 0.4 + 0.6 * (f.nut / f.max);
    ctx.drawImage(img, f.x * 16 - w / 2, f.y * 16 - h * 0.6, w, h);
    if (f.anchor >= 0) { ctx.fillStyle = 'rgba(150,255,140,' + (0.15 + 0.1 * Math.sin(t * 5 + f.x)) + ')'; ctx.fillRect(f.x * 16 - w / 2, f.y * 16 - h * 0.6, w, h); }
    ctx.globalAlpha = 1;
  }

  // 菌丝
  if (S.nodes.length) {
    const pulse = 0.18 + 0.08 * Math.sin(t * 2.2);
    const paths = { n: new Path2D(), c: new Path2D(), w: new Path2D() };
    for (const n of S.nodes) {
      if (!n.alive || n.parent < 0) continue;
      const p = S.nodes[n.parent];
      if (!vis(n.x, n.y)) continue;
      const path = n.wither > 0 ? paths.w : n.grade === 2 ? paths.c : paths.n;
      path.moveTo(p.x * 16, p.y * 16); path.lineTo(n.x * 16, n.y * 16);
    }
    for (const n of S.nodes) {
      if (!n.alive || !n.links.length || !vis(n.x, n.y)) continue;
      for (const k of n.links) if (k < n.i) { const o = S.nodes[k]; if (o.alive) { paths.n.moveTo(o.x * 16, o.y * 16); paths.n.lineTo(n.x * 16, n.y * 16); } }
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(94,234,212,' + pulse + ')'; ctx.lineWidth = 4.5; ctx.stroke(paths.n);
    ctx.strokeStyle = 'rgba(240,253,244,0.9)'; ctx.lineWidth = 1.2; ctx.stroke(paths.n);
    ctx.strokeStyle = 'rgba(255,220,150,' + (pulse + 0.05) + ')'; ctx.lineWidth = 6; ctx.stroke(paths.c);
    ctx.strokeStyle = '#ffe7b0'; ctx.lineWidth = 2.6; ctx.stroke(paths.c);
    ctx.strokeStyle = 'rgba(120,120,110,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(paths.w);
    ctx.fillStyle = '#ffffff';
    for (const b of S.branches) ctx.fillRect(b.x * 16 - 1.5, b.y * 16 - 1.5, 3, 3);

    // 分株小蘑菇
    for (const n of S.nodes) {
      if (!n.outpost || !live(n) || !vis(n.x, n.y)) continue;
      const im = IMG.mushroom_player, w = 13, h = w * im.height / im.width;
      shadow(n.x * 16, n.y * 16 + 1, 5);
      ctx.drawImage(im, n.x * 16 - w / 2, n.y * 16 - h + 3, w, h);
    }
    // 菌根：被连上的树发出淡淡的光
    if (P.myco && S.treeSet) {
      ctx.fillStyle = 'rgba(190,242,100,' + (0.12 + 0.06 * Math.sin(t * 2)) + ')';
      for (const k of S.treeSet) { const x = k % W, y = (k / W) | 0; if (vis(x, y)) { ctx.beginPath(); ctx.arc(x * 16 + 8, y * 16 + 8, 10, 0, Math.PI * 2); ctx.fill(); } }
    }

    // 本体
    const c = S.nodes[0];
    const glow = ctx.createRadialGradient(c.x * 16, c.y * 16, 2, c.x * 16, c.y * 16, 26);
    glow.addColorStop(0, 'rgba(190,140,255,' + (0.45 + 0.15 * Math.sin(t * 3)) + ')');
    glow.addColorStop(1, 'rgba(190,140,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(c.x * 16 - 26, c.y * 16 - 26, 52, 52);
    const sc = 1 + Math.min(P.level, 15) * 0.05;
    const A = ANIM.mushroom_anim;
    const fi = Math.floor(t * 6) % A.frames;
    const w = 24 * sc, h = w * A.h / A.w;
    shadow(c.x * 16, c.y * 16 + 2, w * 0.4);
    ctx.drawImage(A.img, fi * A.w, 0, A.w, A.h, c.x * 16 - w / 2, c.y * 16 - h + 5, w, h);
    if (G.hurtT > 0) { ctx.fillStyle = 'rgba(255,60,40,0.3)'; ctx.beginPath(); ctx.arc(c.x * 16, c.y * 16 - h / 2 + 5, w / 2, 0, Math.PI * 2); ctx.fill(); }
    if (P.invulT > 0) { ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x * 16, c.y * 16 - 6, 18, 0, Math.PI * 2); ctx.stroke(); }
    if (P.shield) {
      ctx.strokeStyle = 'rgba(140,220,255,' + (0.6 + 0.3 * Math.sin(t * 4)) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(c.x * 16, c.y * 16 - 6, 16, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // 怪物（只在亮处可见）
  for (const m of S.monsters) {
    if (!vis(m.x, m.y) || !S.lit[Math.floor(m.y) * W + Math.floor(m.x)]) continue;
    const mt = MT[m.type];
    const moving = m.stun <= 0 && !m.held && m.state !== 'alert';
    let img, sx = 0, sw, sh;
    if (mt.anim) { const A = ANIM[mt.anim]; img = A.img; sw = A.w; sh = A.h; sx = (moving ? Math.floor(m.anim * 10) % A.frames : 0) * A.w; }
    else { img = IMG[mt.img]; sw = img.width; sh = img.height; }
    const dw = mt.size, dh = dw * sh / sw;
    shadow(m.x * 16, m.y * 16 + 2, dw * 0.38);
    ctx.save();
    ctx.translate(m.x * 16, m.y * 16 + 3);
    if (m.face < 0) ctx.scale(-1, 1);
    if (m.held) ctx.translate(Math.sin(t * 40) * 0.6, 0);
    if (!mt.anim && moving) ctx.translate(0, -Math.abs(Math.sin(m.anim * 5)) * 2);
    ctx.drawImage(img, sx, 0, sw, sh, -dw / 2, -dh, dw, dh);
    ctx.restore();
    img = { width: dw, height: dh };
    if (m.bound) {
      ctx.strokeStyle = m.held ? '#c79bff' : 'rgba(199,155,255,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(m.x * 16, m.y * 16 + 1, img.width / 2 + 2, 3, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (m.hp < m.maxHp) {
      ctx.fillStyle = '#300'; ctx.fillRect(m.x * 16 - 6, m.y * 16 - img.height - 1, 12, 2);
      ctx.fillStyle = '#ff5a4a'; ctx.fillRect(m.x * 16 - 6, m.y * 16 - img.height - 1, 12 * Math.max(0, m.hp / m.maxHp), 2);
    }
  }

  // 粒子
  for (const p of S.parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.col;
    ctx.fillRect(p.x * 16 - p.size / 2, p.y * 16 - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // 迷雾
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fogCanvas, 0, 0, W * 16, H * 16);
  ctx.imageSmoothingEnabled = false;

  for (const mo of S.moles) {
    if (mo.done) continue;
    const k = 1 - mo.t / 2.5;
    ctx.strokeStyle = 'rgba(239,68,68,' + (0.5 + 0.5 * Math.sin(t * 12)) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mo.x * 16, mo.y * 16, 1.8 * 16, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(120,80,40,' + 0.35 * k + ')';
    ctx.beginPath(); ctx.arc(mo.x * 16, mo.y * 16, 1.8 * 16 * k, 0, Math.PI * 2); ctx.fill();
  }
  if (S.ping) {
    ctx.strokeStyle = 'rgba(251,191,36,' + (0.4 + 0.6 * Math.abs(Math.sin(t * 4))) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(S.ping.x * 16, S.ping.y * 16, 14 + 6 * Math.sin(t * 4), 0, Math.PI * 2); ctx.stroke();
  }

  // ---- 屏幕空间覆盖层 ----
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (S.drought > 0) { ctx.fillStyle = 'rgba(160,90,20,0.16)'; ctx.fillRect(0, 0, vw, vh); }
  if (S.ping) {
    const p = toScreen(S.ping.x, S.ping.y);
    if (p.x < 0 || p.x > vw || p.y < 0 || p.y > vh) {
      const cx = vw / 2, cy = vh / 2, dx = p.x - cx, dy = p.y - cy;
      const k = Math.min((vw / 2 - 26) / Math.max(1, Math.abs(dx)), (vh / 2 - 26) / Math.max(1, Math.abs(dy)));
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(cx + dx * k, cy + dy * k, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (S.rain > 0) {
    const a = Math.min(1, S.rain / 2, (22 - S.rain) / 2);
    ctx.fillStyle = 'rgba(20,40,70,' + 0.18 * a + ')';
    ctx.fillRect(0, 0, vw, vh);
    ctx.strokeStyle = 'rgba(170,200,240,' + 0.35 * a + ')';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = ((i * 97.3 + t * 60) % (vw + 40)) - 20, y = ((i * 53.7 + t * 520 * (0.8 + (i % 5) * 0.08)) % (vh + 40)) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 12);
    }
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (S.phase === 'site') {
    S.sites.forEach((st, i) => {
      const p = toScreen(st.x + 0.5, st.y + 0.5);
      const sel = S.sel === i;
      const r = Math.max(10, 1.2 * G.zoom * 16) + Math.sin(t * 3 + i) * 2;
      ctx.strokeStyle = sel ? '#fbbf24' : 'rgba(94,234,212,0.85)';
      ctx.lineWidth = sel ? 3 : 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = sel ? '#fbbf24' : '#ccfbf1';
      ctx.font = 'bold 15px Silkscreen, sans-serif';
      ctx.fillText(String(i + 1), p.x, p.y);
    });
  }

  for (const m of S.monsters) {
    if (!S.lit[Math.floor(m.y) * W + Math.floor(m.x)]) continue;
    const p = toScreen(m.x, m.y - 1.2);
    if (m.state === 'alert') { ctx.fillStyle = '#ffe14a'; ctx.font = 'bold 18px sans-serif'; ctx.fillText('?', p.x, p.y); }
    else if (m.state === 'chase' || m.state === 'chew' || m.state === 'bite' || m.state === 'hunt' || m.state === 'seek') { ctx.fillStyle = '#ff4a3a'; ctx.font = 'bold 18px sans-serif'; ctx.fillText('!', p.x, p.y); }
    if (m.stun > 0) { ctx.fillStyle = '#d0b0ff'; ctx.font = '12px sans-serif'; ctx.fillText('…', p.x, p.y - 12); }
  }

  // 噬菌虫方向箭头（看不见的那些）
  for (const m of S.monsters) {
    if (!MT[m.type].seeker && !m.march) continue;
    const p = toScreen(m.x, m.y);
    const inView = p.x > 0 && p.x < vw && p.y > 0 && p.y < vh;
    if (inView && S.lit[Math.floor(m.y) * W + Math.floor(m.x)]) continue;
    const cx = vw / 2, cy = vh / 2, dx = p.x - cx, dy = p.y - cy;
    const k = Math.min((vw / 2 - 26) / Math.max(1, Math.abs(dx)), (vh / 2 - 26) / Math.max(1, Math.abs(dy)), 1);
    const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(a);
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 6);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -8); ctx.lineTo(-3, 0); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  for (const f of S.floaters) {
    const p = toScreen(f.x, f.y);
    ctx.globalAlpha = Math.min(1, f.life * 2);
    ctx.fillStyle = f.col; ctx.font = 'bold 13px Silkscreen, sans-serif';
    ctx.fillText(f.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;

  // 拖动瞄准预览
  if (S.aim) {
    const from = S.aim.from;
    const plan = planBranches(from, S.aim.tx, S.aim.ty);
    const a = toScreen(from.x, from.y);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(a.x, a.y, 10, 0, Math.PI * 2); ctx.fill();
    if (plan) {
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      for (const r of plan.rays) {
        const b = toScreen(r.x, r.y);
        ctx.strokeStyle = plan.ok ? 'rgba(230,255,220,0.95)' : 'rgba(255,100,90,0.95)';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (r.hit) { ctx.fillStyle = '#ff8a6a'; ctx.fillRect(b.x - 3, b.y - 3, 6, 6); }
      }
      ctx.setLineDash([]);
      const e = toScreen(S.aim.tx, S.aim.ty);
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = plan.ok ? '#ffd0c8' : '#ff6a5a';
      ctx.fillText('-' + fmt(plan.cost) + ' 生命', e.x, e.y - 22);
    }
  }
}

// ---------- 输入：拖菌丝 / 拖地图 / 双指缩放 ----------
const pointers = new Map();
let mode = null, pinch = null, downAt = null;

function attachInput() {
  canvas.addEventListener('pointerdown', e => {
    if (!G) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      downAt = { x: e.clientX, y: e.clientY, moved: 0 };
      const S = G.S;
      mode = 'pan';
      if (S.phase === 'play' && !G.paused && !G.modal) {
        const w = toWorld(e.clientX, e.clientY);
        const n = G.sporeMode ? null : nearestNode(w.x, w.y, Math.max(0.9, 26 / (G.zoom * 16)));
        if (n) { mode = 'aim'; S.aim = { from: n, tx: w.x, ty: w.y }; }
      }
    } else if (pointers.size === 2) {
      mode = 'pinch';
      G.S.aim = null;
      const [p, q] = [...pointers.values()];
      pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), z: G.zoom };
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (!G || !pointers.has(e.pointerId)) return;
    const old = pointers.get(e.pointerId);
    const dx = e.clientX - old.x, dy = e.clientY - old.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (downAt) downAt.moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'pan') {
      G.cam.x -= dx / (G.zoom * 16); G.cam.y -= dy / (G.zoom * 16); clampCam();
    } else if (mode === 'aim' && G.S.aim) {
      const w = toWorld(e.clientX, e.clientY);
      G.S.aim.tx = w.x; G.S.aim.ty = w.y;
    } else if (mode === 'pinch' && pointers.size >= 2) {
      const [p, q] = [...pointers.values()];
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      zoomAt(pinch.z * d / pinch.d, mid.x, mid.y);
    }
  });
  const end = e => {
    if (!G || !pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    const S = G.S;
    if (G.sporeMode && mode === 'pan' && downAt && downAt.moved < 10 && S.phase === 'play' && e.type === 'pointerup') {
      const w = toWorld(e.clientX, e.clientY);
      shootSpore(w.x, w.y);
    } else if (mode === 'aim' && S.aim && e.type === 'pointerup') {
      startBranches(S.aim.from, S.aim.tx, S.aim.ty);
    } else if (mode === 'pan' && downAt && downAt.moved < 10 && S.phase === 'site' && e.type === 'pointerup') {
      const w = toWorld(e.clientX, e.clientY);
      let best = -1, bd = Math.max(2.5, 30 / (G.zoom * 16));
      S.sites.forEach((st, i) => { const d = Math.hypot(st.x + 0.5 - w.x, st.y + 0.5 - w.y); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) hooks.site(best);
    }
    if (S) S.aim = null;
    if (pointers.size === 0) { mode = null; downAt = null; }
    else if (mode === 'pinch') { mode = 'pan'; }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', e => {
    if (!G) return;
    e.preventDefault();
    zoomAt(G.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY);
  }, { passive: false });
}

function zoomAt(z, sx, sy) {
  const before = toWorld(sx, sy);
  G.zoom = Math.max(minZoom(), Math.min(4, z));
  const after = toWorld(sx, sy);
  G.cam.x += before.x - after.x; G.cam.y += before.y - after.y;
  clampCam();
}

export function focusCore() {
  if (!G || !G.S.nodes.length) return;
  G.cam = { x: G.S.nodes[0].x, y: G.S.nodes[0].y };
  G.zoom = Math.max(G.zoom, defaultZoom());
}

export function sporeCost() { return G.P.sporeCheap ? 6 : 12; }
export function sporeCd() { return (G.P.sporeCheap ? 20 : 40) * G.P.sporeCdMul; }
export function sporeRange() { return G.P.sporeRange; }
export function sporeLeft() { return G && G.S ? Math.max(0, G.S.sporeT) : 0; }

function shootSpore(x, y) {
  const S = G.S, P = G.P;
  G.sporeMode = false;
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!inMap(tx, ty) || !S.explored[ty * W + tx]) { hooks.toast('只能弹到探索过的地方'); return; }
  if (blocked(S.map[ty * W + tx])) { hooks.toast('那里长不了蘑菇'); return; }
  const n = nearestNode(x, y, sporeRange());
  if (!n) { hooks.toast('太远了，孢子弹不到（最远 ' + sporeRange() + ' 格）'); return; }
  if (P.hp <= sporeCost() + 1) { hooks.toast('生命不足'); return; }
  P.hp -= sporeCost();
  S.sporeT = sporeCd();
  for (let i = 0; i < 12; i++) S.parts.push({ x: n.x + (x - n.x) * i / 12, y: n.y + (y - n.y) * i / 12 - Math.sin(i / 12 * Math.PI) * 2, vx: 0, vy: 0, life: 0.6 + i * 0.03, max: 1, col: '#f0abfc', size: 2 });
  plantOutpost(x, y);
  hooks.toast('孢子落地，长出了一个分株小蘑菇');
  hooks.sfx('spore');
}

export function smokeLeft() { return G && G.S ? Math.max(0, G.S.smokeT) : 0; }
