// 在 node 里加载游戏逻辑（检查脚本和自动对局用）：最小的桩（localStorage、Image、canvas），不开浏览器、不出声
// 在 tools/ 下，不进游戏包。用法：const { meta, g, X } = await import('./node_game.mjs');
const store = {};
globalThis.localStorage = globalThis.localStorage || { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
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

export const meta = await import('../js/meta.js');
const sp = await import('../js/sprites.js');
for (const O of [sp.IMG, sp.ANIM]) if (O) Object.setPrototypeOf(O, new Proxy({}, { get: (t, k) => typeof k === 'string' ? Object.assign(new Img(), { frames: 4, w: 16, h: 16 }) : undefined }));
export const g = await import('../js/game.js');
export const X = g.__season;
// 把天赋换成给定的一组（只改内存里的，不存档）
export function setTalents(t = {}) {
  for (const k of Object.keys(meta.meta.talents)) delete meta.meta.talents[k];
  Object.assign(meta.meta.talents, t);
}
