// 「更多游戏」：只在 B站 Toy 里出现（页面里有 B站 Toy SDK，window.toy）。
// 点一项用 SDK 跳到作者的另一个 Toy，不放站外链接。网页版、TapTap 版没有 SDK，按钮保持隐藏。
const GAMES = [
  { id: '64572039901184', slug: 'shuhui', title: '数回魔塔', sub: '经典数回 · 100 关闯关', icon: 'https://i0.hdslb.com/bfs/static/toy/app/shuhui/icon_91113_upload.png' },
  { id: '64575265321984', slug: 'cats-shuhui', title: '围住猫咪', sub: '和葡萄、Benben 一起画圈', icon: 'https://i0.hdslb.com/bfs/static/toy/app/cats-shuhui/icon_91150_upload.png' },
  { id: '64579879054336', slug: 'zhenzhu', title: '珍珠谜题', sub: '白圈直穿 · 黑圈拐弯', icon: 'https://i0.hdslb.com/bfs/static/toy/app/zhenzhu/icon_91196_upload.png' },
  { id: '64579900027904', slug: 'jiantou', title: '箭头回路', sub: '涂黑格子 · 一笔连环', icon: 'https://i0.hdslb.com/bfs/static/toy/app/jiantou/icon_91197_upload.png' },
];

const $ = id => document.getElementById(id);

async function go(g) {
  try { await window.toy.navigate({ type: 'toy', id: g.id }); } catch (e) {
    try { await window.toy.navigate({ type: 'toy', id: g.slug }); } catch (e2) { /* 不支持就算了 */ }
  }
}

export async function setupMoreGames(open) {
  const toy = window.toy;
  if (!toy) return;
  try { if (!(await toy.isSupport('navigate'))) return; } catch (e) { return; }
  const list = $('moreList');
  for (const g of GAMES) {
    const b = document.createElement('button');
    b.innerHTML = `<img src="${g.icon}" alt="" referrerpolicy="no-referrer"><span><b>${g.title}</b><small>${g.sub}</small></span>`;
    b.onclick = () => go(g);
    list.appendChild(b);
  }
  $('moreBtn').classList.remove('hide');
  $('moreBtn').onclick = open;
}
