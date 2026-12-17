// B站 Toy 平台接入：云存档（局外进度）、排行榜、分享、安全区
// 不在 Toy 里（没有 window.toy）时全部静默跳过，游戏照常用本地存档
import { TEST, CLOUD_PREFIX } from './env.js';
const T = () => (typeof window !== 'undefined' && window.toy) || null;
const supCache = {};
export async function can(ability) {
  const t = T();
  if (!t) return false;
  if (ability in supCache) return supCache[ability];
  try { supCache[ability] = !!(await t.isSupport(ability)); } catch (e) { supCache[ability] = false; }
  return supCache[ability];
}
export const inToy = () => !!T();
// 平台按 Toy 限制云存档和排行榜的请求频率（所有玩家共用额度），超了会报 307044
const limited = e => e && (e.code === 307044 || e.code === '307044');
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** 被限流时等 2~4 秒再试一次；其它错误照常抛出 */
async function once(fn) {
  try { return await fn(); } catch (e) {
    if (!limited(e)) throw e;
    await sleep(2000 + Math.random() * 2000);
    return fn();
  }
}

// ---------- 云存档：每条最多 1KB，长字符串拆成几段 ----------
const CHUNK = 900;
export async function cloudSave(key, str) {
  if (!(await can('setCloudStorage'))) return false;
  key = CLOUD_PREFIX + key; // 测试版用 test_ 开头的键，不碰正式云存档
  const parts = [];
  for (let i = 0; i < str.length; i += CHUNK) parts.push(str.slice(i, i + CHUNK));
  const items = { [key + '_n']: String(parts.length) };
  parts.forEach((p, i) => { items[key + '_' + i] = p; });
  try { await once(() => T().setCloudStorage(items)); return true; } catch (e) { console.warn('[toy] 云存档失败', e); return false; }
}
export async function cloudLoad(key) {
  if (!(await can('getCloudStorage'))) return null;
  key = CLOUD_PREFIX + key;
  try {
    const head = await once(() => T().getCloudStorage([key + '_n']));
    const n = +head[key + '_n'] || 0;
    if (!n) return null;
    const keys = []; for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    const d = await once(() => T().getCloudStorage(keys));
    return keys.map(k => d[k] || '').join('');
  } catch (e) { console.warn('[toy] 读云存档失败', e); return null; }
}

// ---------- 排行榜 ----------
// 榜位 1：最远打到第几关；榜位 2：通关最快（分数从高到低排，所以存负的秒数）
export const BOARDS = {
  far: { board: 1, name: '最远关卡', fmt: s => `第 ${s} 关` },
  fast: { board: 2, name: '最快通关', fmt: s => { const v = -s; return `${Math.floor(v / 60)}分${String(v % 60).padStart(2, '0')}秒`; } },
};
const PENDING = 'mushroom_toy_pending';
function pending() { try { return JSON.parse(localStorage.getItem(PENDING)) || {}; } catch (e) { return {}; } }
function setPending(p) { try { localStorage.setItem(PENDING, JSON.stringify(p)); } catch (e) { /* 忽略 */ } }
// 记下要提交的成绩；先存本地，提交成功再清掉，失败的下次再补
export function queueScore(kind, score) {
  if (TEST) return Promise.resolve(false); // 测试版不提交排行榜
  const p = pending();
  p[kind] = Math.max(p[kind] ?? -Infinity, Math.round(score));
  setPending(p);
  return flushScores();
}
export async function flushScores() {
  if (TEST) return false;
  if (!(await can('submitScore'))) return false;
  const p = pending();
  let ok = true;
  for (const kind of Object.keys(p)) {
    try { await T().submitScore({ board: BOARDS[kind].board, score: p[kind] }); delete p[kind]; }
    catch (e) {
      ok = false; console.warn('[toy] 提交成绩失败', e);
      if (limited(e)) break; // 被限流：剩下的留在本地，下次再补
    }
  }
  setPending(p);
  return ok;
}
export async function rankList(kind, period) {
  if (!(await can('getRankList'))) return null;
  const b = BOARDS[kind].board;
  try {
    let total = null, list;
    try { ({ total, list } = await T().getRankInfo({ board: b, period, limit: 50 })); }
    catch (e) { list = await T().getRankList({ board: b, period, limit: 50 }); }
    let mine = null;
    try { mine = await T().getMyRank({ board: b, period }); } catch (e) { /* 没登录 */ }
    return { total, list: list || [], mine };
  } catch (e) { console.warn('[toy] 读排行榜失败', e); return { error: true, list: [] }; }
}

// ---------- 分享 ----------
export async function share() {
  if (!(await can('share'))) return false;
  try { await T().share({ path: 'index.html' }); return true; } catch (e) { console.warn('[toy] 分享失败', e); return false; }
}

// ---------- 安全区：B站 App 里是全屏，顶部胶囊和底部互动条会压住画面 ----------
export async function watchSafeArea() {
  if (!(await can('onContainerChange'))) return;
  const apply = s => {
    const a = s && s.safeArea; if (!a) return;
    const st = document.documentElement.style;
    st.setProperty('--sat', a.top + 'px'); st.setProperty('--sab', a.bottom + 'px');
    st.setProperty('--sal', a.left + 'px'); st.setProperty('--sar', a.right + 'px');
    window.dispatchEvent(new Event('resize'));
  };
  try { T().onContainerChange(apply); } catch (e) { /* 忽略 */ }
}
