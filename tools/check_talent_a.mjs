// 检查：天赋技能检查的 A 类 9 条（A1~A6、A8~A10；A7 暴风雪另由第三批处理），与 TapTap 版 tests/check_talent_a.lua 一一对应。
// 在 tools/ 下，不进游戏包。用法（仓库根目录）：node tools/check_talent_a.mjs ，任一条不通过时退出码为 1
// 不开浏览器：用最小的桩（localStorage、Image、canvas）在 node 里加载 js/game.js，直接调真实的游戏函数。

// ---------- 桩 ----------
const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
class Img { constructor() { this.complete = true; this.width = 16; this.height = 16; } set src(v) {} addEventListener() {} }
globalThis.Image = Img;
globalThis.DOMMatrix = class { scale() { return this; } translate() { return this; } };
const fn = function () { return any; };
const any = new Proxy(fn, {
  get: (t, k) => k === 'data' ? new Uint8ClampedArray(64) : (k === 'width' || k === 'height') ? 16 : k === Symbol.toPrimitive ? () => 0 : any,
  set: () => true, apply: () => any,
});
globalThis.document = { createElement: () => ({ getContext: () => any, width: 0, height: 0, style: {} }), addEventListener() {}, body: {} };
globalThis.window = globalThis; globalThis.addEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });

const meta = await import('../js/meta.js');
const sp = await import('../js/sprites.js');
for (const O of [sp.IMG, sp.ANIM]) if (O) Object.setPrototypeOf(O, new Proxy({}, { get: (t, k) => typeof k === 'string' ? Object.assign(new Img(), { frames: 4, w: 16, h: 16 }) : undefined }));
const g = await import('../js/game.js');
const X = g.__season;

// ---------- 工具 ----------
const results = [];
function check(id, ok, msg) { results.push({ id, ok }); console.log(`[${id}] ${ok ? '通过' : '不通过'} ${msg || ''}`); }
const U = id => g.UPGRADES.find(u => u.id === id);
const reqOk = (id, P) => { const u = U(id); return !u.req || !!u.req(P); };
function newGame(strain, talents = {}, stage = 0) {
  for (const k of Object.keys(meta.meta.talents)) delete meta.meta.talents[k];
  Object.assign(meta.meta.talents, talents);
  g.newRun(strain);
  if (stage) g.startStage(stage);
  g.rootAt(0);
  g.G.S.grace = 1e9;
  g.G.S.monsters.length = 0; // 清掉开局刷的怪（否则雷鸣弹射可能弹到它们）
  return g.G;
}
function plant(type, dx, dy) { const S = g.G.S; return X.addShroom(type, X.addNode(S.core.x + dx, S.core.y + dy, 0), true); }
function mon(type, x, y) { const m = X.spawnMonster(type); Object.assign(m, { x, y, hp: 1e6, maxHp: 1e6, stun: 1e9 }); return m; }
function offered(id, n) {
  for (let i = 0; i < n; i++) { g.G.offerN = 10; if (g.pickUpgrades(3).some(u => u.id === id)) return true; }
  return false;
}
const near = (a, b) => Math.abs(a - b) < 1e-6;
function step(id, f) { try { f(); } catch (e) { check(id, false, '检查出错：' + (e && e.stack || e)); } }

// A1 光菇说明（网页版本来就对，这条确认不被改坏）
step('A1', () => { const d = g.TT.glow.desc; check('A1', d.includes('140') && !d.includes('吸收'), '光菇说明：' + d); });

// A2 天生猎手：已有射手时不再给“孢子射手”
step('A2', () => { const G = newGame('hide', { h_start: 1 }); check('A2', G.P.towers.shooter === true && !offered('t_shooter', 300), '天生猎手开局后三选一不出现孢子射手'); });

// A3 节约分裂到 2.5 下限后不再出现
step('A3', () => {
  const G = newGame('hide', { b_cost: 8 });
  for (let i = 0; i < 2; i++) { U('cost').apply(G.P); G.P.taken.cost = i + 1; }
  check('A3', G.P.cost === 2.5 && !offered('cost', 300), `生命花费 ${G.P.cost} 时不再出现节约分裂`);
});

// A4 范围圈与实际一致
step('A4', () => {
  const G = newGame('brute'); G.P.rangeAdd = 2;
  const f = g.rangeOf;
  const ok = typeof f === 'function' && near(f('shooter', G.P, 1), 6) && near(f('fog', G.P, 1), 3.5) && near(f('halluc', G.P, 2), 4.5)
    && near(f('bind', G.P, 3), 2.2) && f('glow', G.P, 1) == null;
  check('A4', ok, '范围圈函数 rangeOf 存在且数值与战斗一致');
});

// A5 坚韧菌盖、菌王对已种的菇生效，按比例加血，替身不变；重复同步不重复加
step('A5', () => {
  const G = newGame('brute');
  const s1 = plant('shooter', 2, 0), s2 = plant('glow', -2, 0), dc = plant('decoy', 0, 2);
  s2.hp = s2.maxHp / 2;
  G.pendingLv = 5;
  g.chooseUpgrade(U('tw_hp'));
  const a = near(s1.maxHp, 36) && near(s2.hp / s2.maxHp, 0.5) && dc.maxHp === 60;
  g.chooseEvo(g.EVOS[1][0]); // 菌王
  const b = near(s1.maxHp, 45) && near(s2.maxHp, 210) && dc.maxHp === 60;
  G.P.nutri = 9999; g.evolveShroom(s1);
  const c = near(s1.maxHp, 67.5);
  if (g.syncTowerHp) { g.syncTowerHp(); g.syncTowerHp(); }
  const d = near(s1.maxHp, 67.5);
  const s3 = plant('shooter', 0, -2);
  const e = near(s3.maxHp, 45);
  check('A5', a && b && c && d && e, `已种射手 ${s1.maxHp.toFixed(1)} / 光菇半血比例 ${(s2.hp / s2.maxHp).toFixed(2)} / 替身 ${dc.maxHp} / 新种 ${s3.maxHp.toFixed(1)}`);
});

// A6 学习条件和真实生效的菇一致
step('A6', () => {
  const P = newGame('hide').P;
  const only = o => { for (const k of ['fog', 'bind', 'halluc', 'trap', 'shooter']) delete P.towers[k]; P.coreGun = 0; P.coreStorm = 0; Object.assign(P.towers, o.towers || {}); P.coreGun = o.gun || 0; P.coreStorm = o.storm || 0; };
  only({ towers: { fog: true } });
  const fogOk = !reqOk('e_ice', P) && !reqOk('e_fire', P) && !reqOk('e_dark', P) && !reqOk('e_light', P) && reqOk('tw_speed', P) // 0.16.0 起攻速对毒雾有效
    && reqOk('e_poison', P) && reqOk('tw_dmg', P) && reqOk('tw_range', P);
  only({ towers: { bind: true } });
  const bindOk = !reqOk('e_fire', P) && reqOk('tw_speed', P) && !reqOk('tw_range', P) && reqOk('tw_dmg', P);
  only({ towers: { halluc: true } });
  const hallucOk = !reqOk('tw_dmg', P) && !reqOk('e_fire', P) && reqOk('tw_speed', P) && reqOk('tw_range', P);
  only({ towers: { trap: true } });
  const trapOk = reqOk('e_fire', P) && reqOk('e_ice', P) && reqOk('e_dark', P) && reqOk('tw_dmg', P) && !reqOk('tw_speed', P) && !reqOk('e_thunder', P);
  only({ gun: 1 });
  const gunOk = reqOk('e_fire', P) && reqOk('tw_speed', P) && reqOk('tw_dmg', P) && reqOk('e_thunder', P);
  only({ storm: 1 });
  const stormOk = reqOk('e_fire', P) && reqOk('tw_dmg', P) && !reqOk('tw_speed', P);
  only({});
  const textOk = U('tw_speed').desc.includes('致幻') && U('e_fire').desc.includes('陷阱');
  let full = true;
  for (const st of g.STRAINS.map(x => x.id)) { // 全部起手（0.16.0 起有 4 个）
    const G = newGame(st);
    for (let lv = 1; lv <= 6; lv++) { G.P.level = lv; for (let i = 0; i < 30; i++) { G.offerN = 0; if (g.pickUpgrades(3).length < 3) full = false; } }
  }
  check('A6', fogOk && bindOk && hallucOk && trapOk && gunOk && stormOk && textOk && full,
    `毒雾${fogOk} 缠绕${bindOk} 致幻${hallucOk} 陷阱${trapOk} 孢弹${gunOk} 风暴${stormOk} 说明${textOk} 前期抽满${full}`);
});

// A8 雷鸣弹射不带主目标的圣光加成
step('A8', () => {
  const G = newGame('brute');
  G.P.el.thunder = 1; G.P.el.light = 2;
  const k = mon('beetleKing', G.S.core.x + 20, G.S.core.y), n = mon('beetle', k.x + 1, k.y);
  X.hitMonster(k, 10, true);
  const dk = 1e6 - k.hp, dn = 1e6 - n.hp;
  check('A8', near(dk, 18) && near(dn, 6), `打精英 ${dk.toFixed(1)}，弹到普通怪 ${dn.toFixed(1)}（应 18 / 6）`);
});

// A9 白腐分解对地上的甲虫尸体也翻倍（走真实的 update）
step('A9', () => {
  const eat = rot => {
    const G = newGame('hide');
    G.P.whiteRot = rot;
    G.S.foods.length = 0; G.S.monsters.length = 0; G.S.cfg.foodEvery = 1e9;
    X.addFood('dbeetle', G.S.core.x, G.S.core.y, true);
    const f = G.S.foods[G.S.foods.length - 1], before = f.nut;
    g.update(0.1);
    return before - f.nut;
  };
  const plain = eat(false), rot = eat(true);
  check('A9', near(rot / plain, 2), `甲虫尸体吸收：普通 ${plain.toFixed(3)}，白腐 ${rot.toFixed(3)}`);
});

// A10 待选升级/进化跟着存档走；旧存档（没有这两项）也不丢不重
step('A10', () => {
  const G = newGame('brute');
  G.P.level = 6; G.pendingLv = 2; G.pendingEvo = 1;
  g.saveRun(); g.continueRun();
  const n1ok = g.G.pendingLv === 2 && (g.G.pendingEvo || 0) === 1;
  const put = (lv, evo) => { const d = g.savedRun(); delete d.pendingLv; delete d.pendingEvo; d.P.level = lv; d.P.evo = evo; localStorage.setItem('mushroom_run_v2', JSON.stringify(d)); g.continueRun(); };
  put(6, []); const oldOk = (g.G.pendingEvo || 0) === 1 && g.G.pendingLv === 0;
  put(7, ['iron']); const noDouble = (g.G.pendingEvo || 0) === 0;
  put(13, []); const two = (g.G.pendingEvo || 0) === 2;
  check('A10', n1ok && oldOk && noDouble && two, `新存档${n1ok} 旧存档补回${oldOk} 已选不重复${noDouble} 跨两档${two}`);
});

const pass = results.filter(r => r.ok).length;
console.log(`[talent-a] ${pass}/${results.length} 通过`);
process.exit(pass === results.length ? 0 : 1);
