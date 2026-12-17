// 核心玩法
// 菌丝在地下：怪物看不见也碰不到（11 关起的特殊敌人和地下怪除外）。
// 怪物只攻击露出地面的本体和地上菇。营养沿菌丝运回本体或地上菇才算经验。
import { W, H, T, STAGE_COUNT, stageConfig, blocked, inMap, generate, findPath, paintTerrain, rng } from './world.js';
import { IMG, ANIM, tintCap } from './sprites.js';
import { rank } from './meta.js';
import { SEASONS, LOOK, scaleCount, VARIANTS, rampPixel, EXTREME, seasonTip } from './seasons.js';

export const hooks = { toast() {}, levelUp() {}, evolve() {}, stageClear() {}, end() {}, site() {}, sfx() {}, buzz() {}, select() {} };
export const settings = { hiRes: true };
export let G = null;

let R = Math.random;
let canvas, ctx, dpr = 1, vw = 0, vh = 0;
let fogCanvas, fogCtx, fogImg, matCanvas, matCtx, matImg;

export const SOIL_EXP = 0.3, SOIL_HEAL = 0.18;
export function needExp(lv) { return Math.round(20 + 12 * Math.pow(lv, 1.55)); }

// ---------- 食物 ----------
const FOOD = {
  leaves: { name: '腐烂浆果', spr: 'berry', nut: 14, rate: 1, r: 0.45 },
  log: { name: '腐木', spr: 'rotting_plant', nut: 46, rate: 0.7, r: 0.65 },
  dbeetle: { name: '甲虫尸体', spr: 'beetle_dead', nut: 26, rate: 1, r: 0.5 },
  mouse: { name: '兽骨残骸', spr: 'animal_carcass', nut: 50, rate: 1, r: 0.6 },
  bird: { name: '魔力矿石', spr: 'mana_ore', nut: 40, rate: 0.8, r: 0.5 },
  crystal: { name: '晶石碎片', spr: 'crystal_shard', nut: 30, rate: 0.8, r: 0.45 },
  dew: { name: '遗落药剂', spr: 'potion', nut: 10, rate: 1.5, r: 0.4 },
  scroll: { name: '古旧卷轴', spr: 'scroll', nut: 16, rate: 1, r: 0.45 },
};
const FW = { berry: 13, rotting_plant: 22, beetle_dead: 16, animal_carcass: 22, mana_ore: 15, crystal_shard: 13, potion: 10, scroll: 13,
  ant_dead: 12, slug_dead: 17, boar_dead: 30, fbeetle_dead: 14, fslug_dead: 17, fbig_dead: 24, beetleKing_dead: 24, slugKing_dead: 28, burner_dead: 16, thunder_dead: 16, acid_dead: 18, slasher_dead: 13, queen_dead: 30, swamp_dead: 34, bigLog: 34 };

// ---------- 怪物 ----------
// seeker：主动搜寻地上的蘑菇；burn：走过的地方会烧断菌丝（11 关起）
const MT = {
  ant: { name: '林间小鬼', anim: 'imp_anim', size: 14, hp: 10, speed: 1.6, tier: 1, sense: 3, notice: 0.35, bite: 3, biteCd: 1, nut: 18 },
  beetle: { name: '甲虫', anim: 'beetle_anim', size: 18, hp: 28, speed: 1.1, tier: 2, sense: 3.5, notice: 0.35, bite: 6, biteCd: 1.1, nut: 40, roam: true },
  slug: { name: '苔藓史莱姆', anim: 'slime_anim', size: 18, hp: 50, speed: 0.6, tier: 3, sense: 4, notice: 0.5, bite: 9, biteCd: 1.3, nut: 70, roam: true },
  fbeetle: { name: '蕈甲', anim: 'fbeetle_anim', size: 14, hp: 12, speed: 1.7, tier: 1, sense: 99, notice: 1, bite: 3, biteCd: 1, nut: 20, seeker: true },
  fslug: { name: '噬菌蛞蝓', anim: 'fslug_anim', size: 17, hp: 35, speed: 0.9, tier: 2, sense: 99, notice: 1, bite: 7, biteCd: 1.1, nut: 45, seeker: true },
  fbig: { name: '巨型噬菌蛞蝓', anim: 'fslug_anim', size: 25, hp: 90, speed: 0.75, tier: 3, sense: 99, notice: 1, bite: 12, biteCd: 1.2, nut: 110, seeker: true },
  thunder: { name: '雷角甲', anim: 'thunder_anim', size: 16, hp: 34, speed: 1.1, tier: 2, sense: 99, notice: 1, bite: 5, biteCd: 1, nut: 45, seeker: true, special: 'thunder' },
  acid: { name: '腐蚀史莱姆', anim: 'acid_anim', size: 19, hp: 60, speed: 0.65, tier: 3, sense: 99, notice: 1, bite: 8, biteCd: 1.2, nut: 70, seeker: true, special: 'acid' },
  slasher: { name: '刃螳螂', anim: 'slash_anim', size: 15, hp: 26, speed: 1.4, tier: 2, sense: 99, notice: 1, bite: 6, biteCd: 0.9, nut: 40, seeker: true, special: 'slash' },
  burner: { name: '火甲虫', anim: 'burner_anim', size: 16, hp: 30, speed: 1.3, tier: 2, sense: 99, notice: 1, bite: 5, biteCd: 1, nut: 40, seeker: true, burn: true },
  beetleKing: { name: '甲虫王', anim: 'beetle_anim', size: 27, hp: 160, speed: 1.05, tier: 3, sense: 99, notice: 1, bite: 10, biteCd: 1.1, nut: 160, seeker: true, elite: true },
  slugKing: { name: '史莱姆王', anim: 'slime_anim', size: 31, hp: 240, speed: 0.7, tier: 4, sense: 99, notice: 1, bite: 14, biteCd: 1.3, nut: 220, seeker: true, elite: true },
  // Boss：第 5 关蕈甲女王（召唤虫群）、第 10 关腐沼之王（酸液 + 分裂）、第 15 关森林守卫（震地麻痹地上菇）
  queen: { name: '蕈甲女王', anim: 'queen_anim', size: 34, hp: 300, speed: 1.0, tier: 5, sense: 99, notice: 1, bite: 12, biteCd: 1.1, nut: 260, boss: true, crown: 'crown', skill: 'summon' },
  swamp: { name: '腐沼之王', anim: 'swamp_anim', size: 40, hp: 420, speed: 0.6, tier: 5, sense: 99, notice: 1, bite: 16, biteCd: 1.3, nut: 320, boss: true, crown: 'crown_slime', skill: 'swamp' },
  boar: { name: '森林守卫', img: 'forest_guardian', size: 40, hp: 520, speed: 1.0, tier: 5, sense: 99, notice: 1, bite: 18, biteCd: 1.2, nut: 400, boss: true, crown: 'crown', skill: 'quake' },
};

// ---------- 地上菇 ----------
export const TT = {
  receiver: { name: '小蘑菇', cost: 12, hp: 25, size: 16, desc: '收食物的小站：菌丝吃到的东西送到最近的蘑菇就算数，离本体远时种一个' },
  shooter: { name: '孢子射手', cost: 35, hp: 30, size: 20, range: 4, dmg: 5, cd: 0.9, desc: '每 0.9 秒向 4 格内最近的敌人喷一发孢子，伤害 5' },
  fog: { name: '毒雾菇', cost: 45, hp: 35, size: 20, range: 2.5, dps: 4, cd: 2, desc: '每 2 秒放一次毒雾：2.5 格内的敌人中毒，每秒掉 4 血' },
  halluc: { name: '致幻菇', cost: 45, hp: 30, size: 21, range: 3, cd: 7, desc: '让 3 格内最近的 1 个敌人迷失方向乱走 3 秒，冷却 7 秒（对 Boss 无效）' },
  bind: { name: '缠绕菇', cost: 45, hp: 40, size: 21, range: 2.2, dps: 3, desc: '缠住 2.2 格内 1 个敌人（Boss 除外），每秒掉 3 血；最小的怪（林间小鬼、蕈甲）会被定住，其余只减速' },
  glow: { name: '光菇', cost: 60, hp: 140, size: 25, armor: 0.3, taunt: 5, desc: '生命 140、受到的伤害 -30%，把 5 格内的敌人吸引过来打它' },
  trap: { name: '陷阱菇', cost: 40, hp: 20, size: 18, trigger: 1.1, dmg: 30, aoe: 1.6, rearm: 12, desc: '埋着不会被攻击；敌人走到 1.1 格内就爆炸，只炸这 1 个，伤害 30，12 秒后重新埋伏' },
  decoy: { name: '替身菇', cost: 0, hp: 60, size: 21, taunt: 7, desc: '' },
};
export const ATTACK_T = ['shooter', 'fog', 'halluc', 'bind'];

// ---------- 升级 ----------
const hasTower = P => Object.keys(P.towers).some(k => k !== 'receiver');
export const hasAttack = P => ATTACK_T.some(k => P.towers[k]);
// 各类加成真正作用到的来源（学习条件按这个判断，说明文字也按这个写；与 TapTap 版 Data.lua 一致）
// 命中类（走 hitMonster，吃元素、暗蚀、吸血）：孢子射手、陷阱菇、本体孢弹、孢子风暴
export const hasHitter = P => !!(P.towers.shooter || P.towers.trap || P.coreGun > 0 || P.coreStorm > 0);
// 吃伤害加成：命中类 + 毒雾菇、缠绕菇（致幻菇不造成伤害）
export const hasDamager = P => hasHitter(P) || !!(P.towers.fog || P.towers.bind);
// 吃攻速：孢子射手、致幻菇、本体孢弹（毒雾菇的毒是持续的，缠绕菇没有冷却，陷阱按固定时间重埋）
// 0.16.0 起毒雾菇、缠绕菇按攻速提高每秒伤害；陷阱按固定时间重埋，不吃
export const hasFast = P => !!(P.towers.shooter || P.towers.halluc || P.towers.fog || P.towers.bind || P.coreGun > 0);
// 吃射程：孢子射手（全额）、毒雾菇和致幻菇（一半）；缠绕菇不吃
export const hasRanged = P => !!(P.towers.shooter || P.towers.fog || P.towers.halluc);
// 会弹射的：孢子射手和本体孢弹的孢子弹
export const hasShots = P => !!(P.towers.shooter || P.coreGun > 0);
// 地上菇的实际作用范围（范围圈也用它画）：射程加成射手全吃、毒雾和致幻吃一半、缠绕不吃；每升 1 级 +0.5（缠绕除外）
export const RANGE_K = { shooter: 1, fog: 0.5, halluc: 0.5, bind: 0 };
export function rangeOf(type, P, lv = 1) {
  const tt = TT[type];
  if (!tt || !tt.range) return null;
  const k = RANGE_K[type] || 0;
  return tt.range + P.rangeAdd * k + (k > 0 ? 0.5 * ((lv || 1) - 1) : 0) + (MIRE[type] ? (P.mireRange || 0) : 0);
}
// “弥散”天赋给毒雾、缠绕、致幻加范围
export const MIRE = { fog: true, halluc: true, bind: true };
// 地上菇生命上限（种下、进化、坚韧菌盖/菌王同步都用它）；“长明”天赋加光菇
export function towerHp(type, P, lv = 1) {
  return TT[type].hp * P.towerHpMul * (1 + 0.5 * ((lv || 1) - 1)) * (type === 'glow' ? (P.glowHp || 1) : 1);
}
// 嘲讽范围：光菇每升 1 级 +1，“长明”天赋再加；替身固定
export function tauntOf(type, P, lv = 1) {
  const tt = TT[type];
  if (!tt || !tt.taunt) return 0;
  return tt.taunt + ((lv || 1) - 1) + (type === 'glow' ? (P.glowTaunt || 0) : 0);
}
// 天赋“直觉”按流派加权：孢射直觉、菌雾直觉各管一张清单；生态、坚守直觉按局内的生态、防御标签
export const LUCK_LIST = {
  hunt: new Set(['t_shooter', 't_trap', 'tw_dmg', 'tw_speed', 'tw_range', 'e_ice', 'e_fire', 'e_thunder', 'e_light', 'e_dark']),
  mire: new Set(['t_fog', 't_bind', 't_halluc', 'e_poison', 'tw_dmg', 'tw_speed', 'tw_range']),
};
export function luckOf(P, id) {
  const L = P.luck || {};
  let n = 0;
  if (LUCK_LIST.hunt.has(id)) n += L.hunt || 0;
  if (LUCK_LIST.mire.has(id)) n += L.mire || 0;
  const tg = TAG_OF[id];
  if (tg === 'eco') n += L.eco || 0;
  if (tg === 'defense') n += L.guard || 0;
  return n;
}
// 天生菌术：毒雾、缠绕、致幻不受等级门槛限制
export const MIRE_UNLOCK = new Set(['t_fog', 't_bind', 't_halluc']);
export const UPGRADES = [
  // 通用（不占特性槽）
  { id: 'hp', name: '厚实菌盖', desc: '生命上限 +12，并立刻回复 12', max: 6, apply: P => { P.maxHp += 12; P.hp += 12; } },
  { id: 'grow', name: '疾速生长', desc: '菌丝生长速度 +20%', max: 4, apply: P => { P.grow *= 1.2; } },
  { id: 'reach', name: '长程菌丝', desc: '菌丝长度 +1 格', max: 4, apply: P => { P.reach += 1; } },
  { id: 'cost', name: '节约分裂', desc: '每放一根菌丝少花 1 点生命（最低 2.5）', max: 3, req: P => P.cost > 2.5, apply: P => { P.cost = Math.max(2.5, P.cost - 1); } },
  { id: 'absorb', name: '高效分解', desc: '菌丝吃食物更快 +20%', max: 4, apply: P => { P.absorb *= 1.2; } },
  { id: 'regen', name: '自愈', desc: '蘑菇本体每秒自动回 0.2 点生命', max: 3, apply: P => { P.regen += 0.2; } },
  { id: 'sight', name: '菌丝感知', desc: '能看到更远（视野 +1 格）', max: 2, apply: P => { P.sight += 1; } },
  { id: 'stealth', name: '潜伏', desc: '地上的蘑菇更难被发现：隐蔽 +8%（最高 60%）', max: 4, apply: P => { P.stealth = Math.min(0.6, P.stealth + 0.08); } },
  { id: 'grab', name: '须状菌丝', desc: '细须能够到更远的食物和战利品，范围 +1 格。细须吃东西的速度是菌丝直接碰到的 50%，每远 1 格再 -10%，最低 25%', max: 3, apply: P => { P.grab += 1; },
    bio: '菌丝尖端会朝着养分的方向弯曲生长，主动去“够”食物' },
  { id: 'transport', name: '养分快运', desc: '吃到的东西沿菌丝运回蘑菇更快 +30%', max: 3, apply: P => { P.transport *= 1.3; } },
  { id: 'nutri', name: '丰收', desc: '同样的食物换到更多养分 +15%（养分用来种地上菇）', max: 4, apply: P => { P.nutriMul += 0.15; } },
  { id: 'precise', name: '精准生长', desc: '菌丝停在你松手的位置，不再一路长到底；长得短花得少（最少 4 成）', max: 1, minLv: 3, apply: P => { P.precise = true; } },
  { id: 'split', name: '多重分裂', desc: '一次能放出的菌丝 +1 根（放之前可选根数，每根都扣生命）', max: 2, minLv: 5, req: P => P.precise, apply: P => { P.maxSplit += 1; } },
  // 进攻菇
  { id: 't_shooter', name: '孢子射手', desc: '解锁地上菇：孢子射手，每 0.9 秒向 4 格内最近的敌人喷一发孢子，伤害 5', max: 1, req: P => !P.towers.shooter, apply: P => { P.towers.shooter = true; },
    bio: '水玉霉能把孢子囊像炮弹一样射出两米多远' },
  { id: 't_fog', name: '毒雾菇', desc: '解锁地上菇：毒雾菇，每 2 秒放毒雾，2.5 格内敌人每秒掉 4 血', max: 1, minLv: 3, apply: P => { P.towers.fog = true; },
    bio: '很多真菌会分泌毒素，抑制周围的生物' },
  { id: 't_halluc', name: '致幻菇', desc: '解锁地上菇：致幻菇，让 3 格内最近的 1 个敌人迷失方向 3 秒，冷却 7 秒', max: 1, minLv: 4, apply: P => { P.towers.halluc = true; },
    bio: '裸盖菇等真菌含有致幻成分，动物吃了会神志不清' },
  { id: 't_bind', name: '缠绕菇', desc: '解锁地上菇：缠绕菇，缠住 2.2 格内 1 个敌人，每秒吸 3 血。再学一级：每株多缠 1 个，能定住更大的怪', max: 3, minLv: 3, apply: P => { P.towers.bind = true; P.bindLv = (P.bindLv || 0) + 1; },
    bio: '节丛孢菌会用菌丝圈套住路过的线虫，再把它消化掉' },
  { id: 'tw_dmg', name: '孢子强化', desc: '孢子射手、毒雾菇、缠绕菇、陷阱菇和本体攻击的伤害 +15%', max: 5, req: hasDamager, apply: P => { P.dmgMul += 0.15; } },
  { id: 'tw_speed', name: '快速成熟', desc: '孢子射手、致幻菇、本体孢弹的攻击速度 +10%；毒雾菇、缠绕菇的每秒伤害 +5%', max: 4, req: hasFast, apply: P => { P.spdMul *= 1.1; P.dotSpd = (P.dotSpd || 1) * 1.05; } },
  { id: 'tw_range', name: '高菌柄', desc: '孢子射手射程 +0.6 格，毒雾菇、致幻菇范围 +0.3 格', max: 3, req: hasRanged, apply: P => { P.rangeAdd += 0.6; } },
  // 防御
  { id: 't_glow', name: '光菇', desc: '解锁地上菇：光菇，生命 140、减伤 30%，吸引 5 格内的敌人来打它', max: 1, minLv: 3, apply: P => { P.towers.glow = true; },
    bio: '蜜环菌、小菇等发光真菌会在夜里发出绿光' },
  { id: 't_trap', name: '陷阱菇', desc: '解锁地上菇：陷阱菇，埋着不被攻击，敌人走到 1.1 格内就炸，只伤这 1 个，伤害 30', max: 1, minLv: 3, apply: P => { P.towers.trap = true; },
    bio: '马勃成熟后一碰就炸开，喷出一大团孢子' },
  { id: 'tw_hp', name: '坚韧菌盖', desc: '所有地上菇生命 +20%（已种下的也按比例加）', max: 5, req: hasTower, apply: P => { P.towerHpMul += 0.2; } },
  { id: 'tw_cost', name: '节俭出菇', desc: '种菇消耗的养分 -10%', max: 2, req: hasTower, apply: P => { P.costMul *= 0.9; } },
  { id: 'k_decoy', name: '替身', desc: '本体技能（冷却 50 秒）：在离本体 3~7 格的菌丝上长出替身菇，吸引 7 格内的敌人，持续 15 秒。2 级：替身生命 60 → 120', max: 2, minLv: 3, apply: P => { P.act.decoy = (P.act.decoy || 0) + 1; } },
  { id: 'k_fake', name: '假死', desc: '本体技能（冷却 45 秒）：缩回地下 4 秒（2 级 6 秒），期间本体无敌，敌人也不会盯上它', max: 2, minLv: 3, apply: P => { P.act.fake = (P.act.fake || 0) + 1; } },
  { id: 'sclerotium', name: '菌核', desc: '每关一次：本体受到致命伤害时缩成菌核，恢复到 40% 生命，3 秒无敌，正在攻击本体的敌人晕 3 秒', max: 1, minLv: 4, apply: P => { P.sclerotium = true; },
    bio: '环境恶劣时，菌丝会缩成坚硬的菌核休眠，熬过冬天再长出来' },
  // 元素（作用于进攻菇）
  { id: 'e_ice', name: '冰霜孢子', desc: '孢子射手、陷阱菇、本体孢弹和孢子风暴命中时让敌人减速 55%，持续 2 秒（2 级：减速 65%，2.5 秒）', max: 2, req: hasHitter, apply: P => { P.el.ice++; } },
  { id: 'e_fire', name: '灼烧孢子', desc: '孢子射手、陷阱菇、本体孢弹和孢子风暴命中时点燃敌人：3 秒内每秒掉 2 血（2 级每秒 4 血）', max: 2, req: hasHitter, apply: P => { P.el.fire++; } },
  { id: 'e_poison', name: '剧毒孢子', desc: '孢子射手、陷阱菇、本体孢弹和孢子风暴命中时让敌人中毒：3 秒内每秒掉 1.5 血（2 级 3 血）；毒雾菇伤害每级 +50%', max: 2, req: P => hasHitter(P) || !!P.towers.fog, apply: P => { P.el.poison++; },
    bio: '毒鹅膏的毒素几克就能致命' },
  { id: 'e_thunder', name: '雷鸣孢子', desc: '孢子射手和本体孢弹命中后弹到 2.5 格内另 1 个敌人（2 级 2 个），造成 60% 伤害', max: 2, req: hasShots, apply: P => { P.el.thunder++; },
    bio: '有研究发现，打雷之后香菇等蘑菇的产量会明显增加' },
  { id: 'e_light', name: '圣光孢子', desc: '孢子射手、陷阱菇、本体孢弹和孢子风暴对精英和 Boss 伤害 +40%，地上菇照亮范围 +1 格（每级）', max: 2, req: hasHitter, apply: P => { P.el.light++; } },
  { id: 'e_dark', name: '暗蚀孢子', desc: '孢子射手、陷阱菇、本体孢弹和孢子风暴命中造成伤害的 10% 转为本体生命（2 级 20%）', max: 2, req: hasHitter, apply: P => { P.el.dark++; } },
  // 生态
  { id: 'k_hide', name: '隐匿', desc: '本体技能（冷却 60 秒）：所有地上的蘑菇隐身 10 秒（2 级 14 秒），敌人跟丢目标（Boss 不受影响）', max: 2, minLv: 2, apply: P => { P.act.hide = (P.act.hide || 0) + 1; },
    bio: '松露一辈子长在地下，只有成熟时的气味才会引来动物' },
  { id: 'k_heal', name: '快速回血', desc: '本体技能（冷却 40 秒）：5 秒内回复 40% 生命上限（2 级 55%）', max: 2, minLv: 2, apply: P => { P.act.heal = (P.act.heal || 0) + 1; } },
  { id: 'myco', name: '菌根共生', desc: '菌丝碰到树木就能和它共生：每连上一棵树（最多算 12 棵），每秒 +0.1 经验、+0.08 生命（2 级翻倍）', max: 2, minLv: 3, apply: P => { P.myco += 1; },
    bio: '九成以上的植物都和真菌共生：真菌给树送水和矿物质，树回馈糖分' },
  { id: 'whiteRot', name: '白腐分解', desc: '腐木、残骸、尸体的吸收速度翻倍', max: 1, minLv: 2, apply: P => { P.whiteRot = true; },
    bio: '白腐菌是极少数能分解木质素的生物，倒木是它的大餐' },
  { id: 'fusion', name: '通透隔膜', desc: '吃到的东西运回更快 +50%', max: 1, minLv: 3, apply: P => { P.transport *= 1.5; },
    bio: '菌丝细胞之间的隔膜上有小孔，养分可以快速流过' },
  { id: 'cord', name: '菌索', desc: '菌丝长度 +2 格，运回速度 +40%', max: 1, minLv: 5, apply: P => { P.reach += 2; P.transport *= 1.4; },
    bio: '蜜环菌会把菌丝拧成鞋带一样的菌索，能延伸好几米去找木头' },
  { id: 'fruit', name: '出菇', desc: '菌丝网上每 30 秒免费冒出一个小蘑菇（2 级每 15 秒），能像本体一样收食物，下雨时快 2.5 倍', max: 2, minLv: 3, apply: P => { P.fruit += 1; },
    bio: '下过雨、养分足时，地下的菌丝会冒出蘑菇。蘑菇其实是真菌的“花”' },
  { id: 'ring', name: '仙女环', desc: '每 30 秒，本体自动向四周免费长出一圈 6 根菌丝（2 级 7 根），长度是菌丝长度的 70%', max: 2, minLv: 4, apply: P => { P.ring += 1; },
    bio: '草地上一圈圈的“蘑菇圈”，是地下菌丝从中心均匀扩张留下的痕迹' },
  { id: 'dikaryon', name: '双核菌丝', desc: '每有一个地上菇，经验获取 +3%（最多 +30%）', max: 1, minLv: 5, apply: P => { P.dikaryon = true; },
    bio: '两株相容的菌丝融合后成为双核菌丝，才能长出蘑菇、完成有性繁殖' },
  { id: 'foxfire', name: '狐火', desc: '菌丝发出幽光：视野 +1 格；每 8 秒把 12 格内一只巡逻的小怪引到最近的进攻菇面前', max: 1, minLv: 4, req: hasAttack, apply: P => { P.foxfire = true; P.sight += 1; },
    bio: '发光真菌会吸引昆虫来帮它传播孢子' },
  { id: 'cordyceps', name: '虫草寄生', desc: '被你杀死的敌人（Boss 除外）尸体上长出小蘑菇，并震晕 3 格内的敌人 2 秒；3 格内有菌丝会自动接上', max: 1, minLv: 6, req: hasAttack, apply: P => { P.cordyceps = true; },
    bio: '虫草真菌会侵入昆虫体内，最后从它的尸体上长出子实体' },
  { id: 'mat', name: '菌毯', desc: '菌丝覆盖的地面慢慢织成菌毯：敌人在上面减速 25%；菌毯越多，扎根处回血和经验越多（每格约 +2%~3%）', max: 1, minLv: 5, apply: P => { P.mat = true; },
    bio: '落叶层下的菌丝会织成一层白色菌膜，铺满整片地面' },
  { id: 'matSpread', name: '菌毯蔓延', desc: '菌毯铺开速度 +50%', max: 2, minLv: 5, req: P => P.mat, apply: P => { P.matRate *= 1.5; } },
  { id: 'matRot', name: '腐蚀菌毯', desc: '站在菌毯上的敌人每秒掉 3 点血（每级 +3）', max: 3, minLv: 6, req: P => P.mat, apply: P => { P.matDot += 3; } },
];

// 构筑：通用强化不占特性槽，其余一局最多 SLOT_MAX 种
const COMMON = new Set(['hp', 'grow', 'reach', 'cost', 'absorb', 'regen', 'sight', 'stealth', 'grab', 'transport', 'nutri', 'precise', 'split']);
export const SLOT_MAX = 8;
export const TAGS = { attack: '进攻', defense: '防御', element: '元素', eco: '生态' };
const TAG_OF = {
  t_shooter: 'attack', t_fog: 'attack', t_halluc: 'attack', t_bind: 'attack', tw_dmg: 'attack', tw_speed: 'attack', tw_range: 'attack',
  t_glow: 'defense', t_trap: 'defense', tw_hp: 'defense', tw_cost: 'defense', k_decoy: 'defense', k_fake: 'defense', sclerotium: 'defense',
  e_ice: 'element', e_fire: 'element', e_poison: 'element', e_thunder: 'element', e_light: 'element', e_dark: 'element',
  k_hide: 'eco', k_heal: 'eco', myco: 'eco', whiteRot: 'eco', fusion: 'eco', cord: 'eco', fruit: 'eco', ring: 'eco', dikaryon: 'eco',
  foxfire: 'eco', cordyceps: 'eco', mat: 'eco', matSpread: 'eco', matRot: 'eco',
};
export function tagOf(id) { return TAG_OF[id]; }
export function isSpecial(id) { return !COMMON.has(id); }
export function slotsUsed(P) { return Object.keys(P.taken).filter(id => isSpecial(id) && !(P.freeSlots && P.freeSlots[id])).length; }
export function slotMax(P) { return SLOT_MAX + (P.slotBonus || 0); }

// 起手流派：只决定起点，之后什么都能学
export const STRAINS = [
  { id: 'hide', name: '苟着', fungus: '松露', tag: 'eco', icon: 'mushroom_player',
    desc: '潜伏期更长，地上的蘑菇更难被发现。前期专心发展，适合新手。',
    trait: '天生：潜伏期第 1 关 4 分钟（其余关多 45 秒），隐蔽 +20%，自带“隐匿”技能',
    bio: '松露一辈子长在地下，只有成熟时的气味才会引来动物。',
    apply: P => { P.stealth += 0.2; P.graceBonus = 90; P.act.hide = 1; P.taken.k_hide = 1; } },
  { id: 'brute', name: '莽夫', fungus: '水玉霉', tag: 'attack', icon: 'sh_shooter',
    desc: '开局就能种孢子射手，正面硬刚。',
    trait: '天生：解锁孢子射手，开局多 40 养分，生命上限 +15',
    bio: '水玉霉能把孢子囊像炮弹一样射出两米多远。',
    apply: P => { P.towers.shooter = true; P.taken.t_shooter = 1; P.nutri += 40; P.maxHp += 15; } },
  { id: 'healer', name: '奶妈', fungus: '蜜环菌', tag: 'eco', icon: 'sh_glow',
    desc: '和树木共生、扎根回血，越拖越稳。',
    trait: '天生：菌根共生 1 级，土壤回血翻倍，自带“快速回血”技能（两项天生能力只占 1 个特性槽）',
    bio: '蜜环菌是地球上最大的生物之一，一株能在地下蔓延近 10 平方公里。',
    // 天生两项，快速回血不占特性槽，和其他起手一样只占 1 个
    apply: P => { P.myco = 1; P.taken.myco = 1; P.soilHeal = 2; P.act.heal = 1; P.taken.k_heal = 1; P.freeSlots = { k_heal: true }; } },
  { id: 'mire', name: '搅局', fungus: '毒蝇伞', tag: 'attack', icon: 'sh_fog',
    desc: '开局就能种毒雾菇，用毒雾把一群敌人慢慢磨死；之后多拿缠绕菇、致幻菇，让敌人被缠住、迷了路，正好泡在毒里。',
    trait: '天生：解锁毒雾菇，开局多 35 养分，潜伏期第 1 关多 30 秒（其余关多 15 秒）',
    bio: '毒蝇伞红盖白点，含有让动物神志不清的毒素；过去人们把它泡在牛奶里毒苍蝇，所以叫“毒蝇伞”。',
    apply: P => { P.towers.fog = true; P.taken.t_fog = 1; P.nutri += 35; P.graceBonus = 30; } },
];

// 吃特定食物有概率得到的特殊能力
// 特殊能力：只有打倒精英和 Boss 才能获得，每次给一个还没有的
const SKILLS = {
  shell: { name: '甲壳', desc: '本体受到的伤害 -25%（减伤最高 60%）', apply: P => { P.armor = Math.min(0.6, P.armor + 0.25); } },
  dew: { name: '露珠护盾', desc: '本体抵挡一次攻击，30 秒后恢复', apply: P => { P.dew = true; P.shield = true; } },
  glow: { name: '荧光菌丝', desc: '视野 +1，吸收 +15%', apply: P => { P.sight += 1; P.absorb *= 1.15; } },
  venom: { name: '剧毒结晶', desc: '剧毒孢子 +1 级：命中中毒每秒多掉 1.5 血，毒雾菇伤害 +50%', apply: P => { P.el.poison++; } },
  bark: { name: '树皮菌盖', desc: '所有地上菇受到的伤害 -25%', apply: P => { P.towerArmor = 0.25; } },
  eye: { name: '复眼', desc: '孢子射手射程 +1 格，毒雾菇、致幻菇 +0.5 格', apply: P => { P.rangeAdd += 1; } },
  vamp: { name: '吸血孢子', desc: '孢子射手、陷阱菇、本体孢弹和孢子风暴命中造成伤害的 8% 回复本体', apply: P => { P.lifesteal = 0.08; } },
  swift: { name: '急速菌丝', desc: '菌丝生长和运回速度 +50%', apply: P => { P.grow *= 1.5; P.transport *= 1.5; } },
};

// ---------- 本体进化：6 / 12 / 18 级各三选一 ----------
export const EVO_LV = [6, 12, 18];
export const EVOS = [
  [
    { id: 'iron', name: '铁盔菌', desc: '本体生命上限 +60%，受到的伤害 -20%', tint: [150, 175, 210], apply: P => { P.maxHp = Math.round(P.maxHp * 1.6); P.hp = P.maxHp; P.armor = Math.min(0.7, P.armor + 0.2); } },
    { id: 'gun', name: '孢弹菌', desc: '本体每秒向 4 格内最近的敌人喷一发孢子，伤害 8（享受元素和伤害加成）', tint: [255, 140, 40], apply: P => { P.coreGun = (P.coreGun || 0) + 1; } },
    { id: 'root', name: '深根菌', desc: '扎根处土壤的回血和经验翻倍，本体每秒回复 1% 生命上限', tint: [110, 200, 80], apply: P => { P.soilMul *= 2; P.coreRegen = 0.01; } },
  ],
  [
    { id: 'king', name: '菌王', desc: '所有地上菇生命 +30%（已种下的也算）、攻击伤害 +20%，本体戴上王冠', apply: P => { P.towerHpMul += 0.3; P.dmgMul += 0.2; } },
    { id: 'giant', name: '巨型子实体', desc: '本体变大，视野 +3，周围 3 格内的敌人减速 40%', apply: P => { P.sight += 3; P.coreSlow = true; } },
    { id: 'storm', name: '孢子风暴', desc: '本体每 12 秒爆发一次，5 格内敌人受 40 点伤害并迷失 2 秒', apply: P => { P.coreStorm = 1; } },
  ],
  [
    { id: 'undying', name: '不朽菌核', desc: '菌核每关可以触发 2 次：受到致命伤害时恢复到 40% 生命', apply: P => { P.sclerotium = true; P.scleroMax = 2; } },
    { id: 'heart', name: '森林之心', desc: '食物换养分 +50%，种菇和进化的消耗 -30%', apply: P => { P.nutriMul += 0.5; P.costMul *= 0.7; } },
    { id: 'overlord', name: '真菌霸主', desc: '进攻菇和本体孢弹攻速 +30%（毒雾菇、缠绕菇是每秒伤害 +15%），本体获得孢弹（已有则伤害 8 → 16）', apply: P => { P.spdMul *= 1.3; P.dotSpd = (P.dotSpd || 1) * 1.15; P.coreGun = (P.coreGun || 0) + 1; } },
  ],
];
export function evoOptions() { return EVOS[G.P.evo.length] || []; }
export function chooseEvo(e) {
  const P = G.P;
  e.apply(P);
  syncTowerHp();
  P.evo.push(e.id);
  G.pendingEvo = Math.max(0, (G.pendingEvo || 0) - 1);
  hooks.toast('本体进化：' + e.name, 3);
  G.S.lightDirty = true;
}

// ---------- 地上菇进化：每个 2 级、3 级 ----------
// 选中地上菇时面板里的说明：按这株菇的等级和你现在的加成算出实际数值（原来 2、3 级仍显示 1 级的文字）
const n1s = v => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const ROOT_TEXT = ['', '最小的怪（林间小鬼、蕈甲）会被定住，其余只减速', '甲虫、刃螳螂这样的中型怪及更小的会被定住，其余只减速', '史莱姆、甲虫王这样的大怪及更小的都会被定住', '除 Boss 以外的怪都会被定住'];
export function shroomDesc(s, P) {
  const tt = TT[s.type], lv = s.lv || 1, lvMul = 1 + 0.4 * (lv - 1), dm = P.dmgMul || 1, sp = P.spdMul || 1, ds = P.dotSpd || 1; // ds：毒雾、缠绕吃攻速的部分（系数减半）
  switch (s.type) {
    case 'receiver': return '收食物的小站：菌丝吃到的东西送到最近的蘑菇就算数' + (lv >= 2 ? `；照亮范围 +${n1s(1.5 * (lv - 1))} 格` : '') + (lv >= 3 ? '，每秒自己产生 0.4 养分' : '');
    case 'shooter': return `每 ${n1s(tt.cd / sp)} 秒向 ${n1s(rangeOf('shooter', P, lv))} 格内最近的${lv >= 3 ? ' 2 个' : ''}敌人喷孢子，伤害 ${n1s(tt.dmg * lvMul * (P.shotMul || 1) * dm)}`;
    case 'fog': return `每 2 秒放一次毒雾：${n1s(rangeOf('fog', P, lv))} 格内的敌人中毒，每秒掉 ${n1s(tt.dps * lvMul * dm * (P.poisonMul || 1) * (1 + 0.5 * P.el.poison) * ds)} 血` + (lv >= 3 ? '，还减速 2 秒' : '');
    case 'halluc': return `让 ${n1s(rangeOf('halluc', P, lv))} 格内${lv >= 3 ? '所有' : lv === 2 ? '最近的 2 个' : '最近的 1 个'}敌人迷失方向乱走 ${lv >= 3 ? 6 : 3} 秒，冷却 ${n1s(tt.cd * (P.hazeCd || 1) / sp)} 秒（对 Boss 无效）`;
    case 'bind': {
      const power = Math.min(4, P.bindLv + (lv >= 3 ? 1 : 0) + (P.gripLv || 0)), hold = P.bindLv + (lv - 1) + (P.gripLv || 0);
      return `缠住 ${n1s(rangeOf('bind', P, lv))} 格内 ${hold} 个敌人（Boss 除外），每秒掉 ${n1s(tt.dps * lvMul * (P.bindMul || 1) * dm * ds)} 血；${ROOT_TEXT[Math.max(1, power)]}`;
    }
    case 'glow': return `生命 ${Math.round(s.maxHp)}、受到的伤害 -30%，把 ${n1s(tauntOf('glow', P, lv))} 格内的敌人吸引过来打它` + (lv >= 3 ? '；每秒给 3 格内的地上菇回 3 血' : '');
    case 'trap': return `埋着不会被攻击；敌人走到 1.1 格内就爆炸，${lv >= 3 ? '炸到 1.6 格内所有敌人' : '只炸这 1 个'}，伤害 ${n1s(tt.dmg * lvMul * (lv >= 3 ? 1.4 : 1) * (P.trapMul || 1) * dm)}，${n1s((lv >= 3 ? 5 : lv === 2 ? 9 : tt.rearm) * (P.trapCd || 1))} 秒后重新埋伏`;
  }
  return tt.desc;
}

export const SHROOM_EVO = {
  // 每升 1 级：生命 +50%，伤害 +40%，射程/范围 +0.5 格（下面写的是各自的具体效果）
  receiver: ['生命 +50%，照亮范围 +1.5 格', '照亮范围再 +1.5 格，每秒自己产生 0.4 养分'],
  shooter: ['伤害 5 → 7，射程 +0.5 格，生命 +50%', '伤害 7 → 9，射程再 +0.5 格，一次射两个目标'],
  fog: ['每秒毒伤 4 → 5.6，范围 +0.5 格，生命 +50%', '每秒毒伤 5.6 → 7.2，范围再 +0.5 格，还让敌人减速 2 秒'],
  halluc: ['一次迷惑 2 个敌人，范围 +0.5 格，生命 +50%', '迷惑范围内所有敌人，范围再 +0.5 格，迷失 3 秒 → 6 秒'],
  bind: ['多缠住 1 个敌人，每秒吸血 3 → 4.2，生命 +50%', '再多缠 1 个，能定住更大的怪，每秒吸血 5.4'],
  glow: ['吸引范围 5 → 6 格，生命 +50%', '吸引范围 7 格，每秒给 3 格内的地上菇回 3 血'],
  trap: ['伤害 30 → 42，9 秒就能重新埋伏，生命 +50%', '炸开时伤到 1.6 格内所有敌人，伤害 42 → 76，5 秒就能重新埋伏'],
};
// 地上菇生命按当前 towerHpMul 重算（坚韧菌盖、菌王对已种下的菇也生效），当前血量按比例跟着变；替身除外。
// 由公式直接算出，重复调用不会重复加成
export function syncTowerHp() {
  const S = G && G.S, P = G && G.P;
  if (!S || !S.shrooms) return;
  for (const s of S.shrooms) {
    if (!s.alive || s.type === 'decoy' || !TT[s.type]) continue;
    const m = towerHp(s.type, P, s.lv);
    if (s.maxHp > 0 && Math.abs(m - s.maxHp) > 1e-9) { s.hp = s.hp * m / s.maxHp; s.maxHp = m; }
  }
}
export function evolveCost(s) { return Math.round(TT[s.type].cost * (s.lv === 1 ? 1.2 : 2.4) * G.P.costMul); }
export function evolveShroom(s) {
  const P = G.P;
  if (!s || !s.alive || s.lv >= 3 || !SHROOM_EVO[s.type]) return false;
  const c = evolveCost(s);
  if (P.nutri < c) { hooks.toast('养分不够（需要 ' + c + '）'); return false; }
  P.nutri -= c; s.spent = (s.spent || 0) + c;
  s.lv++;
  s.maxHp = towerHp(s.type, P, s.lv);
  s.hp = s.maxHp;
  burst(s.x, s.y - 0.5, '#fde047', 16);
  hooks.sfx('level');
  G.S.lightDirty = true;
  return true;
}
export function removeShroom(s) {
  if (!s || !s.alive || s.type === 'decoy') return;
  G.P.nutri += Math.round((s.spent || 0) * 0.5);
  s.silent = true;
  killShroom(s);
  G.selShroom = null;
}

// 本体技能
export const ACTIVES = {
  hide: { name: '隐匿', cd: 60 },
  fake: { name: '假死', cd: 45 },
  decoy: { name: '替身', cd: 50 },
  heal: { name: '回血', cd: 40 },
};

// ---------- 局与关卡 ----------
function newP() {
  return {
    maxHp: 50 + rank('b_hp') * 4, hp: 0, level: 1, exp: 0, kills: 0, nutri: 45,
    cost: 6 - rank('b_cost') * 0.25, grow: 1.5 * (1 + rank('b_grow') * 0.04), reach: 5 + rank('b_reach') * 0.25,
    sight: 2.5 + rank('s_sight') * 0.2, absorb: 2.6 * (1 + rank('b_absorb') * 0.03), stealth: 0,
    regen: rank('c_regen') * 0.05, armor: 0, transport: 3, nutriMul: 1, grab: 1,
    precise: false, maxSplit: 1, taken: {}, skills: [],
    towers: { receiver: true }, act: {}, el: { ice: 0, fire: 0, poison: 0, thunder: 0, light: 0, dark: 0 },
    dmgMul: 1, spdMul: 1, dotSpd: 1, rangeAdd: 0, towerHpMul: 1 + rank('s_tough') * 0.08, costMul: 1 - rank('p_spore') * 0.04, bindLv: 0,
    soilMul: 1 + rank('b_soil') * 0.1, bindMul: 1 + rank('h_bind') * 0.1, poisonMul: 1 + rank('h_poison') * 0.15,
    corpseMul: 1 + rank('h_corpse') * 0.1, mycoMul: 1 + rank('s_tree') * 0.15, fruitMul: 1 - rank('p_fruit') * 0.08,
    healMul: 1 + rank('c_heal') * 0.06, actCdMul: 1 - rank('c_smoke') * 0.06, slotBonus: rank('c_slot'),
    luck: { hunt: rank('h_luck'), mire: rank('p_luck'), eco: rank('s_luck'), guard: rank('c_luck') },
    // 0.16.0 新天赋（孢射 / 菌雾 / 坚守）
    shotMul: 1 + rank('k_shot') * 0.02, trapMul: 1 + rank('k_trap') * 0.08, trapCd: 1 - rank('k_trap') * 0.04,
    lampAdd: rank('k_lamp') * 0.25, emberMul: 1 + rank('k_ember') * 0.15,
    chainR: 2.5 + (rank('k_chain') > 0 ? 0.5 : 0), chainPct: 0.6 + rank('k_chain') * 0.1,
    hazeCd: 1 - rank('m_haze') * 0.06, confVuln: rank('m_haze') * 0.05, mireRange: rank('m_spread') * 0.15,
    gripLv: rank('m_grip'), mireStart: rank('m_start') > 0, etch: rank('m_etch') > 0,
    glowHp: 1 + rank('g_glow') * 0.1, glowTaunt: rank('g_glow') * 0.25,
    scleroInvul: 3 + rank('g_last'), scleroHpPct: 0.4 + rank('g_last') * 0.05,
    dew: false, shield: false, shieldT: 0, invulT: 0, graceBonus: 0,
    mat: false, matRate: 0.35 * (1 + rank('s_mat') * 0.1), matDot: 0,
    whiteRot: false, myco: 0, foxfire: false, sclerotium: false, cordyceps: false, fruit: 0, ring: 0, dikaryon: false,
    evo: [], coreGun: 0, coreRegen: 0, coreSlow: false, coreStorm: 0, scleroMax: 1, hivesKilled: 0,
  };
}

export function newRun(strainId = 'hide') {
  const strain = STRAINS.find(x => x.id === strainId) || STRAINS[0];
  const P = newP();
  strain.apply(P);
  // 天生猎手：开局解锁射手（不占特性槽）；起手本来就有射手时改为多 35 养分
  if (rank('h_start')) { if (P.towers.shooter) P.nutri += 35; else P.towers.shooter = true; }
  P.hp = P.maxHp;
  G = { strain, P, stage: 0, totalTime: 0, pendingLv: 0, modal: false, paused: false, over: false, S: null, split: 1, win: false };
  startStage(0);
}

// 存档：每过一关存一次，可以下次继续
const RUN_KEY = 'mushroom_run_v2';
export function saveRun() {
  try { localStorage.setItem(RUN_KEY, JSON.stringify({ strain: G.strain.id, P: G.P, stage: G.stage, totalTime: G.totalTime, pendingLv: G.pendingLv || 0, pendingEvo: G.pendingEvo || 0 })); } catch (e) { /* 忽略 */ }
}
export function clearRun() { try { localStorage.removeItem(RUN_KEY); } catch (e) { /* 忽略 */ } }
export function savedRun() {
  try { const d = JSON.parse(localStorage.getItem(RUN_KEY)); return d && d.P ? d : null; } catch (e) { return null; }
}
export function continueRun() {
  const d = savedRun();
  if (!d) return false;
  const strain = STRAINS.find(x => x.id === d.strain) || STRAINS[0];
  const P = { ...newP(), ...d.P };
  P.evo = P.evo || []; P.skills = P.skills || [];
  // 待选升级：新存档带着；旧存档没有这一项，按 0 处理（和以前一样）。
  // 待选进化：按等级跨过的进化档数减去已选的算，旧存档也能补回，已选的不会重复给
  const due = Math.min(EVO_LV.filter(lv => (P.level || 1) >= lv).length, EVOS.length);
  G = { strain, P, stage: d.stage, totalTime: d.totalTime || 0, pendingLv: Math.max(0, Math.floor(Number(d.pendingLv) || 0)),
    pendingEvo: Math.max(0, due - P.evo.length), modal: false, paused: false, over: false, S: null, split: 1, win: false };
  startStage(d.stage);
  return true;
}

export function startStage(i) {
  G.stage = i;
  const cfg = stageConfig(i);
  const seed = (Math.random() * 1e9) | 0;
  const w = generate(seed, cfg, 4 + rank('b_sites'));
  R = rng(seed ^ 0x9e3779b9);
  const S = {
    cfg, map: w.map, loops: w.loops, sites: w.sites, terrain: paintTerrain(w.map, seed, w.loops, cfg.id, cfg.season),
    phase: 'site', time: 0,
    explored: new Uint8Array(W * H), lit: new Uint8Array(W * H), pathDist: pathDistance(w.map),
    nodes: [], grid: Array.from({ length: W * H }, () => []), branches: [], packets: [],
    shrooms: [], shots: [], zaps: [], foods: [], monsters: [], parts: [], floaters: [],
    lightDirty: true, foodT: 0, antT: 0, beetleT: 0, slugT: 0, bossOut: false,
    aim: null, sel: -1,
    mat: new Float32Array(W * H), matCount: 0, matT: 0, trees: 0, treeSet: null,
    grace: cfg.grace + (G.P.graceBonus ? (i === 0 ? G.P.graceBonus : G.P.graceBonus / 2) : 0),
    strikes: [], acid: new Float32Array(W * H), acidTiles: new Set(), ei: 0, phaseI: -1, warned: false, drought: 0, moleLeft: 0, moleT: 0, moles: [], ping: null,
    cd: { hide: 0, fake: 0, decoy: 0, heal: 0 }, hideT: 0, fakeT: 0, healT: 0,
    lureT: 8, fruitT: 25, ringT: 30, rainT: cfg.sm.rainFirst[0] + Math.random() * (cfg.sm.rainFirst[1] - cfg.sm.rainFirst[0]), rain: 0, scleroUsed: false, deliverT: 0,
    frost: 0, fi: 0, frostWarned: false, fires: [], blizzard: 0, snap: null, thiefT: cfg.thief ? cfg.thief.first : 0, wet: cfg.sm.wetR ? wetMap(w.map, cfg.sm.wetR) : null,
  };
  G.S = S;
  G.plantType = null;
  fogCanvas = document.createElement('canvas'); fogCanvas.width = W; fogCanvas.height = H;
  fogCtx = fogCanvas.getContext('2d'); fogImg = fogCtx.createImageData(W, H);
  matCanvas = document.createElement('canvas'); matCanvas.width = W; matCanvas.height = H;
  matCtx = matCanvas.getContext('2d'); matImg = matCtx.createImageData(W, H);
  for (let k = 0; k < cfg.food; k++) spawnFood(true);
  // 每个落点附近至少两处食物
  for (const st of S.sites) {
    let have = S.foods.filter(f => Math.hypot(f.x - st.x - 0.5, f.y - st.y - 0.5) <= 6).length;
    for (let t = 0; t < 40 && have < 2; t++) {
      const a = R() * Math.PI * 2, d = 2.5 + R() * 3.5;
      const x = Math.floor(st.x + 0.5 + Math.cos(a) * d), y = Math.floor(st.y + 0.5 + Math.sin(a) * d);
      if (!inMap(x, y) || blocked(S.map[y * W + x])) continue;
      addFood(R() < 0.6 ? 'leaves' : 'dew', x + 0.5, y + 0.5, false);
      have++;
    }
  }
  for (const s of S.sites) reveal(s.x + 0.5, s.y + 0.5, 7);
  placeHives();
  updateFog();
  fitMap();
  saveRun();
}

// 夏季：离水 r 格内（横竖斜都算）的格子不受干旱影响
function wetMap(map, r) {
  const wet = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (map[y * W + x] !== T.WATER) continue;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inMap(x + dx, y + dy)) wet[(y + dy) * W + x + dx] = 1;
  }
  return wet;
}
// 这个位置此刻是否受干旱影响
function dryAt(x, y) {
  const S = G.S;
  return S.drought > 0 && !(S.wet && S.wet[Math.floor(y) * W + Math.floor(x)]);
}
// 冬季霜冻：离本体和地上菇 4 格内、光菇 5 格内的菌丝照常生长
function frostSafe(x, y) {
  const S = G.S, sm = S.cfg.sm;
  if (S.core && Math.hypot(S.core.x - x, S.core.y - y) <= sm.frostR) return true;
  for (const s of S.shrooms) if (s.alive && s.type !== 'decoy' && Math.hypot(s.x - x, s.y - y) <= (s.type === 'glow' ? sm.frostGlowR : sm.frostR)) return true;
  return false;
}
export function seasonInfo() {
  const S = G && G.S;
  if (!S) return null;
  const se = SEASONS[S.cfg.season], f = S.cfg.frosts && S.cfg.frosts[S.fi];
  return { id: se.id, name: se.name, title: se.title, color: se.color, ink: se.ink, rules: S.cfg.n > 1, tip: seasonTip(se.id, S.cfg.sm) + (S.cfg.n >= S.cfg.sm.fireFrom && se.tipHard ? se.tipHard : ''),
    frost: S.frost, frostIn: S.snap ? S.snap.at - S.time : f != null ? f - S.time : null, frostWarn: S.cfg.sm.frostWarn,
    blizzard: S.blizzard, heat: S.drought > 0 && S.heat > 0 ? S.drought : 0, extreme: S.cfg.extreme ? EXTREME[se.id] : null };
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
    if (inMap(tx, ty) && Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= r) S.explored[ty * W + tx] = 1;
  }
  for (const f of S.foods) if (Math.hypot(f.x - x, f.y - y) <= r) f.seen = true;
}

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
  let food = 0, near = 999;
  for (const f of S.foods) if (Math.hypot(f.x - s.x - 0.5, f.y - s.y - 0.5) <= 6) food++;
  for (let y = s.y - 6; y <= s.y + 6; y++) for (let x = s.x - 6; x <= s.x + 6; x++) {
    if (!inMap(x, y) || Math.hypot(x - s.x, y - s.y) > 6) continue;
    if (S.map[y * W + x] === T.PATH) near = Math.min(near, Math.round(Math.hypot(x - s.x, y - s.y)));
  }
  return { food, near, soil: soilAt(s.x, s.y) };
}
export function selectSite(i) { G.S.sel = i; }

export function rootAt(i) {
  const S = G.S, s = S.sites[i];
  S.phase = 'play';
  S.soil = soilAt(s.x, s.y);
  S.time = 0;
  S.sel = -1;
  const c = addNode(s.x + 0.5, s.y + 0.5, -1);
  S.core = { type: 'core', node: 0, x: c.x, y: c.y, alive: true, core: true };
  c.shroom = S.core;
  const sp = S.cfg.spawn;
  for (let k = 0; k < sp.ant0; k++) spawnMonster('ant');
  for (let k = 0; k < sp.beetle0; k++) spawnMonster('beetle');
  for (let k = 0; k < sp.slug0; k++) spawnMonster('slug');
  if (G.stage === 0 && rank('b_lv')) { G.P.level += rank('b_lv'); G.pendingLv += rank('b_lv'); }
  G.cam = { x: c.x, y: c.y };
  G.zoom = defaultZoom();
  S.lightDirty = true;
}

export function hiveInfo() { const S = G && G.S; return S && S.hives ? { left: S.hives.filter(h => h.alive).length, total: S.hives.length } : null; }
export function bossInfo() { const b = G && G.S && G.S.boss; return b && !b.dead ? { name: MT[b.type].name, frac: Math.max(0, b.hp / b.maxHp) } : null; }

export function quitRun() { if (G) { G.forceEnd = true; G.paused = false; G.modal = false; } }

export function nextStage() {
  const P = G.P;
  P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.5);
  G.modal = false;
  startStage(G.stage + 1);
}

// ---------- 菌丝 ----------
function addNode(x, y, parent) {
  const S = G.S;
  const n = { i: S.nodes.length, x, y, parent, alive: true, wither: 0, born: S.time, children: [], links: [], shroom: null };
  S.nodes.push(n);
  if (parent >= 0) S.nodes[parent].children.push(n.i);
  // 菌丝融合：碰到别的菌丝就在交汇处连通，结成一张网（跳过自己这一枝最近的几段）
  if (parent >= 0) {
    const near = new Set([parent]);
    for (let k = parent, d = 0; k >= 0 && d < 4; d++) { near.add(k); k = S.nodes[k].parent; }
    for (let ty = Math.floor(y) - 1; ty <= Math.floor(y) + 1 && n.links.length < 2; ty++) for (let tx = Math.floor(x) - 1; tx <= Math.floor(x) + 1 && n.links.length < 2; tx++) {
      if (!inMap(tx, ty)) continue;
      for (const k of S.grid[ty * W + tx]) {
        const o = S.nodes[k];
        if (near.has(k) || !live(o) || o.parent === n.parent || o.links.includes(n.i) || Math.hypot(o.x - x, o.y - y) > 0.6) continue;
        n.links.push(k); o.links.push(n.i);
        burst(x, y, '#9ff8e0', 4);
        break;
      }
    }
  }
  S.grid[Math.floor(y) * W + Math.floor(x)].push(n.i);
  S.lightDirty = true;
  S.routeDirty = true;
  return n;
}

function nbrs(n) { return n.parent >= 0 ? [n.parent, ...n.children, ...n.links] : [...n.children, ...n.links]; }
const isReceiver = n => n.shroom && n.shroom.alive && n.shroom.type !== 'trap';

// 营养路线：从所有蘑菇出发做一次广度优先，给每个菌丝节点记下“往最近的蘑菇走下一步去哪”
function buildRoutes() {
  const S = G.S, len = S.nodes.length;
  const next = new Int32Array(len).fill(-1);
  const q = [];
  for (const n of S.nodes) if (live(n) && isReceiver(n)) { next[n.i] = -2; q.push(n.i); }
  for (let h = 0; h < q.length; h++) {
    const n = S.nodes[q[h]];
    for (const k of nbrs(n)) if (next[k] === -1 && live(S.nodes[k])) { next[k] = n.i; q.push(k); }
  }
  S.route = next;
  S.routeDirty = false;
}

function removeFromGrid(n) {
  const cell = G.S.grid[Math.floor(n.y) * W + Math.floor(n.x)];
  const k = cell.indexOf(n.i);
  if (k >= 0) cell.splice(k, 1);
}

const live = n => n && n.alive && n.wither <= 0;

// 只有 11 关起的特殊敌人和地下怪会破坏菌丝
function killNode(n, why) {
  const S = G.S;
  if (!n.alive || n.i === 0) return;
  n.alive = false;
  removeFromGrid(n);
  if (n.shroom && n.shroom.alive) killShroom(n.shroom);
  burst(n.x, n.y, { fire: '#fb923c', thunder: '#fde047', acid: '#a3e635', slash: '#f87171' }[why] || '#a16207', 4);
  reconnect();
  S.branches = S.branches.filter(b => live(S.nodes[b.last]));
  S.lightDirty = true;
}

// 连不上任何根（本体或独立长出的小蘑菇）的菌丝会枯萎
function reconnect() {
  const S = G.S;
  const seen = new Uint8Array(S.nodes.length);
  const st = [];
  for (const n of S.nodes) if (n.parent < 0 && live(n)) { seen[n.i] = 1; st.push(n.i); }
  while (st.length) {
    const n = S.nodes[st.pop()];
    for (const k of nbrs(n)) if (!seen[k] && live(S.nodes[k])) { seen[k] = 1; st.push(k); }
  }
  for (const n of S.nodes) if (live(n) && !seen[n.i]) n.wither = 2.5;
  S.routeDirty = true;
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

function linkNodes(a, b) {
  if (a === b || a.links.includes(b.i)) return;
  a.links.push(b.i); b.links.push(a.i);
  burst(a.x, a.y, '#9ff8e0', 5);
  G.S.routeDirty = true;
}

// 松手位置落在另一段菌丝、结点或蘑菇上：直接长过去接上（搭桥）
function linkTarget(from, tx, ty) {
  const S = G.S, P = G.P;
  const near = new Set([from.i, ...nbrs(from)]);
  const r = Math.max(0.9, 26 / (G.zoom * 16));
  let best = null, bd = 1e9;
  for (let y = Math.floor(ty - r); y <= ty + r; y++) for (let x = Math.floor(tx - r); x <= tx + r; x++) {
    if (!inMap(x, y)) continue;
    for (const k of S.grid[y * W + x]) {
      const n = S.nodes[k];
      if (!live(n) || near.has(k)) continue;
      const d = Math.hypot(n.x - tx, n.y - ty) - (n.links.length || n.shroom ? 0.4 : 0); // 优先结点和蘑菇
      if (d < r && d < bd && Math.hypot(n.x - from.x, n.y - from.y) <= P.reach + 0.6) { bd = d; best = n; }
    }
  }
  return best;
}

/** Life a hypha of length `len` costs: with 精准生长 it scales with the length (at least 40 %). */
function hyphaCost(len) {
  const P = G.P;
  return P.precise ? Math.max(0.4, Math.min(1, len / P.reach)) * P.cost : P.cost;
}

export function planBranches(from, tx, ty) {
  const P = G.P;
  const dx = tx - from.x, dy = ty - from.y, dist = Math.hypot(dx, dy);
  if (dist < 0.6) return null;
  const tgt = linkTarget(from, tx, ty);
  if (tgt) {
    const d = Math.hypot(tgt.x - from.x, tgt.y - from.y), ux = (tgt.x - from.x) / d, uy = (tgt.y - from.y) / d;
    const r = rayEnd(from.x, from.y, ux, uy, Math.max(0.5, d - 0.3));
    const cost = hyphaCost(d);
    const ok = P.hp > cost && r.len >= d - 0.9;
    return { rays: [{ dx: ux, dy: uy, ...r }], cost, ok, link: tgt, blockedLink: !ok && P.hp > cost };
  }
  const base = Math.atan2(dy, dx);
  const n = Math.min(G.split, P.maxSplit);
  const offs = n === 1 ? [0] : n === 2 ? [-0.22, 0.22] : [-0.38, 0, 0.38];
  const len = P.precise ? Math.min(dist, P.reach) : P.reach;
  const cost = hyphaCost(len) * n;
  const farLink = dist > P.reach + 0.6 && !!nearestNode(tx, ty, Math.max(0.9, 26 / (G.zoom * 16)), q => q !== from);
  const rays = offs.map(o => { const a = base + o; return { dx: Math.cos(a), dy: Math.sin(a), ...rayEnd(from.x, from.y, Math.cos(a), Math.sin(a), len) }; });
  return { rays, cost, ok: P.hp > cost && rays.some(r => r.len >= 0.5), farLink };
}

export function __start(a, b, c) { return startBranches(a, b, c); }
export function __plant(x, y) { return tryPlant(x, y); }
function startBranches(from, tx, ty) {
  const S = G.S, P = G.P;
  const plan = planBranches(from, tx, ty);
  if (!plan) return;
  if (!plan.ok) { hooks.toast(P.hp <= plan.cost ? '生命不足，无法分裂菌丝' : plan.blockedLink ? '中间有障碍，连不过去' : '这个方向长不过去'); return; }
  P.hp -= plan.cost;
  hooks.sfx('grow');
  floater(from.x, from.y - 0.6, '-' + fmt(plan.cost) + ' 生命', '#ff8a7a');
  G.splitN = (G.splitN || 0) + 1;
  for (const r of plan.rays) if (r.len >= 0.5) S.branches.push({ last: from.i, x: from.x, y: from.y, dx: r.dx, dy: r.dy, remain: r.len, acc: 0, target: plan.link ? plan.link.i : null });
  if (plan.link) hooks.toast('菌丝正在长过去连接', 1.5);
}

function growBranches(dt) {
  const S = G.S, P = G.P;
  for (const b of S.branches) {
    const t = S.map[Math.floor(b.y) * W + Math.floor(b.x)];
    const mod = t === T.MOSS ? 1.3 : t === T.LITTER ? 1.1 : 1;
    if (S.frost > 0 && !frostSafe(b.x, b.y)) continue; // 霜冻：停止生长
    b.acc += P.grow * mod * dt * (S.rain > 0 ? 1.5 : 1) * (dryAt(b.x, b.y) ? 0.7 : 1) * S.cfg.sm.growMul;
    while (b.acc >= 0.5 && b.remain > 0) {
      b.acc -= 0.5;
      const nx = b.x + b.dx * 0.5, ny = b.y + b.dy * 0.5;
      const tx = Math.floor(nx), ty = Math.floor(ny);
      if (!inMap(tx, ty) || blocked(S.map[ty * W + tx])) { b.remain = 0; break; }
      b.wob = (b.wob || 0) * 0.6 + (R() - 0.5) * 0.22;
      const n = addNode(nx - (b.target != null ? 0 : b.dy * b.wob), ny + (b.target != null ? 0 : b.dx * b.wob), b.last);
      b.last = n.i; b.x = nx; b.y = ny; b.remain -= 0.5;
      if (b.target != null) {
        const tn = S.nodes[b.target];
        if (!live(tn)) { b.remain = 0; break; }
        if (Math.hypot(tn.x - n.x, tn.y - n.y) <= 0.8 || b.remain <= 0) { if (Math.hypot(tn.x - n.x, tn.y - n.y) <= 1) linkNodes(n, tn); b.remain = 0; break; }
      }
    }
  }
  S.branches = S.branches.filter(b => b.remain > 0);
}

function nearestNode(x, y, r, filter) {
  const S = G.S;
  let best = null, bd = r;
  for (let ty = Math.floor(y - r); ty <= y + r; ty++) for (let tx = Math.floor(x - r); tx <= x + r; tx++) {
    if (!inMap(tx, ty)) continue;
    for (const i of S.grid[ty * W + tx]) {
      const n = S.nodes[i];
      if (!live(n) || (filter && !filter(n))) continue;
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
  const mark = (x, y, r) => {
    for (let ty = Math.floor(y - r); ty <= y + r; ty++) for (let tx = Math.floor(x - r); tx <= x + r; tx++) {
      if (!inMap(tx, ty)) continue;
      const k = ty * W + tx;
      if (S.lit[k]) continue;
      if ((tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2 <= r * r) { S.lit[k] = 1; if (!S.explored[k]) { S.explored[k] = 1; newTiles++; } }
    }
  };
  const sg = P.sight + (S.blizzard > 0 ? EXTREME.winter.sight : 0); // 暴风雪：菌丝和本体的视野变小
  for (const n of S.nodes) if (live(n)) mark(n.x, n.y, Math.max(1, n.i === 0 ? sg + 1.5 : sg));
  // 地上菇自身的照明不受暴风雪影响（否则射手打不到 1 格外的怪），暴风雪只缩小菌丝和本体的视野
  for (const s of S.shrooms) if (s.alive) {
    let r = (s.type === 'glow' ? 4 + P.el.light : P.sight + 0.5 + P.el.light) + (s.type === 'receiver' ? (s.lv - 1) * 1.5 : 0) + (P.lampAdd || 0);
    if (s.type === 'shooter') r = Math.max(r, rangeOf('shooter', P, s.lv)); // B3：射手至少照亮自己的射程（射手只打照亮的敌人）
    mark(s.x, s.y, r);
  }
  if (P.evo.includes('giant')) mark(S.core.x, S.core.y, Math.max(1, sg + 1.5));
  for (const f of S.foods) if (S.lit[Math.floor(f.y) * W + Math.floor(f.x)]) f.seen = true;
  if (newTiles && S.phase === 'play') gainExp(newTiles * 0.05);
  if (P.myco) {
    const trees = new Set();
    for (const n of S.nodes) {
      if (!live(n)) continue;
      for (let ty = Math.floor(n.y - 1); ty <= n.y + 1; ty++) for (let tx = Math.floor(n.x - 1); tx <= n.x + 1; tx++) {
        if (tx > 1 && ty > 1 && tx < W - 2 && ty < H - 2 && S.map[ty * W + tx] === T.TREE && Math.hypot(tx + 0.5 - n.x, ty + 0.5 - n.y) < 1.1) trees.add(ty * W + tx);
      }
    }
    S.trees = Math.min(12, trees.size);
    S.treeSet = trees;
  }
  S.lightDirty = false;
  updateFog();
}

function updateFog() {
  const S = G.S, d = fogImg.data;
  for (let k = 0; k < W * H; k++) {
    d[k * 4] = 5; d[k * 4 + 1] = 7; d[k * 4 + 2] = 12;
    d[k * 4 + 3] = S.lit[k] ? 0 : S.explored[k] ? ({ deep: 160, swamp: 175, ancient: 170 }[S.cfg.id] || 125) : 250;
  }
  fogCtx.putImageData(fogImg, 0, 0);
}

// ---------- 食物与营养运输 ----------
function addFood(type, x, y, seen) {
  const F = FOOD[type];
  G.S.foods.push({ type, spr: F.spr, name: F.name, x, y, nut: F.nut, max: F.nut, rate: F.rate, r: F.r, skill: F.skill, anchor: -1, seen, sparkT: 0, buf: 0 });
}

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
    if (S.pathDist[k] > 3 && R() < 0.45) continue;
    const fx = x + 0.2 + R() * 0.6, fy = y + 0.2 + R() * 0.6;
    if (S.foods.some(f => Math.hypot(f.x - fx, f.y - fy) < 1.2)) continue;
    addFood(type, fx, fy, !initial && !!S.lit[k]);
    return;
  }
}

// 吸收：先存在食物身上，每 0.4 秒打包成一份营养，沿菌丝运往最近的蘑菇
function absorbFood(dt) {
  const S = G.S, P = G.P;
  for (const f of S.foods) {
    if (f.anchor < 0 || !live(S.nodes[f.anchor])) {
      f.anchor = -1;
      // 吸收范围：食物本身大小 + 菌丝细须能够到的距离
      const n = nearestNode(f.x, f.y, f.r + 0.4 + (P.grab ?? 1));
      if (n) f.anchor = n.i;
    }
    if (f.anchor < 0) continue;
    const rot = P.whiteRot && (f.spr === 'rotting_plant' || f.spr === 'animal_carcass' || f.spr === 'beetle_dead' || f.type === 'corpse' || f.type === 'bigLog') ? 2 : 1;
    // 细须够到的食物吸收得慢：直接接触 100%，细须 50%，每远 1 格再 -10%，最低 25%
    const an = S.nodes[f.anchor], gap = Math.hypot(an.x - f.x, an.y - f.y) - (f.r + 0.4);
    f.eff = gap <= 0 ? 1 : Math.max(0.25, 0.5 - 0.1 * Math.floor(gap));
    const amt = Math.min(f.nut, P.absorb * f.eff * (dryAt(an.x, an.y) ? 0.5 : 1) * f.rate * rot * dt * (f.type === 'corpse' ? P.corpseMul : 1));
    f.nut -= amt;
    f.buf += amt;
    f.sparkT -= dt;
    if (f.sparkT <= 0 || f.nut <= 0) {
      f.sparkT = 0.4;
      if (f.buf > 0) { S.packets.push({ n: f.anchor, prog: 0, amt: f.buf }); f.buf = 0; }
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

function updatePackets(dt) {
  const S = G.S, P = G.P;
  if (S.routeDirty || !S.route || S.route.length < S.nodes.length) buildRoutes();
  const step = P.transport * 2 * dt; // 节点间距约 0.5 格
  for (const pk of S.packets) {
    let n = S.nodes[pk.n];
    if (!live(n)) { pk.done = true; continue; }
    if (isReceiver(n)) { deliver(pk, n.shroom); continue; }
    const nx = S.route[pk.n];
    if (nx < 0) { pk.wait = (pk.wait || 0) + dt; if (pk.wait > 15) pk.done = true; continue; } // 暂时没路，等一等
    pk.to = nx;
    pk.prog += step;
    if (pk.prog >= 1) {
      pk.prog = 0;
      pk.n = nx;
      n = S.nodes[nx];
      if (!live(n)) { pk.done = true; continue; }
      if (isReceiver(n)) deliver(pk, n.shroom);
    }
  }
  S.packets = S.packets.filter(pk => !pk.done);
}

function deliver(pk, s) {
  const S = G.S, P = G.P;
  pk.done = true;
  const bonus = P.dikaryon ? 1 + Math.min(0.3, S.shrooms.filter(x => x.alive).length * 0.03) : 1;
  gainExp(pk.amt * bonus);
  P.nutri += pk.amt * 0.42 * P.nutriMul;
  G.delivered = (G.delivered || 0) + 1;
  // 攒一会儿再冒字，告诉玩家这次带回来多少
  if (!S.gainAt) S.gainAt = new Map();
  let g = S.gainAt.get(s);
  if (!g) { g = { e: 0, n: 0, t: 2 }; S.gainAt.set(s, g); }
  g.e += pk.amt * bonus; g.n += pk.amt * 0.42 * P.nutriMul;
  heal(pk.amt * 0.12 * P.healMul);
  if (!s.core) s.hp = Math.min(s.maxHp, s.hp + pk.amt * 0.5);
  s.glowT = 0.4;
}

function grantSkill(id) {
  const P = G.P;
  P.skillIds = P.skillIds || [];
  if (id === 'random') {
    const ks = Object.keys(SKILLS).filter(k => !P.skillIds.includes(k));
    if (!ks.length) { P.nutri += 60; hooks.toast('特殊能力已经全部拿到，改为获得 60 养分', 3); return; }
    id = ks[Math.floor(R() * ks.length)];
  }
  const s = SKILLS[id];
  s.apply(P);
  P.skillIds.push(id);
  P.skills.push(s.name);
  if (G.S) G.S.lightDirty = true; // 复眼加射程，射手照明跟着变
  hooks.toast('获得特殊能力：' + s.name + '（' + s.desc + '）', 4);
}

function gainExp(a) {
  const P = G.P;
  P.exp += a;
  while (P.exp >= needExp(P.level)) {
    P.exp -= needExp(P.level); P.level++; G.pendingLv++;
    if (EVO_LV.includes(P.level) && P.evo.length + (G.pendingEvo || 0) < EVO_LV.indexOf(P.level) + 1) G.pendingEvo = (G.pendingEvo || 0) + 1;
  }
}

function heal(a) { const P = G.P; P.hp = Math.min(P.maxHp, P.hp + a); }

// ---------- 地上菇 ----------
export function plantCost(type) { return Math.round(TT[type].cost * G.P.costMul); }
export function plantTypes() { return Object.keys(TT).filter(k => k !== 'decoy' && G.P.towers[k]); }
export function setPlant(type) { G.plantType = type; }

function addShroom(type, node, free) {
  const S = G.S, P = G.P, tt = TT[type];
  const hp = type === 'decoy' ? tt.hp * (P.act.decoy || 1) : towerHp(type, P, 1);
  const s = { type, node: node.i, x: node.x, y: node.y, hp, maxHp: hp, cd: R() * 0.5, alive: true, armed: true, held: [], life: type === 'decoy' ? 15 : 0, lv: 1, spent: free ? 0 : plantCost(type) };
  node.shroom = s;
  S.shrooms.push(s);
  S.routeDirty = true;
  S.lightDirty = true;
  burst(node.x, node.y, '#f0abfc', free ? 10 : 6);
  return s;
}

function tryPlant(x, y) {
  const S = G.S, P = G.P, type = G.plantType;
  if (!type) return;
  const n = nearestNode(x, y, Math.max(0.9, 26 / (G.zoom * 16)), m => !m.shroom);
  if (!n) { hooks.toast('只能种在菌丝上（点一下菌丝）'); return; }
  if (S.shrooms.some(o => o.alive && Math.hypot(o.x - n.x, o.y - n.y) < 0.9) || Math.hypot(S.core.x - n.x, S.core.y - n.y) < 0.9) { hooks.toast('离别的蘑菇太近了'); return; }
  const cost = plantCost(type);
  if (P.nutri < cost) { hooks.toast('养分不够（需要 ' + cost + '）'); return; }
  P.nutri -= cost;
  addShroom(type, n);
  hooks.sfx('spore');
  floater(n.x, n.y - 0.8, '-' + cost + ' 养分', '#bef264');
}

function killShroom(s) {
  const S = G.S;
  s.alive = false;
  const n = S.nodes[s.node];
  if (n && n.shroom === s) n.shroom = null;
  S.routeDirty = true;
  for (const m of s.held) m.rootT = 0;
  burst(s.x, s.y, '#fca5a5', 12);
  if (s.type !== 'decoy' && !s.silent) hooks.toast(TT[s.type].name + '被吃掉了');
  if (G.selShroom === s) { G.selShroom = null; hooks.select(null); }
  S.lightDirty = true;
}

function damageStruct(s, dmg, m) {
  if (s.core) { damageCore(dmg, m); return; }
  const armor = Math.min(0.7, (s.type === 'glow' ? TT.glow.armor : 0) + (G.P.towerArmor || 0));
  s.hp -= dmg * (1 - armor);
  s.hurtT = 0.25;
  if (s.hp <= 0 && s.alive) killShroom(s);
}

function damageCore(dmg, m) {
  const P = G.P, S = G.S;
  if (P.invulT > 0 || S.fakeT > 0) return;
  if (P.shield) {
    P.shield = false; P.shieldT = 30;
    if (m) m.stun = 1.5;
    hooks.toast('露珠护盾挡下了一次攻击');
    return;
  }
  const d = dmg * (1 - P.armor);
  P.hp -= d;
  floater(S.core.x, S.core.y - 0.8, '-' + fmt(d), '#ff5a4a');
  G.hurtT = 0.3; hooks.sfx('hurt'); hooks.buzz(40);
}

// 可被攻击的地上目标
function targetable(s) {
  const S = G.S;
  if (!s || !s.alive || S.hidden) return false;
  if (s.type === 'trap') return false;
  if (s.core && S.fakeT > 0) return false;
  return true;
}
function structures() { const S = G.S; return [S.core, ...S.shrooms]; }

// 选目标：先看嘲讽（光菇、替身），否则最近的
function pickTarget(m, range) {
  let taunt = null, td = 1e9, best = null, bd = range;
  for (const s of structures()) {
    if (!targetable(s)) continue;
    const d = Math.hypot(s.x - m.x, s.y - m.y);
    const tr = TT[s.type] ? tauntOf(s.type, G.P, s.lv) : 0;
    if (tr && d < tr && d < td) { td = d; taunt = s; }
    if (d < bd) { bd = d; best = s; }
  }
  return taunt || best;
}

function inRange(x, y, r, fn) {
  for (const m of G.S.monsters) if (!m.dead && Math.hypot(m.x - x, m.y - y) <= r) fn(m);
}

// 进攻菇的伤害，带元素效果
function hitMonster(m, dmg, chain) {
  const P = G.P, S = G.S, mt = MT[m.type];
  if (m.dead) return;
  const base = dmg; // 弹射按原始伤害算，不带这一下的圣光加成
  if (P.el.light && (mt.elite || mt.boss)) dmg *= 1 + 0.4 * P.el.light;
  dmg *= P.dmgMul;
  // 霜甲虫：带灼烧的命中直接破甲；否则这一下按半伤害算，并扣一次冰甲
  if (m.armor > 0 && P.el.fire) breakArmor(m);
  const armored = m.armor > 0;
  damageMon(m, dmg);
  if (armored && !m.dead && --m.armor <= 0) breakArmor(m);
  if (P.el.dark) heal(dmg * 0.1 * P.el.dark);
  if (P.lifesteal) heal(dmg * P.lifesteal);
  if (P.el.ice) { m.slowT = 1.5 + 0.5 * P.el.ice; }
  if (P.el.fire) { m.burnT = 3; m.burnDps = 2 * P.el.fire * S.cfg.sm.fireMul * (P.emberMul || 1); }
  if (P.el.poison) { m.poisonT = 3; m.poisonDps = Math.max(m.poisonDps || 0, 1.5 * P.el.poison * P.poisonMul * (P.emberMul || 1)); }
  if (chain && P.el.thunder) {
    let left = P.el.thunder;
    for (const o of S.monsters) {
      if (left <= 0) break;
      if (o === m || o.dead || Math.hypot(o.x - m.x, o.y - m.y) > (P.chainR || 2.5)) continue;
      left--;
      S.zaps.push({ x1: m.x, y1: m.y, x2: o.x, y2: o.y, t: 0.15 });
      hitMonster(o, base * (P.chainPct || 0.6), false);
    }
  }
}

function updateShrooms(dt) {
  const S = G.S, P = G.P;
  if (!S.zaps) S.zaps = [];
  for (const s of S.shrooms) {
    if (!s.alive) continue;
    if (s.hurtT > 0) s.hurtT -= dt;
    if (s.glowT > 0) s.glowT -= dt;
    if (s.type === 'decoy') { s.life -= dt; if (s.life <= 0) { killShroom(s); continue; } }
    const tt = TT[s.type];
    if (s.stunT > 0) { s.stunT -= dt; if (R() < dt * 8) S.parts.push({ x: s.x + (R() - 0.5) * 0.6, y: s.y - 0.6, vx: 0, vy: -0.4, life: 0.4, max: 0.4, col: '#fde047', size: 1.5 }); continue; }
    s.cd -= dt * P.spdMul;
    const lvMul = 1 + 0.4 * ((s.lv || 1) - 1), rAdd = 0.5 * ((s.lv || 1) - 1);
    if (s.type === 'receiver' && s.lv >= 3) P.nutri += 0.4 * dt;
    if (s.type === 'glow' && s.lv >= 3) for (const o of S.shrooms) if (o.alive && o !== s && Math.hypot(o.x - s.x, o.y - s.y) < 3) o.hp = Math.min(o.maxHp, o.hp + 3 * dt);
    if (s.type === 'shooter') {
      if (s.cd > 0) continue;
      const range = rangeOf('shooter', P, s.lv);
      const tg = S.monsters.filter(m => !m.dead && S.lit[Math.floor(m.y) * W + Math.floor(m.x)] && Math.hypot(m.x - s.x, m.y - s.y) < range)
        .sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y)).slice(0, s.lv >= 3 ? 2 : 1);
      // 没有敌人时打射程内的虫巢
      if (!tg.length) { const h = S.hives.find(h => h.alive && Math.hypot(h.x - s.x, h.y - s.y) < range + 0.6); if (h) tg.push(h); }
      if (tg.length) { s.cd = tt.cd; for (const m of tg) S.shots.push({ x: s.x, y: s.y - 0.5, m, dmg: tt.dmg * lvMul * (P.shotMul || 1) }); }
    } else if (s.type === 'fog') {
      if (s.cd > 0) continue;
      s.cd = tt.cd;
      let any = false;
      // 攻速提高毒雾的每秒伤害（0.16.0 起，系数是射手的一半，记在 dotSpd）
      const fr = rangeOf('fog', P, s.lv), fd = tt.dps * lvMul * P.dmgMul * P.poisonMul * (1 + 0.5 * P.el.poison) * (P.dotSpd || 1);
      inRange(s.x, s.y, fr, m => { any = true; m.poisonT = 2.5; m.poisonDps = Math.max(m.poisonDps || 0, fd); if (s.lv >= 3) m.slowT = Math.max(m.slowT || 0, 2); });
      for (const h of S.hives) if (h.alive && Math.hypot(h.x - s.x, h.y - s.y) < fr + 0.6) damageHive(h, fd * tt.cd);
      if (any) for (let i = 0; i < 14; i++) { const a = R() * 6.28, r = R() * (tt.range); S.parts.push({ x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r, vx: 0, vy: -0.2, life: 1, max: 1, col: '#86efac', size: 2 }); }
    } else if (s.type === 'halluc') {
      if (s.cd > 0) continue;
      let any = false;
      // 基础只迷惑最近的 1 个，2 级 2 个，3 级范围内全部
      const cand = [];
      inRange(s.x, s.y, rangeOf('halluc', P, s.lv), m => { if (!MT[m.type].boss && !(m.confT > 0)) cand.push(m); });
      cand.sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y));
      const capN = s.lv >= 3 ? cand.length : (s.lv || 1);
      for (const m of cand.slice(0, capN)) { any = true; m.confT = s.lv >= 3 ? 6 : 3; m.target = null; }
      if (any) { s.cd = tt.cd * (P.hazeCd || 1); for (let i = 0; i < 16; i++) { const a = R() * 6.28, r = R() * tt.range; S.parts.push({ x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r, vx: 0, vy: -0.3, life: 1, max: 1, col: '#c4b5fd', size: 2 }); } }
    } else if (s.type === 'bind') {
      const power = P.bindLv + (s.lv >= 3 ? 1 : 0) + (P.gripLv || 0), maxHold = P.bindLv + ((s.lv || 1) - 1) + (P.gripLv || 0), br = rangeOf('bind', P, s.lv);
      s.held = s.held.filter(m => !m.dead && Math.hypot(m.x - s.x, m.y - s.y) <= br + 0.3);
      if (s.held.length < maxHold) inRange(s.x, s.y, br, m => { if (s.held.length < maxHold && !s.held.includes(m) && !MT[m.type].boss) s.held.push(m); });
      for (const m of s.held) {
        m.rootT = MT[m.type].tier <= power ? 0.3 : 0; m.slowT = Math.max(m.slowT || 0, 0.3);
        damageMon(m, tt.dps * lvMul * P.bindMul * P.dmgMul * (P.dotSpd || 1) * dt, dt);
      }
    } else if (s.type === 'trap') {
      if (!s.armed) { s.cd2 = (s.cd2 || 0) - dt; if (s.cd2 <= 0) s.armed = true; continue; }
      // 只炸踩上来的那一个；3 级才炸到周围所有敌人
      let hit = null, hd = 1e9;
      inRange(s.x, s.y, tt.trigger, m => { const d = Math.hypot(m.x - s.x, m.y - s.y); if (d < hd) { hit = m; hd = d; } });
      if (hit) {
        s.armed = false; s.cd2 = (s.lv >= 3 ? 5 : s.lv === 2 ? 9 : tt.rearm) * (P.trapCd || 1);
        const dmg = tt.dmg * lvMul * (s.lv >= 3 ? 1.4 : 1) * (P.trapMul || 1);
        if (s.lv >= 3) inRange(s.x, s.y, tt.aoe, m => hitMonster(m, dmg, false)); else hitMonster(hit, dmg, false);
        burst(s.x, s.y, '#fde68a', 22);
        hooks.sfx('kill');
      }
    }
  }
  S.shrooms = S.shrooms.filter(s => s.alive);
  // 孢子弹道
  for (const sh of S.shots) {
    if (sh.m.dead || (sh.m.hive && !sh.m.alive)) { sh.done = true; continue; }
    const dx = sh.m.x - sh.x, dy = sh.m.y - 0.3 - sh.y, d = Math.hypot(dx, dy), v = 9 * dt;
    if (d <= v) { sh.done = true; if (sh.m.hive) damageHive(sh.m, sh.dmg * P.dmgMul); else hitMonster(sh.m, sh.dmg, true); }
    else { sh.x += dx / d * v; sh.y += dy / d * v; }
  }
  S.shots = S.shots.filter(sh => !sh.done);
  for (const z of S.zaps) z.t -= dt;
  S.zaps = S.zaps.filter(z => z.t > 0);
}

// ---------- 本体技能 ----------
export function skillInfo() {
  const S = G && G.S, P = G && G.P;
  if (!S) return [];
  return Object.keys(ACTIVES).filter(k => P.act[k]).map(k => ({ id: k, name: ACTIVES[k].name, cd: S.cd[k], max: ACTIVES[k].cd * P.actCdMul }));
}

export function useSkill(id) {
  const S = G.S, P = G.P, lv = P.act[id];
  if (!lv || S.phase !== 'play' || S.cd[id] > 0) return;
  S.cd[id] = ACTIVES[id].cd * P.actCdMul;
  const c = S.core;
  if (id === 'hide') {
    S.hideT = 10 + 4 * (lv - 1);
    for (const m of S.monsters) if (!MT[m.type].boss) loseTarget(m);
    hooks.toast('隐匿！所有地上的蘑菇隐身 ' + S.hideT + ' 秒');
  } else if (id === 'fake') {
    S.fakeT = 4 + 2 * (lv - 1);
    for (const m of S.monsters) if (m.target === c) loseTarget(m);
    hooks.toast('假死！本体缩回地下 ' + S.fakeT + ' 秒');
  } else if (id === 'decoy') {
    // 长在离本体 3~7 格、离最近敌人最近的菌丝上
    const threat = S.monsters.filter(m => !m.dead).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
    const cand = S.nodes.filter(n => live(n) && !n.shroom && Math.hypot(n.x - c.x, n.y - c.y) >= 3 && Math.hypot(n.x - c.x, n.y - c.y) <= 7);
    if (!cand.length) { S.cd[id] = 0; hooks.toast('菌丝太短，长不出替身（需要离本体 3 格以上的菌丝）'); return; }
    cand.sort((a, b) => threat ? Math.hypot(a.x - threat.x, a.y - threat.y) - Math.hypot(b.x - threat.x, b.y - threat.y) : 0);
    addShroom('decoy', cand[0], true);
    for (const m of S.monsters) if (!m.dead && Math.hypot(m.x - cand[0].x, m.y - cand[0].y) < TT.decoy.taunt) m.target = null;
    hooks.toast('替身菇长出来了，附近的敌人会去打它');
  } else if (id === 'heal') {
    S.healT = 5;
    hooks.toast('快速回血');
  }
  hooks.sfx('smoke');
}

function loseTarget(m) {
  m.target = null; m.path = null;
  if (m.state === 'attack' || m.state === 'chase') m.state = MT[m.type].seeker ? 'seek' : 'patrol';
}

// ---------- 怪物 ----------
const SPECIAL_TIP = {
  burner: '火甲虫：走过的地方会烧断菌丝，优先打掉它',
  thunder: '雷角甲：会往附近的菌丝上落雷（地上先出现黄圈），连劈好几段，还会麻痹地上菇',
  acid: '腐蚀史莱姆：走过的地方留下酸液，泡在里面的菌丝会被腐蚀断，地上菇也会掉血',
  slash: '刃螳螂：会对着菌丝直线冲刺（先亮出红线），冲过的菌丝全部斩断',
};

function spawnMonster(type, at, wave) {
  const S = G.S, mt = MT[type], diff = S.cfg.diff;
  if (!mt.boss && S.monsters.length >= 120) return null; // 同屏上限，避免手机卡顿
  const key = mt.special || (mt.burn ? 'burner' : null);
  if (key) { G.seenSpecial = G.seenSpecial || {}; if (!G.seenSpecial[key]) { G.seenSpecial[key] = true; setTimeout(() => hooks.toast('新敌人 · ' + SPECIAL_TIP[key], 6), 2500); } }
  const core = S.core;
  const hp = mt.hp * diff * S.cfg.sm.hpMul * (wave ? S.cfg.sm.waveHpMul : 1) * (mt.boss && S.cfg.bossHpMul ? S.cfg.bossHpMul : 1);
  const m = { baseHp: hp, type, x: 0, y: 0, hp, maxHp: hp, bite: mt.bite * (1 + (diff - 1) * 0.8), state: 'patrol', loop: null, li: 0, dir: R() < 0.5 ? 1 : -1,
    path: null, wait: 0, noticeT: R() * 0.5, anim: R() * 2, face: 1, stun: 0, target: null, biteT: 0, repath: 0 };
  // 词缀：第 3 关起部分怪物带疾行 / 厚甲 / 再生
  if (!mt.boss && S.cfg.n >= 3 && R() < 0.06 + 0.025 * S.cfg.n) { m.affix = ['fast', 'armor', 'regen'][Math.floor(R() * 3)]; m.hp *= 1.3; m.maxHp = m.hp; }
  if (at) {
    m.x = at.x + (R() - 0.5) * 1.2; m.y = at.y + 0.6 + R() * 0.6;
    m.state = mt.boss ? 'hunt' : mt.seeker ? 'seek' : 'patrol'; m.repath = R();
    S.monsters.push(m);
    return m;
  }
  if (mt.seeker || mt.boss) {
    for (let t = 0; t < 300; t++) {
      const e = Math.floor(R() * 4), r = 3 + Math.floor(R() * (W - 6)), d = 3 + Math.floor(R() * 3);
      const x = e === 0 ? d : e === 1 ? W - 1 - d : r, y = e === 2 ? d : e === 3 ? H - 1 - d : r;
      if (blocked(S.map[y * W + x]) || S.lit[y * W + x]) continue;
      if (core && Math.hypot(x - core.x, y - core.y) < 15) continue;
      m.x = x + 0.5; m.y = y + 0.5; m.state = mt.boss ? 'hunt' : 'seek'; m.repath = R();
      S.monsters.push(m);
      return m;
    }
    return null;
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
    let best = null;
    for (let t = 0; t < 80; t++) {
      const x = 3 + Math.floor(R() * (W - 6)), y = 3 + Math.floor(R() * (H - 6));
      if (blocked(S.map[y * W + x]) || S.lit[y * W + x]) continue;
      if (core && Math.hypot(x - core.x, y - core.y) < 14) continue;
      best = [x, y]; break;
    }
    if (!best) return null;
    m.x = best[0] + 0.5; m.y = best[1] + 0.5;
  }
  S.monsters.push(m);
  return m;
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

function wander(m, sp, dt) {
  const S = G.S;
  if (m.loop) {
    const p = m.loop[m.li];
    if (moveTo(m, p[0] + 0.5, p[1] + 0.5, sp * 0.7, dt)) m.li = (m.li + m.dir + m.loop.length) % m.loop.length;
    return;
  }
  if (!m.path || !m.path.length) {
    m.wait -= dt;
    if (m.wait <= 0) {
      m.wait = 1 + R() * 2.5;
      const tx = m.x + (R() - 0.5) * 20, ty = m.y + (R() - 0.5) * 20;
      if (inMap(Math.floor(tx), Math.floor(ty)) && !blocked(S.map[Math.floor(ty) * W + Math.floor(tx)])) m.path = findPath(S.map, m.x, m.y, tx, ty) || [];
    }
  } else moveAlong(m, sp * 0.6, dt);
}

function goChase(m, s) {
  m.target = s; m.state = 'chase';
  m.path = findPath(G.S.map, m.x, m.y, s.x, s.y) || [];
  m.path.push([s.x, s.y]);
}

// dotDt：持续伤害这一帧的时长（命中类不传）。蚀甲：持续伤害每累计 1 秒扣霜甲虫 1 层冰甲
function damageMon(m, d, dotDt) {
  const P = G.P;
  if (m.affix === 'armor') d *= 0.6;
  if (m.confT > 0 && P.confVuln > 0) d *= 1 + P.confVuln; // 迷雾：被迷失的敌人受伤更多
  if (m.armor > 0) {
    d *= VARIANTS.frost.armorMul;
    if (dotDt && P.etch) {
      m.etchT = (m.etchT || 0) + dotDt;
      if (m.etchT >= 1) { m.etchT -= 1; if (--m.armor <= 0) breakArmor(m); }
    }
  }
  m.hp -= d;
  if (m.hp <= 0 && !m.dead) killMonster(m);
}

function killMonster(m) {
  const S = G.S, mt = MT[m.type];
  m.dead = true;
  if (m.v !== 'hatchling') G.P.kills++;
  burst(m.x, m.y, '#e0c0ff', 14);
  variantDeath(m);
  hooks.sfx('kill');
  if (mt.elite || mt.boss) grantSkill('random');
  if (mt.boss) { G.bossDown = true; S.boss = null; }
  const cn = mt.nut * (m.nutMul || 1);
  S.foods.push({ type: 'corpse', spr: m.type + '_dead', name: (m.v ? VARIANTS[m.v] ? VARIANTS[m.v].name : '小蕈甲' : mt.name) + '尸体', x: m.x, y: m.y, nut: cn, max: cn, rate: 1.2, r: 0.6, anchor: -1, seen: true, sparkT: 0, buf: 0 });
  if (G.P.cordyceps && !mt.boss && m.v !== 'hatchling') {
    const tx = Math.floor(m.x), ty = Math.floor(m.y);
    if (inMap(tx, ty) && !blocked(S.map[ty * W + tx])) {
      const n = addNode(tx + 0.5, ty + 0.5, -1);
      addShroom('receiver', n, true);
      inRange(m.x, m.y, 3, o => { if (!MT[o.type].boss) o.stun = 2; });
      // 3 格内有菌丝就免费长一根过去接上
      const t = nearestNode(n.x, n.y, 3.2, q => q !== n);
      if (t) {
        const d = Math.hypot(t.x - n.x, t.y - n.y);
        if (d <= 1) linkNodes(n, t);
        else S.branches.push({ last: n.i, x: n.x, y: n.y, dx: (t.x - n.x) / d, dy: (t.y - n.y) / d, remain: d, acc: 0, target: t.i });
      }
    }
  }
}

// ---------- 第二批：四季变种 ----------
function variantTip(id) {
  G.seenSpecial = G.seenSpecial || {};
  if (G.seenSpecial['v_' + id]) return;
  G.seenSpecial['v_' + id] = true;
  setTimeout(() => hooks.toast(VARIANTS[id].tip, 7), 1500);
}
function makeVariant(m, id) {
  m.v = id;
  if (id === 'frost') m.armor = VARIANTS.frost.armor;
  if (id === 'thief') { m.state = 'thief'; m.loop = null; m.path = null; m.carry = null; m.food = null; m.exit = null; }
  variantTip(id);
  return m;
}
function breakArmor(m) {
  m.armor = 0;
  for (let i = 0; i < 16; i++) { const a = R() * 6.28, sp = 0.8 + R() * 1.6; G.S.parts.push({ x: m.x, y: m.y - 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6, max: 0.6, col: i % 2 ? '#e0f2fe' : '#7dd3fc', size: 2 }); }
  floater(m.x, m.y - 1.2, '破甲！', '#bae6fd', 1.2);
}
// 附近 r 格（方格）内有没有水
function nearWater(x, y, r) {
  const S = G.S, tx = Math.floor(x), ty = Math.floor(y);
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inMap(tx + dx, ty + dy) && S.map[(ty + dy) * W + tx + dx] === T.WATER) return true;
  return false;
}
function variantDeath(m) {
  const S = G.S;
  if (m.v === 'hatch') {
    const V = VARIANTS.hatch;
    for (let k = 0; k < V.kids; k++) {
      const c = spawnMonster(m.type, { x: m.x + (k - 0.5) * 0.6, y: m.y - 0.6 });
      if (!c) break; // 同屏上限
      if (c.affix) c.affix = null;
      c.v = 'hatchling'; c.hp = c.maxHp = m.baseHp * V.kidHp; c.nutMul = V.kidNut; c.size = V.kidSize;
    }
    burst(m.x, m.y, '#f9a8d4', 10);
  } else if (m.v === 'scorch') {
    const V = VARIANTS.scorch;
    if (nearWater(m.x, m.y, V.wetR)) { for (let i = 0; i < 10; i++) S.parts.push({ x: m.x + (R() - 0.5) * 0.6, y: m.y - 0.2, vx: (R() - 0.5) * 0.4, vy: -0.6 - R() * 0.5, life: 0.9, max: 0.9, col: '#e2e8f0', size: 2 }); }
    else S.fires.push({ x: m.x, y: m.y, t: V.fireT });
  } else if (m.v === 'thief') {
    if (m.carry) { const f = m.carry; f.x = m.x; f.y = m.y; f.anchor = -1; f.seen = true; f.thief = null; S.foods.push(f); m.carry = null; floater(m.x, m.y - 1, f.name + '掉回来了', '#fde68a', 1.5); }
    if (m.food) m.food.thief = null;
  }
}
// 焦壳甲虫留下的火：持续烧断范围内的菌丝（不烧本体和地上菇脚下那一段）
function updateFires(dt) {
  const S = G.S, r = VARIANTS.scorch.fireR;
  if (!S.fires.length) return;
  for (const f of S.fires) {
    f.t -= dt;
    const burnable = z => z.i !== 0 && !(z.shroom && z.shroom.alive); // 本体和地上菇脚下那一段不烧
    for (let q = nearestNode(f.x, f.y, r, burnable); q; q = nearestNode(f.x, f.y, r, burnable)) killNode(q, 'fire');
    if (R() < 0.6) S.parts.push({ x: f.x + (R() - 0.5) * r * 1.6, y: f.y + (R() - 0.5) * r * 1.2, vx: 0, vy: -0.9, life: 0.5, max: 0.5, col: R() < 0.5 ? '#fb923c' : '#fde047', size: 2 });
  }
  S.fires = S.fires.filter(f => f.t > 0);
}
// 搬粮小鬼：按时间从地图边上来，同时最多 2 只
function updateThiefSpawn(dt) {
  const S = G.S, th = S.cfg.thief;
  if (!th) return;
  S.thiefT -= dt;
  if (S.thiefT > 0) return;
  S.thiefT = th.every;
  if (S.monsters.filter(m => m.v === 'thief' && !m.dead).length >= th.max) return;
  const m = spawnMonster('ant');
  if (!m) return;
  const p = edgeSpot(m.x, m.y);
  if (p) { m.x = p[0]; m.y = p[1]; }
  makeVariant(m, 'thief');
}
// 离 (x, y) 最近的地图边缘空地（贴着外圈密林）
function edgeSpot(x, y) {
  const S = G.S;
  let best = null, bd = 1e9;
  for (let k = 2; k < W - 2; k++) for (const [ex, ey] of [[2, k], [W - 3, k], [k, 2], [k, H - 3]]) {
    if (blocked(S.map[ey * W + ex])) continue;
    const d = Math.hypot(ex + 0.5 - x, ey + 0.5 - y);
    if (d < bd) { bd = d; best = [ex + 0.5, ey + 0.5]; }
  }
  return best;
}
function stealable(f) { return !f.dead && f.nut > 0 && f.anchor < 0 && f.type !== 'bigLog' && f.spr !== 'bigLog' && (!f.thief || f.thief.dead); }
function updateThief(m, sp, dt) {
  const S = G.S, V = VARIANTS.thief;
  if (m.carry) {
    if (!m.exit) { m.exit = edgeSpot(m.x, m.y); m.path = m.exit && findPath(S.map, m.x, m.y, m.exit[0], m.exit[1]); if (m.path) m.path.push(m.exit); }
    if (!m.path) { m.exit = null; wander(m, sp, dt); return; }
    if (moveAlong(m, sp * V.carrySpd, dt)) {
      // 跑出地图：食物没了
      hooks.toast('搬粮小鬼把' + m.carry.name + '搬走了', 2.5);
      m.carry = null; m.dead = true;
    }
    return;
  }
  // 目标食物被吃、被菌丝够到了，就换一个
  if (m.food && (!stealable(m.food) && m.food.thief !== m || m.food.anchor >= 0 || m.food.dead || !S.foods.includes(m.food))) { if (m.food.thief === m) m.food.thief = null; m.food = null; m.path = null; }
  if (!m.food) {
    m.repath -= dt;
    if (m.repath > 0) { wander(m, sp, dt); return; }
    m.repath = 1;
    let best = null, bd = 1e9;
    for (const f of S.foods) { if (!stealable(f)) continue; const d = Math.hypot(f.x - m.x, f.y - m.y); if (d < bd) { bd = d; best = f; } }
    if (!best) { wander(m, sp, dt); return; }
    const path = findPath(S.map, m.x, m.y, best.x, best.y);
    if (!path) { wander(m, sp, dt); return; }
    m.food = best; best.thief = m; m.path = path; m.path.push([best.x, best.y]);
  }
  if (moveAlong(m, sp, dt) || Math.hypot(m.food.x - m.x, m.food.y - m.y) < 0.5) {
    const f = m.food, k = S.foods.indexOf(f);
    if (k >= 0) S.foods.splice(k, 1);
    m.carry = f; m.food = null; m.path = null; m.exit = null;
  }
}

function updateMonster(m, dt) {
  const S = G.S, P = G.P, mt = MT[m.type];
  m.anim += dt;
  if (m.burnT > 0) { m.burnT -= dt; damageMon(m, m.burnDps * dt, dt); if (m.dead) return; }
  if (m.poisonT > 0) {
    m.poisonT -= dt; damageMon(m, (m.poisonDps || 2) * dt, dt); if (m.dead) return;
    if (m.poisonT <= 0) m.poisonDps = 0; // 毒过期就清零，下次中毒按新的数值算
  }
  if (m.stun > 0) { m.stun -= dt; return; }
  let spMul = m.affix === 'fast' ? 1.5 : 1;
  if (m.affix === 'regen') m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.04 * dt);
  if (P.coreSlow && Math.hypot(m.x - S.core.x, m.y - S.core.y) < 3) spMul *= 0.6;
  if (m.slowT > 0) { m.slowT -= dt; spMul *= S.cfg.sm.iceMul === 1 ? 0.55 - 0.1 * P.el.ice : 1 - (0.45 + 0.1 * P.el.ice) * S.cfg.sm.iceMul; }
  if (m.rootT > 0) { m.rootT -= dt; spMul = 0; }
  if (P.mat && onMat(m.x, m.y)) {
    spMul *= 0.75;
    if (P.matDot) { damageMon(m, P.matDot * dt, dt); if (m.dead) return; }
    if (mt.seeker) { const k = Math.floor(m.y) * W + Math.floor(m.x); S.mat[k] = Math.max(0, S.mat[k] - 0.5 * dt); }
  }
  const sp = mt.speed * spMul * S.cfg.sm.spdMul * (S.drought > 0 ? S.cfg.sm.droughtSpd : 1) * (S.blizzard > 0 ? EXTREME.winter.spdMul : 1);

  // 火甲虫：走过的地方烧断菌丝
  if (mt.burn) { const n = nearestNode(m.x, m.y, 0.6); if (n && n.i !== 0) killNode(n, 'fire'); }
  // 雷角甲：往附近菌丝落雷
  if (mt.special === 'thunder' && !S.hidden) {
    m.zapT = (m.zapT ?? 3 + R() * 3) - dt;
    if (m.zapT <= 0) {
      m.zapT = 7;
      const n = nearestNode(m.x, m.y, 5, q => q.i !== 0);
      if (n) S.strikes.push({ node: n.i, x: n.x, y: n.y, t: 1, src: m });
    }
  }
  // 腐蚀史莱姆：留下酸液
  if (mt.special === 'acid') {
    const k = Math.floor(m.y) * W + Math.floor(m.x);
    if (S.acid[k] < 9.5) { S.acid[k] = 10; S.acidTiles.add(k); }
  }
  // 刃螳螂：蓄力后直线冲刺，斩断经过的菌丝
  if (mt.special === 'slash') {
    if (m.dash) {
      const d = m.dash;
      if (d.wind > 0) { d.wind -= dt; return; }
      const v = 8 * dt;
      const nx = m.x + d.dx * v, ny = m.y + d.dy * v;
      if (d.left <= 0 || !inMap(Math.floor(nx), Math.floor(ny)) || blocked(S.map[Math.floor(ny) * W + Math.floor(nx)])) { m.dash = null; m.path = null; m.repath = 0; return; }
      m.x = nx; m.y = ny; d.left -= v; m.face = d.dx > 0 ? 1 : -1;
      for (let q = nearestNode(m.x, m.y, 0.55, z => z.i !== 0); q; q = nearestNode(m.x, m.y, 0.55, z => z.i !== 0)) killNode(q, 'slash');
      return;
    }
    if (!S.hidden && !(m.confT > 0) && !(m.rootT > 0)) {
      m.dashCd = (m.dashCd ?? 2 + R() * 3) - dt;
      if (m.dashCd <= 0) {
        const n = nearestNode(m.x, m.y, 6, q => q.i !== 0);
        if (n) {
          const dx = n.x - m.x, dy = n.y - m.y, l = Math.hypot(dx, dy) || 1;
          m.dash = { dx: dx / l, dy: dy / l, left: Math.max(4, l + 2.5), wind: 0.6, x0: m.x, y0: m.y };
          m.dashCd = 5.5;
          return;
        }
        m.dashCd = 1;
      }
    }
  }

  // 致幻：乱走，不攻击
  if (m.confT > 0) { m.confT -= dt; m.path = null; m.wait = 0; m.dash = null; wander(m, sp, dt); return; }
  if (m.v === 'thief') { updateThief(m, sp, dt); return; }
  if (m.plague && updatePlague(m, sp, dt)) return;

  if (mt.boss) {
    m.skillT = (m.skillT ?? 6) - dt;
    if (mt.skill === 'summon' && m.skillT <= 0) {
      m.skillT = 9;
      for (let i = 0; i < 3; i++) {
        const c = spawnMonster('fbeetle');
        if (c) { c.x = m.x + (R() - 0.5) * 2; c.y = m.y + (R() - 0.5) * 2; }
      }
      burst(m.x, m.y, '#d8b4fe', 14);
    }
    if (mt.skill === 'swamp') {
      const k = Math.floor(m.y) * W + Math.floor(m.x);
      for (const kk of [k, k + 1, k - 1, k + W, k - W]) if (kk >= 0 && kk < W * H && !blocked(S.map[kk])) { if (S.acid[kk] < 9) { S.acid[kk] = 10; S.acidTiles.add(kk); } }
      const frac = m.hp / m.maxHp;
      m.splits = m.splits || 0;
      if ((frac < 0.66 && m.splits < 1) || (frac < 0.33 && m.splits < 2)) {
        m.splits++;
        for (let i = 0; i < 3; i++) { const c = spawnMonster('fslug'); if (c) { c.x = m.x + (R() - 0.5) * 2; c.y = m.y + (R() - 0.5) * 2; } }
        hooks.toast(mt.name + '分裂了！', 2.5);
      }
    }
    if (mt.skill === 'quake' && m.skillT <= 0) {
      m.skillT = 10;
      for (const s of S.shrooms) if (s.alive && Math.hypot(s.x - m.x, s.y - m.y) < 4) { s.stunT = 2.5; damageStruct(s, 10, m); }
      S.quakes = S.quakes || [];
      S.quakes.push({ x: m.x, y: m.y, t: 0.6 });
      hooks.buzz(120); hooks.sfx('wave');
    }
    m.repath -= dt;
    const tgt = targetable(m.target) ? m.target : pickTarget(m, 999);
    m.target = tgt;
    if (!tgt) { wander(m, sp, dt); return; }
    if (Math.hypot(tgt.x - m.x, tgt.y - m.y) < 1) { m.biteT -= dt; if (m.biteT <= 0) { m.biteT = mt.biteCd; damageStruct(tgt, m.bite, m); } return; }
    if (m.repath <= 0 || !m.path || !m.path.length) { m.repath = 2; m.path = findPath(S.map, m.x, m.y, tgt.x, tgt.y) || []; m.path.push([tgt.x, tgt.y]); }
    moveAlong(m, sp, dt);
    for (const s of S.shrooms) if (s.alive && s !== tgt && Math.hypot(s.x - m.x, s.y - m.y) < 0.8) damageStruct(s, 20 * dt, m); // 践踏
    return;
  }

  switch (m.state) {
    case 'march': {
      if (moveAlong(m, sp * 1.1, dt)) { m.dead = true; break; }
      for (const s of structures()) {
        if (!s.alive || s.type === 'trap' || Math.hypot(s.x - m.x, s.y - m.y) > 0.7) continue;
        if (!m.trampled) m.trampled = new Set();
        if (!m.trampled.has(s)) { m.trampled.add(s); damageStruct(s, 8, m); }
      }
      break;
    }
    case 'seek': {
      if (S.hidden) { wander(m, sp, dt); break; }
      m.repath -= dt;
      if (m.repath <= 0 || !targetable(m.target)) {
        m.repath = 1.5;
        const s = pickTarget(m, 999);
        if (!s) { wander(m, sp, dt); break; }
        if (s !== m.target || !m.path) { m.target = s; m.path = findPath(S.map, m.x, m.y, s.x, s.y) || []; m.path.push([s.x, s.y]); }
      }
      if (moveAlong(m, sp, dt) && m.target && Math.hypot(m.target.x - m.x, m.target.y - m.y) < 0.8) { m.state = 'attack'; m.biteT = 0.3; }
      break;
    }
    case 'patrol': {
      m.noticeT -= dt;
      if (m.noticeT <= 0 && !S.hidden) {
        m.noticeT = 0.5;
        const s = pickTarget(m, mt.sense);
        if (s) {
          const d = Math.hypot(s.x - m.x, s.y - m.y);
          const tr = TT[s.type] && TT[s.type].taunt;
          const p = tr && d < tr ? 1 : 1.3 * mt.notice * (1 - P.stealth) * (s.core ? 1.2 : 1) * (S.rain > 0 ? 0.7 : 1) * (1 - d / mt.sense * 0.5);
          if (R() < p) { goChase(m, s); break; }
        }
      }
      wander(m, sp, dt);
      break;
    }
    case 'chase':
      if (!targetable(m.target)) { loseTarget(m); break; }
      if (moveAlong(m, sp, dt) || Math.hypot(m.target.x - m.x, m.target.y - m.y) < 0.8) {
        if (Math.hypot(m.target.x - m.x, m.target.y - m.y) < 0.8) { m.state = 'attack'; m.biteT = 0.3; }
        else m.path = [[m.target.x, m.target.y]];
      }
      break;
    case 'attack': {
      if (!targetable(m.target)) {
        // 换一个附近的目标，没有就回去
        const s = pickTarget(m, 6);
        if (s) goChase(m, s); else loseTarget(m);
        break;
      }
      if (Math.hypot(m.target.x - m.x, m.target.y - m.y) > 0.9) { moveTo(m, m.target.x, m.target.y, sp, dt); break; }
      m.biteT -= dt;
      if (m.biteT <= 0) { m.biteT = mt.biteCd; damageStruct(m.target, m.bite, m); }
      break;
    }
    default: wander(m, sp, dt);
  }
}

// ---------- 菌毯 ----------
function onMat(x, y) {
  const S = G.S, tx = Math.floor(x), ty = Math.floor(y);
  return inMap(tx, ty) && S.mat[ty * W + tx] >= 1;
}
function updateMat(dt) {
  const S = G.S, P = G.P;
  if (!P.mat) return;
  S.matT += dt;
  if (S.matT < 0.25) return;
  const step = S.matT;
  S.matT = 0;
  const ci = Math.floor(S.core.y) * W + Math.floor(S.core.x);
  S.mat[ci] = 1;
  const M = S.mat, full = k => M[k] >= 1;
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
  S.matCount = count;
  const d = matImg.data;
  for (let k = 0; k < W * H; k++) { d[k * 4] = 222; d[k * 4 + 1] = 240; d[k * 4 + 2] = 214; d[k * 4 + 3] = M[k] >= 1 ? 95 : M[k] * 55; }
  matCtx.putImageData(matImg, 0, 0);
}

// ---------- 虫巢 ----------
function placeHives() {
  const S = G.S, n = S.cfg.hives;
  S.hives = [];
  for (let t = 0; t < 3000 && S.hives.length < n; t++) {
    const x = 5 + Math.floor(R() * (W - 10)), y = 5 + Math.floor(R() * (H - 10));
    const k = y * W + x;
    if (blocked(S.map[k]) || S.map[k] === T.PATH) continue;
    const minSite = t < 1500 ? 20 : t < 2500 ? 16 : 12; // 出生点尽量远离虫巢
    if (S.sites.some(st => Math.hypot(st.x - x, st.y - y) < minSite)) continue;
    if (S.hives.some(h => Math.hypot(h.x - x - 0.5, h.y - y - 0.5) < 10)) continue;
    S.hives.push({ hive: true, x: x + 0.5, y: y + 0.5, hp: S.cfg.hiveHp, maxHp: S.cfg.hiveHp, alive: true, spawnT: 2 + R() * 10, guardT: 0, buf: 0, bufT: 0, touched: false });
    reveal(x + 0.5, y + 0.5, 2.5);
  }
}

function damageHive(h, d) {
  if (!h.alive) return;
  h.hp -= d; h.hurtT = 0.2;
  if (h.hp <= 0) killHive(h);
}

function killHive(h) {
  const S = G.S, P = G.P;
  h.alive = false;
  P.hivesKilled = (P.hivesKilled || 0) + 1;
  P.nutri += 40 * P.nutriMul;
  S.foods.push({ type: 'corpse', spr: 'bigLog', name: '虫巢残骸', x: h.x, y: h.y, nut: 200, max: 200, rate: 1.5, r: 0.9, anchor: -1, seen: true, sparkT: 0, buf: 0 });
  burst(h.x, h.y, '#fca5a5', 30); burst(h.x, h.y, '#fde68a', 20);
  hooks.sfx('win'); hooks.buzz(150);
  const left = S.hives.filter(x => x.alive).length;
  hooks.toast(left ? `摧毁了一个虫巢！还剩 ${left} 个` : '所有虫巢都被摧毁了！这片森林是你的了', 4);
}

function updateHives(dt) {
  const S = G.S, P = G.P, i = S.cfg.n - 1;
  for (const h of S.hives) {
    if (!h.alive) continue;
    if (h.hurtT > 0) h.hurtT -= dt;
    // 菌丝贴上去就开始分解虫巢，分解下来的营养沿菌丝送回
    let touch = 0, near = null;
    for (let ty = Math.floor(h.y - 1.4); ty <= h.y + 1.4; ty++) for (let tx = Math.floor(h.x - 1.4); tx <= h.x + 1.4; tx++) {
      if (!inMap(tx, ty)) continue;
      for (const k of S.grid[ty * W + tx]) { const n = S.nodes[k]; if (live(n) && Math.hypot(n.x - h.x, n.y - h.y) < 1.4) { touch++; near = n; } }
    }
    // 菌丝伤不了虫巢，只会惊动它派出护卫；虫巢只能靠攻击型地上菇打掉
    if (touch) {
      if (!h.touched) { h.touched = true; hooks.toast('菌丝碰到了虫巢！菌丝伤不了它，要靠孢子射手等地上菇来打', 4); }
      if (!S.hidden) { h.guardT -= dt; if (h.guardT <= 0) { h.guardT = 12; for (let k = 0; k < scaleCount(2 + Math.floor(i / 3), S.cfg.sm.countMul); k++) spawnMonster(k % 3 === 2 && i >= 3 ? 'fslug' : 'fbeetle', h); } }
    }
    if (!h.alive) continue;
    // 开局 1 分钟后，虫巢定时放出一小批虫子满地图找蘑菇（潜伏期里它们找不到，只会乱逛）
    if (S.time >= 60 && !(S.cfg.graceHive === false && S.time < S.grace)) { // 第 15 关起潜伏期里不放虫
      h.spawnT -= dt;
      if (h.spawnT <= 0) {
        h.spawnT = S.cfg.hiveEvery;
        const mine = S.monsters.filter(m => m.home === h && !m.dead).length;
        if (mine < 4 + i) {
          h.pulse = 1;
          let fb = 1 + Math.floor(i / 3), fs = i >= 3 ? 1 + Math.floor(i / 6) : 0;
          if (S.hidden) { fb = 1; fs = 0; }
          fb = scaleCount(fb, S.cfg.sm.countMul); fs = scaleCount(fs, S.cfg.sm.countMul);
          const mark = m => { if (m) m.home = h; };
          for (let k = 0; k < fb; k++) mark(spawnMonster('fbeetle', h));
          for (let k = 0; k < fs; k++) mark(spawnMonster('fslug', h));
          if (i >= 10 && !S.hidden) mark(spawnMonster(['burner', 'thunder', 'acid', 'slasher'][Math.floor(R() * Math.min(4, i - 9))], h));
        }
      }
    }
    if (h.pulse > 0) h.pulse -= dt;
  }
}

// ---------- 阶段与事件 ----------
export const PHASES = [
  { name: '探索', tip: '探索：潜伏期，怪物发现不了你。摸清周围，找到食物' },
  { name: '扩张', tip: '扩张：抓紧铺菌丝、升级，在要害处种好地上菇' },
  { name: '对抗', tip: '对抗：潜伏期结束！怪物开始寻找地面上的蘑菇' },
  { name: '称霸', tip: '称霸：最后的考验，撑到时间结束' },
];
export function phaseOf(S) {
  if (S.time < S.grace * 0.5) return 0;
  if (S.time < S.grace) return 1;
  return S.time < S.cfg.dur * 0.85 ? 2 : 3;
}

const EVENT_NAME = { wave: '噬菌虫潮', march: '小鬼行军', drought: '干旱', mole: '地下怪物', supply: '大树倒下', boss: 'Boss 来袭', plague: '虫灾' };
export function nextEvent() {
  const S = G && G.S;
  if (!S) return null;
  const e = S.cfg.events[S.ei];
  if (!e) return null;
  return { name: e.type === 'elite' ? MT[e.kind].name + '来袭' : e.x === 'heatwave' ? '热浪' : EVENT_NAME[e.type], in: e.t - S.time };
}

function updateEvents(dt) {
  const S = G.S, ev = S.cfg.events;
  const ph = phaseOf(S);
  if (ph !== S.phaseI) { S.phaseI = ph; hooks.toast('第 ' + (ph + 1) + ' 阶段 · ' + PHASES[ph].tip, 4); if (ph > 0) hooks.sfx('level'); }
  const e = ev[S.ei];
  if (e && !S.warned && S.time >= e.t - 6 && e.type !== 'supply' && !e.x) {
    S.warned = true;
    const warn = { wave: '远处传来窸窣声……一群噬菌虫正循着气味爬来', march: '远处传来整齐的脚步声，小鬼们要行军穿过森林', drought: '空气越来越干，干旱要来了', mole: '地面在颤动……地下有东西在拱土，它会破坏菌丝', elite: '有个大家伙闻到了你的味道', boss: '整片森林都在震动……' }[e.type];
    if (warn) { hooks.toast(warn, 4); hooks.sfx('wave'); hooks.buzz(100); }
  }
  // 极端天气：提前 10 秒单独提示（不占普通事件的 6 秒提示）
  for (const x of ev) if (x.x && !x.xWarned && S.time >= x.t - EXTREME.warn && S.time < x.t) {
    x.xWarned = true;
    hooks.toast(x.x === 'heatwave' ? Math.round(x.t - S.time) + ' 秒后热浪：干旱 ' + x.dur + ' 秒，还有一群火甲虫' : Math.round(x.t - S.time) + ' 秒后虫灾：一群蕈甲会冲着地上的食物来', 5);
    hooks.sfx('wave'); hooks.buzz(100);
  }
  if (e && S.time >= e.t) { S.ei++; S.warned = false; runEvent(e); }
  if (S.drought > 0) { S.drought -= dt; if (S.drought <= 0) { S.heat = 0; hooks.toast('干旱结束了'); } }
  updateFrost(dt);
  if (S.moleLeft > 0) { S.moleT -= dt; if (S.moleT <= 0) { S.moleT = 6; S.moleLeft--; startMole(); } }
  // 落雷：1 秒预警后沿菌丝连劈 5 段，麻痹附近地上菇
  for (const st of S.strikes) {
    st.t -= dt;
    if (st.t <= 0 && !st.done) {
      st.done = true;
      const start = S.nodes[st.node];
      if (live(start)) {
        const q = [start], hit = [];
        while (q.length && hit.length < 5) {
          const n = q.shift();
          if (!live(n) || n.i === 0 || hit.includes(n)) continue;
          hit.push(n);
          for (const k of [n.parent, ...n.children]) if (k >= 0) q.push(S.nodes[k]);
        }
        st.path = hit.map(n => [n.x, n.y]);
        for (const n of hit) killNode(n, 'thunder');
      }
      for (const sh of S.shrooms) if (sh.alive && Math.hypot(sh.x - st.x, sh.y - st.y) < 2) { sh.stunT = 3; damageStruct(sh, 6); }
      if (Math.hypot(S.core.x - st.x, S.core.y - st.y) < 1.5) damageCore(6);
      burst(st.x, st.y, '#fde047', 16);
      hooks.sfx('kill'); hooks.buzz(60);
    }
  }
  S.strikes = S.strikes.filter(st => st.t > -0.35);
  // 酸液：泡在里面的菌丝 2.5 秒后断，地上菇持续掉血
  for (const k of S.acidTiles) {
    S.acid[k] -= dt;
    if (S.acid[k] <= 0) { S.acid[k] = 0; S.acidTiles.delete(k); continue; }
    for (const i of [...S.grid[k]]) {
      const n = S.nodes[i];
      if (!live(n) || n.i === 0) continue;
      n.acidT = (n.acidT || 0) + dt;
      if (n.acidT > 2.5) killNode(n, 'acid');
    }
  }
  for (const sh of S.shrooms) if (sh.alive && S.acid[Math.floor(sh.y) * W + Math.floor(sh.x)] > 0) damageStruct(sh, 4 * dt);
  for (const mo of S.moles) {
    mo.t -= dt;
    if (mo.t <= 0 && !mo.done) {
      mo.done = true;
      for (const n of S.nodes) if (live(n) && n.i !== 0 && Math.hypot(n.x - mo.x, n.y - mo.y) < 1.8) killNode(n, 'mole');
      burst(mo.x, mo.y, '#8a6a44', 22);
      hooks.buzz(80);
    }
  }
  S.moles = S.moles.filter(mo => mo.t > -0.6);
}

// 冬季霜冻：提前 10 秒提示，持续 20 秒；第 17 关起第 2 次霜冻变成暴风雪；春天的倒春寒也走这里
function updateFrost(dt) {
  const S = G.S, fr = S.cfg.frosts, sm = S.cfg.sm, BZ = EXTREME.winter;
  if (fr) {
    const ft = fr[S.fi], bz = S.fi === S.cfg.blizzard;
    if (ft != null && !S.frostWarned && S.time >= ft - sm.frostWarn) {
      S.frostWarned = true;
      if (bz) hooks.toast(Math.round(ft - S.time) + ' 秒后暴风雪：霜冻 ' + sm.frostDur * BZ.frostMul + ' 秒，菌丝和本体的视野 ' + BZ.sight + ' 格，怪物也变慢', 5);
      else hooks.toast(Math.round(ft - S.time) + ' 秒后霜冻：离本体和地上菇 ' + sm.frostR + ' 格外的菌丝会停止生长（光菇 ' + sm.frostGlowR + ' 格）', 4);
      hooks.sfx('wave'); hooks.buzz(60);
    }
    if (ft != null && S.time >= ft) {
      S.fi++; S.frostWarned = false;
      if (bz) { S.frost = S.blizzard = sm.frostDur * BZ.frostMul; S.lightDirty = true; hooks.toast('暴风雪！' + S.frost + ' 秒内看不远、菌丝停长，怪物也慢下来', 4); }
      else { S.frost = sm.frostDur; hooks.toast('霜冻！' + sm.frostDur + ' 秒内离地上菇太远的菌丝停止生长', 3); }
    }
  }
  if (S.snap && S.time >= S.snap.at) { S.frost = Math.max(S.frost, S.snap.dur); S.snap = null; hooks.toast('倒春寒！' + EXTREME.spring.frostDur + ' 秒内离地上菇太远的菌丝停止生长', 3); }
  if (S.blizzard > 0) { S.blizzard -= dt; if (S.blizzard <= 0) { S.blizzard = 0; S.lightDirty = true; } }
  if (S.frost > 0) { S.frost -= dt; if (S.frost <= 0) { S.frost = 0; hooks.toast('霜冻过去了'); } }
}
// 秋·虫灾：这群蕈甲先去吃地上的食物，吃完再找蘑菇
function updatePlague(m, sp, dt) {
  const S = G.S;
  if (m.eatT > 0) {
    m.eatT -= dt;
    if (m.eatT <= 0 && m.food) { const k = S.foods.indexOf(m.food); if (k >= 0) { S.foods.splice(k, 1); burst(m.food.x, m.food.y, '#a16207', 8); } m.food = null; }
    return true;
  }
  if (m.food && (m.food.dead || !S.foods.includes(m.food))) m.food = null;
  if (!m.food) {
    let best = null, bd = 1e9;
    for (const f of S.foods) { if (f.dead || f.eater && !f.eater.dead && f.eater !== m || f.thief && !f.thief.dead) continue; const d = Math.hypot(f.x - m.x, f.y - m.y); if (d < bd) { bd = d; best = f; } }
    const path = best && findPath(S.map, m.x, m.y, best.x, best.y);
    if (!path) { m.plague = false; m.state = 'seek'; return false; }
    m.food = best; best.eater = m; m.path = path; m.path.push([best.x, best.y]);
  }
  if (moveAlong(m, sp, dt) || Math.hypot(m.food.x - m.x, m.food.y - m.y) < 0.6) { m.eatT = EXTREME.autumn.eatT; m.path = null; }
  return true;
}

function runEvent(e) {
  const S = G.S;
  if (e.type === 'wave') {
    for (const [k, n] of [['fbeetle', e.fb || 0], ['fslug', e.fs || 0], ['fbig', e.fg || 0], ['burner', e.fire || 0], ['thunder', e.thunder || 0], ['acid', e.acid || 0], ['slasher', e.slash || 0]]) for (let i = 0; i < n; i++) spawnMonster(k, null, true);
    for (let i = 0; i < (e.vc || 0); i++) { const m = spawnMonster(VARIANTS[e.v].base, null, true); if (m) makeVariant(m, e.v); }
    const sp = [e.fire && '火甲虫', e.thunder && '雷角甲', e.acid && '腐蚀史莱姆', e.slash && '刃螳螂'].filter(Boolean);
    hooks.toast(sp.length ? '噬菌虫潮来了！里面有会破坏菌丝的' + sp.join('、') : '噬菌虫潮来了！红色箭头是它们的方向', 4);
    hooks.sfx('wave');
  } else if (e.type === 'march') startMarch(e.n);
  else if (e.type === 'drought') {
    S.drought = e.dur;
    if (e.x === 'heatwave') {
      S.heat = e.dur;
      for (let k = 0; k < e.burners; k++) spawnMonster('burner', null, true);
      hooks.toast('热浪！' + e.dur + ' 秒干旱，一群火甲虫冲过来了' + (S.wet ? '；离水 ' + S.cfg.sm.wetR + ' 格内不受干旱影响' : ''), 5);
    } else hooks.toast('干旱！' + e.dur + ' 秒内吸收减半、菌丝长得慢' + (S.wet ? '；离水 ' + S.cfg.sm.wetR + ' 格内不受影响' : ''), 4);
  }
  else if (e.type === 'plague') {
    for (let k = 0; k < e.n; k++) { const m = spawnMonster('fbeetle', null, true); if (m) { m.plague = true; m.state = 'plague'; } }
    hooks.toast('虫灾！一群蕈甲冲着地上的食物来了，吃完还会来找你', 5); hooks.sfx('wave');
  }
  else if (e.type === 'mole') { S.moleLeft = e.n; S.moleT = 0; }
  else if (e.type === 'elite') { spawnMonster(e.kind); hooks.toast(MT[e.kind].name + '来了！打倒它就能获得一项特殊能力', 4); hooks.sfx('wave'); }
  else if (e.type === 'supply') dropSupply();
  else if (e.type === 'boss') {
    if (!S.bossOut) {
      S.bossOut = true;
      // Boss 轮流出场，最后一关固定是森林守卫；重复出场时更强
      const kind = S.cfg.final ? 'boar' : ['queen', 'swamp', 'boar'][(S.cfg.n / 5 - 1) % 3];
      const m = spawnMonster(kind);
      if (m) S.boss = m;
      const tip = { queen: '会不断召唤蕈甲', swamp: '走过的地方留下酸液，血量降低时会分裂出噬菌蛞蝓', boar: '每隔一阵震地，让附近的地上菇麻痹' }[kind];
      hooks.toast('Boss 来了：' + MT[kind].name + '！' + tip + '。打倒它有丰厚奖励', 6);
    }
  }
}

// 地下怪物：在菌丝上出现预警圈，2.5 秒后拱翻一片菌丝
function startMole() {
  const S = G.S, c = S.core;
  const cand = S.nodes.filter(n => live(n) && n.i !== 0 && Math.hypot(n.x - c.x, n.y - c.y) > 2.5);
  if (!cand.length) return;
  const n = cand[Math.floor(R() * cand.length)];
  S.moles.push({ x: n.x, y: n.y, t: 2.5 });
}

// 行军：一队小鬼横穿地图，踩伤路上的地上菇
function startMarch(n) {
  const S = G.S, c = S.core, mt = MT.ant;
  const horiz = R() < 0.5, dir = R() < 0.5 ? 1 : -1, across = horiz ? c.y : c.x;
  for (let i = 0; i < n; i++) {
    const off = (i - n / 2) * 1.2 + (R() - 0.5) * 2;
    let sx, sy, tx, ty;
    if (horiz) { sy = ty = Math.max(3, Math.min(H - 4, across + off)); sx = dir > 0 ? 3 : W - 4; tx = dir > 0 ? W - 4 : 3; }
    else { sx = tx = Math.max(3, Math.min(W - 4, across + off)); sy = dir > 0 ? 3 : H - 4; ty = dir > 0 ? H - 4 : 3; }
    const path = findPath(S.map, sx, sy, tx, ty);
    if (!path) continue;
    const hp = mt.hp * S.cfg.diff * S.cfg.sm.hpMul;
    S.monsters.push({ type: 'ant', x: sx + 0.5, y: sy + 0.5, hp, maxHp: hp, bite: mt.bite, state: 'march', path, march: true,
      loop: null, li: 0, dir: 1, wait: 0, noticeT: 9, anim: R() * 2, face: 1, stun: i * 0.35, target: null, biteT: 0, repath: 0 });
  }
  hooks.toast('小鬼行军！它们会踩伤路上的地上菇', 4);
}

function dropSupply() {
  const S = G.S, c = S.core;
  for (let t = 0; t < 200; t++) {
    const a = R() * Math.PI * 2, d = 9 + R() * 10;
    const x = Math.floor(c.x + Math.cos(a) * d), y = Math.floor(c.y + Math.sin(a) * d);
    if (!inMap(x, y) || blocked(S.map[y * W + x])) continue;
    S.foods.push({ type: 'bigLog', spr: 'bigLog', name: '倒下的大树', x: x + 0.5, y: y + 0.5, nut: 160, max: 160, rate: 1.2, r: 0.9, anchor: -1, seen: true, sparkT: 0, buf: 0 });
    reveal(x + 0.5, y + 0.5, 2);
    S.lightDirty = true;
    S.ping = { x: x + 0.5, y: y + 0.5, t: 8 };
    hooks.toast('远处有一棵大树倒下了，那是一大块腐木（地图上闪烁的位置）', 4);
    return;
  }
}

// 出菇：免费在远处的菌丝上长出小蘑菇
function sproutFruit() {
  const S = G.S, c = S.core;
  const cand = S.nodes.filter(n => live(n) && !n.shroom && Math.hypot(n.x - c.x, n.y - c.y) >= 4 &&
    !S.shrooms.some(o => o.alive && Math.hypot(o.x - n.x, o.y - n.y) < 4));
  if (!cand.length) return;
  const n = cand[Math.floor(R() * cand.length)];
  addShroom('receiver', n, true);
  hooks.toast('菌丝上冒出了一朵小蘑菇');
}

function fairyRing() {
  const S = G.S, P = G.P, c = S.core;
  const n = 5 + P.ring, len = P.reach * 0.7, a0 = R() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * Math.PI * 2, r = rayEnd(c.x, c.y, Math.cos(a), Math.sin(a), len);
    if (r.len >= 0.5) S.branches.push({ last: 0, x: c.x, y: c.y, dx: Math.cos(a), dy: Math.sin(a), remain: r.len, acc: 0 });
  }
}

// ---------- 升级选择 ----------
export function pickUpgrades(k) {
  const P = G.P;
  const full = slotsUsed(P) >= slotMax(P);
  const pool = UPGRADES.filter(u => (P.taken[u.id] || 0) < u.max && (P.level >= (u.minLv || 0) || (P.mireStart && MIRE_UNLOCK.has(u.id))) && (!u.req || u.req(P)) &&
    (!isSpecial(u.id) || P.taken[u.id] || !full));
  const tagCount = {};
  for (const id in P.taken) if (TAG_OF[id]) tagCount[TAG_OF[id]] = (tagCount[TAG_OF[id]] || 0) + 1;
  if (G.strain) tagCount[G.strain.tag] = (tagCount[G.strain.tag] || 0) + 1;
  const weight = u => TAG_OF[u.id] ? 1 + 1.2 * (tagCount[TAG_OF[u.id]] || 0) + 0.8 * luckOf(P, u.id) : 1.4;
  const out = [];
  while (out.length < k && pool.length) {
    let sum = 0;
    for (const u of pool) sum += weight(u);
    let r = R() * sum, i = 0;
    for (; i < pool.length - 1; i++) { r -= weight(pool[i]); if (r <= 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  // 前 3 次升级：有“天生菌术”时必出一种还没有的毒雾、缠绕、致幻；否则还没有进攻菇时保证能选到一种（遵守等级门槛和学习条件）
  G.offerN = (G.offerN || 0) + 1;
  const ATTACK = P.mireStart ? ['t_fog', 't_bind', 't_halluc'] : ['t_shooter', 't_fog', 't_bind'];
  const missing = u => ATTACK.includes(u.id) && !P.taken[u.id] && (!u.req || u.req(P)) && (P.level >= (u.minLv || 0) || (P.mireStart && MIRE_UNLOCK.has(u.id)));
  if (G.offerN <= 3 && (P.mireStart || !hasAttack(P)) && !out.some(missing)) {
    const cand = UPGRADES.filter(missing);
    if (cand.length && out.length) out[out.length - 1] = cand[Math.floor(R() * cand.length)];
  }
  return out;
}

export function chooseUpgrade(u) {
  const P = G.P;
  u.apply(P);
  P.taken[u.id] = (P.taken[u.id] || 0) + 1;
  P.hp = Math.min(P.hp, P.maxHp);
  syncTowerHp();
  G.pendingLv--;
  G.S.lightDirty = true;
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
  if (S.gainAt) for (const [src, g] of S.gainAt) {
    g.t -= dt;
    if (g.t <= 0) { S.gainAt.delete(src); if (g.e >= 1) floater(src.x, src.y - 1.1, `+${fmt(g.e)} 经验  +${fmt(g.n)} 养分`, '#a7f3d0', 1.8); }
  }
  if (G.hurtT > 0) G.hurtT -= dt;
  if (P.invulT > 0) P.invulT -= dt;
  for (const k in S.cd) if (S.cd[k] > 0) S.cd[k] -= dt;
  if (S.hideT > 0) S.hideT -= dt;
  if (S.fakeT > 0) S.fakeT -= dt;
  if (S.healT > 0) { S.healT -= dt; heal(P.maxHp * (0.08 + 0.03 * ((P.act.heal || 1) - 1)) * dt); }
  const wasHidden = S.hidden;
  S.hidden = S.time < S.grace || S.hideT > 0;
  if (wasHidden && !S.hidden && S.time >= S.grace && S.time - dt < S.grace) { hooks.toast('潜伏期结束！怪物开始寻找地面上的蘑菇', 4); hooks.sfx('wave'); }
  if (P.dew && !P.shield) { P.shieldT -= dt; if (P.shieldT <= 0) P.shield = true; }

  heal(P.regen * dt);
  // 土壤：本体脚下直接吸收，不用运输
  if (!dryAt(S.core.x, S.core.y)) {
    heal(SOIL_HEAL * P.soilMul * (P.soilHeal || 1) * (S.soil + S.matCount * 0.02) * dt);
    gainExp(SOIL_EXP * P.soilMul * (S.soil + S.matCount * 0.03) / P.level * dt);
  }
  if (P.myco && S.trees) { gainExp(0.1 * P.myco * P.mycoMul * S.trees * dt); heal(0.08 * P.myco * P.mycoMul * S.trees * dt); }

  updateEvents(dt);
  if (S.ping) { S.ping.t -= dt; if (S.ping.t <= 0) S.ping = null; }
  if (S.rain > 0) {
    S.rain -= dt;
    if (S.rain <= 0) {
      S.rainT = S.cfg.sm.rainGap[0] + R() * (S.cfg.sm.rainGap[1] - S.cfg.sm.rainGap[0]);
      if (S.cfg.extreme === 'coldsnap') { const X = EXTREME.spring; S.snap = { at: S.time + X.delay, dur: X.frostDur }; hooks.toast('雨停了，' + X.delay + ' 秒后倒春寒：霜冻 ' + X.frostDur + ' 秒', 4); hooks.buzz(60); }
      else hooks.toast('雨停了');
    }
  }
  else if (S.drought <= 0) { S.rainT -= dt; if (S.rainT <= 0) { S.rain = 22; hooks.toast('下雨了：菌丝长得更快，雨声也掩护了你', 3); } }
  if (P.fruit) { S.fruitT -= dt * (S.rain > 0 ? 2.5 : 1); if (S.fruitT <= 0) { S.fruitT = 30 / P.fruit * P.fruitMul; sproutFruit(); } }
  if (P.ring) { S.ringT -= dt; if (S.ringT <= 0) { S.ringT = 30; fairyRing(); } }
  if (P.foxfire && !S.hidden) {
    S.lureT -= dt;
    if (S.lureT <= 0) {
      S.lureT = 8;
      const towers = S.shrooms.filter(s => s.alive && ATTACK_T.includes(s.type));
      if (towers.length) for (const m of S.monsters) {
        if (m.dead || MT[m.type].tier > 2 || m.state !== 'patrol') continue;
        const t = towers.sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
        if (Math.hypot(t.x - m.x, t.y - m.y) < 12) { goChase(m, t); break; }
      }
    }
  }

  growBranches(dt);
  for (const n of S.nodes) if (n.alive && n.wither > 0) {
    n.wither -= dt;
    if (n.wither <= 0) { n.alive = false; S.routeDirty = true; removeFromGrid(n); if (n.shroom && n.shroom.alive) killShroom(n.shroom); S.lightDirty = true; }
  }
  if (S.lightDirty) computeLight();
  updateMat(dt);
  absorbFood(dt);
  updatePackets(dt);
  updateShrooms(dt);
  updateHives(dt);
  // 本体进化能力
  if (P.coreRegen) heal(P.maxHp * P.coreRegen * dt);
  if (P.coreGun && !S.hidden) {
    S.gunT = (S.gunT || 0) - dt * P.spdMul;
    if (S.gunT <= 0) {
      const c = S.core;
      const m = S.monsters.filter(m => !m.dead && Math.hypot(m.x - c.x, m.y - c.y) < 4).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
      if (m) { S.gunT = 1; S.shots.push({ x: c.x, y: c.y - 0.8, m, dmg: 8 * P.coreGun * (P.shotMul || 1) }); }
    }
  }
  if (P.coreStorm && !S.hidden) {
    S.stormT = (S.stormT ?? 12) - dt;
    const c = S.core;
    if (S.stormT <= 0 && S.monsters.some(m => !m.dead && Math.hypot(m.x - c.x, m.y - c.y) < 5)) {
      S.stormT = 12;
      inRange(c.x, c.y, 5, m => { hitMonster(m, 40, false); if (!MT[m.type].boss) { m.confT = 2; m.target = null; } });
      for (let k = 0; k < 40; k++) { const a = R() * 6.28, sp = 1 + R() * 4; S.parts.push({ x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, max: 1, col: '#c084fc', size: 2 }); }
      hooks.sfx('smoke');
    }
  }

  // 平时的怪物刷新
  const sp = S.cfg.spawn;
  const count = t => S.monsters.filter(m => m.type === t && !m.dead && !m.march && !m.v).length;
  S.antT += dt; if (S.antT >= sp.antEvery) { S.antT = 0; if (count('ant') < sp.antMax) spawnMonster('ant'); }
  S.beetleT += dt; if (S.beetleT >= sp.beetleEvery) { S.beetleT = 0; if (count('beetle') < sp.beetleMax) spawnMonster('beetle'); }
  if (sp.slugEvery) { S.slugT += dt; if (S.slugT >= sp.slugEvery) { S.slugT = 0; if (count('slug') < sp.slugMax) spawnMonster('slug'); } }
  S.foodT += dt;
  if (S.foodT >= S.cfg.foodEvery) { S.foodT = 0; if (S.foods.length < S.cfg.food + 20) spawnFood(false); }

  updateThiefSpawn(dt);
  for (const m of S.monsters) if (!m.dead) updateMonster(m, dt);
  updateFires(dt);
  S.monsters = S.monsters.filter(m => !m.dead);

  if (G.forceEnd) P.hp = 0;
  if (P.hp <= 0 && P.sclerotium && (S.scleroUsed || 0) < (P.scleroMax || 1) && !G.forceEnd) {
    S.scleroUsed = (S.scleroUsed || 0) + 1;
    P.hp = P.maxHp * (P.scleroHpPct || 0.4); P.invulT = P.scleroInvul || 3;
    for (const m of S.monsters) if (m.target === S.core) { m.stun = 3; loseTarget(m); }
    burst(S.core.x, S.core.y, '#fde68a', 24);
    hooks.toast('菌核休眠！你缩成一团熬过了这一击', 3.5);
  }
  if (P.hp <= 0) { P.hp = 0; G.over = true; G.win = false; clearRun(); hooks.end(); return; }
  // 过关：撑过本关时间，或者摧毁所有虫巢
  const allHives = S.hives.length > 0 && S.hives.every(h => !h.alive);
  if (allHives && !S.hiveBonus) { S.hiveBonus = true; P.nutri += 80; }
  if (S.time >= S.cfg.dur || allHives) {
    if (S.cfg.final) { G.over = true; G.win = true; clearRun(); hooks.end(); return; }
    G.modal = true;
    hooks.stageClear();
    return;
  }
  if ((G.pendingEvo || 0) > 0 && !G.modal) { G.modal = true; hooks.evolve(); }
  else if (G.pendingLv > 0 && !G.modal) { G.modal = true; hooks.levelUp(); }
}

// ---------- 特效 ----------
function burst(x, y, col, n) {
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, s = 0.5 + R() * 1.5;
    G.S.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + R() * 0.3, max: 0.8, col, size: 1 });
  }
}
function floater(x, y, text, col, life = 1) { G.S.floaters.push({ x, y, text, col, life }); }
function fmt(v) { return Math.round(v * 10) / 10 + ''; }

// ---------- 相机 ----------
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
export function fitMap() { G.cam = { x: W / 2, y: H / 2 }; G.zoom = minZoom(); }
export function viewSite(i, bottomPx, rightPx = 0) {
  const s = G.S.sites[i];
  G.zoom = Math.max(minZoom(), Math.min(3, Math.min(vw - rightPx, vh - bottomPx) / (16 * 16)));
  G.cam = { x: s.x + 0.5 + rightPx / 2 / (G.zoom * 16), y: s.y + 0.5 + bottomPx / 2 / (G.zoom * 16) };
}
function clampCam() { G.cam.x = Math.max(0, Math.min(W, G.cam.x)); G.cam.y = Math.max(0, Math.min(H, G.cam.y)); }
function toWorld(sx, sy) { const s = G.zoom * 16; return { x: G.cam.x + (sx - vw / 2) / s, y: G.cam.y + (sy - vh / 2) / s }; }
function toScreen(x, y) { const s = G.zoom * 16; return { x: (x - G.cam.x) * s + vw / 2, y: (y - G.cam.y) * s + vh / 2 }; }
export function focusCore() {
  if (!G || !G.S.core) return;
  G.cam = { x: G.S.core.x, y: G.S.core.y };
  G.zoom = Math.max(G.zoom, defaultZoom());
}

// ---------- 渲染 ----------
const EL_COL = () => { const e = G.P.el; return e.fire ? '#fb923c' : e.ice ? '#7dd3fc' : e.poison ? '#86efac' : e.thunder ? '#fde047' : e.dark ? '#a78bfa' : e.light ? '#fffbeb' : '#fdba74'; };

export function render(now) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05070c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!G) return;
  const S = G.S, P = G.P;
  const s = G.zoom * dpr;
  ctx.setTransform(s, 0, 0, s, canvas.width / 2 - G.cam.x * 16 * s, canvas.height / 2 - G.cam.y * 16 * s);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(S.terrain, 0, 0, W * 16, H * 16);
  const v0 = toWorld(0, 0), v1 = toWorld(vw, vh);
  const vis = (x, y, m = 2) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  const t = now / 1000;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const shadow = (x, y, rx) => { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.35, 0, 0, Math.PI * 2); ctx.fill(); };

  if (S.acidTiles.size) {
    for (const k of S.acidTiles) {
      const x = k % W, y = (k / W) | 0;
      if (!vis(x, y)) continue;
      const a = Math.min(1, S.acid[k] / 2);
      ctx.fillStyle = 'rgba(132,204,22,' + 0.28 * a + ')';
      ctx.beginPath(); ctx.arc(x * 16 + 8, y * 16 + 8, 9, 0, 6.28); ctx.fill();
      ctx.fillStyle = 'rgba(168,85,247,' + 0.22 * a + ')';
      ctx.beginPath(); ctx.arc(x * 16 + 6 + Math.sin(t * 2 + k) * 2, y * 16 + 9, 4, 0, 6.28); ctx.fill();
    }
  }
  if (P.mat && S.matCount) { ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 1.5); ctx.drawImage(matCanvas, 0, 0, W * 16, H * 16); ctx.globalAlpha = 1; }

  // 虫巢（探索过就能看到）
  for (const h of S.hives) {
    if (!h.alive || !vis(h.x, h.y) || !S.explored[Math.floor(h.y) * W + Math.floor(h.x)]) continue;
    const w = 32, hh = 32;
    const g2 = ctx.createRadialGradient(h.x * 16, h.y * 16, 2, h.x * 16, h.y * 16, 30);
    g2.addColorStop(0, 'rgba(220,38,38,' + (0.2 + 0.15 * Math.sin(t * 3) + (h.pulse > 0 ? 0.3 : 0)) + ')'); g2.addColorStop(1, 'rgba(220,38,38,0)');
    ctx.fillStyle = g2; ctx.fillRect(h.x * 16 - 30, h.y * 16 - 30, 60, 60);
    shadow(h.x * 16, h.y * 16 + 4, 13);
    const shk = h.hurtT > 0 ? (R() - 0.5) * 2 : 0;
    ctx.drawImage(IMG.hive, h.x * 16 - w / 2 + shk, h.y * 16 - hh + 6, w, hh);
    ctx.fillStyle = '#300'; ctx.fillRect(h.x * 16 - 12, h.y * 16 - hh + 2, 24, 3);
    ctx.fillStyle = '#ef4444'; ctx.fillRect(h.x * 16 - 12, h.y * 16 - hh + 2, 24 * Math.max(0, h.hp / h.maxHp), 3);
  }

  // 食物
  for (const f of S.foods) {
    if (!f.seen || !vis(f.x, f.y)) continue;
    const img = IMG[f.spr];
    if (!img) continue;
    const w = FW[f.spr] || 14, h = w * img.height / img.width;
    shadow(f.x * 16, f.y * 16 + h * 0.3, w * 0.45);
    ctx.globalAlpha = 0.4 + 0.6 * (f.nut / f.max);
    ctx.drawImage(img, f.x * 16 - w / 2, f.y * 16 - h * 0.6, w, h);
    if (f.anchor >= 0) {
      ctx.fillStyle = 'rgba(150,255,140,' + (0.15 + 0.1 * Math.sin(t * 5 + f.x)) + ')'; ctx.fillRect(f.x * 16 - w / 2, f.y * 16 - h * 0.6, w, h);
      const n = S.nodes[f.anchor];
      if (n && (f.eff ?? 1) < 1) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(190,242,100,' + (0.15 + 0.45 * f.eff + 0.1 * Math.sin(t * 6 + f.x)) + ')'; ctx.lineWidth = 0.5 + f.eff;
        const mx = (n.x + f.x) * 8 + Math.sin(t * 2 + f.y) * 4, my = (n.y + f.y) * 8 + Math.cos(t * 2 + f.x) * 4;
        ctx.beginPath(); ctx.moveTo(n.x * 16, n.y * 16); ctx.quadraticCurveTo(mx, my, f.x * 16, f.y * 16); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  if (S.nodes.length) {
    // 地下菌丝：画得偏暗、半透明，表示在地下
    const pulse = 0.14 + 0.06 * Math.sin(t * 2.2);
    const pn = new Path2D(), pw = new Path2D();
    for (const n of S.nodes) {
      if (!n.alive || n.parent < 0 || !vis(n.x, n.y)) continue;
      const p = S.nodes[n.parent];
      (n.wither > 0 ? pw : pn).moveTo(p.x * 16, p.y * 16);
      (n.wither > 0 ? pw : pn).lineTo(n.x * 16, n.y * 16);
    }
    const junctions = [];
    for (const n of S.nodes) {
      if (!n.alive || !n.links.length || !vis(n.x, n.y)) continue;
      for (const k of n.links) { const o = S.nodes[k]; if (k < n.i && o.alive) { pn.moveTo(o.x * 16, o.y * 16); pn.lineTo(n.x * 16, n.y * 16); } }
      if (n.wither <= 0) junctions.push(n);
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(94,234,212,' + pulse + ')'; ctx.lineWidth = 4; ctx.stroke(pn);
    ctx.strokeStyle = 'rgba(226,240,230,0.7)'; ctx.lineWidth = 1.1; ctx.stroke(pn);
    ctx.strokeStyle = 'rgba(120,120,110,0.5)'; ctx.lineWidth = 1.1; ctx.stroke(pw);
    // 交汇结点
    for (const n of junctions) {
      ctx.fillStyle = 'rgba(153,246,228,0.35)'; ctx.beginPath(); ctx.arc(n.x * 16, n.y * 16, 3.2, 0, 6.28); ctx.fill();
      ctx.fillStyle = '#ecfeff'; ctx.beginPath(); ctx.arc(n.x * 16, n.y * 16, 1.4, 0, 6.28); ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    for (const b of S.branches) ctx.fillRect(b.x * 16 - 1.5, b.y * 16 - 1.5, 3, 3);
    // 营养包
    for (const pk of S.packets) {
      const n = S.nodes[pk.n], p = pk.to != null && S.nodes[pk.to] ? S.nodes[pk.to] : n;
      if (!n || !vis(n.x, n.y)) continue;
      const x = n.x + (p.x - n.x) * pk.prog, y = n.y + (p.y - n.y) * pk.prog;
      const r = Math.min(2.6, 1 + pk.amt * 0.12);
      ctx.fillStyle = 'rgba(190,242,100,0.35)'; ctx.beginPath(); ctx.arc(x * 16, y * 16, r * 2, 0, 6.28); ctx.fill();
      ctx.fillStyle = '#ecfccb'; ctx.beginPath(); ctx.arc(x * 16, y * 16, r, 0, 6.28); ctx.fill();
    }
    if (P.myco && S.treeSet) {
      ctx.fillStyle = 'rgba(190,242,100,' + (0.12 + 0.06 * Math.sin(t * 2)) + ')';
      for (const k of S.treeSet) { const x = k % W, y = (k / W) | 0; if (vis(x, y)) { ctx.beginPath(); ctx.arc(x * 16 + 8, y * 16 + 8, 10, 0, 6.28); ctx.fill(); } }
    }

    // 地上菇
    const hidden = S.hidden;
    for (const sh of S.shrooms) {
      if (!sh.alive || !vis(sh.x, sh.y)) continue;
      const tt = TT[sh.type], img = IMG['sh_' + sh.type] || IMG.mushroom_player;
      const w = tt.size * (1 + 0.12 * ((sh.lv || 1) - 1)), h = w * img.height / img.width;
      if (G.selShroom === sh) {
        const r = rangeOf(sh.type, P, sh.lv) ?? (tt.taunt ? tauntOf(sh.type, P, sh.lv) : tt.trigger || 1.2);
        ctx.strokeStyle = 'rgba(251,191,36,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sh.x * 16, sh.y * 16, r * 16, 0, 6.28); ctx.stroke();
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(sh.x * 16, sh.y * 16 + 1, w * 0.45, w * 0.18, 0, 0, 6.28); ctx.stroke();
      }
      if (sh.type === 'glow') { const g = ctx.createRadialGradient(sh.x * 16, sh.y * 16 - 4, 2, sh.x * 16, sh.y * 16 - 4, 30); g.addColorStop(0, 'rgba(150,245,255,0.35)'); g.addColorStop(1, 'rgba(150,245,255,0)'); ctx.fillStyle = g; ctx.fillRect(sh.x * 16 - 30, sh.y * 16 - 34, 60, 60); }
      if (sh.type === 'bind') for (const m of sh.held) { ctx.strokeStyle = 'rgba(180,120,60,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sh.x * 16, sh.y * 16); ctx.quadraticCurveTo((sh.x + m.x) * 8, (sh.y + m.y) * 8 + 6, m.x * 16, m.y * 16); ctx.stroke(); }
      shadow(sh.x * 16, sh.y * 16 + 1, w * 0.38);
      ctx.globalAlpha = sh.type === 'trap' ? (sh.armed ? 0.45 : 0.2) : hidden ? 0.5 : 1;
      const bob = Math.sin(t * 3 + sh.x) * 0.6;
      ctx.drawImage(img, sh.x * 16 - w / 2, sh.y * 16 - h + 3 + bob, w, h);
      ctx.globalAlpha = 1;
      if (sh.hurtT > 0) { ctx.fillStyle = 'rgba(255,60,40,0.35)'; ctx.beginPath(); ctx.arc(sh.x * 16, sh.y * 16 - h / 2 + 3, w / 2, 0, 6.28); ctx.fill(); }
      if (sh.glowT > 0) { ctx.fillStyle = 'rgba(190,242,100,' + sh.glowT + ')'; ctx.beginPath(); ctx.arc(sh.x * 16, sh.y * 16 - h / 2 + 3, w / 2 + 2, 0, 6.28); ctx.fill(); }
      if (sh.lv > 1) { ctx.fillStyle = '#fbbf24'; for (let k = 0; k < sh.lv - 1; k++) ctx.fillRect(sh.x * 16 - 3 + k * 4 - (sh.lv - 2) * 2, sh.y * 16 + 3, 2.5, 2.5); }
      if (sh.hp < sh.maxHp) { ctx.fillStyle = '#300'; ctx.fillRect(sh.x * 16 - 6, sh.y * 16 - h, 12, 2); ctx.fillStyle = '#4ade80'; ctx.fillRect(sh.x * 16 - 6, sh.y * 16 - h, 12 * Math.max(0, sh.hp / sh.maxHp), 2); }
    }

    // 本体
    const c = S.core;
    if (c) {
      const glow = ctx.createRadialGradient(c.x * 16, c.y * 16, 2, c.x * 16, c.y * 16, 26);
      glow.addColorStop(0, 'rgba(190,140,255,' + (0.45 + 0.15 * Math.sin(t * 3)) + ')');
      glow.addColorStop(1, 'rgba(190,140,255,0)');
      ctx.fillStyle = glow; ctx.fillRect(c.x * 16 - 26, c.y * 16 - 26, 52, 52);
      const sc = (1 + Math.min(P.level, 15) * 0.05) * (P.evo.includes('giant') ? 1.35 : 1), A = ANIM.mushroom_anim, fi = Math.floor(t * 6) % A.frames;
      const w = 24 * sc, h = w * A.h / A.w;
      const e1 = EVOS[0].find(e => e.id === P.evo[0]);
      const coreImg = e1 ? (IMG['core_' + e1.id] || (IMG['core_' + e1.id] = tintCap(A.img, e1.tint))) : A.img;
      const aura = P.evo.includes('storm') ? '192,132,252' : P.evo.includes('undying') ? '253,230,138' : P.evo.includes('heart') ? '134,239,172' : P.evo.includes('overlord') ? '248,113,113' : null;
      if (aura) { const g3 = ctx.createRadialGradient(c.x * 16, c.y * 16 - h / 2, 4, c.x * 16, c.y * 16 - h / 2, w); g3.addColorStop(0, 'rgba(' + aura + ',' + (0.35 + 0.15 * Math.sin(t * 4)) + ')'); g3.addColorStop(1, 'rgba(' + aura + ',0)'); ctx.fillStyle = g3; ctx.fillRect(c.x * 16 - w, c.y * 16 - h / 2 - w, w * 2, w * 2); }
      const sink = S.fakeT > 0 ? h * 0.6 : 0; // 假死：缩回地下
      shadow(c.x * 16, c.y * 16 + 2, w * 0.4);
      ctx.save();
      ctx.beginPath(); ctx.rect(c.x * 16 - w, c.y * 16 - h * 2, w * 2, h * 2 + 5); ctx.clip();
      ctx.globalAlpha = hidden ? 0.55 : 1;
      ctx.drawImage(coreImg, fi * A.w, 0, A.w, A.h, c.x * 16 - w / 2, c.y * 16 - h + 5 + sink, w, h);
      if (P.evo.includes('king') && IMG.crown) { const cw = w * 0.5; ctx.drawImage(IMG.crown, c.x * 16 - cw / 2, c.y * 16 - h - cw * 0.35 + sink, cw, cw); }
      ctx.restore();
      ctx.globalAlpha = 1;
      if (G.hurtT > 0) { ctx.fillStyle = 'rgba(255,60,40,0.3)'; ctx.beginPath(); ctx.arc(c.x * 16, c.y * 16 - h / 2 + 5, w / 2, 0, 6.28); ctx.fill(); }
      if (P.invulT > 0 || S.healT > 0) { ctx.strokeStyle = S.healT > 0 ? '#86efac' : '#fde68a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x * 16, c.y * 16 - 6, 18, 0, 6.28); ctx.stroke(); }
      if (P.shield) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.6 + 0.3 * Math.sin(t * 4)) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(c.x * 16, c.y * 16 - 6, 16, 0, 6.28); ctx.stroke(); }
    }
  }

  // 怪物（只在亮处可见）
  for (const m of S.monsters) {
    if (!vis(m.x, m.y) || !S.lit[Math.floor(m.y) * W + Math.floor(m.x)]) continue;
    const mt = MT[m.type];
    const moving = m.stun <= 0 && !(m.rootT > 0);
    let img, sx = 0, sw, sh;
    const vk = m.v === 'hatchling' ? 'hatch' : m.v;
    if (mt.anim) { const A = ANIM[mt.anim]; img = vk ? variantImg(mt.anim, vk) : A.img; sw = A.w; sh = A.h; sx = (moving ? Math.floor(m.anim * 10) % A.frames : 0) * A.w; }
    else { img = IMG[mt.img]; sw = img.width; sh = img.height; }
    const dw = mt.size * (m.size || 1), dh = dw * sh / sw;
    if (m.affix) { ctx.strokeStyle = { fast: '#facc15', armor: '#94a3b8', regen: '#4ade80' }[m.affix]; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(m.x * 16, m.y * 16 + 2, dw * 0.45, dw * 0.17, 0, 0, 6.28); ctx.stroke(); }
    if (mt.boss) {
      const g2 = ctx.createRadialGradient(m.x * 16, m.y * 16, 2, m.x * 16, m.y * 16, dw * 0.9);
      g2.addColorStop(0, 'rgba(239,68,68,' + (0.28 + 0.1 * Math.sin(t * 4)) + ')'); g2.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = g2; ctx.fillRect(m.x * 16 - dw, m.y * 16 - dw, dw * 2, dw * 2);
    }
    shadow(m.x * 16, m.y * 16 + 2, dw * 0.38);
    ctx.save();
    ctx.translate(m.x * 16, m.y * 16 + 3);
    if (m.face < 0) ctx.scale(-1, 1);
    if (m.rootT > 0) ctx.translate(Math.sin(t * 40) * 0.6, 0);
    if (!mt.anim && moving) ctx.translate(0, -Math.abs(Math.sin(m.anim * 5)) * 2);
    ctx.drawImage(img, sx, 0, sw, sh, -dw / 2, -dh, dw, dh);
    if (mt.crown && IMG[mt.crown]) { const cw = dw * 0.55; ctx.drawImage(IMG[mt.crown], -cw / 2 + dw * 0.08, -dh - cw * 0.42, cw, cw); }
    ctx.restore();
    if (m.v) drawVariantMark(m, dw, dh, t);
    if (m.slowT > 0) { ctx.fillStyle = 'rgba(125,211,252,0.3)'; ctx.beginPath(); ctx.arc(m.x * 16, m.y * 16 - dh / 2, dw / 2, 0, 6.28); ctx.fill(); }
    if (m.burnT > 0 && R() < 0.3) S.parts.push({ x: m.x + (R() - 0.5) * 0.4, y: m.y - 0.3, vx: 0, vy: -0.8, life: 0.4, max: 0.4, col: '#fb923c', size: 1.5 });
    if (m.hp < m.maxHp) {
      ctx.fillStyle = '#300'; ctx.fillRect(m.x * 16 - 6, m.y * 16 - dh - 1, 12, 2);
      ctx.fillStyle = '#ff5a4a'; ctx.fillRect(m.x * 16 - 6, m.y * 16 - dh - 1, 12 * Math.max(0, m.hp / m.maxHp), 2);
    }
  }

  // 孢子弹道与连锁闪电
  ctx.fillStyle = EL_COL();
  for (const sh of S.shots) { ctx.beginPath(); ctx.arc(sh.x * 16, sh.y * 16, 1.8, 0, 6.28); ctx.fill(); }
  if (S.zaps) { ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2; for (const z of S.zaps) { ctx.beginPath(); ctx.moveTo(z.x1 * 16, z.y1 * 16 - 4); ctx.lineTo((z.x1 + z.x2) * 8 + 3, (z.y1 + z.y2) * 8 - 6); ctx.lineTo(z.x2 * 16, z.y2 * 16 - 4); ctx.stroke(); } }

  for (const p of S.parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.col; ctx.fillRect(p.x * 16 - p.size / 2, p.y * 16 - p.size / 2, p.size, p.size); }
  ctx.globalAlpha = 1;

  // 迷雾
  ctx.drawImage(fogCanvas, 0, 0, W * 16, H * 16);

  if (S.quakes) {
    for (const q of S.quakes) { q.t -= 1 / 60; ctx.strokeStyle = 'rgba(253,230,138,' + Math.max(0, q.t / 0.6) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x * 16, q.y * 16, (1 - q.t / 0.6) * 4 * 16, 0, 6.28); ctx.stroke(); }
    S.quakes = S.quakes.filter(q => q.t > 0);
  }
  for (const mo of S.moles) {
    if (mo.done) continue;
    const k = 1 - mo.t / 2.5;
    ctx.strokeStyle = 'rgba(239,68,68,' + (0.5 + 0.5 * Math.sin(t * 12)) + ')'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mo.x * 16, mo.y * 16, 1.8 * 16, 0, 6.28); ctx.stroke();
    ctx.fillStyle = 'rgba(120,80,40,' + 0.35 * k + ')';
    ctx.beginPath(); ctx.arc(mo.x * 16, mo.y * 16, 1.8 * 16 * k, 0, 6.28); ctx.fill();
  }
  if (S.ping) { ctx.strokeStyle = 'rgba(251,191,36,' + (0.4 + 0.6 * Math.abs(Math.sin(t * 4))) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(S.ping.x * 16, S.ping.y * 16, 14 + 6 * Math.sin(t * 4), 0, 6.28); ctx.stroke(); }
  for (const st of S.strikes) {
    if (!st.done) {
      ctx.strokeStyle = 'rgba(253,224,71,' + (0.4 + 0.6 * Math.abs(Math.sin(t * 18))) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(st.x * 16, st.y * 16, 12 * (1.2 - st.t * 0.4), 0, 6.28); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(254,249,195,' + Math.max(0, 1 + st.t * 3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(st.x * 16 + 6, st.y * 16 - 60); ctx.lineTo(st.x * 16 - 4, st.y * 16 - 30); ctx.lineTo(st.x * 16 + 3, st.y * 16 - 25); ctx.lineTo(st.x * 16, st.y * 16); ctx.stroke();
      if (st.path && st.path.length > 1) { ctx.beginPath(); ctx.moveTo(st.path[0][0] * 16, st.path[0][1] * 16); for (const [x, y] of st.path) ctx.lineTo(x * 16 + (R() - 0.5) * 3, y * 16 + (R() - 0.5) * 3); ctx.stroke(); }
    }
  }
  for (const m of S.monsters) {
    if (!m.dash || m.dash.wind <= 0) continue;
    ctx.strokeStyle = 'rgba(239,68,68,' + (0.5 + 0.5 * Math.sin(t * 25)) + ')'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(m.x * 16, m.y * 16); ctx.lineTo((m.x + m.dash.dx * m.dash.left) * 16, (m.y + m.dash.dy * m.dash.left) * 16); ctx.stroke();
    ctx.setLineDash([]);
  }
  // 种菇模式：显示可种的菌丝范围和射程
  if (G.plantType && S.phase === 'play') {
    const tt = TT[G.plantType];
    const r = rangeOf(G.plantType, P, 1) ?? (tt.taunt ? tauntOf(G.plantType, P, 1) : tt.trigger || 0);
    ctx.fillStyle = 'rgba(190,242,100,0.5)';
    for (const n of S.nodes) if (live(n) && !n.shroom && n.i % 2 === 0 && vis(n.x, n.y)) ctx.fillRect(n.x * 16 - 1, n.y * 16 - 1, 2, 2);
    if (r) for (const sh of S.shrooms) if (sh.alive && sh.type === G.plantType) { ctx.strokeStyle = 'rgba(251,191,36,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sh.x * 16, sh.y * 16, r * 16, 0, 6.28); ctx.stroke(); }
  }

  // 焦壳甲虫留下的火
  for (const f of S.fires) {
    if (!vis(f.x, f.y)) continue;
    const a = Math.min(1, f.t * 2), r = VARIANTS.scorch.fireR * 16 * (0.9 + 0.1 * Math.sin(t * 15));
    const g2 = ctx.createRadialGradient(f.x * 16, f.y * 16, 1, f.x * 16, f.y * 16, r);
    g2.addColorStop(0, 'rgba(253,186,116,' + 0.75 * a + ')'); g2.addColorStop(0.6, 'rgba(234,88,12,' + 0.45 * a + ')'); g2.addColorStop(1, 'rgba(234,88,12,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(f.x * 16, f.y * 16, r, 0, 6.283); ctx.fill();
  }
  // 夏季干旱：标出水边不受干旱影响的格子
  if (S.drought > 0 && S.wet) {
    ctx.fillStyle = 'rgba(103,232,249,0.13)'; ctx.beginPath();
    const x0 = Math.max(0, Math.floor(v0.x)), x1 = Math.min(W - 1, Math.ceil(v1.x)), y0 = Math.max(0, Math.floor(v0.y)), y1 = Math.min(H - 1, Math.ceil(v1.y));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (S.wet[y * W + x] && S.map[y * W + x] !== T.WATER) ctx.rect(x * 16, y * 16, 16, 16);
    ctx.fill();
  }
  // 冬季霜冻（含来之前的提示期）：画出本体和地上菇护住的范围
  const fsi = S.cfg.frosts || S.cfg.extreme === 'coldsnap' ? seasonInfo() : null;
  if (fsi && S.phase === 'play' && (fsi.frost > 0 || (fsi.frostIn != null && fsi.frostIn <= fsi.frostWarn))) {
    const sm = S.cfg.sm;
    ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
    ctx.strokeStyle = fsi.frost > 0 ? 'rgba(224,242,254,0.75)' : 'rgba(224,242,254,' + (0.35 + 0.3 * Math.sin(t * 6)) + ')';
    ctx.beginPath();
    const ring = (x, y, r) => { if (vis(x, y, r + 1)) { ctx.moveTo(x * 16 + r * 16, y * 16); ctx.arc(x * 16, y * 16, r * 16, 0, 6.283); } };
    if (S.core) ring(S.core.x, S.core.y, sm.frostR);
    for (const sh of S.shrooms) if (sh.alive && sh.type !== 'decoy') ring(sh.x, sh.y, sh.type === 'glow' ? sm.frostGlowR : sm.frostR);
    ctx.stroke(); ctx.setLineDash([]);
  }

  // ---- 屏幕空间 ----
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSeasonSky(S, t);
  if (S.drought > 0) { ctx.fillStyle = 'rgba(160,90,20,0.16)'; ctx.fillRect(0, 0, vw, vh); }
  if (S.hidden && S.phase === 'play') { ctx.fillStyle = 'rgba(30,10,60,0.12)'; ctx.fillRect(0, 0, vw, vh); }
  const edge = (x, y, col, tri) => {
    const p = toScreen(x, y);
    if (p.x > 0 && p.x < vw && p.y > 0 && p.y < vh) return false;
    const cx = vw / 2, cy = vh / 2, dx = p.x - cx, dy = p.y - cy;
    const k = Math.min((vw / 2 - 26) / Math.max(1, Math.abs(dx)), (vh / 2 - 26) / Math.max(1, Math.abs(dy)));
    ctx.save(); ctx.translate(cx + dx * k, cy + dy * k); ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = col; ctx.beginPath();
    if (tri) { ctx.moveTo(12, 0); ctx.lineTo(-7, -8); ctx.lineTo(-3, 0); ctx.lineTo(-7, 8); ctx.closePath(); } else ctx.arc(0, 0, 7, 0, 6.28);
    ctx.fill(); ctx.restore();
    return true;
  };
  if (S.ping) edge(S.ping.x, S.ping.y, '#fbbf24', false);
  if (S.rain > 0) {
    const a = Math.min(1, S.rain / 2, (22 - S.rain) / 2);
    ctx.fillStyle = 'rgba(20,40,70,' + 0.18 * a + ')'; ctx.fillRect(0, 0, vw, vh);
    ctx.strokeStyle = 'rgba(170,200,240,' + 0.35 * a + ')'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i < 90; i++) { const x = ((i * 97.3 + t * 60) % (vw + 40)) - 20, y = ((i * 53.7 + t * 520 * (0.8 + (i % 5) * 0.08)) % (vh + 40)) - 20; ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 12); }
    ctx.stroke();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (S.phase === 'site') {
    S.sites.forEach((st, i) => {
      const p = toScreen(st.x + 0.5, st.y + 0.5), sel = S.sel === i;
      const r = Math.max(10, 1.2 * G.zoom * 16) + Math.sin(t * 3 + i) * 2;
      ctx.strokeStyle = sel ? '#fbbf24' : 'rgba(94,234,212,0.85)'; ctx.lineWidth = sel ? 3 : 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.28); ctx.stroke();
      ctx.fillStyle = sel ? '#fbbf24' : '#ccfbf1'; ctx.font = 'bold 15px Silkscreen, sans-serif';
      ctx.fillText(String(i + 1), p.x, p.y);
    });
  }
  for (const m of S.monsters) {
    const mt = MT[m.type];
    if (!S.lit[Math.floor(m.y) * W + Math.floor(m.x)]) {
      if ((mt.seeker || mt.boss || m.march || m.v === 'thief') && !S.hidden) edge(m.x, m.y, m.v === 'thief' ? '#fbbf24' : mt.boss || mt.elite ? '#f97316' : '#ef4444', true);
      continue;
    }
    const p = toScreen(m.x, m.y - 1.2);
    if (m.confT > 0) { ctx.fillStyle = '#c4b5fd'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('?', p.x, p.y); }
    else if (m.state === 'chase' || m.state === 'attack' || (m.state === 'seek' && !S.hidden) || mt.boss) { ctx.fillStyle = '#ff4a3a'; ctx.font = 'bold 18px sans-serif'; ctx.fillText('!', p.x, p.y); }
    if (m.stun > 0) { ctx.fillStyle = '#d0b0ff'; ctx.font = '12px sans-serif'; ctx.fillText('…', p.x, p.y - 12); }
  }
  for (const f of S.floaters) {
    const p = toScreen(f.x, f.y);
    ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = f.col; ctx.font = 'bold 13px Silkscreen, sans-serif';
    ctx.fillText(f.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  // 新手引导第 1 步：从蘑菇滑向最近食物的手势
  if (G.tutor && G.tutor.i === 1 && !S.aim && S.core) {
    let best = null, bd = 1e9;
    for (const f of S.foods) {
      if (f.nut <= 0 || !S.lit[Math.floor(f.y) * W + Math.floor(f.x)]) continue;
      const d = (f.x - S.core.x) ** 2 + (f.y - S.core.y) ** 2;
      if (d < bd && d > 6) { best = f; bd = d; }
    }
    if (best) {
      const a = toScreen(S.core.x, S.core.y), b = toScreen(best.x, best.y), k = (t * 0.7) % 1;
      const hx = a.x + (b.x - a.x) * k, hy = a.y + (b.y - a.y) * k;
      ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(251,191,36,0.55)';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = `rgba(251,191,36,${0.35 * (1 - k) + 0.25})`; ctx.beginPath(); ctx.arc(hx, hy, 11, 0, 6.28); ctx.fill();
      ctx.strokeStyle = 'rgba(251,191,36,0.9)'; ctx.beginPath(); ctx.arc(hx, hy, 11, 0, 6.28); ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x, b.y, 16 + Math.sin(t * 4) * 3, 0, 6.28); ctx.stroke();
      ctx.fillStyle = '#fde68a'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('按住拖向食物', a.x, a.y - 30);
    }
  }
  if (S.aim) {
    const from = S.aim.from, plan = planBranches(from, S.aim.tx, S.aim.ty), a = toScreen(from.x, from.y);
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(a.x, a.y, 10, 0, 6.28); ctx.fill();
    if (plan) {
      ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
      if (plan.link) {
        const tp = toScreen(plan.link.x, plan.link.y);
        ctx.setLineDash([]);
        ctx.strokeStyle = plan.ok ? 'rgba(103,232,249,0.95)' : 'rgba(255,100,90,0.95)';
        ctx.beginPath(); ctx.arc(tp.x, tp.y, 9, 0, 6.28); ctx.stroke();
        ctx.setLineDash([6, 5]);
      }
      for (const r of plan.rays) {
        const b = toScreen(r.x, r.y);
        ctx.strokeStyle = !plan.ok ? 'rgba(255,100,90,0.95)' : plan.link ? 'rgba(103,232,249,0.95)' : 'rgba(230,255,220,0.95)';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (r.hit) { ctx.fillStyle = '#ff8a6a'; ctx.fillRect(b.x - 3, b.y - 3, 6, 6); }
      }
      ctx.setLineDash([]);
      const e = toScreen(S.aim.tx, S.aim.ty);
      ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = plan.ok ? '#ffd0c8' : '#ff6a5a';
      ctx.fillText((plan.link ? '连接 ' : '') + '-' + fmt(plan.cost) + ' 生命', e.x, e.y - 22);
      if (plan.farLink) { ctx.fillStyle = '#fca5a5'; ctx.font = '12px sans-serif'; ctx.fillText('太远，连不上（最远 ' + fmt(P.reach) + ' 格）', e.x, e.y - 40); }
    }
  }
}

// 季节天气：秋天落叶、冬天下雪、霜冻时整屏泛白（流畅画质下粒子减半）
function drawSeasonSky(S, t) {
  const L = LOOK[S.cfg.season];
  if (!L) return;
  if (L.screen) { ctx.fillStyle = L.screen; ctx.fillRect(0, 0, vw, vh); }
  if (S.drought > 0 && S.heat > 0) { ctx.fillStyle = 'rgba(255,90,20,' + (0.1 + 0.03 * Math.sin(t * 2)) + ')'; ctx.fillRect(0, 0, vw, vh); } // 热浪
  const q = settings.hiRes ? 1 : 0.5;
  if (L.leaves) {
    const n = Math.round(L.leaves * q), cols = ['#ea580c', '#c2410c', '#f59e0b', '#b45309'];
    for (let i = 0; i < n; i++) {
      const sp = 28 + (i % 7) * 6, x = ((i * 131.7 + t * 18 + Math.sin(t * 0.9 + i) * 30) % (vw + 40)) - 20, y = ((i * 71.3 + t * sp) % (vh + 40)) - 20;
      ctx.fillStyle = cols[i % 4]; ctx.save(); ctx.translate(x, y); ctx.rotate(t * (1 + (i % 3)) + i); ctx.fillRect(-3, -1.5, 6, 3); ctx.restore();
    }
  }
  if (L.snow) {
    const n = Math.round(L.snow * q * (S.blizzard > 0 ? 3 : S.frost > 0 ? 1.6 : 1));
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const sp = 22 + (i % 5) * 9, r = 1 + (i % 3) * 0.6, x = ((i * 97.1 + Math.sin(t * 0.7 + i * 1.3) * 18) % (vw + 20)) - 10, y = ((i * 57.9 + t * sp) % (vh + 20)) - 10;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.283);
    }
    ctx.fill();
  }
  if (S.frost > 0) { const a = Math.min(1, S.frost / 1.5, 1) * (S.blizzard > 0 ? 2 : 1); const f = L.frost || [190, 225, 255, 0.2]; ctx.fillStyle = `rgba(${f[0]},${f[1]},${f[2]},${f[3] * a})`; ctx.fillRect(0, 0, vw, vh); }
}

// 变种：换色后的贴图（亮度映射，算法见 seasons.js 的 rampPixel）
const vCache = {};
function variantImg(anim, id) {
  const key = anim + ':' + id;
  if (!vCache[key]) {
    const src = ANIM[anim].img, c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data, ramp = VARIANTS[id].ramp;
    for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const p = rampPixel(d[i], d[i + 1], d[i + 2], ramp); d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; }
    g.putImageData(im, 0, 0);
    vCache[key] = c;
  }
  return vCache[key];
}
// 变种的小标记：不只靠颜色区分
function drawVariantMark(m, dw, dh, t) {
  const x = m.x * 16, y = m.y * 16 + 3;
  if (m.v === 'hatch') {
    // 背上两颗卵
    for (const ox of [-3, 3]) { ctx.fillStyle = '#fdf2f8'; ctx.strokeStyle = '#9d174d'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(x + ox, y - dh * 0.62, 2.2, 2.8, 0, 0, 6.28); ctx.fill(); ctx.stroke(); }
  } else if (m.v === 'scorch') {
    // 头上一簇火
    const fy = y - dh - 3 + Math.sin(t * 12) * 0.6;
    ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.moveTo(x - 3, fy + 3); ctx.quadraticCurveTo(x - 3, fy - 2, x, fy - 5); ctx.quadraticCurveTo(x + 3, fy - 2, x + 3, fy + 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(x, fy + 1, 1.4, 0, 6.28); ctx.fill();
  } else if (m.v === 'thief') {
    if (m.carry && IMG[m.carry.spr]) { const img = IMG[m.carry.spr], w = Math.min(12, (FW[m.carry.spr] || 14) * 0.75), h = w * img.height / img.width; ctx.drawImage(img, x - w / 2, y - dh - h + 2, w, h); }
    else { ctx.fillStyle = '#a16207'; ctx.strokeStyle = '#422006'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(x + (m.face < 0 ? 4 : -4), y - dh * 0.55, 3, 0, 6.28); ctx.fill(); ctx.stroke(); }
  } else if (m.v === 'frost' && m.armor > 0) {
    // 冰甲圈 + 剩余几下
    ctx.strokeStyle = 'rgba(186,230,253,0.95)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + 0.52, px = x + Math.cos(a) * dw * 0.55, py = y - dh * 0.45 + Math.sin(a) * dh * 0.6; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    for (let k = 0; k < m.armor; k++) ctx.fillRect(x - m.armor * 1.5 + k * 3, y - dh - 5, 2, 2);
  }
}

// ---------- 输入：拖菌丝 / 种菇 / 拖地图 / 双指缩放 ----------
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
      if (S.phase === 'play' && !G.paused && !G.modal && !G.plantType) {
        const w = toWorld(e.clientX, e.clientY);
        const rr = Math.max(0.9, 26 / (G.zoom * 16));
        const n = nearestNode(w.x, w.y, rr * 1.2, q => q.links.length > 0 || isReceiver(q)) || nearestNode(w.x, w.y, rr);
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
    if (mode === 'pan') { G.cam.x -= dx / (G.zoom * 16); G.cam.y -= dy / (G.zoom * 16); clampCam(); }
    else if (mode === 'aim' && G.S.aim) { const w = toWorld(e.clientX, e.clientY); G.S.aim.tx = w.x; G.S.aim.ty = w.y; }
    else if (mode === 'pinch' && pointers.size >= 2) {
      const [p, q] = [...pointers.values()];
      zoomAt(pinch.z * Math.hypot(p.x - q.x, p.y - q.y) / pinch.d, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
  });
  const end = e => {
    if (!G || !pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    const S = G.S;
    const tap = mode === 'pan' && downAt && downAt.moved < 10 && e.type === 'pointerup';
    if (tap && S.phase === 'play' && G.plantType && !G.paused && !G.modal) {
      const w = toWorld(e.clientX, e.clientY); tryPlant(w.x, w.y);
    } else if (mode === 'aim' && S.aim && e.type === 'pointerup' && downAt && downAt.moved < 10) {
      const w = toWorld(e.clientX, e.clientY); selectAt(w.x, w.y);
    } else if (mode === 'aim' && S.aim && e.type === 'pointerup') {
      G.selShroom = null; hooks.select(null);
      startBranches(S.aim.from, S.aim.tx, S.aim.ty);
    } else if (tap && S.phase === 'play' && !G.paused && !G.modal) {
      const w = toWorld(e.clientX, e.clientY); selectAt(w.x, w.y);
    } else if (tap && S.phase === 'site') {
      const w = toWorld(e.clientX, e.clientY);
      let best = -1, bd = Math.max(2.5, 30 / (G.zoom * 16));
      S.sites.forEach((st, i) => { const d = Math.hypot(st.x + 0.5 - w.x, st.y + 0.5 - w.y); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) hooks.site(best);
    }
    if (S) S.aim = null;
    if (pointers.size === 0) { mode = null; downAt = null; } else if (mode === 'pinch') mode = 'pan';
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', e => {
    if (!G) return;
    e.preventDefault();
    zoomAt(G.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY);
  }, { passive: false });
}

function selectAt(x, y) {
  const S = G.S, r = Math.max(0.9, 24 / (G.zoom * 16));
  let best = null, bd = r;
  for (const s of S.shrooms) if (s.alive && s.type !== 'decoy') { const d = Math.hypot(s.x - x, s.y - 0.4 - y); if (d < bd) { bd = d; best = s; } }
  G.selShroom = best;
  hooks.select(best);
}

function zoomAt(z, sx, sy) {
  const before = toWorld(sx, sy);
  G.zoom = Math.max(minZoom(), Math.min(4, z));
  const after = toWorld(sx, sy);
  G.cam.x += before.x - after.x; G.cam.y += before.y - after.y;
  clampCam();
}

export { STAGE_COUNT };
// 调试和自动检查用（地址加 ?debug 时可从 window.__game 访问）
export const __season = { addShroom, dryAt, frostSafe, makeVariant, spawnMonster, killMonster, hitMonster, damageMon, addFood, addNode, nearWater, updateShrooms, updateMonster, computeLight };
