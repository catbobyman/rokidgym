const { persist } = require('./editor.js');
// 页面跳转流自检：模拟首页 → 编排 → 动作库 → 返回，确认不会死循环、每一步去对地方。
// 复刻各页 onShow/onKeyUp 的决策逻辑（抽自页面），用假的 wx 和 globalData。
let asserts = 0;
const ok = (c, m) => { console.assert(c, m); if (c) asserts++; else console.log('  FAIL:', m); };

function mkApp() {
  const app = { globalData: {}, stack: ['index'], nav: [], store: {} };
  global.getApp = () => app;
  global.wx = {
    navigateTo: ({ url }) => { app.stack.push(url.split('/')[2]); app.nav.push('to:' + url.split('/')[2]); },
    navigateBack: () => { app.stack.pop(); app.nav.push('back'); },
    store: {}, getStorageSync: (k) => app.store[k] || [], setStorageSync: (k, v) => { app.store[k] = v; },
  };
  return app;
}

// --- 编排页 onShow（修复后）---
function builderShow(app) {
  if (!app.globalData.draft) app.globalData.draft = { blocks: [] };
  return app.globalData.draft.blocks.length;      // 返回已有动作数, 不再自动跳转
}
// --- 编排页 onKeyUp ---
function builderKey(app, code) {
  if (code === 'Backspace') { wx.setStorageSync('myPlans', persist(wx.getStorageSync('myPlans') || [], app.globalData.draft)); app.globalData.draft = null; wx.navigateBack(); return; }
  if (!app.globalData.draft.blocks.length) { wx.navigateTo({ url: '/pages/library/index' }); return; }
}
// --- 动作库页 onKeyUp ---
function libraryKey(app, code) {
  if (code === 'Enter') app.globalData.draft.blocks.push({ slug: 'x' });
  else if (code === 'Backspace') wx.navigateBack();
}

// 场景 1: 首页 → 新建 → 编排(空) → 不应自动跳
let app = mkApp();
app.globalData.draft = { blocks: [] };
wx.navigateTo({ url: '/pages/builder/index' });
ok(builderShow(app) === 0, '编排页空列表显示 0 个动作');
ok(app.stack.at(-1) === 'builder', '停留在编排页, 不自动跳走: ' + app.stack.at(-1));

// 场景 2: 空编排页按任意键 → 动作库
builderKey(app, 'ArrowUp');
ok(app.stack.at(-1) === 'library', '空编排按键 → 动作库');

// 场景 3: 动作库什么都没加就双击返回 → 回到编排页, 再返回 → 回首页（不死循环）
libraryKey(app, 'Backspace');
ok(app.stack.at(-1) === 'builder', '返回编排页');
builderShow(app);                                  // onShow 再触发: 不应跳走
ok(app.stack.at(-1) === 'builder', '编排页 onShow 没有自动跳回动作库 (死循环已修)');
builderKey(app, 'Backspace');
ok(app.stack.at(-1) === 'index', '再返回到首页: ' + app.stack.at(-1));

// 场景 4: 正常流: 加 2 个动作 → 返回编排页有数据
app = mkApp(); app.globalData.draft = { blocks: [] };
wx.navigateTo({ url: '/pages/builder/index' });
builderKey(app, 'Enter');
libraryKey(app, 'Enter'); libraryKey(app, 'Enter');
ok(app.globalData.draft.blocks.length === 2, '加了 2 个动作');
libraryKey(app, 'Backspace');
ok(builderShow(app) === 2, '回编排页看到 2 个动作');
ok(app.nav.join(' > ') === 'to:builder > to:library > back', '导航序列干净, 无多余跳转: ' + app.nav.join(' > '));
builderKey(app, 'Backspace');
ok(app.store.myPlans.length === 1 && app.store.myPlans[0].blocks.length === 2, '双击保存: storage 里有 2 个动作的方案');
// 场景 5: 编辑已有方案, 清空后返回 = 删除
app.globalData.draft = JSON.parse(JSON.stringify(app.store.myPlans[0]));
app.globalData.draft.blocks = [];
builderKey(app, 'Backspace');
ok(app.store.myPlans.length === 0, '清空后返回 = 删除方案');

// 场景 6: 首页「同步测试」入口 → synctest 页
app = mkApp(); app.globalData.draft = null;
wx.navigateTo({ url: '/pages/synctest/index' });
ok(app.stack.at(-1) === 'synctest', '同步测试入口 → synctest 页');
console.log(`navflow.test.js: ${asserts} asserts passed`);
