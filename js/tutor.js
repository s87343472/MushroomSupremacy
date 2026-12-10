// 首局新手引导：一步一步告诉玩家做什么、为什么
// 只在第一次玩、第 1 关出现；随时可以跳过
import { hasAttack, ATTACK_T } from './game.js';

const STEPS = [
  { text: '第 1 步：按住中间的蘑菇，往发亮的食物方向拖，松手放出菌丝。每放一次会花几点生命',
    done: G => (G.splitN || 0) > 0 },
  { text: '菌丝碰到食物会自动吃。吃到的东西沿菌丝运回蘑菇，等它送到',
    done: G => (G.delivered || 0) > 0 },
  { text: '送到了！每送回一份就得到经验和养分（看上面）。经验满了升级；养分是钱，用来种地上菇；吃东西还会回血',
    hold: 7 },
  { text: '继续往食物多的地方放菌丝，攒满经验升级。上面“潜伏中”倒计时结束前怪物找不到你',
    done: G => G.P.level >= 2 },
  { text: '有了能打怪的菇，就点右下角“种菇”，选它，再点菌丝种下去。潜伏期结束前种好',
    wait: G => hasAttack(G.P),
    waitText: '继续吃东西升级。升级时优先拿“孢子射手”这类能自动打怪的菇',
    done: G => G.S.shrooms.some(s => s.alive && ATTACK_T.includes(s.type)) },
  { text: '种好了。潜伏期一结束，怪物会来打地上的蘑菇（地下菌丝它们看不见）。进攻菇会自动开火，养分够就多种几个',
    hold: 8 },
];
export const TUTOR_STEPS = STEPS.length;

export function startTutor(G) { G.tutor = { i: 1, t: 0 }; }

// 返回当前横幅文字；走完时调用 onDone 并返回 null
export function updateTutor(G, dt, onStep, onDone) {
  const T = G && G.tutor;
  if (!T || !G.S || G.S.phase !== 'play') return null;
  let st = STEPS[T.i - 1];
  if (!st) { onDone(); return null; }
  T.t += dt;
  if (st.wait && !st.wait(G)) { T.t = 0; return st.waitText; }
  if ((st.hold && T.t >= st.hold) || (st.done && st.done(G))) {
    onStep(T.i);
    T.i++; T.t = 0; st = STEPS[T.i - 1];
    if (!st) { onDone(); return null; }
  }
  return st.text;
}
