// 升级预览：把升级套在一份属性副本上，逐项比较，告诉玩家"现在多少 → 选了多少"
import { TT, ACTIVES, rangeOf, towerHp, tauntOf } from './game.js';

const n1 = v => { const r = Math.round(v * 10) / 10; return String(r); };
const pct = base => v => Math.round(v / base * 100) + '%';
const unit = u => v => n1(v) + u;

// 要比较的属性：字段、名字、显示方式
const FIELDS = [
  ['maxHp', '生命上限', v => String(Math.round(v))],
  ['reach', '菌丝一次能长', unit(' 格')],
  ['cost', '放一次菌丝花', unit(' 生命')],
  ['grow', '菌丝生长速度', pct(1.5)],
  ['absorb', '吃食物的速度', pct(2.6)],
  ['transport', '养分运回速度', pct(3)],
  ['regen', '每秒自动回血', unit('')],
  ['sight', '视野半径', unit(' 格')],
  ['stealth', '地上蘑菇隐蔽度', v => Math.round(v * 100) + '%'],
  ['grab', '细须够到的距离', unit(' 格')],
  ['nutriMul', '吃到的东西换成养分', pct(1)],
  ['maxSplit', '一次最多放', unit(' 根菌丝')],
  ['dmgMul', '进攻菇伤害', pct(1)],
  ['spdMul', '进攻菇攻击速度', pct(1)],
  ['rangeAdd', '进攻菇额外射程', unit(' 格')],
  ['towerHpMul', '地上菇生命', pct(1)],
  ['costMul', '种菇花费', pct(1)],
  ['bindLv', '缠绕菇同时缠住', unit(' 个')],
  ['matRate', '菌毯铺开速度', pct(0.35)],
  ['matDot', '菌毯上的敌人每秒掉血', unit('')],
];

// 解锁一种地上菇时，告诉玩家它的具体数值
function towerLine(k, P) {
  const tt = TT[k], dm = P.dmgMul || 1;
  switch (k) {
    case 'shooter': return `作用：每 ${tt.cd} 秒射一发，伤害 ${n1(tt.dmg * dm * (P.shotMul || 1))} · 射程 ${n1(rangeOf('shooter', P, 1))} 格`;
    case 'fog': return `作用：每 ${tt.cd} 秒放一次毒雾，${n1(rangeOf('fog', P, 1))} 格内的敌人每秒掉 ${n1(tt.dps * dm * (P.poisonMul || 1) * (1 + 0.5 * (P.el.poison || 0)) * (P.dotSpd || 1))} 血`;
    case 'halluc': return `作用：每 ${n1(tt.cd * (P.hazeCd || 1))} 秒让 ${n1(rangeOf('halluc', P, 1))} 格内 1 个敌人乱走 3 秒`;
    case 'bind': return `作用：缠住 ${n1(rangeOf('bind', P, 1))} 格内 ${1 + (P.gripLv || 0)} 个敌人，每秒吸 ${n1(tt.dps * dm * (P.bindMul || 1) * (P.dotSpd || 1))} 血`;
    case 'glow': return `作用：生命 ${Math.floor(towerHp('glow', P, 1))}，受伤减 30%，把 ${n1(tauntOf('glow', P, 1))} 格内的敌人引过来`;
    case 'trap': return `作用：敌人踩上就炸，伤害 ${n1(tt.dmg * dm * (P.trapMul || 1))}，${n1(tt.rearm * (P.trapCd || 1))} 秒后重新埋好`;
  }
  return null;
}

const EL = { ice: '冰霜', fire: '灼烧', poison: '剧毒', thunder: '雷鸣', light: '圣光', dark: '暗蚀' };

export function previewLines(u, P) {
  let Q;
  try { Q = structuredClone(P); } catch (e) { Q = JSON.parse(JSON.stringify(P)); }
  u.apply(Q);
  const out = [];
  for (const [f, name, fmt] of FIELDS) {
    let a = P[f]; const b = Q[f];
    if (f === 'bindLv' && !P.towers.bind) a = b;
    if (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) > 1e-6) {
      const sa = fmt(a), sb = fmt(b);
      if (sa !== sb) out.push(`${name}：${sa} → ${sb}`);
    }
  }
  if (Q.myco !== P.myco) out.push(`每连上一棵树，每秒得经验：${n1(0.1 * P.myco * P.mycoMul)} → ${n1(0.1 * Q.myco * Q.mycoMul)}`);
  if (Q.fruit !== P.fruit) {
    const f = v => v > 0 ? `每 ${Math.floor(30 / v * P.fruitMul)} 秒一个` : '没有';
    out.push(`自动冒出小蘑菇：${f(P.fruit)} → ${f(Q.fruit)}`);
  }
  if (Q.ring !== P.ring) {
    const f = v => v > 0 ? `${5 + v} 根` : '没有';
    out.push(`每 30 秒自动向四周长出菌丝：${f(P.ring)} → ${f(Q.ring)}`);
  }
  for (const k in EL) if ((Q.el[k] || 0) !== (P.el[k] || 0)) out.push(`${EL[k]}等级：${P.el[k] || 0} → ${Q.el[k]}`);
  for (const k in Q.towers) {
    if (P.towers[k]) continue;
    const l = towerLine(k, Q);
    if (l) { out.push(`价格：种一个花 ${Math.round(TT[k].cost * Q.costMul)} 养分（你现有 ${Math.floor(P.nutri || 0)}）`); out.push(l); }
  }
  for (const k in Q.act) {
    const was = P.act[k], a = ACTIVES[k];
    if (a && !was) out.push(`获得本体技能按钮（右下角），用一次后 ${Math.floor(a.cd * (P.actCdMul || 1))} 秒才能再用`);
    else if (a && was !== Q.act[k]) out.push(`技能等级：${was} → ${Q.act[k]}`);
  }
  return out;
}
