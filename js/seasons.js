// 四季（第一批：规则、换色、提示）
// 每片森林 8 关是一年，每季 2 关：第 1~2 关春、3~4 关夏、5~6 关秋、7~8 关冬，之后每片森林重复。
// 季节只按关卡号推出，不写进存档。第 1 关只有春天的外观，玩法数值和改前完全一样。
// 所有季节数值都集中在这里；TapTap 版 scripts/Game/Season.lua 与这里一一对应，改一处要同步另一处。

export const PER_SEASON = 2;
export const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];

// 没有季节规则时的取值（第 1 关用这一套，等于改前的数值）
export const NEUTRAL = {
  rainGap: [70, 120],   // 雨停后再下雨的间隔（秒）
  rainFirst: [60, 100], // 开局第一场雨的时间（秒）
  noDrought: false,     // 取消干旱
  droughts: 1,          // 干旱次数
  wetR: 0,              // 离水几格内的菌丝不受干旱影响（0 = 没有这条规则）
  droughtSpd: 1,        // 干旱期间怪物移动速度倍数
  fireExtra: 0, fireFrom: 99, // 第 fireFrom 关起，每波虫潮多几只火甲虫
  hatchMul: 1,          // 虫巢放虫快多少（间隔 ÷ 这个数）
  hpMul: 1,             // 怪物血量倍数
  spdMul: 1,            // 怪物移动速度倍数
  countMul: 1,          // 怪物数量倍数（虫潮、行军、虫巢、平时刷新）
  waveMul: 1,           // 只针对虫潮的数量倍数
  waveHpMul: 1,         // 只针对虫潮里每只虫子的血量倍数
  foodMul: 1,           // 食物数量倍数（开局数量、上限、刷新速度）
  litterMul: 1,         // 落叶地倍数
  corpseFoodMul: 1,     // 地上的虫尸、兽骨出现权重倍数
  growMul: 1,           // 菌丝生长速度倍数
  frost: false, frostFirst: 90, frostEvery: 90, frostDur: 20, frostR: 4, frostGlowR: 5, frostWarn: 10,
  iceMul: 1,            // 冰霜等减速效果倍数
  fireMul: 1,           // 灼烧伤害倍数
};

export const SEASONS = {
  spring: {
    id: 'spring', name: '春', title: '春 · 抢地盘', color: '#86efac', ink: '#052e16',
    rules: { rainGap: [35, 60], rainFirst: [35, 60], noDrought: true, hatchMul: 1.2, hpMul: 0.9 },
  },
  summer: {
    id: 'summer', name: '夏', title: '夏 · 守水源', color: '#fde047', ink: '#422006',
    rules: { droughts: 2, wetR: 2, droughtSpd: 1.15, fireExtra: 1, fireFrom: 11 },
  },
  autumn: {
    id: 'autumn', name: '秋', title: '秋 · 囤粮', color: '#fb923c', ink: '#431407',
    rules: { foodMul: 1.4, litterMul: 1.5, corpseFoodMul: 2, waveMul: 1.15, waveHpMul: 0.9 },
  },
  winter: {
    id: 'winter', name: '冬', title: '冬 · 熬过去', color: '#e0f2fe', ink: '#0c4a6e',
    rules: { foodMul: 0.6, growMul: 0.8, countMul: 0.7, hpMul: 1.25, spdMul: 0.9, frost: true, iceMul: 0.5, fireMul: 1.5 },
  },
};

// 外观：地图换色、天气粒子（只影响画面）
export const LOOK = {
  spring: { tint: 'rgba(120,230,140,0.10)', screen: null },
  summer: { tint: 'rgba(250,204,21,0.14)', screen: 'rgba(250,200,60,0.05)' },
  autumn: { tint: 'rgba(234,120,30,0.20)', screen: null, leaves: 26 },
  winter: { tint: 'rgba(235,245,255,0.34)', screen: 'rgba(200,225,255,0.06)', snow: 70, frost: [190, 225, 255, 0.2] },
};

// 说明文字都由上面的数值拼出来，调数值后文字自动跟着变
const pct = m => Math.round(Math.abs(m - 1) * 100) + '%';
const half = m => m === 0.5 ? '减半' : '只剩 ' + Math.round(m * 100) + '%';
const more = m => (m >= 1 ? '+' : '-') + pct(m);
function texts(id, rules) {
  const r = rules || { ...NEUTRAL, ...SEASONS[id].rules };
  if (id === 'spring') return {
    tip: `春：雨更勤（${r.rainGap[0]}~${r.rainGap[1]} 秒一场）、没有干旱；虫巢放虫快 ${pct(r.hatchMul)}，怪物血量 ${more(r.hpMul)}。建议：趁雨多铺菌丝抢地盘。`,
    help: `雨更勤，雨停后 ${r.rainGap[0]}~${r.rainGap[1]} 秒又会下（平时 ${NEUTRAL.rainGap[0]}~${NEUTRAL.rainGap[1]} 秒），下雨时菌丝长得快、不容易被发现；没有干旱。虫巢放虫快 ${pct(r.hatchMul)}，怪物血量 ${more(r.hpMul)}。`,
  };
  if (id === 'summer') return {
    tip: `夏：干旱 ${r.droughts} 次，离水 ${r.wetR} 格内的菌丝不受干旱影响；干旱时怪物快 ${pct(r.droughtSpd)}。建议：先把菌丝铺到水边。`,
    tipHard: `第 ${r.fireFrom} 关起每波虫潮多 ${r.fireExtra} 只火甲虫。`,
    help: `干旱来 ${r.droughts} 次（吸收减半、菌丝变慢、本体脚下的土壤不回血）。离水 ${r.wetR} 格内的菌丝不受干旱影响，干旱时这些地方会泛起浅蓝色；本体在水边也照常回血。干旱期间怪物移动快 ${pct(r.droughtSpd)}。第 ${r.fireFrom} 关起每波虫潮多 ${r.fireExtra} 只火甲虫。`,
  };
  if (id === 'autumn') return {
    tip: `秋：食物多 ${pct(r.foodMul)}、落叶地多 ${pct(r.litterMul)}；虫潮多 ${pct(r.waveMul)}，但虫潮里每只血量 ${more(r.waveHpMul)}。建议：多吃多囤，早点种进攻菇。`,
    help: `食物多 ${pct(r.foodMul)}（刷得也快），落叶地多 ${pct(r.litterMul)}，地上的虫尸、兽骨更常见。虫潮数量多 ${pct(r.waveMul)}，虫潮里每只虫子血量 ${more(r.waveHpMul)}（Boss、精英和平时的怪物不变）。`,
  };
  return {
    tip: `冬：食物少 ${pct(r.foodMul)}、菌丝慢 ${pct(r.growMul)}；怪物少 ${pct(r.countMul)}${r.hpMul === 1 ? '' : '，但血量 ' + more(r.hpMul)}、慢 ${pct(r.spdMul)}。每 ${r.frostEvery} 秒霜冻 ${r.frostDur} 秒，离地上菇 ${r.frostR} 格外的菌丝停长（光菇 ${r.frostGlowR} 格）。冰霜减速${half(r.iceMul)}，灼烧伤害 ${more(r.fireMul)}。`,
    help: `食物少 ${pct(r.foodMul)}（刷得也慢），菌丝长得慢 ${pct(r.growMul)}。怪物数量少 ${pct(r.countMul)}，血量 ${more(r.hpMul)}，移动慢 ${pct(r.spdMul)}。每 ${r.frostEvery} 秒来一次霜冻，持续 ${r.frostDur} 秒（来之前 ${r.frostWarn} 秒提示）：离本体和地上菇超过 ${r.frostR} 格的菌丝停止生长，光菇周围 ${r.frostGlowR} 格不受影响。冰霜孢子等减速效果${half(r.iceMul)}，灼烧孢子伤害 ${more(r.fireMul)}。`,
  };
}
for (const id of SEASON_ORDER) Object.assign(SEASONS[id], texts(id));
// 按某一关实际用的规则生成说明（第 15 关起冬季数值不同）
export function seasonTip(id, rules) { return texts(id, rules).tip; }

// ---------- 第二批：四季怪物变种 ----------
// 现有怪换色（按亮度映射到 ramp 的深色→浅色，TapTap 版用同样算法预先烘好的贴图）+ 一个小标记 + 一个新行为。只在本季、第 from 关起出现。
// 孵化蕈甲、焦壳甲虫、霜甲虫替换虫潮里的蕈甲（不增加总数）；搬粮小鬼单独按时间来。
export const VARIANTS = {
  hatch: { id: 'hatch', season: 'spring', base: 'fbeetle', name: '孵化蕈甲', from: 9, anim: 'fbeetle_hatch_anim', ramp: [[110, 40, 90], [255, 215, 240]],
    kids: 2,          // 死后分出几只小蕈甲
    kidHp: 0.4,       // 小蕈甲血量 = 母体满血 × 这个数（不带词缀，不再分裂）
    kidSize: 0.65,    // 小蕈甲画多大
    kidNut: 0.15 },   // 小蕈甲尸体养分 = 蕈甲尸体 × 这个数（不计入击杀数）
  scorch: { id: 'scorch', season: 'summer', base: 'fbeetle', name: '焦壳甲虫', from: 4, anim: 'fbeetle_scorch_anim', ramp: [[30, 20, 18], [255, 140, 50]],
    fireT: 3,         // 死后原地烧几秒
    fireR: 0.6,       // 烧断脚下几格内的菌丝（本体和地上菇脚下的节点不烧）
    firstMax: 1,      // 第一年每波最多几只（其余变种按 VARIANT_SHARE.firstMax）
    wetR: 2 },        // 离水几格内点不着
  thief: { id: 'thief', season: 'autumn', base: 'ant', name: '搬粮小鬼', from: 5, anim: 'imp_thief_anim', ramp: [[90, 60, 10], [255, 225, 110]],
    first: 60,        // 第一只在第几秒来
    every: 45,        // 之后每隔几秒来一只（每过一年少 everyCut 秒，最少 everyMin 秒）
    everyCut: 5, everyMin: 30,
    maxActive: 2,     // 同时最多几只在场
    carrySpd: 0.85 }, // 叼着食物时的移动速度倍数
  frost: { id: 'frost', season: 'winter', base: 'fbeetle', name: '霜甲虫', from: 7, anim: 'fbeetle_frost_anim', ramp: [[30, 70, 120], [225, 245, 255]],
    armor: 5,         // 前几次被命中只受一半伤害
    armorMul: 0.5 },  // 破甲前受到的伤害倍数（持续伤害也减半，但不算次数）
};
// 虫潮里变种占蕈甲的比例：第一年 15%（每波 1~2 只），之后每年 +5%，最多 25%
export const VARIANT_SHARE = { first: 0.15, perYear: 0.05, max: 0.25, firstMin: 1, firstMax: 2 };
export const SEASON_VARIANT = { spring: 'hatch', summer: 'scorch', autumn: 'thief', winter: 'frost' };

function variantTexts(v) {
  const wetR = v.wetR;
  if (v.id === 'hatch') return {
    tip: `新变种 · 孵化蕈甲（粉色、背上有卵）：死后分出 ${v.kids} 只小蕈甲，小蕈甲血量是它的 ${Math.round(v.kidHp * 100)}%、不会再分裂。克制：毒雾菇、陷阱菇这类能一次打一片的。`,
    help: `变种·孵化蕈甲（第 ${v.from} 关起）：死后分出 ${v.kids} 只小蕈甲（血量 ${Math.round(v.kidHp * 100)}%，不再分裂，小虫尸体养分很少、不算击杀数）。用毒雾菇、陷阱菇对付。`,
  };
  if (v.id === 'scorch') return {
    tip: `新变种 · 焦壳甲虫（焦橙色、头上冒火）：死后原地烧 ${v.fireT} 秒，烧断脚下的菌丝；离水 ${wetR} 格内点不着。克制：在菌网外围就把它打掉。`,
    help: `变种·焦壳甲虫（第 ${v.from} 关起）：死后原地着火 ${v.fireT} 秒，烧断脚下 ${v.fireR} 格内的菌丝（本体和地上菇脚下那一段不烧），离水 ${wetR} 格内点不着。在菌网外围把它打掉。`,
  };
  if (v.id === 'thief') return {
    tip: `新变种 · 搬粮小鬼（金黄色、背着口袋）：叼走地上还没被菌丝吃的食物往地图边跑，跑出去食物就没了；打死它食物掉回原地。同时最多 ${v.maxActive} 只。克制：缠绕菇、射手菇。`,
    help: `变种·搬粮小鬼（第 ${v.from} 关起，每隔 ${v.every} 秒左右来一只，同时最多 ${v.maxActive} 只）：叼走没被菌丝吸收的食物往地图边跑，不咬蘑菇；打死它食物掉回原地。用缠绕菇、射手菇拦住。`,
  };
  return {
    tip: `新变种 · 霜甲虫（冰蓝色、身上有冰甲圈）：前 ${v.armor} 次被命中只受一半伤害；一被灼烧立刻破甲。克制：灼烧孢子、攻速快的进攻菇。`,
    help: `变种·霜甲虫（第 ${v.from} 关起）：冰甲没破时受到的伤害减半，每被孢子、陷阱、闪电等打中一次算一下，${v.armor} 下后破甲；毒、缠绕、菌毯这类持续伤害也减半但不算次数；被灼烧立刻破甲。用灼烧孢子和攻速快的进攻菇。`,
  };
}
for (const k in VARIANTS) Object.assign(VARIANTS[k], variantTexts(VARIANTS[k]));

// 第 i 关的变种：返回 { v, years }（years = 首次出现后过了几年），没有就返回 null
export function variantOf(i) {
  const v = VARIANTS[SEASON_VARIANT[seasonOf(i)]];
  if (!v || i + 1 < v.from) return null;
  return { v, years: Math.floor(i / 8) - Math.floor((v.from - 1) / 8) };
}
// 一波虫潮里有 fb 只蕈甲时，换成变种的只数
export function variantCount(fb, years, firstMax) {
  if (!fb) return 0;
  const S = VARIANT_SHARE, share = Math.min(S.max, S.first + S.perYear * years);
  let c = Math.round(fb * share);
  c = years === 0 ? Math.min(firstMax || S.firstMax, Math.max(S.firstMin, c)) : Math.max(1, c);
  return Math.min(fb, c);
}

// ---------- 第三批：极端天气（第 17 关起，来之前 10 秒提示）----------
export const EXTREME = {
  from: 17, warn: 10,
  // 春·倒春寒：每次雨停后 delay 秒来一次短霜冻（规则同冬季霜冻）
  spring: { id: 'coldsnap', name: '倒春寒', delay: 10, frostDur: 12 },
  // 夏·热浪：第二次干旱变成热浪，持续时间 × durMul；开始时来一群火甲虫（burners 只，每过一年 +perYear）
  summer: { id: 'heatwave', name: '热浪', durMul: 1.6, burners: 4, perYear: 1 },
  // 秋·虫灾：在关卡时长 at 处来一群蕈甲，专门去吃地上的食物（count 只，每过一年 +perYear），吃完再找蘑菇
  autumn: { id: 'plague', name: '虫灾', at: 0.45, count: 10, perYear: 2, eatT: 1.5 },
  // 冬·暴风雪：第 which 次霜冻变成暴风雪：霜冻时长 × frostMul，期间视野 sight 格、怪物速度 × spdMul
  winter: { id: 'blizzard', name: '暴风雪', which: 2, frostMul: 2, sight: -2, spdMul: 0.8 },
};
function extremeTexts() {
  const E = EXTREME, a = E.spring, b = E.summer, c = E.autumn, d = E.winter, fd = NEUTRAL.frostDur;
  a.tip = `第 ${E.from} 关起有倒春寒：每次雨停 ${a.delay} 秒后霜冻 ${a.frostDur} 秒，离本体和地上菇 ${NEUTRAL.frostR} 格外的菌丝停长。`;
  b.tip = `第 ${E.from} 关起有热浪：第二次干旱变成热浪，时长 ×${b.durMul}，开始时来一群火甲虫（${b.burners} 只起）。`;
  c.tip = `第 ${E.from} 关起有虫灾：一群蕈甲（${c.count} 只起）专门去吃地上的食物，吃完再来找你。`;
  d.tip = `第 ${E.from} 关起有暴风雪：第 ${d.which} 次霜冻变成暴风雪，霜冻 ${fd} → ${fd * d.frostMul} 秒，期间菌丝和本体的视野 ${d.sight} 格（地上菇照明不变）、怪物慢 ${Math.round((1 - d.spdMul) * 100)}%。`;
  for (const k of ['spring', 'summer', 'autumn', 'winter']) E[k].help = '极端天气·' + E[k].name + '（来之前 ' + E.warn + ' 秒提示）：' + E[k].tip.replace(/^第 \d+ 关起有[^：]+：/, '');
}
extremeTexts();
// ---------- 第三批：第 15~40 关难度重调（第 1~14 关不变）----------
export const LATE = {
  from: 15,
  diff0: 3.95, slope: 0.11, // 怪物强度：第 14 关 3.95，之后每关 +0.11（原来第 15 关前 +0.15、之后 +0.13）
  graceHive: false,         // 潜伏期里虫巢不放虫（原来每次放 1 只，攒到潜伏期结束一起冲过来，第 15 关起常常一下顶到 120 只）
  specialFrom: 25, specialAdd: 1, // 第 25 关起每波的火甲虫、雷角甲、腐蚀史莱姆、刃螳螂各 +1
  eliteFrom: 25, eliteAt: 0.45,   // 第 25 关起非 Boss 关多一只精英（在关卡时长 45% 处）
  winterHpMul: 1.0, winterFoodMul: 0.85, // 第 15 关起冬季：怪物血量不加（原 +25%）、食物少 15%（原 40%）
  bossFrom: 30, bossHpMul: 0.85,         // 第 30 关起 Boss 血量 ×0.85
};
LATE.help = `第 ${LATE.from} 关起，怪物强度每关只加 ${LATE.slope}（原来 0.13~0.15），潜伏期里虫巢不再攒虫；冬季怪物血量${LATE.winterHpMul === 1 ? '不再加成' : ' +' + Math.round((LATE.winterHpMul - 1) * 100) + '%'}、食物少 ${Math.round((1 - LATE.winterFoodMul) * 100)}%（前面的冬季是 +25%、少 40%）。第 ${LATE.specialFrom} 关起每波多一些会破坏菌丝的特殊怪，非 Boss 关多一只精英；第 ${LATE.bossFrom} 关起 Boss 血量 ×${LATE.bossHpMul}。`;
export function lateDiff(i) { return +(LATE.diff0 + (i - 13) * LATE.slope).toFixed(4); }

// 第 i 关的极端天气：返回 { x, years }，没有就返回 null
export function extremeOf(i) {
  if (i + 1 < EXTREME.from) return null;
  return { x: EXTREME[seasonOf(i)], years: Math.floor(i / 8) - Math.floor((EXTREME.from - 1) / 8) };
}

// 第 i 关（从 0 开始）的季节 id
export function seasonOf(i) { return SEASON_ORDER[Math.floor((i % 8) / PER_SEASON)]; }

// 第 i 关的季节规则（第 1 关没有规则）
export function seasonRules(i) {
  const s = SEASONS[seasonOf(i)];
  return i >= 1 ? { ...NEUTRAL, ...s.rules } : { ...NEUTRAL };
}

// 数量按倍数取整，原来有的至少留 1 个
export function scaleCount(n, mul) { return mul === 1 || !n ? n : Math.max(1, Math.round(n * mul)); }

// 在原来的关卡配置上套季节规则（第 1 关只加外观字段，原有字段一个不动）
export function applySeason(cfg, i) {
  const id = seasonOf(i), sm = seasonRules(i);
  if (i + 1 >= LATE.from && id === 'winter') { sm.hpMul = LATE.winterHpMul; sm.foodMul = LATE.winterFoodMul; }
  cfg.season = id;
  cfg.sm = sm;
  if (i < 1) return cfg;
  cfg.food = Math.round(cfg.food * sm.foodMul);
  cfg.foodEvery = cfg.foodEvery / sm.foodMul;
  cfg.litter = Math.round(cfg.litter * sm.litterMul);
  if (sm.corpseFoodMul !== 1) cfg.foodW = { ...cfg.foodW, dbeetle: cfg.foodW.dbeetle * sm.corpseFoodMul, mouse: cfg.foodW.mouse * sm.corpseFoodMul };
  cfg.hiveEvery = cfg.hiveEvery / sm.hatchMul;
  let ev = cfg.events;
  if (sm.noDrought) ev = ev.filter(e => e.type !== 'drought');
  const d0 = ev.find(e => e.type === 'drought');
  if (d0 && sm.droughts >= 2) ev.push({ t: Math.round(cfg.grace + (cfg.dur - cfg.grace) * 0.6), type: 'drought', dur: d0.dur });
  const wm = sm.waveMul * sm.countMul;
  for (const e of ev) {
    if (e.type === 'wave') {
      for (const k of ['fb', 'fs', 'fg', 'fire', 'thunder', 'acid', 'slash']) e[k] = scaleCount(e[k], wm);
      if (sm.fireExtra && cfg.n >= sm.fireFrom) e.fire += sm.fireExtra;
    } else if (e.type === 'march') e.n = scaleCount(e.n, sm.countMul);
  }
  ev.sort((a, c) => a.t - c.t);
  cfg.events = ev;
  const sp = cfg.spawn;
  for (const k of ['ant0', 'beetle0', 'slug0', 'antMax', 'beetleMax', 'slugMax']) sp[k] = scaleCount(sp[k], sm.countMul);
  const va = variantOf(i);
  if (va && va.v.base === 'fbeetle') {
    for (const e of ev) if (e.type === 'wave') { const c = variantCount(e.fb, va.years, va.v.firstMax); if (c) { e.fb -= c; e.v = va.v.id; e.vc = c; } }
  } else if (va && va.v.id === 'thief') {
    const v = va.v;
    cfg.thief = { first: v.first, every: Math.max(v.everyMin, v.every - v.everyCut * va.years), max: v.maxActive };
  }
  if (sm.frost) {
    cfg.frosts = [];
    for (let t = sm.frostFirst; t < cfg.dur; t += sm.frostEvery) cfg.frosts.push(t);
  }
  const ex = extremeOf(i);
  if (ex) {
    const x = ex.x;
    cfg.extreme = x.id;
    if (x.id === 'heatwave') {
      const ds = ev.filter(e => e.type === 'drought'), d = ds[ds.length - 1];
      if (d) { d.dur = Math.round(d.dur * x.durMul); d.x = 'heatwave'; d.burners = x.burners + x.perYear * ex.years; }
    } else if (x.id === 'plague') {
      ev.push({ t: Math.round(cfg.dur * x.at), type: 'plague', n: x.count + x.perYear * ex.years, x: 'plague' });
      ev.sort((a, c) => a.t - c.t);
    } else if (x.id === 'blizzard') {
      cfg.blizzard = x.which - 1; // 第几次霜冻（从 0 数）
    }
  }
  if (cfg.n >= LATE.from) {
    cfg.diff = lateDiff(i); cfg.hiveHp = 260 * cfg.diff;
    cfg.graceHive = LATE.graceHive;
    if (cfg.n >= LATE.bossFrom) cfg.bossHpMul = LATE.bossHpMul;
    if (cfg.n >= LATE.specialFrom) for (const e of cfg.events) if (e.type === 'wave') for (const k of ['fire', 'thunder', 'acid', 'slash']) if (e[k]) e[k] += LATE.specialAdd;
    if (cfg.n >= LATE.eliteFrom && !cfg.boss) {
      cfg.events.push({ t: Math.round(cfg.dur * LATE.eliteAt), type: 'elite', kind: cfg.n % 2 ? 'beetleKing' : 'slugKing' });
      cfg.events.sort((a, c) => a.t - c.t);
    }
  }
  return cfg;
}

// 变种换色：像素亮度 L 映射到 ramp[0]→ramp[1]（两版共用这一个算法；TapTap 版的贴图由它离线生成）
export function rampPixel(r, g, b, ramp) {
  const l = Math.min(1, (0.3 * r + 0.59 * g + 0.11 * b) / 255 * 1.15), [d, w] = ramp;
  return [Math.round(d[0] + (w[0] - d[0]) * l), Math.round(d[1] + (w[1] - d[1]) * l), Math.round(d[2] + (w[2] - d[2]) * l)];
}
