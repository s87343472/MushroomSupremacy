// 运行环境开关。正式包这里必须是 false；只有预览包（tools/pack-preview.sh 打的包）会把下面这一行改成 true。
// tools/pack-toy.sh 打正式包前会检查这一行，是 true 就拒绝打包。
export const TEST = false;

// 测试版：本机存档全部加 test__ 前缀，云存档用 test_ 开头的键，不提交排行榜（见 toy.js），标题标“测试版”（见 main.js）。
// 这样预览里的转换、加点、对局都不会碰到正式的本机存档和 B 站云存档。
export const LOCAL_PREFIX = TEST ? 'test__' : '';
export const CLOUD_PREFIX = TEST ? 'test_' : '';
if (TEST && typeof Storage !== 'undefined') {
  const s = Storage.prototype, get = s.getItem, set = s.setItem, rm = s.removeItem;
  s.getItem = function (k) { return get.call(this, LOCAL_PREFIX + k); };
  s.setItem = function (k, v) { return set.call(this, LOCAL_PREFIX + k, v); };
  s.removeItem = function (k) { return rm.call(this, LOCAL_PREFIX + k); };
  // 第一次打开测试版：放一份 0.15 的老存档（有孢子和旧天赋），能看到“天赋树重排了”的退还弹窗
  try {
    if (localStorage.getItem('mushroom_supremacy_v3') === null && localStorage.getItem('mushroom_supremacy_v1') === null) {
      localStorage.setItem('mushroom_supremacy_v1', JSON.stringify({ version: 2, spores: 120, seq: 1, runs: 12, wins: 1, best: 18,
        talents: { b_hp: 6, b_grow: 4, h_bind: 5, h_poison: 5, h_corpse: 3, h_luck: 1, s_sight: 5, s_tough: 3, p_spore: 4, p_fruit: 2, c_regen: 5, c_heal: 4, c_smoke: 2 },
        spent: { base: 300, hunt: 507, spread: 449, spore: 204, sustain: 526 } }));
    }
  } catch (e) { /* 隐私模式等 */ }
}
