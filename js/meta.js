// 局外成长：孢子与天赋，存在本地
const KEY = 'mushroom_supremacy_v1';

export const TALENTS = [
  { id: 'hp', name: '坚韧孢壁', desc: '初始生命上限 +8', max: 5 },
  { id: 'grow', name: '萌发', desc: '菌丝生长速度 +8%', max: 5 },
  { id: 'stealth', name: '隐秘', desc: '初始隐蔽 +4%', max: 5 },
  { id: 'cost', name: '节俭分裂', desc: '分裂消耗 -0.5 生命', max: 4 },
  { id: 'absorb', name: '腐食', desc: '吸收速度 +8%', max: 5 },
  { id: 'reach', name: '远伸', desc: '菌丝长度 +0.5 格', max: 4 },
  { id: 'smoke', name: '孢子云专精', desc: '孢子云冷却 -8%', max: 3 },
  { id: 'sites', name: '风向判读', desc: '每关可选落点 +1', max: 2 },
];

export function talentCost(rank) { return 6 + rank * 6; }

export const meta = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d.spores === 'number') return { talents: {}, runs: 0, wins: 0, ...d };
  } catch (e) { /* 忽略损坏的存档 */ }
  return { spores: 0, talents: {}, runs: 0, wins: 0, best: 0 };
}

export function saveMeta() {
  try { localStorage.setItem(KEY, JSON.stringify(meta)); } catch (e) { /* 隐私模式等 */ }
}

export function rank(id) { return meta.talents[id] || 0; }

export function buyTalent(id) {
  const t = TALENTS.find(x => x.id === id);
  const r = rank(id);
  if (!t || r >= t.max) return false;
  const c = talentCost(r);
  if (meta.spores < c) return false;
  meta.spores -= c;
  meta.talents[id] = r + 1;
  saveMeta();
  return true;
}

