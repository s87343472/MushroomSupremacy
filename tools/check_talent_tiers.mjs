// 检查：每一系每一层的解锁门槛，都不超过它前面各层全点满的总花费（否则这一层永远解锁不了）。
// 在 tools/ 下，打包脚本只打 index.html、manifest.json、js、assets，不会进游戏包。
// 用法（仓库根目录）：node tools/check_talent_tiers.mjs ，不通过时退出码为 1
import { BRANCHES, TALENTS, tierReq, talentCost } from '../js/meta.js';

const problems = [];
for (const b of BRANCHES) {
  const tiers = TALENTS.filter(t => t.branch === b.id).map(t => t.tier);
  let before = 0; // 前面各层全点满的总花费
  for (let tier = 0; tier <= Math.max(...tiers); tier++) {
    const req = tierReq(b.id, tier);
    if (typeof req !== 'number') problems.push(`${b.name}系第 ${tier + 1} 层没有门槛`);
    else if (req > before) problems.push(`${b.name}系第 ${tier + 1} 层要投入 ${req}，但前面各层全点满只有 ${before}`);
    for (const t of TALENTS.filter(x => x.branch === b.id && x.tier === tier)) {
      for (let r = 0; r < t.max; r++) before += talentCost(t, r);
    }
  }
}
if (problems.length) {
  for (const p of problems) console.error('不通过：' + p);
  process.exit(1);
}
console.log('天赋门槛检查通过');
