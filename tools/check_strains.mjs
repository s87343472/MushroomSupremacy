// 检查：第 4 个起手“搅局 · 毒蝇伞”、奶妈只占 1 个特性槽、地上菇面板按等级显示说明。与 TapTap 版 tests/check_strains.lua 对应。
// 用法（仓库根目录）：node tools/check_strains.mjs ，任一条不通过时退出码为 1
const { g, setTalents } = await import('./node_game.mjs');

const results = [];
function check(id, ok, msg) { results.push({ id, ok }); console.log(`[${id}] ${ok ? '通过' : '不通过'} ${msg || ''}`); }
function newGame(strain, talents = {}, stage = 0) {
  setTalents(talents);
  g.newRun(strain);
  if (stage) g.startStage(stage);
  return g.G;
}
function step(id, f) { try { f(); } catch (e) { check(id, false, '检查出错：' + (e && e.stack || e)); } }

step('S1', () => {
  const ids = g.STRAINS.map(s => s.id).join(',');
  const G = newGame('mire'), P = G.P;
  const g0 = G.S.grace, base0 = G.S.cfg.grace;
  g.startStage(1);
  const g1 = G.S.grace, base1 = G.S.cfg.grace;
  const brute = newGame('brute').P;
  const ok = ids === 'hide,brute,healer,mire' && P.towers.fog === true && P.nutri === 80 && g.slotsUsed(P) === 1 && g0 - base0 === 30 && g1 - base1 === 15
    && brute.nutri === 85 && g.plantTypes().includes('shooter');
  check('S1', ok, `起手 ${ids}；搅局养分 ${P.nutri}、毒雾 ${P.towers.fog}、特性槽 ${g.slotsUsed(P)}、潜伏期 +${g0 - base0} / +${g1 - base1}`);
});
step('S2', () => {
  const used = Object.fromEntries(g.STRAINS.map(s => [s.id, g.slotsUsed(newGame(s.id).P)]));
  check('S2', Object.values(used).every(v => v === 1), '各起手开局占特性槽：' + JSON.stringify(used));
});
step('S3', () => {
  // 搅局 + 天生菌术：前 3 次升级必出缠绕或致幻，不出毒雾
  const G = newGame('mire', { m_start: 1 });
  G.P.level = 2;
  let always = true, fog = false;
  for (let i = 0; i < 300; i++) {
    G.offerN = 0;
    const o = g.pickUpgrades(3);
    if (!o.some(u => u.id === 't_bind' || u.id === 't_halluc')) always = false;
    if (o.some(u => u.id === 't_fog')) fog = true;
  }
  // 其他起手 + 天生菌术：必出三者之一
  let other = true;
  for (const st of ['hide', 'brute', 'healer']) {
    const H = newGame(st, { m_start: 1 }); H.P.level = 2;
    for (let i = 0; i < 100; i++) { H.offerN = 0; if (!g.pickUpgrades(3).some(u => g.MIRE_UNLOCK.has(u.id))) other = false; }
  }
  check('S3', always && !fog && other, `搅局必出缠绕或致幻 ${always}、出现毒雾 ${fog}；其他起手必出三者之一 ${other}`);
});
step('S4', () => {
  newGame('mire');
  g.saveRun();
  g.continueRun();
  const keep = g.G.strain.id === 'mire' && g.G.P.towers.fog === true;
  const d = g.savedRun(); d.strain = 'no_such'; localStorage.setItem('mushroom_run_v2', JSON.stringify(d));
  g.continueRun();
  check('S4', keep && g.G.strain.id === g.STRAINS[0].id, `读档后起手 ${keep ? 'mire' : '丢了'}；不认识的起手回落到 ${g.G.strain.id}`);
});
step('S5', () => {
  // 面板说明按等级：射手 2 级伤害 7、射程 4.5；3 级两个目标；毒雾 3 级减速；缠绕 3 级定住中型怪
  const P = newGame('brute').P; P.bindLv = 1;
  const d = (type, lv) => g.shroomDesc({ type, lv, maxHp: g.towerHp(type, P, lv) }, P);
  const ok = d('shooter', 2).includes('伤害 7') && d('shooter', 2).includes('4.5 格') && d('shooter', 3).includes('2 个') && d('fog', 3).includes('减速')
    && d('bind', 3).includes('中型怪') && d('trap', 3).includes('1.6 格内所有敌人') && d('glow', 2).includes('6 格') && d('shooter', 1) !== d('shooter', 2);
  check('S5', ok, `射手 2 级：${d('shooter', 2)}`);
});

const pass = results.filter(r => r.ok).length;
console.log(`[strains] ${pass}/${results.length} 通过`);
process.exit(pass === results.length ? 0 : 1);
