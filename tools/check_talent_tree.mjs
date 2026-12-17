// 检查：0.16.0 新天赋树里每条新天赋、改动天赋的效果，以及顺带修的 B1、B2、B4、B5、B9。
// 与 TapTap 版 tests/check_talent_tree.lua 一一对应。用法（仓库根目录）：node tools/check_talent_tree.mjs ，任一条不通过时退出码为 1
const { meta, g, X, setTalents } = await import('./node_game.mjs');

const results = [];
function check(id, ok, msg) { results.push({ id, ok }); console.log(`[${id}] ${ok ? '通过' : '不通过'} ${msg || ''}`); }
const U = id => g.UPGRADES.find(u => u.id === id);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const f3 = x => (+x).toFixed(3);
function newGame(strain, talents = {}, stage = 0) {
  setTalents(talents);
  g.newRun(strain);
  if (stage) g.startStage(stage);
  g.rootAt(0);
  g.G.S.grace = 1e9;
  g.G.S.monsters.length = 0; // 清掉开局刷的怪，只留检查自己放的
  return g.G;
}
const plant = (type, dx, dy) => { const S = g.G.S; return X.addShroom(type, X.addNode(S.core.x + dx, S.core.y + dy, 0), true); };
const mon = (type, x, y) => Object.assign(X.spawnMonster(type), { x, y, hp: 1e6, maxHp: 1e6, stun: 1e9 });
const take = (id, n = 1) => { for (let i = 0; i < n; i++) { U(id).apply(g.G.P); g.G.P.taken[id] = (g.G.P.taken[id] || 0) + 1; } };
function simShrooms(sec, mons = []) {
  const dt = 1 / 30;
  for (let i = 0; i < Math.floor(sec * 30); i++) { X.updateShrooms(dt); for (const m of mons) if (!m.dead) X.updateMonster(m, dt); }
}
const lost = m => 1e6 - m.hp;
function step(id, f) { try { f(); } catch (e) { check(id, false, '检查出错：' + (e && e.stack || e)); } }

step('T0', () => {
  const names = meta.BRANCHES.map(b => b.name).join('/');
  const ok = names === '根基/孢射/菌雾/生态/坚守' && meta.TALENTS.length === 39 && meta.BRANCHES.every(b => meta.tierReq(b.id, 1) === 150 && meta.tierReq(b.id, 2) === 500);
  check('T0', ok, `五系名字、39 条天赋、门槛 0/150/500：${names} ${meta.TALENTS.length}`);
});
step('孢压', () => {
  newGame('brute', { k_shot: 5 });
  const s = plant('shooter', 2, 0), m = mon('beetle', s.x + 1, s.y);
  g.G.S.lit.fill(1); s.cd = 0;
  simShrooms(0.5, [m]);
  check('孢压', near(lost(m), 5.5), `射手一发 ${f3(lost(m))}（应 5.5）`);
});
step('埋伏', () => {
  newGame('hide', { k_trap: 5 });
  const s = plant('trap', 2, 0), m = mon('beetle', s.x + 0.2, s.y);
  simShrooms(0.1, [m]);
  check('埋伏', near(lost(m), 42) && near(s.cd2, 9.6, 0.15), `陷阱伤害 ${f3(lost(m))}（应 42），重埋 ${f3(s.cd2)}（应 9.6）`);
});
step('孢灯', () => {
  // 地上菇照明 +0.25/级（看毒雾菇旁 3.8 格那一格亮不亮）
  const lit = lamp => {
    const G = newGame('hide', { k_lamp: lamp });
    const f = plant('fog', 0, 3);
    X.computeLight();
    return !!G.S.lit[Math.floor(f.y) * 72 + Math.floor(f.x + 3.8)];
  };
  const a = lit(0), b = lit(4);
  check('孢灯', a === false && b === true, `毒雾菇旁 3.8 格：没有孢灯 ${a}，孢灯 4 级 ${b}`);
});
step('B3', () => {
  // 射手至少照亮自己的射程，3.8 格外的怪打得到（原来射手只照亮 3 格）
  newGame('brute');
  const s = plant('shooter', 0, 3), m = mon('beetle', s.x + 3.8, s.y + 0.01);
  X.computeLight(); s.cd = 0;
  simShrooms(1.5, [m]);
  check('B3', lost(m) > 0, `3.8 格外的怪 1.5 秒伤害 ${f3(lost(m))}`);
});
step('余烬', () => {
  const G = newGame('brute', { k_ember: 2 });
  G.P.el.fire = 1; G.P.el.poison = 1;
  const m = mon('beetle', 30, 30);
  X.hitMonster(m, 1, false);
  check('余烬', near(m.burnDps, 2.6) && near(m.poisonDps, 1.95), `灼烧 ${f3(m.burnDps)}（应 2.6），中毒 ${f3(m.poisonDps)}（应 1.95）`);
});
step('直觉', () => {
  const P = newGame('hide', { h_luck: 2, p_luck: 3, s_luck: 1, c_luck: 1 }).P, L = id => g.luckOf(P, id);
  const ok = L('t_shooter') === 2 && L('t_trap') === 3 && L('t_fog') === 3 && L('tw_dmg') === 5 && L('myco') === 1 && L('t_glow') === 1 && L('hp') === 0;
  check('直觉', ok, `射手 ${L('t_shooter')} 陷阱 ${L('t_trap')} 毒雾 ${L('t_fog')} 孢子强化 ${L('tw_dmg')}`);
});
step('天生猎手', () => {
  const a = newGame('hide', { h_start: 1 }).P;
  const b = newGame('brute', { h_start: 1 }).P, b0 = newGame('brute', {}).P;
  check('天生猎手', a.towers.shooter === true && a.nutri === 45 && b.nutri === b0.nutri + 35 && b.taken.t_shooter === 1, `苟着射手 ${a.towers.shooter}，莽夫养分 ${b0.nutri} → ${b.nutri}`);
});
step('连环孢', () => {
  const G = newGame('brute', { k_chain: 2 });
  G.P.el.thunder = 1;
  const a = mon('beetle', 30, 30), b = mon('beetle', 32.8, 30);
  X.hitMonster(a, 10, true);
  check('连环孢', near(lost(b), 8), `2.8 格外弹射伤害 ${f3(lost(b))}（应 8）`);
});
step('迷雾', () => {
  newGame('hide', { m_haze: 3 });
  const s = plant('halluc', 2, 0), m = mon('beetle', s.x + 1, s.y);
  m.stun = 0; s.cd = 0;
  X.updateShrooms(1 / 30);
  const cdOk = near(s.cd, 5.74, 0.05);
  m.stun = 1e9;
  const before = m.hp;
  X.damageMon(m, 10);
  check('迷雾', cdOk && m.confT > 0 && near(before - m.hp, 11.5), `冷却 ${f3(s.cd)}（应 5.74），迷失时受伤 ${f3(before - m.hp)}（应 11.5）`);
});
step('弥散', () => {
  const P = newGame('hide', { m_spread: 4 }).P, r = t => g.rangeOf(t, P, 1);
  check('弥散', near(r('fog'), 3.1) && near(r('bind'), 2.8) && near(r('halluc'), 3.6) && near(r('shooter'), 4), `毒雾 ${f3(r('fog'))} 缠绕 ${f3(r('bind'))} 射手 ${f3(r('shooter'))}`);
});
step('菌环加固', () => {
  newGame('hide', { m_grip: 1 });
  take('t_bind');
  const s = plant('bind', 2, 0);
  const ms = [mon('beetle', s.x + 0.5, s.y), mon('beetle', s.x - 0.5, s.y), mon('beetle', s.x, s.y + 0.5)];
  simShrooms(0.2, ms);
  check('菌环加固', s.held.length === 2, `缠住 ${s.held.length} 个（应 2）`);
});
step('天生菌术', () => {
  let G = newGame('hide', { m_start: 1 });
  G.P.level = 2;
  const seen = {}; let always = true;
  for (let i = 0; i < 200; i++) {
    G.offerN = 0;
    let got = false;
    for (const u of g.pickUpgrades(3)) if (g.MIRE_UNLOCK.has(u.id)) { seen[u.id] = true; got = true; }
    always = always && got;
  }
  G = newGame('hide', {});
  G.P.level = 2;
  let early = false;
  for (let i = 0; i < 200; i++) { G.offerN = 0; for (const u of g.pickUpgrades(3)) if ((u.minLv || 0) > 2) early = true; }
  check('天生菌术', always && seen.t_fog && seen.t_bind && seen.t_halluc && !early, `有天赋时前 3 次必出 ${always}，三种都出现 ${!!(seen.t_fog && seen.t_bind && seen.t_halluc)}；没天赋时 2 级出现 3 级菇 ${early}`);
});
step('蚀甲', () => {
  const left = etch => {
    const G = newGame('hide', { m_etch: etch ? 1 : 0 }, 6);
    G.P.towers.fog = true;
    const s = plant('fog', 2, 0), m = mon('fbeetle', s.x + 1, s.y);
    X.makeVariant(m, 'frost');
    simShrooms(6, [m]);
    return m.armor;
  };
  const a = left(false), b = left(true);
  check('蚀甲', a === 5 && b === 0, `毒雾里 6 秒后冰甲：没蚀甲 ${a}，有蚀甲 ${b}`);
});
step('B5', () => {
  const P = newGame('hide', { p_spore: 6, s_sight: 5 }).P;
  check('B5', near(P.costMul, 0.76) && near(P.sight, 3.5), `种菇花费 ${f3(P.costMul)}（应 0.76），视野 ${f3(P.sight)}（应 3.5）`);
});
step('长明', () => {
  const G = newGame('hide', { g_glow: 4 });
  const s = plant('glow', 2, 0);
  check('长明', near(s.maxHp, 196) && near(g.tauntOf('glow', G.P, 1), 6), `光菇生命 ${f3(s.maxHp)}（应 196），吸引 ${f3(g.tauntOf('glow', G.P, 1))}`);
});
step('不屈', () => {
  const G = newGame('hide', { g_last: 2 });
  G.P.sclerotium = true; G.P.hp = -1;
  g.update(1 / 60);
  check('不屈', near(G.P.hp, G.P.maxHp * 0.5) && G.P.invulT > 4.9, `生命 ${f3(G.P.hp / G.P.maxHp)}（应 0.5），无敌 ${f3(G.P.invulT)}`);
});
step('B1', () => {
  const G = newGame('brute');
  G.P.towers.fog = true; take('e_poison');
  const f = plant('fog', 2, 0); f.lv = 3;
  const m = mon('beetle', f.x + 1, f.y);
  simShrooms(3, [m]);
  const inFog = m.poisonDps;
  m.x += 20;
  simShrooms(4, [m]);
  X.hitMonster(m, 1, false);
  check('B1', inFog > 5 && near(m.poisonDps, 1.5), `毒雾里 ${f3(inFog)}，离开后被射手命中 ${f3(m.poisonDps)}（应 1.5）`);
});
step('B2', () => {
  const dmg = (type, spd) => {
    const G = newGame('brute');
    G.P.towers[type] = true; G.P.bindLv = 1;
    if (spd) take('tw_speed', 4);
    const s = plant(type, 2, 0), m = mon('beetle', s.x + 1, s.y);
    simShrooms(3, [m]);
    const h0 = m.hp;
    simShrooms(10, [m]);
    return h0 - m.hp;
  };
  const f0 = dmg('fog', false), f1 = dmg('fog', true), b0 = dmg('bind', false), b1 = dmg('bind', true);
  const G = newGame('hide'); G.P.towers.fog = true;
  const reqOk = U('tw_speed').req(G.P) && !U('e_fire').req(G.P);
  check('B2', near(f1 / f0, 1.05 ** 4, 0.03) && near(b1 / b0, 1.05 ** 4, 0.03) && reqOk, `毒雾 ${f3(f0)} → ${f3(f1)}，缠绕 ${f3(b0)} → ${f3(b1)}，只有毒雾时快速成熟可学 / 灼烧不可学 ${reqOk}`);
});
step('抽满', () => {
  let full = true;
  for (const st of g.STRAINS) {
    const G = newGame(st.id, { m_start: 1, h_luck: 3, p_luck: 3 });
    for (let lv = 1; lv <= 6; lv++) { G.P.level = lv; for (let i = 0; i < 20; i++) { G.offerN = 0; if (g.pickUpgrades(3).length < 3) full = false; } }
  }
  check('抽满', full, '各起手 1~6 级每次都有 3 个选项');
});

const pass = results.filter(r => r.ok).length;
console.log(`[talent-tree] ${pass}/${results.length} 通过`);
process.exit(pass === results.length ? 0 : 1);
