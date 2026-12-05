// 界面与流程
import { loadAssets, IMG } from './sprites.js';
import { STAGES } from './world.js';
import { meta, saveMeta, TALENTS, talentCost, rank, buyTalent } from './meta.js';
import * as game from './game.js';

const $ = id => document.getElementById(id);
const show = (id, on = true) => $(id).classList.toggle('hide', !on);

game.setupCanvas($('game'));
$('startBtn').disabled = true;
$('startBtn').textContent = '加载中…';
loadAssets(f => { $('startBtn').textContent = `加载中 ${Math.round(f * 100)}%`; }).then(() => {
  $('startBtn').disabled = false;
  $('startBtn').textContent = '开始';
}).catch(e => { $('startBtn').textContent = '加载失败，请刷新'; console.error(e); });

// ---------- 背景音乐 ----------
const bgm = new Audio('assets/bgm_forest.mp3');
bgm.loop = true; bgm.volume = 0.3;
let muted = localStorage.getItem('mushroom_muted') === '1';
function syncSound() {
  bgm.muted = muted;
  document.querySelectorAll('.soundBtn').forEach(b => { b.textContent = muted ? '音乐：关' : '音乐：开'; });
}
document.querySelectorAll('.soundBtn').forEach(b => b.addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem('mushroom_muted', muted ? '1' : '0'); } catch (e) { /* 忽略 */ }
  syncSound();
  if (!muted) bgm.play().catch(() => {});
}));
syncSound();

// ---------- 提示 ----------
let toastT = 0;
game.hooks.toast = (msg, sec = 2.5) => {
  $('toast').textContent = msg;
  $('toast').style.opacity = 1;
  toastT = sec;
};

// ---------- 标题 / 天赋 / 帮助 ----------
function refreshTitle() { $('titleSpores').textContent = meta.spores; }
refreshTitle();

let returnTo = 'title';
function openOverlay(id) { show(id); }
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => {
  b.closest('.screen').classList.add('hide');
  refreshTitle();
}));

$('helpBtn').onclick = () => openOverlay('help');
$('helpBtn2').onclick = () => openOverlay('help');
$('talentBtn').onclick = () => { renderTalents(); openOverlay('talents'); };
$('endTalentBtn').onclick = () => { renderTalents(); openOverlay('talents'); };

function renderTalents() {
  $('talentSpores').textContent = meta.spores;
  const list = $('talentList');
  list.innerHTML = '';
  for (const t of TALENTS) {
    const r = rank(t.id);
    const div = document.createElement('div');
    div.className = 'talent';
    const full = r >= t.max;
    const cost = talentCost(r);
    div.innerHTML = `<div><b>${t.name}</b> <span class="pips">${'■'.repeat(r)}${'□'.repeat(t.max - r)}</span><small>${t.desc}</small></div>`;
    const btn = document.createElement('button');
    btn.textContent = full ? '已满' : `${cost} 孢子`;
    btn.disabled = full || meta.spores < cost;
    btn.onclick = () => { if (buyTalent(t.id)) renderTalents(); };
    div.appendChild(btn);
    list.appendChild(div);
  }
}

// ---------- 开局与选点 ----------
$('startBtn').onclick = openStrains;
$('againBtn').onclick = openStrains;

function openStrains() {
  renderStrains();
  show('strains');
}

function renderStrains() {
  const list = $('strainList');
  list.innerHTML = '';
  for (const st of game.STRAINS) {
    const div = document.createElement('div');
    div.className = 'strain';
    div.innerHTML = `<h3>${st.name}<small>${st.fungus} · 偏${game.TAGS[st.tag]}</small></h3><p>${st.desc}</p><p>${st.trait}</p><p class="bio">自然界：${st.bio}</p>`;
    const b = document.createElement('button');
    b.className = 'main'; b.textContent = '以「' + st.name + '」开局';
    b.onclick = () => startRun(st.id);
    div.appendChild(b);
    list.appendChild(div);
  }
}
$('homeBtn').onclick = () => { show('end', false); show('title'); refreshTitle(); };

function startRun(strainId) {
  if (!muted) bgm.play().catch(() => {});
  ['title', 'end', 'talents', 'help', 'strains'].forEach(id => show(id, false));
  game.newRun(strainId);
  enterSitePhase();
}

function enterSitePhase() {
  const cfg = STAGES[game.G.stage];
  show('hud', false); show('controls', false);
  show('siteBar');
  $('siteTitle').textContent = `第${game.G.stage + 1}关 · ${cfg.name}`;
  $('siteDesc').innerHTML = cfg.desc + `<br>目标：菌丝占领这片森林 <b>${Math.round(cfg.goal * 100)}%</b> 的土地。先选一个落点看看周围。`;
  $('siteInfo').textContent = '';
  $('rootBtn').disabled = true;
  const box = $('siteBtns');
  box.innerHTML = '';
  const all = document.createElement('button');
  all.className = 'small'; all.textContent = '全图';
  all.onclick = () => { game.fitMap(); game.selectSite(-1); $('rootBtn').disabled = true; $('siteInfo').textContent = ''; mark(-1); };
  box.appendChild(all);
  game.G.S.sites.forEach((_, i) => {
    const b = document.createElement('button');
    b.className = 'small'; b.textContent = '落点 ' + (i + 1);
    b.onclick = () => game.hooks.site(i);
    box.appendChild(b);
  });
}

function mark(i) {
  [...$('siteBtns').children].forEach((b, k) => { b.style.borderColor = k === i + 1 ? '#fbbf24' : ''; });
}

game.hooks.site = i => {
  game.selectSite(i);
  game.viewSite(i, $('siteBar').offsetHeight);
  mark(i);
  const s = game.siteInfo(i);
  const near = s.near >= 999 ? '6 格内没有兽径' : `最近的兽径 ${s.near} 格`;
  $('siteInfo').innerHTML = `落点 ${i + 1}：附近食物 <b>${s.food}</b> 处 · ${near} · 土壤${game.soilLabel(s.soil)}`;
  $('rootBtn').disabled = false;
};

$('rootBtn').onclick = () => {
  const i = game.G.S.sel;
  if (i < 0) return;
  game.rootAt(i);
  show('siteBar', false);
  show('hud'); show('controls');
  game.hooks.toast('按住蘑菇向外拖动，放出第一根菌丝', 3.5);
};

// ---------- 局内控件 ----------
$('smokeBtn').onclick = () => game.useSmoke();
$('sporeBtn').onclick = () => {
  const G = game.G;
  if (game.sporeLeft() > 0) { game.hooks.toast('孢子还没准备好'); return; }
  G.sporeMode = !G.sporeMode;
  if (G.sporeMode) game.hooks.toast(`点一个探索过的地方弹射孢子（-${game.sporeCost()} 生命，最远 ${game.sporeRange()} 格）`, 3);
};
$('focusBtn').onclick = () => game.focusCore();
$('splitBtn').onclick = () => { const P = game.G.P; game.G.split = game.G.split % P.maxSplit + 1; };
$('gradeBtn').onclick = () => { game.G.grade = game.G.grade === 1 ? 2 : 1; };
$('pauseBtn').onclick = () => {
  if (!game.G || game.G.modal) return;
  game.G.paused = true;
  const P = game.G.P;
  const taken = Object.entries(P.taken).map(([id, n]) => {
    const u = game.UPGRADES.find(x => x.id === id);
    return u ? u.name + (n > 1 ? '×' + n : '') : id;
  });
  $('pauseInfo').innerHTML = `起手：${game.G.strain.name}（${game.G.strain.fungus}） · 特性槽 ${game.slotsUsed(P)}/${game.SLOT_MAX}<br>已获得进化：${taken.join('、') || '无'}<br>特殊能力：${P.skills.join('、') || '无'}`;
  show('pause');
};
$('resumeBtn').onclick = () => { game.G.paused = false; show('pause', false); show('help', false); };
$('quitBtn').onclick = () => { show('pause', false); game.G.paused = false; game.G.P.hp = 0; };

// ---------- 升级 / 过关 / 结算 ----------
game.hooks.levelUp = () => {
  const G = game.G;
  $('lvTitle').textContent = `升到 ${G.P.level - G.pendingLv + 1} 级！`;
  const box = $('cards');
  box.innerHTML = '';
  const opts = game.pickUpgrades(3);
  if (!opts.length) { G.pendingLv = 0; G.modal = false; return; }
  for (const u of opts) {
    const b = document.createElement('button');
    b.className = 'card';
    const n = G.P.taken[u.id] || 0;
    const tag = game.tagOf(u.id);
    const slot = game.isSpecial(u.id) ? (n ? '已有，升级不占新槽' : `占特性槽 ${game.slotsUsed(G.P) + 1}/${game.SLOT_MAX}`) : '';
    b.innerHTML = `<b>${u.name}${u.max > 1 ? ` <small>(${n}/${u.max})</small>` : ''}<em class="chip">${tag ? game.TAGS[tag] : '通用'}</em></b><span>${u.desc}</span>` +
      (slot ? `<small class="slot">${slot}</small>` : '') + `${u.bio ? `<i>自然界：${u.bio}</i>` : ''}`;
    b.onclick = () => {
      game.chooseUpgrade(u);
      show('levelup', false);
      G.modal = false;
    };
    box.appendChild(b);
  }
  show('levelup');
};

game.hooks.stageClear = () => {
  const G = game.G;
  const cfg = STAGES[G.stage];
  const m = Math.floor(G.S.time / 60), sec = Math.floor(G.S.time % 60);
  $('scTitle').textContent = `占领了${cfg.name}`;
  $('scText').innerHTML = `菌丝覆盖了这片森林 <b>${Math.round(G.S.territory * 100)}%</b> 的土地（目标 ${Math.round(cfg.goal * 100)}%），用时 ${m} 分 ${sec} 秒。<br>等级 ${G.P.level} · 吞噬生物 ${G.P.kills}<br><br>孢子将飘向「${STAGES[G.stage + 1].name}」，你保留所有进化，并回复一半生命。`;
  show('stageClear');
};

$('nextBtn').onclick = () => {
  show('stageClear', false);
  game.nextStage();
  enterSitePhase();
};

game.hooks.end = () => {
  const G = game.G, P = G.P;
  const cleared = G.win ? STAGES.length : G.stage;
  const gain = Math.floor(P.level * 2 + G.totalTime / 20 + P.kills * 1.5 + cleared * 10 + (G.win ? 40 : 0));
  meta.spores += gain;
  meta.runs = (meta.runs || 0) + 1;
  if (G.win) meta.wins = (meta.wins || 0) + 1;
  saveMeta();
  $('endTitle').textContent = G.win ? '你称霸了整片魔法森林！' : '菌网枯萎了……';
  $('endText').textContent = G.win ? '森林守卫也成了你的养料。' : '孢子随风散开，下一次会长得更好。';
  const m = Math.floor(G.totalTime / 60), s = Math.floor(G.totalTime % 60);
  $('endTable').innerHTML = `
    <tr><td>到达关卡</td><td>${G.stage + 1} / ${STAGES.length}（${STAGES[G.stage].name}）</td></tr>
    <tr><td>存活时间</td><td>${m}分${s}秒</td></tr>
    <tr><td>等级</td><td>${P.level}</td></tr>
    <tr><td>吞噬活物</td><td>${P.kills}</td></tr>`;
  $('endSpores').textContent = '+' + gain;
  show('hud', false); show('controls', false); show('siteBar', false);
  show('end');
};

// ---------- 主循环 ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  game.render(now);
  updateHud(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function updateHud(dt) {
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  const G = game.G;
  if (!G || !G.S || G.S.phase !== 'play') return;
  const P = G.P, S = G.S;
  $('hpFill').style.width = Math.max(0, P.hp / P.maxHp * 100) + '%';
  $('hpText').textContent = `${Math.ceil(P.hp)} / ${P.maxHp}`;
  $('xpFill').style.width = Math.min(100, P.exp / game.needExp(P.level) * 100) + '%';
  $('lvTag').textContent = 'Lv' + P.level;
  $('stageTag').textContent = `第${G.stage + 1}关`;
  const goal = S.cfg.goal, terr = S.territory;
  $('terrFill').style.width = Math.min(100, terr / (goal * 1.25) * 100) + '%';
  $('terrGoal').style.left = (100 / 1.25) + '%';
  let tt = `${Math.round(terr * 100)}% / 目标 ${Math.round(goal * 100)}%`;
  if (S.bossOut && !G.bossDown) tt = `守住领地 ${Math.max(0, Math.ceil(90 - S.holdT))} 秒`;
  $('terrText').textContent = tt;
  const grade = P.cordUnlocked ? G.grade : 1;
  const n = Math.min(G.split, P.maxSplit);
  const cost = P.cost * (grade === 2 ? 2 : 1) * n;
  $('stats').textContent = `土壤${game.soilLabel(S.soil)} · 分裂 -${Math.round(cost * 10) / 10} 生命 · 长度 ${P.reach} 格 · 隐蔽 ${Math.round(P.stealth * 100)}%` +
    (P.bind ? ` · 缠绕 ${P.bind}` : '') + (P.mat ? ` · 菌毯 ${S.matCount} 格` : '') + (P.myco ? ` · 共生树 ${S.trees}` : '') + (() => { const w = game.nextWaveIn(); return w > 0 ? ` · 虫潮 ${Math.floor(w / 60)}:${String(Math.floor(w % 60)).padStart(2, '0')}` : ''; })() + (P.precise ? ' · 精准' : ' · 只能定方向');
  show('sporeBtn', P.sporeShot);
  if (P.sporeShot) {
    const sc = game.sporeLeft();
    $('sporeCd').style.height = (sc > 0 ? sc / game.sporeCd() * 100 : 0) + '%';
    $('sporeBtn').classList.toggle('on', !!G.sporeMode);
  }
  const cd = game.smokeLeft();
  $('smokeCd').style.height = (cd > 0 ? cd / P.smokeCd * 100 : 0) + '%';
  show('splitBtn', P.maxSplit > 1);
  $('splitBtn').textContent = `×${n} 根`;
  show('gradeBtn', P.cordUnlocked);
  $('gradeBtn').textContent = grade === 2 ? '菌索' : '普通菌丝';
}
window.__game = game;
