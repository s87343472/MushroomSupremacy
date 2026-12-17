// B站 Toy 云存档同步（局外进度：孢子和天赋）。main.js 调用；tools/check_cloud.mjs 用假的 toy 检查。
// 0.16.0 起：读写新键 meta3（v3 天赋树）；新键还没有时只读 0.15 的旧键 meta，由 adoptMeta 转换成 v3。
// 旧键 meta 从不写入，所以线上的 0.15.0 永远只看到它自己的 v2 存档，不会读到 v3，也覆盖不到 v3。
import { meta, adoptMeta, metaHooks } from './meta.js';
export const CLOUD_KEY = 'meta3', LEGACY_CLOUD_KEY = 'meta';

// 上传的内容：不带 notice（改版提示只在转换的那台设备弹一次，别的设备拿到时不再弹）
const cloudStr = () => JSON.stringify({ ...meta, notice: undefined });
// 每次保存后 1.5 秒上传（只写新键）
export function hookCloudSave(toy, delay = 1500) {
  let timer = 0;
  metaHooks.onSave = () => { clearTimeout(timer); timer = setTimeout(() => toy.cloudSave(CLOUD_KEY, cloudStr()), delay); };
}
// 打开游戏时同步一次：云端更新就采用（旧版本的先转换），本地更新就上传。返回 'adopted' / 'uploaded' / 'same'
export async function syncCloud(toy) {
  const parse = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  let cloud = parse(await toy.cloudLoad(CLOUD_KEY));
  if (!cloud) cloud = parse(await toy.cloudLoad(LEGACY_CLOUD_KEY));
  if (cloud && adoptMeta(cloud)) return 'adopted';
  // 云端还没有、比本地旧，或者只有 0.15 的旧存档：把本地（已是 v3）传到新键
  if ((meta.seq || 0) > 0 && (!cloud || (cloud.seq || 0) < meta.seq || (cloud.version || 1) < 3)) { await toy.cloudSave(CLOUD_KEY, cloudStr()); return 'uploaded'; }
  return 'same';
}
