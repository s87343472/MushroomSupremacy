// 检查：天赋存档转换（0.16.0 天赋树重排，存档版本 2 → 3），与 TapTap 版 tests/check_talent_saves.lua 对应，另加网页版独有的情况：
// 很早的 v1 存档、B 站云存档（新旧两端、多设备）、旧网页缓存改回版本 2、存档写失败。
// 0.16.0 起：旧存档在旧键 mushroom_supremacy_v1（只读），转换结果存到新键 mushroom_supremacy_v3。
// 用法（仓库根目录）：node tools/check_talent_migrate.mjs ，任一条不通过时退出码为 1。不碰真实账号和真实云存档（云端用内存里的假数据）。
const KEY = 'mushroom_supremacy_v1';
let store = {}, failWrites = false;
globalThis.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { if (failWrites) throw new Error('写失败'); store[k] = String(v); },
  removeItem: k => { delete store[k]; },
};
let n = 0;
// 每次用全新的 meta.js（模拟重新打开网页），读到的是当时 localStorage 里的存档
async function open() { return import('../js/meta.js?open=' + (++n)); }

const OLD_FULL = {
  b_hp: 10, b_grow: 10, b_absorb: 10, b_reach: 8, b_cost: 8, b_soil: 5, b_sites: 2, b_lv: 3,
  h_bind: 8, h_poison: 8, h_corpse: 6, h_luck: 3, h_start: 1, s_sight: 8, s_mat: 6, s_tough: 6, s_luck: 3, s_tree: 5,
  p_spore: 6, p_fruit: 6, p_luck: 3, p_reward: 5, c_regen: 8, c_heal: 8, c_smoke: 5, c_luck: 3, c_slot: 1,
};
const v2 = t => ({ version: 2, talents: {}, spent: {}, runs: 0, wins: 0, best: 0, ...t });
const cases = [
  { name: '空存档（没有存档）', data: null, spores: 0, notice: null },
  { name: '坏存档（不是 JSON）', raw: '{坏了', spores: 0, notice: null },
  { name: '坏存档（孢子不是数字）', data: { spores: 'abc', talents: { h_bind: 3 } }, spores: 0, notice: null },
  { name: '只有孢子', data: v2({ spores: 123 }), spores: 123, notice: null },
  { name: '只点根基', data: v2({ spores: 10, talents: { b_hp: 3 }, spent: { base: 57 } }), spores: 10, notice: null, keep: { b_hp: 3 }, baseSpent: 57 },
  { name: '五系全满', data: v2({ spores: 5, talents: OLD_FULL, spent: { base: 4016, hunt: 1443, spread: 1754, spore: 1311, sustain: 1436 } }),
    spores: 5 + 5944 + 595, notice: [5944, 595], keep: { b_hp: 10, b_lv: 3, b_sites: 2 }, baseSpent: 4016 },
  { name: '元素系卡在 299', data: v2({ spores: 1000, talents: { p_spore: 4, p_fruit: 6 }, spent: { spore: 299, base: 40 } }), spores: 1329, notice: [299, 30], baseSpent: 40 },
  { name: '元素系刚好 300', data: v2({ spores: 1000, talents: { p_spore: 5, p_fruit: 6 }, spent: { spore: 300 } }), spores: 1330, notice: [300, 30] },
  { name: '有天赋但没记投入（按等级算）', data: v2({ spores: 0, talents: { h_bind: 2, c_slot: 1 } }), spores: 478, notice: [434, 44] },
  { name: '记的投入比等级算的多（按投入退）', data: v2({ spores: 0, talents: { h_luck: 1 }, spent: { hunt: 500 } }), spores: 550, notice: [500, 50] },
  { name: '退 5 孢子补 1（向上取整）', data: v2({ spores: 0, spent: { sustain: 5 } }), spores: 6, notice: [5, 1] },
  { name: 'v1 老存档（先按 v1 规则退、不补偿）', data: { spores: 20, talents: { old_a: 2, old_b: 1 } }, spores: 20 + (6 + 12) + 6, notice: [24, 0] },
  { name: '已转换过（v3）', data: { version: 3, seq: 40, spores: 77, talents: { b_hp: 1, k_shot: 2 }, spent: { base: 15, hunt: 34 }, v3: { refunded: 100, bonus: 10, from: 2 } },
    spores: 77, notice: null, keep: { b_hp: 1, k_shot: 2 } },
  { name: '转换过、被旧网页改回版本 2', data: { version: 2, spores: 100, talents: { b_hp: 1, h_bind: 3 }, spent: { base: 15, hunt: 57 }, v3: { refunded: 50, bonus: 5, from: 2 } },
    spores: 100, notice: null, keep: { h_bind: 3 } },
  { name: '旧网页在 v3 里点出超过新上限的开疆 8 级', data: { version: 2, spores: 0, talents: { s_sight: 8 }, spent: { spread: 297 }, v3: { refunded: 0, bonus: 0, from: 2 } },
    spores: 175, notice: [175, 0], keep: { s_sight: 5 } },
  { name: '带统计和云端序号', data: v2({ spores: 1, seq: 17, runs: 9, wins: 2, best: 17, talents: { s_tree: 1 }, spent: { spread: 90 } }), spores: 100, notice: [90, 9], stats: [9, 2, 17] },
];

let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('不通过：' + msg); } };
const isInt = x => Number.isInteger(x);

for (const c of cases) {
  store = {};
  if (c.raw) store[KEY] = c.raw; else if (c.data) store[KEY] = JSON.stringify(c.data);
  const legacyBefore = store[KEY];
  const M = await open();
  const m = M.meta;
  ok(store[KEY] === legacyBefore, `${c.name}：0.15 的旧键被改动了（0.15.0 只认它）`);
  if (c.data && typeof c.data.spores === 'number' && !c.data.v3 && (c.data.version || 1) < 3) ok(JSON.parse(store['mushroom_supremacy_v3'] || 'null')?.spores === c.spores, `${c.name}：转换结果没存到新键`);
  ok(m.version === 3, `${c.name}：版本号应为 3，实际 ${m.version}`);
  ok(m.spores === c.spores && isInt(m.spores), `${c.name}：孢子应为 ${c.spores}，实际 ${m.spores}`);
  if (c.notice) ok(m.notice && m.notice.refund === c.notice[0] && m.notice.bonus === c.notice[1], `${c.name}：提示应为 退还 ${c.notice[0]} 补偿 ${c.notice[1]}，实际 ${JSON.stringify(m.notice)}`);
  else ok(!m.notice, `${c.name}：不该有提示`);
  for (const [id, r] of Object.entries(c.keep || {})) ok(M.rank(id) === r, `${c.name}：${id} 应为 ${r}，实际 ${M.rank(id)}`);
  if (c.baseSpent != null) ok(M.branchSpent('base') === c.baseSpent, `${c.name}：根基投入应为 ${c.baseSpent}`);
  for (const [id, r] of Object.entries(m.talents)) ok(M.BY_ID[id] && r <= M.BY_ID[id].max, `${c.name}：留下了无效天赋 ${id}`);
  if (c.stats) ok(m.runs === c.stats[0] && m.wins === c.stats[1] && m.best === c.stats[2], `${c.name}：统计数据变了`);
  if (c.data && typeof c.data.spores === 'number' && !c.data.v3 && (c.data.version || 1) < 3) {
    ok(m.legacyV2 && typeof m.legacyV2.spores === 'number', `${c.name}：没有备份旧天赋`);
    ok(m.v3, `${c.name}：没有 v3 记录`);
    if (c.data.seq) ok(m.seq === c.data.seq + 1, `${c.name}：转换后应立刻存一次（序号 +1）`);
  }
  // 读档时转换过就已经存好了：重开两次，孢子不变；取走提示后不再提示
  M.takeNotice();
  const s1 = m.spores;
  const M2 = await open(), M3 = await open();
  ok(M2.meta.spores === s1 && M3.meta.spores === s1 && !M3.meta.notice, `${c.name}：重复打开后孢子变了或又提示`);
  console.log(`[talent-migrate] ${c.name}：孢子 ${M3.meta.spores}`);
}

// 转换中途存失败：内存里转换了但没写进存档，下次打开还是旧数据，按同样规则再转一次，不会多退
{
  store = { [KEY]: JSON.stringify(v2({ spores: 50, talents: { h_poison: 4, c_heal: 2 }, spent: { hunt: 86, sustain: 34 } })) };
  failWrites = true;
  const A = await open();
  failWrites = false;
  const B = await open(), Cc = await open();
  ok(A.meta.spores === 182 && B.meta.spores === 182 && Cc.meta.spores === 182, `转换中途存失败：应都是 182，实际 ${A.meta.spores} / ${B.meta.spores} / ${Cc.meta.spores}`);
}

// ---------- B 站云存档 ----------
// 云端用内存里的假数据：cloud 是上次上传的 JSON
{
  // 1) 本地已转换（v3），云端还是旧的 v2、序号更小：不采用云端，本地更新要传上去
  store = { [KEY]: JSON.stringify(v2({ spores: 0, seq: 10, talents: { h_bind: 2 }, spent: { hunt: 34 } })) };
  const L = await open();
  const cloudOld = v2({ spores: 0, seq: 10, talents: { h_bind: 2 }, spent: { hunt: 34 } });
  ok(L.meta.seq === 11 && !L.adoptMeta(cloudOld) && L.meta.spores === 34 + 4, '云 1：本地 v3 不该被更旧的云端 v2 覆盖');

  // 2) 云端是 v2、序号更大（另一台没更新的设备后来又玩过）：拿下来先转换那份，只补那份自己的一次
  const cloudNewer = v2({ spores: 7, seq: 30, talents: { c_slot: 1, b_hp: 2 }, spent: { sustain: 400, base: 34 } });
  ok(L.adoptMeta(cloudNewer), '云 2：没采用序号更大的云端存档');
  ok(L.meta.spores === 7 + 400 + 40 && L.meta.version === 3 && L.rank('b_hp') === 2 && !L.rank('c_slot') && L.meta.seq === 31,
    `云 2：云端 v2 转换后孢子应为 447、序号 31，实际 ${L.meta.spores} / ${L.meta.seq}`);
  const uploaded = JSON.parse(store['mushroom_supremacy_v3']);
  ok(uploaded.version === 3 && uploaded.spores === 447, '云 2：转换后的存档没存到本地');
  // 再次采用同一份（序号不再更大）：不变
  ok(!L.adoptMeta(cloudNewer) && L.meta.spores === 447, '云 2：同一份云端存档被采用了两次');

  // 3) 云端已经是 v3（别的设备转换好上传的）：直接采用，不再退还
  const cloudV3 = { ...JSON.parse(store['mushroom_supremacy_v3']), seq: 50, spores: 999 };
  ok(L.adoptMeta(cloudV3) && L.meta.spores === 999 && L.meta.seq === 50, '云 3：采用已转换的云端存档时又退还了');

  // 4) 两台设备：A 先转换上传；B 本地旧存档自己转换。两边都只带一次补偿，孢子不相加
  const old = v2({ spores: 100, seq: 5, talents: { h_poison: 2 }, spent: { hunt: 34 } });
  store = { [KEY]: JSON.stringify(old) };
  const devA = await open();
  const cloud = JSON.stringify(devA.meta); // A 上传
  store = { [KEY]: JSON.stringify(old) };
  const devB = await open();
  const adopted = devB.adoptMeta(JSON.parse(cloud));
  ok(devA.meta.spores === 138 && devB.meta.spores === 138 && !adopted, `云 4：两台设备应都是 138 且 B 不采用同序号的云端，实际 ${devA.meta.spores} / ${devB.meta.spores}`);

  // 5) 旧网页（0.15）拿到 v3 云存档后又存了一次（版本被改回 2，但 v3 记录还在）：新网页再拿到时不再退还
  const oldPageWrote = { ...JSON.parse(cloud), version: 2, seq: 9, spores: 120, talents: { h_poison: 2 } };
  ok(devB.adoptMeta(oldPageWrote) && devB.meta.spores === 120 && devB.meta.version === 3, `云 5：旧网页改回版本 2 后又退还了，实际 ${devB.meta.spores}`);

  // 6) 云端数据坏了：不采用
  ok(!devB.adoptMeta(null) && !devB.adoptMeta({ spores: 'x', seq: 999 }), '云 6：采用了坏的云端数据');
}

console.log(fails ? `[talent-migrate] 不通过 ${fails} 项` : '[talent-migrate] 全部通过');
process.exit(fails ? 1 : 0);
