// 局外成长：孢子与天赋树，存在本地（与 TapTap 版 scripts/Game/Meta.lua 一一对应，改一处要同步另一处）
// 0.16.0 天赋树按流派重排：根基 / 孢射 / 菌雾 / 生态 / 坚守。存档版本 2 → 3，见 migrate()。
import './env.js'; // 测试版先换本机存档前缀
// 0.16.0 起天赋存档存在新键；旧键（0.15 的 v2 存档）只读不写：读不到新键时从旧键转换，旧数据原样留着，0.15.0 永远看不到 v3
const KEY = 'mushroom_supremacy_v3';
export const LEGACY_KEY = 'mushroom_supremacy_v1';
export const META_VERSION = 3;
export const BONUS_PCT = 10; // 改版退还时的补偿：退还数的 10%，向上取整

// 系的 id 沿用旧存档（spent 按 id 记账），名字和内容换成按流派分
export const BRANCHES = [
  { id: 'base', name: '根基' },
  { id: 'hunt', name: '孢射' },
  { id: 'spore', name: '菌雾' },
  { id: 'spread', name: '生态' },
  { id: 'sustain', name: '坚守' },
];
// 每层解锁门槛：本系累计投入达到才解锁，五系都是 0 / 150 / 500（tools/check_talent_tiers.mjs 会检查每层都够得着）
export const TIER_REQ = [0, 150, 500];
export const BRANCH_TIER_REQ = {};
export function tierReq(branch, tier) { return (BRANCH_TIER_REQ[branch] || TIER_REQ)[tier]; }

export const TALENTS = [
  // 根基（和 0.15 完全一样，旧存档原样保留）
  { id: 'b_hp', branch: 'base', tier: 0, name: '坚韧孢壁', desc: '生命上限 +4', max: 10, base: 15 },
  { id: 'b_grow', branch: 'base', tier: 0, name: '萌发', desc: '菌丝生长速度 +4%', max: 10, base: 15 },
  { id: 'b_absorb', branch: 'base', tier: 0, name: '腐食', desc: '菌丝吃食物的速度 +3%', max: 10, base: 15 },
  { id: 'b_reach', branch: 'base', tier: 1, name: '远伸', desc: '菌丝长度 +0.25 格', max: 8, base: 35 },
  { id: 'b_cost', branch: 'base', tier: 1, name: '节俭分裂', desc: '每放一根菌丝少花 0.25 点生命', max: 8, base: 35 },
  { id: 'b_soil', branch: 'base', tier: 1, name: '厚土', desc: '扎根处土壤的回血和经验 +10%', max: 5, base: 35 },
  { id: 'b_sites', branch: 'base', tier: 2, name: '风向判读', desc: '每关可选落点 +1', max: 2, base: 120 },
  { id: 'b_lv', branch: 'base', tier: 2, name: '早熟', desc: '第 1 关开局直接多升 1 级（多一次三选一）', max: 3, base: 150 },
  // 孢射：孢子射手、陷阱菇、本体孢弹、元素孢子（“打中才算”）
  { id: 'k_shot', branch: 'hunt', tier: 0, name: '孢压', desc: '孢子射手和本体孢弹的伤害 +2%', max: 8, base: 15 },
  { id: 'k_trap', branch: 'hunt', tier: 0, name: '埋伏', desc: '陷阱菇伤害 +8%，重新埋伏的时间 -4%', max: 6, base: 15 },
  { id: 'k_lamp', branch: 'hunt', tier: 1, name: '孢灯', desc: '地上菇照亮范围 +0.25 格（看得更远，更早发现敌人和食物）', max: 4, base: 35 },
  { id: 'k_ember', branch: 'hunt', tier: 1, name: '余烬', desc: '灼烧和命中中毒的每秒伤害 +15%', max: 5, base: 35 },
  { id: 'h_luck', branch: 'hunt', tier: 1, name: '孢射直觉', desc: '升级三选一时，射手、陷阱、元素等孢射类能力出现的权重 +80%', max: 3, base: 40 },
  { id: 'h_start', branch: 'hunt', tier: 2, name: '天生猎手', desc: '开局就能种孢子射手（不占特性槽）；起手已有射手时改为开局多 35 养分', max: 1, base: 300 },
  { id: 'k_chain', branch: 'hunt', tier: 2, name: '连环孢', desc: '雷鸣孢子弹射距离 +0.5 格，弹射伤害 60% → 70%（2 级 80%）', max: 2, base: 120 },
  // 菌雾：毒雾菇、缠绕菇、致幻菇（“一片一片磨”）
  { id: 'h_poison', branch: 'spore', tier: 0, name: '毒性', desc: '毒雾和中毒伤害 +15%', max: 8, base: 15 },
  { id: 'h_bind', branch: 'spore', tier: 0, name: '菌环收紧', desc: '缠绕菇伤害 +10%', max: 8, base: 15 },
  { id: 'm_haze', branch: 'spore', tier: 0, name: '迷雾', desc: '致幻菇冷却 -6%；被迷失的敌人受到的伤害 +5%', max: 5, base: 15 },
  { id: 'm_spread', branch: 'spore', tier: 1, name: '弥散', desc: '毒雾菇、缠绕菇、致幻菇的范围 +0.15 格', max: 4, base: 35 },
  { id: 'm_grip', branch: 'spore', tier: 1, name: '菌环加固', desc: '每株缠绕菇多缠 1 个敌人，能定住的怪大一级', max: 2, base: 60 },
  { id: 'p_luck', branch: 'spore', tier: 1, name: '菌雾直觉', desc: '升级三选一时，毒雾、缠绕、致幻等菌雾类能力出现的权重 +80%', max: 3, base: 40 },
  { id: 'm_start', branch: 'spore', tier: 2, name: '天生菌术', desc: '第 1 关起就能抽到毒雾菇、缠绕菇、致幻菇；前 3 次升级必出其中一种你还没有的', max: 1, base: 300 },
  { id: 'm_etch', branch: 'spore', tier: 2, name: '蚀甲', desc: '持续伤害每累计 1 秒算一次命中，能磨掉霜甲虫的冰甲', max: 1, base: 200 },
  // 生态：吃食物、菌根、出菇、菌毯、孢子收入
  { id: 'p_spore', branch: 'spread', tier: 0, name: '孢子储备', desc: '种菇消耗的养分 -4%', max: 6, base: 15 },
  { id: 'p_fruit', branch: 'spread', tier: 0, name: '出菇季', desc: '出菇间隔 -8%', max: 6, base: 15 },
  { id: 's_mat', branch: 'spread', tier: 0, name: '菌毯织造', desc: '菌毯铺开速度 +10%', max: 6, base: 15 },
  { id: 's_sight', branch: 'spread', tier: 1, name: '开疆', desc: '菌丝视野 +0.2 格', max: 5, base: 35 },
  { id: 'h_corpse', branch: 'spread', tier: 1, name: '饱餐', desc: '怪物尸体吃得更快 +10%', max: 6, base: 35 },
  { id: 's_luck', branch: 'spread', tier: 1, name: '生态直觉', desc: '升级三选一时，生态类能力出现的权重 +80%', max: 3, base: 40 },
  { id: 's_tree', branch: 'spread', tier: 2, name: '共生网络', desc: '菌根共生每棵树提供的经验和回血 +15%', max: 5, base: 90 },
  { id: 'p_reward', branch: 'spread', tier: 2, name: '孢子丰收', desc: '结算获得的孢子 +6%', max: 5, base: 100 },
  // 坚守：本体硬抗、光菇防线、本体技能
  { id: 'c_regen', branch: 'sustain', tier: 0, name: '自愈', desc: '每秒回复 0.05 生命', max: 8, base: 15 },
  { id: 'c_heal', branch: 'sustain', tier: 0, name: '汲取', desc: '食物送到蘑菇时附带的回血 +6%', max: 8, base: 15 },
  { id: 'c_smoke', branch: 'sustain', tier: 1, name: '技能专精', desc: '本体技能冷却 -6%', max: 5, base: 35 },
  { id: 's_tough', branch: 'sustain', tier: 1, name: '坚实菌柄', desc: '地上菇生命 +8%', max: 6, base: 35 },
  { id: 'g_glow', branch: 'sustain', tier: 1, name: '长明', desc: '光菇生命 +10%，吸引范围 +0.25 格', max: 4, base: 35 },
  { id: 'c_luck', branch: 'sustain', tier: 1, name: '坚守直觉', desc: '升级三选一时，防御类能力出现的权重 +80%', max: 3, base: 40 },
  { id: 'c_slot', branch: 'sustain', tier: 2, name: '多面手', desc: '特性槽 +1（一局能学 9 种特殊能力）', max: 1, base: 400 },
  { id: 'g_last', branch: 'sustain', tier: 2, name: '不屈', desc: '菌核救命后多 1 秒无敌，恢复到的生命 +5%', max: 2, base: 150 },
];
export const BY_ID = Object.fromEntries(TALENTS.map(t => [t.id, t]));

// 0.15 及以前（存档版本 2）的天赋表：只用来给旧存档算退还
export const LEGACY_V2 = {
  b_hp: ['base', 15], b_grow: ['base', 15], b_absorb: ['base', 15], b_reach: ['base', 35], b_cost: ['base', 35], b_soil: ['base', 35],
  b_sites: ['base', 120], b_lv: ['base', 150],
  h_bind: ['hunt', 15], h_poison: ['hunt', 15], h_corpse: ['hunt', 35], h_luck: ['hunt', 40], h_start: ['hunt', 300],
  s_sight: ['spread', 15], s_mat: ['spread', 15], s_tough: ['spread', 35], s_luck: ['spread', 40], s_tree: ['spread', 90],
  p_spore: ['spore', 15], p_fruit: ['spore', 15], p_luck: ['spore', 40], p_reward: ['spore', 100],
  c_regen: ['sustain', 15], c_heal: ['sustain', 15], c_smoke: ['sustain', 35], c_luck: ['sustain', 40], c_slot: ['sustain', 400],
};

export function talentCost(t, rank) { return Math.round(t.base * Math.pow(1.25, rank)); }
const costAt = (base, r) => Math.round(base * Math.pow(1.25, r));
export function paid(base, ranks) { let s = 0; for (let r = 0; r < (ranks || 0); r++) s += costAt(base, r); return s; }
// 改版补偿：退还数的 10%，向上取整（整数运算）
export function bonusOf(refund) { return Math.floor((refund + 9) / 10); }
const num = x => (typeof x === 'number' && x === x ? x : 0);

// 存档转换（读本地存档、采用云端存档时都调用；改了就返回 true，调用方要立刻保存）
//  · 版本 1（很早的网页版）：先按旧规则全额退还（每级 6 + 6 × 当前级），不补偿。
//  · 版本 < 3 且没有 v3 记录：根基系原样保留；其余四系按“已投入”全额退还（和按等级算的花费取大的，一颗不少），
//    再加 10% 补偿（向上取整）；旧天赋备份到 legacyV2；写下 v3 记录和 notice（进游戏弹一次提示）。
//  · 已有 v3 记录（转换过，哪怕被旧网页改回了版本 2）：不再退还、不再补偿；混进的旧版天赋只按旧价格退还、不补偿。
export function migrate(d) {
  let changed = false;
  if (!d.talents || typeof d.talents !== 'object') d.talents = {};
  if (!d.spent || typeof d.spent !== 'object') d.spent = {};
  d.spores = num(d.spores);
  const ver = num(d.version) || 1;
  let v1Refund = 0;
  if (ver < 2 && d.v3 === undefined) {
    for (const r of Object.values(d.talents)) for (let k = 0; k < num(r); k++) v1Refund += 6 + 6 * k;
    d.legacyV1 = { talents: { ...d.talents }, spores: d.spores };
    d.spores += v1Refund;
    d.talents = {}; d.spent = {};
    changed = true;
  }
  if (ver < 3 && d.v3 === undefined) {
    const before = d.spores, per = {};
    for (const [id, r] of Object.entries(d.talents)) {
      const L = LEGACY_V2[id];
      if (L && L[0] !== 'base') per[L[0]] = (per[L[0]] || 0) + paid(L[1], num(r));
    }
    let refund = 0;
    for (const b of ['hunt', 'spread', 'spore', 'sustain']) refund += Math.max(num(d.spent[b]), per[b] || 0);
    const bonus = bonusOf(refund);
    d.legacyV2 = { talents: { ...d.talents }, spent: { ...d.spent }, spores: before, version: ver };
    const keep = {};
    for (const [id, r] of Object.entries(d.talents)) if (LEGACY_V2[id] && LEGACY_V2[id][0] === 'base') keep[id] = r;
    d.talents = keep;
    d.spent = { base: num(d.spent.base) };
    d.spores = before + refund + bonus;
    d.v3 = { refunded: refund, bonus, from: ver };
    if (refund + v1Refund > 0) d.notice = { refund: refund + v1Refund, bonus };
    changed = true;
  }
  // 混进的旧天赋（例如还开着的旧网页在转换后又买了旧天赋）：新树里没有的、或者超过新上限的等级，按旧价格退还，不补偿
  let stray = 0;
  for (const id of Object.keys(d.talents).sort()) {
    const r = num(d.talents[id]), t = BY_ID[id], L = LEGACY_V2[id];
    const keep = t ? Math.min(r, t.max) : 0;
    if (r <= keep) continue;
    const base = L ? L[1] : t ? t.base : 0;
    const c = paid(base, r) - paid(base, keep);
    stray += c;
    if (L) d.spent[L[0]] = Math.max(0, num(d.spent[L[0]]) - c);
    if (keep > 0) d.talents[id] = keep; else delete d.talents[id];
  }
  if (stray > 0) {
    d.spores += stray;
    d.notice = d.notice || { refund: 0, bonus: 0 };
    d.notice.refund += stray;
    changed = true;
  }
  if (d.version !== META_VERSION) { d.version = META_VERSION; changed = true; }
  return changed;
}

let loadChanged = false;
export const meta = load();

function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* 忽略损坏的存档 */ }
  if (!d) { try { d = JSON.parse(localStorage.getItem(LEGACY_KEY)); } catch (e) { d = null; } } // 还没转换过：读旧存档
  if (!d || typeof d.spores !== 'number') return fresh();
  d = { talents: {}, runs: 0, wins: 0, best: 0, spent: {}, ...d };
  loadChanged = migrate(d);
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
// 读本地存档时转换过就立刻存一次（序号 +1）；存失败也没关系，下次读到的还是旧数据，会按同样规则再转一次，不会重复退
if (loadChanged) saveMeta();
// 用云端那份替换本地（云端更新时）。云端那份如果是旧版本，先在那份数据上转换，再存一次（序号 +1，会同步回云端）
export function adoptMeta(d) {
  if (!d || typeof d.spores !== 'number' || (d.seq || 0) <= (meta.seq || 0)) return false;
  const changed = migrate(d);
  for (const k of Object.keys(meta)) delete meta[k];
  Object.assign(meta, { talents: {}, spent: {}, runs: 0, wins: 0, best: 0 }, d);
  if (changed) saveMeta();
  else try { localStorage.setItem(KEY, JSON.stringify(meta)); } catch (e) { /* 忽略 */ }
  return true;
}
// 改版提示：取一次就清掉
export function takeNotice() {
  const n = meta.notice;
  if (!n) return null;
  delete meta.notice;
  saveMeta();
  return n;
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
  const t = BY_ID[id];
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
