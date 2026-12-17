// 检查：B 站云存档在新旧版本、多设备之间的行为，以及测试版（预览包）不碰正式数据。用假的 window.toy（云端是一个本地 JSON 文件），不连真实账号。
// 用法：node tools/check_cloud.mjs [游戏目录，默认仓库根目录]
//   正式包（js/env.js 里 TEST = false）：检查新旧键、多设备、0.15.0 旧客户端写旧键
//   预览包（TEST = true）：检查只读写 test_ / test__ 开头的键，正式云存档、本机正式存档、排行榜都不碰
// 每台“设备”是一个单独的 node 进程（各自的本机存档文件），共用同一个云端文件。
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);

// ---------- 设备进程：读本机存档、和云端同步一次、可选地买天赋 / 交成绩，输出结果 ----------
if (process.argv[2] === '--device') {
  const [, , , root, localFile, cloudFile, action] = process.argv;
  const load = f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {});
  const local = load(localFile), cloud = load(cloudFile);
  const writes = [];
  class Storage {
    getItem(k) { return k in local ? local[k] : null; }
    setItem(k, v) { local[k] = String(v); writeFileSync(localFile, JSON.stringify(local)); }
    removeItem(k) { delete local[k]; writeFileSync(localFile, JSON.stringify(local)); }
  }
  globalThis.Storage = Storage;
  globalThis.localStorage = new Storage();
  const scores = [];
  globalThis.window = globalThis;
  globalThis.toy = {
    isSupport: async () => true,
    getCloudStorage: async keys => Object.fromEntries(keys.map(k => [k, cloud[k] ?? ''])),
    setCloudStorage: async items => { Object.assign(cloud, items); writes.push(...Object.keys(items)); writeFileSync(cloudFile, JSON.stringify(cloud)); },
    submitScore: async s => { scores.push(s); },
  };
  const env = await import(pathToFileURL(join(root, 'js/env.js')).href);
  const toy = await import(pathToFileURL(join(root, 'js/toy.js')).href);
  const M = await import(pathToFileURL(join(root, 'js/meta.js')).href);
  const C = await import(pathToFileURL(join(root, 'js/cloud.js')).href);
  C.hookCloudSave(toy, 0);
  const result = await C.syncCloud(toy);
  if (action === 'buy') { M.meta.spores += 0; M.buyTalent('b_hp'); }
  if (action === 'score') { await toy.queueScore('far', 9); }
  await new Promise(r => setTimeout(r, 30));
  console.log(JSON.stringify({ result, test: env.TEST, spores: M.meta.spores, seq: M.meta.seq, version: M.meta.version, notice: M.meta.notice || null, bhp: M.rank('b_hp'), writes, scores }));
  process.exit(0);
}

// ---------- 主流程 ----------
const root = resolve(process.argv[2] || join(dirname(SELF), '..'));
const TEST = /export const TEST = true/.test(readFileSync(join(root, 'js/env.js'), 'utf8'));
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('不通过：' + msg); } else console.log('通过：' + msg); };
const dir = mkdtempSync(join(tmpdir(), 'cloud-'));
let nDev = 0;
function device(local, cloudFile, action = '') {
  const f = join(dir, `local${++nDev}.json`);
  writeFileSync(f, JSON.stringify(local || {}));
  const r = spawnSync(process.execPath, [SELF, '--device', root, f, cloudFile, action], { encoding: 'utf8' });
  if (r.status !== 0) { console.log(r.stderr); throw new Error('设备进程出错'); }
  return { ...JSON.parse(r.stdout.trim().split('\n').pop()), localFile: f };
}
const readJ = f => JSON.parse(readFileSync(f, 'utf8'));
// 0.15 的老存档：孢子 100、点了 h_poison 2 级（34 孢子）
const OLD = { version: 2, spores: 100, seq: 10, talents: { h_poison: 2, b_hp: 1 }, spent: { hunt: 34, base: 15 }, runs: 3, wins: 0, best: 6 };
const cloudOf = (obj) => { const f = join(dir, `cloud${++nDev}.json`); const c = {}; for (const [k, v] of Object.entries(obj)) { const s = JSON.stringify(v); c[k + '_n'] = '1'; c[k + '_0'] = s; } writeFileSync(f, JSON.stringify(c)); return f; };
const legacyLocal = d => ({ mushroom_supremacy_v1: JSON.stringify(d) });

if (!TEST) {
  console.log('== 正式包');
  // 1. 第一台更新的设备：本机和云端都是 0.15 的 v2
  const cf = cloudOf({ meta: OLD });
  const a = device(legacyLocal(OLD), cf);
  const c1 = readJ(cf);
  ok(a.result === 'uploaded' && a.spores === 100 + 34 + 4 && a.version === 3, `1 第一台设备转换并上传：孢子 ${a.spores}（应 138）`);
  ok(c1.meta_0 === JSON.stringify(OLD), '1 云端旧键 meta 原样不动（线上 0.15.0 读到的还是它自己的存档）');
  ok(JSON.parse(c1.meta3_0).version === 3 && !a.writes.some(k => k.startsWith('meta_')), '1 只写了新键 meta3');
  ok(readJ(a.localFile).mushroom_supremacy_v1 === JSON.stringify(OLD), '1 本机旧键原样不动');
  // 2. 另一台设备（本机没有存档）：采用 meta3，不再退还
  const b = device({}, cf);
  ok(b.result === 'adopted' && b.spores === 138 && !b.notice, `2 新设备采用 meta3、不重复退还：孢子 ${b.spores}`);
  // 3. 还留着 0.15 本机存档的设备（更旧）：本机先转换，再采用云端 meta3
  const c = device(legacyLocal({ ...OLD, seq: 4, spores: 50 }), cf);
  ok(c.result === 'adopted' && c.spores === 138, `3 旧设备以云端 meta3 为准：孢子 ${c.spores}`);
  // 4. 还开着 0.15.0 的设备把旧键 meta 写到序号 99：0.16.0 只认 meta3，不被覆盖，也不再退一次
  const c4 = readJ(cf); c4.meta_0 = JSON.stringify({ ...OLD, seq: 99, spores: 777 }); writeFileSync(cf, JSON.stringify(c4));
  const d = device({}, cf);
  ok(d.spores === 138, `4 0.15.0 旧客户端后来写旧键，不影响 v3：孢子 ${d.spores}`);
  // 5. 只有旧键、而且云端比本机新：采用并转换一次
  const cf5 = cloudOf({ meta: { ...OLD, seq: 30, spores: 200 } });
  const e = device(legacyLocal(OLD), cf5);
  ok(e.result === 'adopted' && e.spores === 200 + 34 + 4 && e.seq === 31, `5 采用更新的旧云端并转换：孢子 ${e.spores}`);
  const e2 = device({}, cf5);
  ok(e2.spores === 238, `5 之后别的设备拿到的是已转换的 meta3：孢子 ${e2.spores}`);
  // 6. 转换后买天赋会上传到 meta3
  const cf6 = cloudOf({ meta: OLD });
  const f6 = device(legacyLocal(OLD), cf6, 'buy');
  const c6 = readJ(cf6);
  ok(JSON.parse(c6.meta3_0).talents.b_hp === 2 && c6.meta_0 === JSON.stringify(OLD), '6 买天赋后上传到 meta3，旧键不变');
  // 7. 交成绩照常
  const g = device({}, cf6, 'score');
  ok(g.scores.length === 1, '7 正式包照常提交排行榜');
} else {
  console.log('== 预览包（测试版）');
  // 云端和本机都放着正式数据：正式 v2、正式 v3、正式本机存档
  const live = { meta: OLD, meta3: { ...OLD, version: 3, seq: 50, spores: 999, v3: { refunded: 0, bonus: 0, from: 2 } } };
  const cf = cloudOf(live);
  const before = readFileSync(cf, 'utf8');
  const liveLocal = { ...legacyLocal(OLD), mushroom_supremacy_v3: JSON.stringify(live.meta3), mushroom_run_v2: '{"stage":3}', mushroom_toy_pending: '{"far":5}' };
  const a = device(liveLocal, cf, 'score');
  const after = readJ(cf), loc = readJ(a.localFile);
  ok(a.test === true, '测试开关是开的');
  ok(a.writes.length > 0 && a.writes.every(k => k.startsWith('test_')), `云存档只写 test_ 开头的键：${a.writes.join(',')}`);
  ok(['meta_n', 'meta_0', 'meta3_n', 'meta3_0'].every(k => after[k] === JSON.parse(before)[k]), '正式云存档 meta、meta3 一个字都没变');
  ok(a.spores === 120 + 1686 + 169 && a.notice && a.notice.refund === 1686, `用内置的测试老存档，弹退还提示：孢子 ${a.spores}`);
  ok(Object.keys(liveLocal).every(k => loc[k] === liveLocal[k]), '本机正式存档（天赋、对局、待交成绩）一个字都没变');
  ok(Object.keys(loc).filter(k => !(k in liveLocal)).every(k => k.startsWith('test__')), '本机新写的键都是 test__ 开头');
  ok(a.scores.length === 0, '没有提交排行榜');
  const b = device({}, cf);
  ok(b.spores === a.spores && b.writes.every(k => k.startsWith('test_')), `另一台设备的测试版也只碰测试云存档：孢子 ${b.spores}`);
}
console.log(fails ? `[cloud] 不通过 ${fails} 项` : '[cloud] 全部通过');
process.exit(fails ? 1 : 0);
