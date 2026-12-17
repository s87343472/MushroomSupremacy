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
function texts(id) {
  const r = { ...NEUTRAL, ...SEASONS[id].rules };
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
    tip: `冬：食物少 ${pct(r.foodMul)}、菌丝慢 ${pct(r.growMul)}；怪物少 ${pct(r.countMul)}，但血量 ${more(r.hpMul)}、慢 ${pct(r.spdMul)}。每 ${r.frostEvery} 秒霜冻 ${r.frostDur} 秒，离地上菇 ${r.frostR} 格外的菌丝停长（光菇 ${r.frostGlowR} 格）。冰霜减速${half(r.iceMul)}，灼烧伤害 ${more(r.fireMul)}。`,
    help: `食物少 ${pct(r.foodMul)}（刷得也慢），菌丝长得慢 ${pct(r.growMul)}。怪物数量少 ${pct(r.countMul)}，血量 ${more(r.hpMul)}，移动慢 ${pct(r.spdMul)}。每 ${r.frostEvery} 秒来一次霜冻，持续 ${r.frostDur} 秒（来之前 ${r.frostWarn} 秒提示）：离本体和地上菇超过 ${r.frostR} 格的菌丝停止生长，光菇周围 ${r.frostGlowR} 格不受影响。冰霜孢子等减速效果${half(r.iceMul)}，灼烧孢子伤害 ${more(r.fireMul)}。`,
  };
}
for (const id of SEASON_ORDER) Object.assign(SEASONS[id], texts(id));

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
  if (sm.frost) {
    cfg.frosts = [];
    for (let t = sm.frostFirst; t < cfg.dur; t += sm.frostEvery) cfg.frosts.push(t);
  }
  return cfg;
}
