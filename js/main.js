// 界面与流程
import { TEST } from './env.js'; // 必须第一个导入：测试版要先把本机存档换成 test__ 前缀
import { loadAssets, IMG } from './sprites.js';
import { STAGE_COUNT, stageConfig } from './world.js';
import * as toy from './toy.js';
import { hookCloudSave, syncCloud } from './cloud.js';
import { takeNotice, meta, saveMeta, TALENTS, BRANCHES, tierReq, talentCost, rank, buyTalent, branchSpent, tierOpen, resetMeta } from './meta.js';
import { VERSION, CHANGELOG } from './version.js';
import { sfx, buzz, sfxState } from './sfx.js';
import * as game from './game.js';
import { previewLines } from './preview.js';
import { startTutor, updateTutor } from './tutor.js';
import { setupMoreGames } from './more.js';
import { SEASONS, VARIANTS, SEASON_VARIANT, EXTREME, LATE } from './seasons.js';

// 帮助页“四季”：文字直接取自季节数值表，保证和实际规则一致
for (const el of document.querySelectorAll('[data-season-help]')) el.textContent = SEASONS[el.dataset.seasonHelp].help;
for (const el of document.querySelectorAll('[data-late-help]')) el.innerHTML = '<b>后半段</b>：' + LATE.help;
for (const el of document.querySelectorAll('[data-variant-help]')) el.textContent = VARIANTS[SEASON_VARIANT[el.dataset.variantHelp]].help + ' ' + EXTREME[el.dataset.variantHelp].help;

const $ = id => document.getElementById(id);
const show = (id, on = true) => $(id).classList.toggle('hide', !on);

game.setupCanvas($('game'));

// ---------- 图片加载：没加载完不能进关（开始、继续、再来一局都要等） ----------
// state：loading 加载中 / slow 太久没加载完 / failed 有图加载失败 / ready 可以开局
const load = { state: 'loading', pct: 0, token: 0, timer: 0 };
const SLOW_MS = 20000;
const assetsReady = () => load.state === 'ready';
function loadLabel() {
  if (load.state === 'failed') return '加载失败，点这里重试';
  if (load.state === 'slow') return `加载较慢 ${load.pct}%，点这里重试`;
  return load.pct > 0 ? `加载中 ${load.pct}%` : '加载中…';
}
function refreshEntryButtons() {
  const ready = assetsReady();
  // 失败或太慢时“开始”变成重试按钮，可以点
  $('startBtn').disabled = !ready && load.state === 'loading';
  $('startBtn').textContent = ready ? '开始' : loadLabel();
  const cont = $('contBtn');
  cont.disabled = !ready;
  const r = game.savedRun();
  if (r) cont.textContent = ready ? `继续（第 ${r.stage + 1} 关）` : load.state === 'failed' ? '继续（加载失败）' : '继续（加载中…）';
  $('againBtn').disabled = !ready;
}
function startLoad() {
  const my = ++load.token;
  load.state = 'loading';
  clearTimeout(load.timer);
  load.timer = setTimeout(() => { if (my === load.token && load.state === 'loading') { load.state = 'slow'; refreshEntryButtons(); } }, SLOW_MS);
  refreshEntryButtons();
  loadAssets(f => {
    if (my !== load.token && load.state === 'ready') return;
    load.pct = Math.max(load.pct, Math.round(f * 100));
    if (load.state !== 'ready') refreshEntryButtons();
  }).then(() => {
    if (load.state === 'ready') return;
    load.state = 'ready';
    clearTimeout(load.timer);
    refreshEntryButtons();
  }).catch(e => {
    console.warn(e);
    if (my !== load.token || load.state === 'ready') return;
    load.state = 'failed';
    clearTimeout(load.timer);
    refreshEntryButtons();
  });
}
startLoad();

// ---------- 设置（存本地） ----------
const SKEY = 'mushroom_settings';
const settings = { music: 30, sfx: true, vibrate: true, hiRes: true, tutorDone: false };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch (e) { /* 忽略 */ }
if (localStorage.getItem('mushroom_muted') === '1') { settings.music = 0; localStorage.removeItem('mushroom_muted'); }
function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch (e) { /* 忽略 */ } }

const bgm = new Audio('assets/bgm_forest.mp3');
bgm.loop = true;
function applySettings() {
  bgm.volume = settings.music / 100;
  bgm.muted = settings.music === 0;
  sfxState.on = settings.sfx;
  sfxState.vibrate = settings.vibrate;
  game.settings.hiRes = settings.hiRes;
  game.resize();
  $('musicVol').value = settings.music;
  $('musicVal').textContent = settings.music;
  $('sfxBtn').textContent = settings.sfx ? '开' : '关';
  $('vibBtn').textContent = settings.vibrate ? '开' : '关';
  $('resBtn').textContent = settings.hiRes ? '高清' : '流畅';
}
function playMusic() { if (settings.music > 0 && !document.hidden) bgm.play().catch(() => {}); }
$('musicVol').oninput = e => { settings.music = +e.target.value; saveSettings(); applySettings(); playMusic(); };
$('sfxBtn').onclick = () => { settings.sfx = !settings.sfx; saveSettings(); applySettings(); };
$('vibBtn').onclick = () => { settings.vibrate = !settings.vibrate; saveSettings(); applySettings(); buzz(60); };
$('resBtn').onclick = () => { settings.hiRes = !settings.hiRes; saveSettings(); applySettings(); };
$('resetBtn').onclick = () => {
  if (!confirm('确定清除全部存档？孢子和天赋都会归零，无法恢复。')) return;
  resetMeta();
  try { localStorage.removeItem('mushroom_seen_help'); } catch (e) { /* 忽略 */ }
  settings.tutorDone = false; saveSettings();
  refreshTitle();
  game.hooks.toast('存档已清除');
};
applySettings();
game.hooks.sfx = sfx;
game.hooks.buzz = buzz;
document.addEventListener('click', e => { if (e.target.closest('button')) sfx('click'); }, true);

// 切到后台：暂停游戏和音乐
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    bgm.pause();
    const G = game.G;
    if (G && G.S && G.S.phase === 'play' && !G.over && !G.modal && !G.paused) $('pauseBtn').click();
  } else playMusic();
});

// ---------- 提示 ----------
// 提示排队：正在显示的提示至少停留 1.8 秒（或它自己的时长）才换下一条，避免刚出来就被顶掉
let toastT = 0, toastShown = 0;
const toastQueue = [];
function showToast(msg, sec = 2.5) {
  $('toast').textContent = msg;
  $('toast').style.opacity = 1;
  toastT = sec; toastShown = 0;
}
game.hooks.toast = (msg, sec = 2.5) => {
  if (toastT > 0 && toastShown < Math.min(1.8, toastT + toastShown)) {
    if (toastQueue.length >= 3) toastQueue.shift();
    toastQueue.push([msg, sec]);
    return;
  }
  showToast(msg, sec);
};
function toastTick(dt) {
  if (toastT <= 0) return;
  toastT -= dt; toastShown += dt;
  if (toastQueue.length && toastShown >= 1.8) { showToast(...toastQueue.shift()); return; }
  if (toastT <= 0) { if (toastQueue.length) showToast(...toastQueue.shift()); else $('toast').style.opacity = 0; }
}

// ---------- 新手引导 ----------
let tutText = null;
function endTutor(finished) {
  if (game.G) game.G.tutor = null;
  settings.tutorDone = true; saveSettings();
  tutText = null; show('tutor', false);
  if (finished) game.hooks.toast('新手引导完成。忘了怎么玩可以在暂停里看“怎么玩”', 3.5);
}
$('tutorSkip').onclick = () => endTutor(false);
function tutorTick(dt) {
  const G = game.G;
  const paused = !G || G.modal || G.paused || document.body.classList.contains('modal');
  const tt = updateTutor(G, paused ? 0 : dt, () => {}, () => endTutor(true));
  if (tt !== tutText) { tutText = tt; if (tt) $('tutorText').textContent = tt; show('tutor', !!tt); }
}

// ---------- 标题 / 天赋 / 帮助 ----------
function refreshTitle() {
  $('titleSpores').textContent = meta.spores;
  const r = game.savedRun();
  show('contBtn', !!r);
  refreshEntryButtons();
}
refreshTitle();

// 界面管理：同一时间只显示一个界面；打开新界面时把当前的收起来，返回时再恢复
let screenStack = [];
const visibleScreens = () => [...document.querySelectorAll('.screen:not(.hide)')].map(e => e.id);
function openOverlay(id) {
  const cur = visibleScreens().filter(x => x !== id);
  if (cur.length) screenStack.push(cur);
  cur.forEach(x => show(x, false));
  show(id);
}
function closeOverlay(id) {
  show(id, false);
  const prev = screenStack.pop();
  if (prev) prev.forEach(x => show(x));
  refreshTitle();
  if (prev && prev.includes('talents')) renderTalents();
}
function clearScreens() {
  screenStack = [];
  visibleScreens().forEach(x => show(x, false));
}
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeOverlay(b.closest('.screen').id)));

$('helpBtn').onclick = () => openOverlay('help');
$('settingsBtn').onclick = () => openOverlay('settings');
$('settingsBtn2').onclick = () => openOverlay('settings');
$('aboutBtn').onclick = () => { renderAbout(); openOverlay('about'); };
setupMoreGames(() => openOverlay('more'));
$('verTag').textContent = 'v' + VERSION + (TEST ? ' 测试版' : '');
if (TEST) {
  // 测试版标记：标题上方一行字，提醒不会影响正式存档
  const tag = document.createElement('div');
  tag.textContent = '测试版 · 存档和排行榜与正式版分开';
  tag.style.cssText = 'position:fixed;top:calc(4px + var(--sat, 0px));left:0;right:0;text-align:center;z-index:99;color:#fde047;font-size:13px;pointer-events:none;text-shadow:0 1px 0 #000';
  document.body.appendChild(tag);
  document.title = '【测试版】' + document.title;
}

function renderAbout() {
  $('aboutVer').textContent = 'v' + VERSION;
  const fmtLog = list => list.map(c => `<p><b>v${c.v}</b><br>${c.notes.map(n => '· ' + n).join('<br>')}</p>`).join('');
  $('changelog').innerHTML = fmtLog(CHANGELOG.slice(0, 3));
  show('oldLogBtn', CHANGELOG.length > 3);
  $('oldLogBtn').onclick = () => { $('changelog').innerHTML = fmtLog(CHANGELOG); show('oldLogBtn', false); };
  $('about').scrollTop = 0;
}

// 天赋树改版（存档 2 → 3）：退还的孢子提示一次
function showMetaNotice() {
  const n = takeNotice();
  if (!n) return;
  $('metaNoticeText').textContent = `旧天赋已经退还 ${n.refund} 孢子${n.bonus > 0 ? `，另外补偿 ${n.bonus} 孢子（退还数的 10%）` : ''}。现在共有 ${meta.spores} 孢子，可以按新的天赋树重新加点。`;
  openOverlay('metaNotice');
}
$('metaNoticeGo').onclick = () => { show('metaNotice', false); renderTalents(); openOverlay('talents'); };
showMetaNotice();
$('helpBtn2').onclick = () => openOverlay('help');
$('talentBtn').onclick = () => { renderTalents(); openOverlay('talents'); };
$('endTalentBtn').onclick = () => { renderTalents(); openOverlay('talents'); };

let talentTab = 'base';
function renderTalents() {
  $('talentSpores').textContent = meta.spores;
  const tabs = $('talentTabs');
  tabs.innerHTML = '';
  for (const b of BRANCHES) {
    const bt = document.createElement('button');
    bt.className = 'small' + (b.id === talentTab ? ' on' : '');
    bt.textContent = b.name;
    bt.onclick = () => { talentTab = b.id; renderTalents(); };
    tabs.appendChild(bt);
  }
  const list = $('talentList');
  list.innerHTML = `<p class="sub" style="text-align:left">本系已投入 <b>${branchSpent(talentTab)}</b> 孢子</p>`;
  for (let tier = 0; tier < 3; tier++) {
    const req = tierReq(talentTab, tier);
    const open = branchSpent(talentTab) >= req;
    const h = document.createElement('div');
    h.className = 'tierHead';
    h.textContent = `第 ${tier + 1} 层` + (open ? '' : `（本系投入 ${req} 孢子后解锁）`);
    list.appendChild(h);
    for (const t of TALENTS.filter(x => x.branch === talentTab && x.tier === tier)) {
      const r = rank(t.id);
      const div = document.createElement('div');
      div.className = 'talent' + (open ? '' : ' locked');
      const full = r >= t.max;
      const cost = talentCost(t, r);
      div.innerHTML = `<div><b>${t.name}</b> <span class="pips">${r}/${t.max}</span><small>${t.desc}</small></div>`;
      const btn = document.createElement('button');
      btn.textContent = full ? '已满' : `${cost} 孢子`;
      btn.disabled = full || !tierOpen(t) || meta.spores < cost;
      btn.onclick = () => { if (buyTalent(t.id)) { sfx('level'); renderTalents(); refreshTitle(); } };
      div.appendChild(btn);
      list.appendChild(div);
    }
  }
}

// ---------- 开局与选点 ----------
$('startBtn').onclick = () => { if (assetsReady()) openStrains(); else if (load.state !== 'loading') startLoad(); };
$('contBtn').onclick = () => {
  if (!assetsReady()) return;
  playMusic();
  clearScreens();
  if (game.continueRun()) enterSitePhase();
};
$('againBtn').onclick = openStrains;

function openStrains() {
  if (!assetsReady()) return;
  renderStrains();
  openOverlay('strains');
}

function renderStrains() {
  const list = $('strainList');
  list.innerHTML = '';
  // 紧凑一行：小图、名字和天生能力、开局按钮；点名字展开描述和自然界（同一时间只展开一个）
  for (const st of game.STRAINS) {
    const div = document.createElement('div');
    div.className = 'strain';
    const im = IMG[st.icon];
    const src = im ? (im.toDataURL ? im.toDataURL() : im.src) : '';
    div.innerHTML = `<div class="row"><img alt="" src="${src}"><div class="info"><h3>${st.name}<small>${st.fungus} · 偏${game.TAGS[st.tag]}</small></h3><p>${st.trait}</p></div></div>` +
      `<div class="more"><p>${st.desc}</p><p class="bio">自然界：${st.bio}</p></div>`;
    const b = document.createElement('button');
    b.className = 'main'; b.textContent = '开局';
    b.onclick = () => startRun(st.id);
    div.querySelector('.row').appendChild(b);
    div.querySelector('.info').onclick = () => { const was = div.classList.contains('open'); list.querySelectorAll('.strain.open').forEach(x => x.classList.remove('open')); if (!was) div.classList.add('open'); };
    list.appendChild(div);
  }
}
$('homeBtn').onclick = () => { clearScreens(); show('title'); refreshTitle(); };

function startRun(strainId) {
  if (!assetsReady()) return;
  playMusic();
  let seen = false;
  try { seen = localStorage.getItem('mushroom_seen_help') === '1'; localStorage.setItem('mushroom_seen_help', '1'); } catch (e) { /* 忽略 */ }
  clearScreens();
  game.clearRun();
  game.newRun(strainId);
  if (!settings.tutorDone && !seen) startTutor(game.G);
  else if (!seen) setTimeout(() => openOverlay('help'), 300);
  enterSitePhase();
}

function enterSitePhase() {
  const cfg = game.G.S.cfg;
  show('hud', false); show('controls', false); show('plantPanel', false); show('shroomPanel', false);
  if (game.G) game.G.selShroom = null; selShroom = null;
  show('siteBar');
  $('siteTitle').textContent = cfg.name + ' / ' + STAGE_COUNT;
  const grace = game.G.S.grace;
  $('siteDesc').innerHTML = cfg.desc + `<br>撑过 <b>${(cfg.dur / 60).toFixed(1).replace('.0', '')} 分钟</b>就过关。前 <b>${Math.round(grace / 6) / 10} 分钟</b>是潜伏期，怪物发现不了你。` + (cfg.boss ? '<br><b>本关有 Boss。</b>' : '') + (cfg.specials.length ? '<br>会破坏菌丝的敌人：<b>' + cfg.specials.join('、') + '</b>' : '') + seasonLine();
  // 推荐：食物多、离怪物路远、土壤肥的落点
  let best = 0, bs = -1e9;
  game.G.S.sites.forEach((_, i) => { const f = game.siteInfo(i), sc = f.food * 2 + Math.min(f.near, 7) + f.soil * 3; if (sc > bs) { best = i; bs = sc; } });
  siteBest = best;
  $('siteInfo').textContent = `点地图上的圆圈或下面的按钮选一个落点。拿不准就选落点 ${best + 1}（推荐）`;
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

// 进关时的季节说明（第 1 关只有景色）
function seasonLine() {
  const si = game.seasonInfo();
  if (!si) return '';
  const head = `<br><b class="seasonChip" style="background:${si.color};color:${si.ink}">${si.name}</b> `;
  return head + (si.rules ? si.tip.replace(si.name + '：', '') : '春天的景色。从第 2 关起，每个季节有不同的规则。') + (si.extreme ? '<br><b style="color:#fca5a5">' + si.extreme.tip + '</b>' : '');
}

let siteBest = -1;
function mark(i) {
  [...$('siteBtns').children].forEach((b, k) => { b.style.borderColor = k === i + 1 ? '#fbbf24' : ''; });
}

game.hooks.site = i => {
  game.selectSite(i);
  const side = matchMedia('(max-height: 500px)').matches;
  game.viewSite(i, side ? 0 : $('siteBar').offsetHeight, side ? $('siteBar').offsetWidth : 0);
  mark(i);
  const s = game.siteInfo(i);
  const near = s.near >= 999 ? '6 格内没有怪物常走的路（安全）' : `离怪物常走的路 <b>${s.near}</b> 格（越远越安全）`;
  $('siteInfo').innerHTML = `落点 ${i + 1}${siteBest === i ? '（推荐）' : ''}：附近食物 <b>${s.food}</b> 处（越多长得越快）· ${near} · 土壤${game.soilLabel(s.soil)}（越肥回血越快）`;
  $('rootBtn').disabled = false;
};

$('rootBtn').onclick = () => {
  const i = game.G.S.sel;
  if (i < 0) return;
  game.rootAt(i);
  show('siteBar', false);
  show('hud'); show('controls');
  if (!game.G.tutor) game.hooks.toast('按住蘑菇向外拖动放出菌丝；吃到的东西要运回蘑菇才算数', 4);
  const si = game.seasonInfo();
  if (si && si.rules) game.hooks.toast(si.tip, 6);
  if (si && si.extreme) game.hooks.toast(si.extreme.tip, 6);
};

// ---------- 局内控件 ----------
$('focusBtn').onclick = () => game.focusCore();
$('splitBtn').onclick = () => { const P = game.G.P; game.G.split = game.G.split % P.maxSplit + 1; };
$('plantBtn').onclick = () => {
  show('shroomPanel', false); game.G.selShroom = null;
  const open = $('plantPanel').classList.contains('hide');
  show('plantPanel', open);
  if (open) renderPlant(); else game.setPlant(null);
};
const iconCache = {};
function renderPlant() {
  const list = $('plantList');
  list.innerHTML = '';
  for (const k of game.plantTypes()) {
    const tt = game.TT[k];
    const b = document.createElement('button');
    b.className = game.G.plantType === k ? 'on' : '';
    const im = IMG['sh_' + k] || IMG.mushroom_player;
    if (!iconCache[k]) iconCache[k] = im.toDataURL ? im.toDataURL() : im.src;
    b.innerHTML = `<img src="${iconCache[k]}">${tt.name}<small>${game.plantCost(k)} 养分</small>`;
    b.onclick = () => {
      game.setPlant(game.G.plantType === k ? null : k);
      $('plantHint').textContent = game.G.plantType ? tt.desc + '。点地图上的菌丝种下去（发亮的点）。' : '选一种蘑菇，再点地图上的菌丝种下去';
      renderPlant();
    };
    list.appendChild(b);
  }
  if (game.plantTypes().length <= 1) $('plantHint').textContent = '目前只能种小蘑菇（离蘑菇远的地方用它收食物）。升级解锁更多地上菇。';
}
let skillSig = '';
function renderSkills() {
  const info = game.skillInfo();
  const sig = info.map(x => x.id).join(',');
  if (sig === skillSig) return;
  skillSig = sig;
  const bar = $('skillBar');
  bar.innerHTML = '';
  for (const k of info) {
    const b = document.createElement('button');
    b.className = 'round';
    b.innerHTML = `<div class="cd" id="cd_${k.id}"></div><span class="lbl">${k.name}</span>`;
    b.onclick = () => game.useSkill(k.id);
    bar.appendChild(b);
  }
}
$('pauseBtn').onclick = () => {
  if (!game.G || game.G.modal) return;
  game.G.paused = true;
  const P = game.G.P;
  const taken = Object.entries(P.taken).map(([id, n]) => {
    const u = game.UPGRADES.find(x => x.id === id);
    return u ? u.name + (n > 1 ? '×' + n : '') : id;
  });
  $('pauseInfo').innerHTML = `起手：${game.G.strain.name}（${game.G.strain.fungus}） · 特性槽 ${game.slotsUsed(P)}/${game.slotMax(P)}<br>已获得进化：${taken.join('、') || '无'}<br>特殊能力：${P.skills.join('、') || '无'}`;
  show('pause');
};
$('resumeBtn').onclick = () => { game.G.paused = false; clearScreens(); };
$('quitBtn').onclick = () => { clearScreens(); game.quitRun(); };

// ---------- 升级 / 过关 / 结算 ----------
game.hooks.levelUp = () => {
  const G = game.G;
  const lvNow = G.P.level - G.pendingLv + 1;
  $('lvTitle').textContent = `升到 ${lvNow} 级！`;
  $('lvSub').innerHTML = lvNow <= 3 ? '经验满了就升级，每次三选一<br>黄字是选了以后的具体变化' : '三选一，黄字是选了以后的具体变化';
  sfx('level');
  const box = $('cards');
  box.innerHTML = '';
  const opts = game.pickUpgrades(3);
  if (!opts.length) { G.pendingLv = 0; G.modal = false; return; }
  for (const u of opts) {
    const b = document.createElement('button');
    b.className = 'card';
    const n = G.P.taken[u.id] || 0;
    const tag = game.tagOf(u.id);
    const slot = game.isSpecial(u.id) ? (n ? '已拥有，升级不占名额' : `特殊能力名额 ${game.slotsUsed(G.P) + 1}/${game.slotMax(G.P)}（每局最多这么多种）`) : '';
    const rec = !game.hasAttack(G.P) && ['t_shooter', 't_fog', 't_bind'].includes(u.id);
    const pv = previewLines(u, G.P).map(l => `<small class="pv">· ${l}</small>`).join('');
    b.innerHTML = `<b>${u.name}${u.max > 1 ? ` <small>(${n}/${u.max})</small>` : ''}<em class="chip">${tag ? game.TAGS[tag] : '通用'}</em>${rec ? '<em class="chip rec">推荐：能自动打怪</em>' : ''}</b><span>${u.desc}</span>` + pv +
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

// 本体进化
game.hooks.evolve = () => {
  const G = game.G;
  const opts = game.evoOptions();
  if (!opts.length) { G.pendingEvo = 0; G.modal = false; return; }
  $('lvTitle').textContent = `本体进化 · 第 ${G.P.evo.length + 1} 阶段`;
  $('lvSub').textContent = '选择一项进化';
  sfx('win');
  const box = $('cards');
  box.innerHTML = '';
  for (const e of opts) {
    const b = document.createElement('button');
    b.className = 'card';
    b.innerHTML = `<b>${e.name}<em class="chip" style="background:#fbbf24">进化</em></b><span>${e.desc}</span>`;
    b.onclick = () => { game.chooseEvo(e); clearScreens(); G.modal = false; };
    box.appendChild(b);
  }
  show('levelup');
};

// 点地上菇：查看、进化、铲除
let selShroom = null;
game.hooks.select = s => {
  selShroom = s;
  if (!s) { show('shroomPanel', false); return; }
  show('plantPanel', false); game.setPlant(null);
  renderShroomPanel();
  show('shroomPanel');
};
function renderShroomPanel() {
  const s = selShroom;
  if (!s || !s.alive) { show('shroomPanel', false); return; }
  const tt = game.TT[s.type], evo = game.SHROOM_EVO[s.type];
  const im = IMG['sh_' + s.type];
  if (!iconCache[s.type]) iconCache[s.type] = im.toDataURL ? im.toDataURL() : im.src;
  $('spIcon').src = iconCache[s.type];
  $('spName').textContent = `${tt.name} Lv${s.lv}`;
  $('spHp').textContent = `生命 ${Math.ceil(s.hp)} / ${Math.round(s.maxHp)} · ${game.shroomDesc(s, game.G.P)}`;
  if (evo && s.lv < 3) {
    $('spNext').textContent = `进化到 ${s.lv + 1} 级：${evo[s.lv - 1]}`;
    $('spEvo').textContent = `进化（${game.evolveCost(s)} 养分）`;
    $('spEvo').disabled = game.G.P.nutri < game.evolveCost(s);
    show('spEvo');
  } else { $('spNext').textContent = '已经满级'; show('spEvo', false); }
  $('spSell').textContent = `铲除 +${Math.round((s.spent || 0) * 0.5)}`;
}
$('spClose').onclick = () => { game.G.selShroom = null; game.hooks.select(null); };
$('spEvo').onclick = () => { if (game.evolveShroom(selShroom)) renderShroomPanel(); };
$('spSell').onclick = () => { game.removeShroom(selShroom); game.hooks.select(null); };

game.hooks.stageClear = () => {
  const G = game.G, cfg = G.S.cfg, next = stageConfig(G.stage + 1);
  const hv = game.hiveInfo(), allHives = hv && hv.total && !hv.left;
  $('scTitle').textContent = allHives ? `摧毁了${cfg.name}的全部虫巢` : `撑过了${cfg.name}`;
  $('scText').innerHTML = `等级 ${G.P.level} · 吞噬生物 ${G.P.kills} · 地上菇 ${G.S.shrooms.filter(s => s.alive).length} 个` + (G.bossDown ? '<br>还打倒了 Boss！' : '') +
    `<br><br>孢子将飘向「${next.name}」。你保留所有能力和养分，回复一半生命；地上菇需要重新种。<br>进度已自动保存。`;
  G.bossDown = false;
  show('plantPanel', false); show('shroomPanel', false); game.setPlant(null); G.selShroom = null;
  show('stageClear');
};

$('nextBtn').onclick = () => {
  if (toy.inToy()) toy.queueScore('far', game.G.stage + 2);
  show('stageClear', false);
  game.nextStage();
  enterSitePhase();
};

game.hooks.end = () => {
  const G = game.G, P = G.P;
  const cleared = G.win ? STAGE_COUNT : G.stage;
  const gain = Math.floor((P.level * 2 + G.totalTime / 20 + P.kills * 1.5 + cleared * 10 + (P.hivesKilled || 0) * 4 + (G.win ? 60 : 0)) * (1 + rank('p_reward') * 0.06));
  sfx(G.win ? 'win' : 'lose');
  meta.spores += gain;
  meta.runs = (meta.runs || 0) + 1;
  meta.best = Math.max(meta.best || 0, G.win ? STAGE_COUNT : G.stage + 1);
  if (G.win) meta.wins = (meta.wins || 0) + 1;
  saveMeta();
  if (toy.inToy()) {
    toy.queueScore('far', G.win ? STAGE_COUNT : G.stage + 1);
    if (G.win) toy.queueScore('fast', -Math.round(G.totalTime));
  }
  $('endTitle').textContent = G.win ? '你称霸了整片魔法森林！' : '菌网枯萎了……';
  $('endText').textContent = G.win ? '四十片森林都长满了你的菌丝。' : '孢子随风散开，下一次会长得更好。';
  const m = Math.floor(G.totalTime / 60), s = Math.floor(G.totalTime % 60);
  $('endTable').innerHTML = `
    <tr><td>到达关卡</td><td>${G.stage + 1} / ${STAGE_COUNT}</td></tr>
    <tr><td>存活时间</td><td>${m}分${s}秒</td></tr>
    <tr><td>等级</td><td>${P.level}</td></tr>
    <tr><td>吞噬活物</td><td>${P.kills}</td></tr>
    <tr><td>摧毁虫巢</td><td>${P.hivesKilled || 0}</td></tr>`;
  $('endSpores').textContent = '+' + gain;
  show('hud', false); show('controls', false); show('siteBar', false); show('plantPanel', false); show('shroomPanel', false);
  refreshTitle();
  show('end');
};

// ---------- B站 Toy：云存档、排行榜、分享、安全区 ----------
// 云存档同步见 cloud.js：0.16.0 起只写新键 meta3，0.15 的旧键 meta 只读
hookCloudSave(toy);
(async () => {
  if (!toy.inToy()) return;
  toy.watchSafeArea();
  $('privacyText').textContent = '在 B站里玩时，孢子和天赋会存到你的 B站账号下（只有本游戏能读），换手机也不会丢；局内进度仍保存在当前设备。排行榜只显示你的 B站昵称和头像。';
  if (await syncCloud(toy) === 'adopted') { refreshTitle(); game.hooks.toast('已同步你在 B站账号里的孢子和天赋', 3); showMetaNotice(); }
  const rk = await toy.can('getRankList');
  show('rankBtn', rk); show('endRankBtn', rk);
  show('shareBtn', await toy.can('share'));
  toy.flushScores();
})();

let rankKind = 'far', rankPeriod = 'all';
async function renderRanks() {
  const tabs = $('rankTabs');
  tabs.innerHTML = '';
  const mk = (txt, on, fn) => { const b = document.createElement('button'); b.className = 'small' + (on ? ' on' : ''); b.textContent = txt; b.onclick = fn; tabs.appendChild(b); };
  for (const k of Object.keys(toy.BOARDS)) mk(toy.BOARDS[k].name, k === rankKind, () => { rankKind = k; renderRanks(); });
  for (const [p, n] of [['all', '总榜'], ['week', '本周']]) mk(n, p === rankPeriod, () => { rankPeriod = p; renderRanks(); });
  $('rankMine').textContent = '读取中…';
  $('rankList').innerHTML = '';
  await toy.flushScores();
  const r = await toy.rankList(rankKind, rankPeriod);
  const B = toy.BOARDS[rankKind];
  if (!r || r.error) { $('rankMine').textContent = '排行榜暂时读不到，稍后再试'; return; }
  const mine = r.mine && r.mine.ranked ? `你排第 ${r.mine.rank} 名（${B.fmt(r.mine.score)}）` : (rankKind === 'fast' ? '通关一次就能上榜' : '打完一局就能上榜');
  $('rankMine').textContent = (r.total != null ? `共 ${r.total} 人上榜 · ` : '') + mine;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $('rankList').innerHTML = r.list.length ? r.list.map(it => `<div class="rk"><span class="no">${it.rank}</span><img src="${esc(it.avatar || '')}" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'"><span class="nm">${esc(it.nickname || '')}</span><span class="sc">${B.fmt(it.score)}</span></div>`).join('')
    : '<p class="sub">还没有人上榜</p>';
}
$('rankBtn').onclick = () => { openOverlay('ranks'); renderRanks(); };
$('endRankBtn').onclick = () => { openOverlay('ranks'); renderRanks(); };
$('shareBtn').onclick = () => toy.share();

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
  document.body.classList.toggle('modal', !!document.querySelector('.screen:not(.hide)'));
  toastTick(dt);
  tutorTick(dt);
  const G = game.G;
  if (!G || !G.S || G.S.phase !== 'play') return;
  const P = G.P, S = G.S;
  $('hpFill').style.width = Math.max(0, P.hp / P.maxHp * 100) + '%';
  $('hpText').textContent = `${Math.ceil(P.hp)} / ${Math.round(P.maxHp)}`;
  const need = game.needExp(P.level);
  $('xpFill').style.width = Math.min(100, P.exp / need * 100) + '%';
  $('xpText').textContent = `${Math.floor(P.exp)} / ${need}  满了就升级`;
  $('lvTag').textContent = `${P.level}级 经验`;
  $('stageTag').textContent = `第${G.stage + 1}关 生命`;
  const si = game.seasonInfo();
  if (si) {
    const st = $('seasonTag');
    if (st.dataset.id !== si.id) { st.dataset.id = si.id; st.textContent = si.name; st.style.background = si.color; st.style.color = si.ink; st.title = si.title; }
  }
  const dur = S.cfg.dur, frac = Math.min(1, S.time / dur);
  $('terrFill').style.width = frac * 100 + '%';
  $('terrGoal').style.left = Math.min(100, S.grace / dur * 100) + '%';
  const mmss = v => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
  $('terrText').textContent = S.time < S.grace ? `潜伏中 ${mmss(S.grace - S.time)}` : `${mmss(Math.min(S.time, dur))} / ${mmss(dur)}`;
  $('nutriTag').textContent = '养分 ' + Math.floor(P.nutri);
  const n = Math.min(G.split, P.maxSplit);
  const ne = game.nextEvent();
  const ph = game.phaseOf(S);
  $('evTag').textContent = `【${game.PHASES[ph].name}】` + (ne && ne.in > 0 ? ` 下一个：${ne.name} ${mmss(ne.in)}` : '') + (() => { const h = game.hiveInfo(); return h && h.total ? ` · 虫巢 ${h.left}/${h.total}` : ''; })() + (S.hideT > 0 ? ' · 隐匿中' : '') + (S.fakeT > 0 ? ' · 假死中' : '') +
    (si && si.blizzard > 0 ? ` · 暴风雪 ${mmss(si.blizzard)}` : si && si.heat > 0 ? ` · 热浪 ${mmss(si.heat)}` : si && si.frost > 0 ? ` · 霜冻 ${mmss(si.frost)}` : si && si.frostIn != null && si.frostIn <= si.frostWarn && si.frostIn > 0 ? ` · 霜冻将至 ${mmss(si.frostIn)}` : '');
  $('stats').textContent = `放菌丝花 ${Math.round(P.cost * n * 10) / 10} 生命 · 一次长 ${Math.round(P.reach * 10) / 10} 格 · 地上菇 ${S.shrooms.length} 个` +
    (P.stealth > 0 ? ` · 隐蔽 ${Math.round(P.stealth * 100)}%` : '') + (P.mat ? ` · 菌毯 ${S.matCount}` : '') + (P.myco ? ` · 共生树 ${S.trees}` : '') + (P.precise ? ' · 精准生长' : '');
  show('splitBtn', P.maxSplit > 1);
  $('splitBtn').textContent = `×${n} 根`;
  const bi = game.bossInfo();
  show('bossRow', !!bi);
  if (bi) { $('bossName').textContent = bi.name; $('bossFill').style.width = bi.frac * 100 + '%'; }
  $('plantBtn').classList.toggle('on', !!G.plantType);
  if (selShroom && !$('shroomPanel').classList.contains('hide')) renderShroomPanel();
  // 种菇面板让出右侧按钮的位置（竖屏）
  for (const id of ['plantPanel', 'shroomPanel']) { if (!matchMedia('(max-height: 500px)').matches) $(id).style.right = ($('controls').offsetWidth + 20) + 'px'; else $(id).style.right = ''; }
  renderSkills();
  for (const k of game.skillInfo()) { const el = $('cd_' + k.id); if (el) el.style.height = (k.cd > 0 ? k.cd / k.max * 100 : 0) + '%'; }
}
if (location.search.includes('debug')) window.__game = game; // 调试用：地址加 ?debug
