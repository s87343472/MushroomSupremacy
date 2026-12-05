// 简单合成音效（不需要音频文件）
let ac = null;
export const sfxState = { on: true, vibrate: true };

function ctx() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ac = new A();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function tone(freq, dur, type = 'square', vol = 0.06, slide = 0, delay = 0) {
  const a = ctx();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  click: () => tone(660, 0.05, 'square', 0.03),
  grow: () => tone(320, 0.12, 'triangle', 0.05, 180),
  eat: () => { tone(520, 0.08, 'triangle', 0.05); tone(780, 0.1, 'triangle', 0.04, 0, 0.07); },
  level: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'square', 0.04, 0, i * 0.08)); },
  hurt: () => tone(180, 0.18, 'sawtooth', 0.05, -100),
  chew: () => tone(140, 0.07, 'square', 0.035),
  kill: () => { tone(300, 0.1, 'square', 0.04, -150); tone(600, 0.15, 'triangle', 0.04, 300, 0.05); },
  wave: () => { tone(110, 0.4, 'sawtooth', 0.05, 40); tone(98, 0.5, 'sawtooth', 0.04, 30, 0.35); },
  smoke: () => tone(900, 0.35, 'sine', 0.04, -700),
  spore: () => tone(400, 0.25, 'sine', 0.05, 600),
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.2, 'triangle', 0.05, 0, i * 0.12)); },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.05, 0, i * 0.15)); },
};

let last = {};
export function sfx(name) {
  if (!sfxState.on || !SOUNDS[name]) return;
  const now = performance.now();
  if (last[name] && now - last[name] < 70) return; // 同一音效太密就跳过
  last[name] = now;
  try { SOUNDS[name](); } catch (e) { /* 忽略 */ }
}

export function buzz(ms) {
  if (sfxState.vibrate && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* 忽略 */ } }
}
