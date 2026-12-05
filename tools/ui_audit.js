// 界面检查：在多种屏幕尺寸下打开每个界面，报告内容被切掉、按钮出屏、按钮重叠等问题。
// 用法：先在仓库目录起 python3 -m http.server 8123，再运行 node tools/ui_audit.js 截图目录
const { chromium } = require('playwright');
const VIEWS = [
  ['phone', 390, 844, true], ['smallphone', 360, 640, true], ['tablet', 820, 1180, true],
  ['desktop', 1600, 900, false], ['laptop', 1366, 650, false], ['landscape', 844, 390, true],
];
const shotDir = process.argv[2] || 'audit';
(async () => {
  const b = await chromium.launch();
  const report = [];
  for (const [name, w, h, touch] of VIEWS) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch && w < 900 });
    const p = await ctx.newPage();
    p.on('pageerror', e => report.push(`[${name}] JS错误 ${e.message}`));
    await p.goto('http://localhost:8123/?debug'); await p.waitForSelector('#startBtn:not([disabled])');
    await p.evaluate(() => { localStorage.setItem('mushroom_seen_help', '1'); const m = JSON.parse(localStorage.getItem('mushroom_supremacy_v1') || '{}'); });
    // 检查当前可见界面
    const check = async (label) => {
      const issues = await p.evaluate(() => {
        const out = [];
        const vw = innerWidth, vh = innerHeight;
        for (const sc of document.querySelectorAll('.screen:not(.hide)')) sc.scrollTop = 0;
        const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('.hide'); };
        const clipped = el => { const sc = el.parentElement && el.parentElement.id === 'plantList' ? el.parentElement.getBoundingClientRect() : null; return sc && (el.getBoundingClientRect().left >= sc.right - 2 || el.getBoundingClientRect().right <= sc.left + 2); };
        const els = [...document.querySelectorAll('button, h1, h2, input, .bar, #toast, .panel')].filter(vis).filter(e => !clipped(e));
        for (const el of els) {
          const r = el.getBoundingClientRect();
          const name = (el.id || el.className || el.tagName) + ':' + (el.textContent || '').trim().slice(0, 10);
          const inScroll = el.closest('.screen');
          if ((r.left < -1 || r.right > vw + 1) && !(el.parentElement && el.parentElement.id === 'plantList')) out.push('横向超出屏幕 ' + name);
          if (r.top < -1) out.push('顶部被切掉 ' + name + ' top=' + Math.round(r.top));
          if (!inScroll && r.bottom > vh + 1) out.push('底部超出屏幕 ' + name);
        }
        // 按钮互相遮挡
        const btns = els.filter(e => e.tagName === 'BUTTON');
        for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
          const a = btns[i].getBoundingClientRect(), c = btns[j].getBoundingClientRect();
          const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left), oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
          if (ox > 4 && oy > 4 && !btns[i].contains(btns[j]) && !btns[j].contains(btns[i])) out.push('按钮重叠 ' + (btns[i].id || btns[i].textContent.trim().slice(0, 8)) + ' × ' + (btns[j].id || btns[j].textContent.trim().slice(0, 8)));
        }
        // 浮层与 HUD/控件重叠
        const hud = document.getElementById('hud'), ctr = document.getElementById('controls'), pp = document.getElementById('plantPanel'), sb = document.getElementById('siteBar');
        const box = e => e && vis(e) ? e.getBoundingClientRect() : null;
        const ov = (a, c) => a && c && Math.min(a.right, c.right) - Math.max(a.left, c.left) > 4 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 4;
        if (ov(box(hud), box(ctr))) out.push('HUD 与右下控件重叠');
        if (ov(box(pp), box(ctr))) out.push('种菇面板与右下控件重叠');
        if (ov(box(hud), box(pp))) out.push('HUD 与种菇面板重叠');
        const sbb = box(sb);
        if (sbb && sbb.height * sbb.width > vh * vw * 0.55) out.push('选点面板占了屏幕 ' + Math.round(sbb.height * sbb.width / vh / vw * 100) + '%');
        const screens = [...document.querySelectorAll('.screen:not(.hide)')].map(e => e.id);
        if (screens.length > 1) out.push('同时显示多个界面 ' + screens.join(','));
        return out;
      });
      for (const s of issues) report.push(`[${name}] ${label}：${s}`);
      await p.screenshot({ path: `${shotDir}/${name}_${label}.png` });
    };
    const click = async sel => {
      try { await p.click(sel, { timeout: 6000 }); }
      catch (e) { report.push(`[${name}] 无法正常点击 ${sel}：${(e.message.match(/intercepts pointer events|outside of the viewport|not visible/) || ['未知'])[0]}`); await p.evaluate(s => { const el = document.querySelector(s); if (el) el.click(); }, sel); }
      await p.waitForTimeout(120);
    };
    await check('标题');
    await click('#settingsBtn'); await check('设置'); await click('#settings [data-close]');
    await click('#aboutBtn'); await check('关于'); await click('#about [data-close]');
    await click('#helpBtn'); await check('说明'); await click('#help [data-close]');
    await click('#talentBtn'); await check('天赋');
    for (const i of [2, 5]) { await click(`#talentTabs button:nth-child(${i})`); }
    await check('天赋-第5系'); await click('#talents [data-close]');
    await click('#startBtn'); await check('选起手'); await click('#strainList .strain:nth-child(2) button');
    await check('选点'); await click('#siteBtns button:nth-child(2)'); await check('选点-落点');
    await click('#rootBtn');
    await p.evaluate(() => { const g = window.__game, G = g.G; Object.assign(G.P.towers, { fog: true, halluc: true, bind: true, glow: true, trap: true }); G.P.act = { hide: 1, fake: 1, decoy: 1, heal: 1 }; G.P.maxSplit = 3; G.P.nutri = 200; });
    await p.waitForTimeout(300); await check('游戏中');
    await click('#plantBtn'); await check('种菇面板');
    await click('#plantBtn');
    await p.evaluate(() => { const G = window.__game.G; G.pendingLv = 1; G.P.level = 4; });
    await p.waitForTimeout(200); await check('升级');
    await click('.card');
    await click('#pauseBtn'); await check('暂停'); await click('#resumeBtn');
    await p.evaluate(() => { const G = window.__game.G; G.S.time = G.S.cfg.dur + 1; });
    await p.waitForTimeout(200); await check('过关');
    await click('#nextBtn'); await check('下一关选点');
    await click('#siteBtns button:nth-child(2)'); await click('#rootBtn');
    await click('#pauseBtn'); await click('#quitBtn'); await p.waitForTimeout(200); await check('结算');
    await click('#endTalentBtn'); await check('结算-天赋'); await click('#talents [data-close]');
    await click('#homeBtn'); await check('回到标题');
    await ctx.close();
  }
  console.log(report.length ? report.join('\n') : '没有发现问题');
  await b.close();
})();
