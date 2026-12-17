// 局外成长：孢子与天赋树，存在本地
const KEY = 'mushroom_supremacy_v1';
const META_VERSION = 2;

// 天赋树：5 系，每系 3 层；在本系累计投入达到 tierReq(系, 层) 才解锁下一层
export const BRANCHES = [
  { id: 'base', name: '基础' },
  { id: 'hunt', name: '进攻' },
  { id: 'spread', name: '生态' },
  { id: 'spore', name: '元素' },
  { id: 'sustain', name: '防御' },
];
// 默认门槛 0 / 150 / 500；元素系前两层全点满只有 491，第 3 层单独降到 300
// （tools/check_talent_tiers.mjs 会检查每一层都够得着）
export const TIER_REQ = [0, 150, 500];
export const BRANCH_TIER_REQ = { spore: [0, 150, 300] };
export function tierReq(branch, tier) { return (BRANCH_TIER_REQ[branch] || TIER_REQ)[tier]; }

export const TALENTS = [
  // 基础
  { id: 'b_hp', branch: 'base', tier: 0, name: '坚韧孢壁', desc: '生命上限 +4', max: 10, base: 15 },
  { id: 'b_grow', branch: 'base', tier: 0, name: '萌发', desc: '菌丝生长速度 +4%', max: 10, base: 15 },
  { id: 'b_absorb', branch: 'base', tier: 0, name: '腐食', desc: '菌丝吃食物的速度 +3%', max: 10, base: 15 },
  { id: 'b_reach', branch: 'base', tier: 1, name: '远伸', desc: '菌丝长度 +0.25 格', max: 8, base: 35 },
  { id: 'b_cost', branch: 'base', tier: 1, name: '节俭分裂', desc: '每放一根菌丝少花 0.25 点生命', max: 8, base: 35 },
  { id: 'b_soil', branch: 'base', tier: 1, name: '厚土', desc: '扎根处土壤的回血和经验 +10%', max: 5, base: 35 },
  { id: 'b_sites', branch: 'base', tier: 2, name: '风向判读', desc: '每关可选落点 +1', max: 2, base: 120 },
  { id: 'b_lv', branch: 'base', tier: 2, name: '早熟', desc: '第 1 关开局直接多升 1 级（多一次三选一）', max: 3, base: 150 },
  // 捕猎
  { id: 'h_bind', branch: 'hunt', tier: 0, name: '菌环收紧', desc: '缠绕菇伤害 +10%', max: 8, base: 15 },
  { id: 'h_poison', branch: 'hunt', tier: 0, name: '毒性', desc: '毒雾和中毒伤害 +15%', max: 8, base: 15 },
  { id: 'h_corpse', branch: 'hunt', tier: 1, name: '饱餐', desc: '猎物尸体吃得更快 +10%', max: 6, base: 35 },
  { id: 'h_luck', branch: 'hunt', tier: 1, name: '猎手直觉', desc: '升级三选一时，进攻类能力出现的权重 +80%', max: 3, base: 40 },
  { id: 'h_start', branch: 'hunt', tier: 2, name: '天生猎手', desc: '开局就能种孢子射手（不占特性槽）', max: 1, base: 300 },
  // 扩张
  { id: 's_sight', branch: 'spread', tier: 0, name: '开疆', desc: '菌丝视野 +0.1 格', max: 8, base: 15 },
  { id: 's_mat', branch: 'spread', tier: 0, name: '菌毯织造', desc: '菌毯铺开速度 +10%', max: 6, base: 15 },
  { id: 's_tough', branch: 'spread', tier: 1, name: '坚实菌柄', desc: '地上菇生命 +8%', max: 6, base: 35 },
  { id: 's_luck', branch: 'spread', tier: 1, name: '生态直觉', desc: '升级三选一时，生态类能力出现的权重 +80%', max: 3, base: 40 },
  { id: 's_tree', branch: 'spread', tier: 2, name: '共生网络', desc: '菌根共生每棵树提供的经验和回血 +15%', max: 5, base: 90 },
  // 繁殖
  { id: 'p_spore', branch: 'spore', tier: 0, name: '孢子储备', desc: '种菇消耗的养分 -5%', max: 6, base: 15 },
  { id: 'p_fruit', branch: 'spore', tier: 0, name: '出菇季', desc: '出菇间隔 -8%', max: 6, base: 15 },
  { id: 'p_luck', branch: 'spore', tier: 1, name: '元素直觉', desc: '升级三选一时，元素类能力出现的权重 +80%', max: 3, base: 40 },
  { id: 'p_reward', branch: 'spore', tier: 2, name: '孢子丰收', desc: '结算获得的孢子 +6%', max: 5, base: 100 },
  // 续航
  { id: 'c_regen', branch: 'sustain', tier: 0, name: '自愈', desc: '每秒回复 0.05 生命', max: 8, base: 15 },
  { id: 'c_heal', branch: 'sustain', tier: 0, name: '汲取', desc: '食物送到蘑菇时附带的回血 +6%', max: 8, base: 15 },
  { id: 'c_smoke', branch: 'sustain', tier: 1, name: '技能专精', desc: '本体技能冷却 -6%', max: 5, base: 35 },
  { id: 'c_luck', branch: 'sustain', tier: 1, name: '防御直觉', desc: '升级三选一时，防御类能力出现的权重 +80%', max: 3, base: 40 },
  { id: 'c_slot', branch: 'sustain', tier: 2, name: '多面手', desc: '特性槽 +1（一局能学 9 种特殊能力）', max: 1, base: 400 },
];

export function talentCost(t, rank) { return Math.round(t.base * Math.pow(1.25, rank)); }

export const meta = load();

function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* 忽略损坏的存档 */ }
  if (!d || typeof d.spores !== 'number') return fresh();
  d = { talents: {}, runs: 0, wins: 0, best: 0, spent: {}, ...d };
  if ((d.version || 1) < 2) {
    // 旧版天赋按花费全额退还：每级花费 6 + 6 × 当前级
    let refund = 0;
    for (const r of Object.values(d.talents || {})) for (let k = 0; k < r; k++) refund += 6 + 6 * k;
    d.spores += refund;
    d.talents = {}; d.spent = {};
    d.refunded = refund;
  }
  d.version = META_VERSION;
  return d;
}

function fresh() { return { version: META_VERSION, spores: 0, talents: {}, spent: {}, runs: 0, wins: 0, best: 0 }; }

// 每次保存序号 +1；云存档（B站 Toy）按序号判断哪份更新
export const metaHooks = { onSave: null };
export function saveMeta() {
  meta.seq = (meta.seq || 0) + 1;
  try { localStorage.setItem(KEY, JSON.stringify(meta)); } catch (e) { /* 隐私模式等 */ }
  if (metaHooks.onSave) metaHooks.onSave(JSON.stringify(meta));
}
// 用云端那份替换本地（云端更新时）
export function adoptMeta(d) {
  if (!d || typeof d.spores !== 'number' || (d.seq || 0) <= (meta.seq || 0)) return false;
  for (const k of Object.keys(meta)) delete meta[k];
  Object.assign(meta, { talents: {}, spent: {}, runs: 0, wins: 0, best: 0 }, d);
  try { localStorage.setItem(KEY, JSON.stringify(meta)); } catch (e) { /* 忽略 */ }
  return true;
}

export function resetMeta() {
  const f = fresh();
  for (const k of Object.keys(meta)) delete meta[k];
  Object.assign(meta, f);
  saveMeta();
}

export function rank(id) { return meta.talents[id] || 0; }
export function branchSpent(b) { return meta.spent[b] || 0; }
export function tierOpen(t) { return branchSpent(t.branch) >= tierReq(t.branch, t.tier); }

export function buyTalent(id) {
  const t = TALENTS.find(x => x.id === id);
  const r = rank(id);
  if (!t || r >= t.max || !tierOpen(t)) return false;
  const c = talentCost(t, r);
  if (meta.spores < c) return false;
  meta.spores -= c;
  meta.talents[id] = r + 1;
  meta.spent[t.branch] = branchSpent(t.branch) + c;
  saveMeta();
  return true;
}
