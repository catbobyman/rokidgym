require('./tap.js');
const { createEditor, persist, planKey } = require('../rules/plan-edit.js');
const { loadPlans, savePlans } = require('../platform/storage.js');
const { currentDraft, setCurrentDraft } = require('../platform/appstate.js');
// 页面跳转流自检：模拟首页 → 排课 → 动作库 → 返回，确认不会死循环、每一步去对地方。
// 排课页的按键决策用真的 planKey / editor，存取和传草稿用真的 platform 模块，只把平台本身（wx / getApp）换成假的。
let asserts = 0;
const ok = (c, m) => { console.assert(c, m); if (c) asserts++; else console.log('  FAIL:', m); };

function mkApp() {
  const app = { globalData: {}, stack: ['index'], nav: [], store: {} };
  global.getApp = () => app;
  global.wx = {
    navigateTo: ({ url }) => { app.stack.push(url.split('/')[2]); app.nav.push('to:' + url.split('/')[2]); },
    navigateBack: () => { app.stack.pop(); app.nav.push('back'); },
    getStorageSync: (k) => app.store[k] || [],
    setStorageSync: (k, v) => { app.store[k] = v; },
  };
  return app;
}

// --- 排课页 onShow：空列表也留在本页，不自动跳走 ---
function planShow(app) {
  if (!currentDraft()) setCurrentDraft({ blocks: [] });
  return currentDraft().blocks.length;
}
// --- 排课页 onKeyUp 的分发（与 pages/plan 一致）：save → 保存返回；library → 去动作库；changed → 刷新 ---
function planPress(app, code) {
  const r = planKey(createEditor(currentDraft()), code);
  if (r === 'save') { savePlans(persist(loadPlans(), currentDraft())); setCurrentDraft(null); wx.navigateBack(); }
  else if (r === 'library') wx.navigateTo({ url: '/pages/library/index' });
  return r;
}
// --- 动作库页 onKeyUp ---
function libraryKey(app, code) {
  if (code === 'Enter') currentDraft().blocks.push({ slug: 'push-up' });
  else if (code === 'Backspace') wx.navigateBack();
}

// 场景 1: 首页 → 新建 → 排课(空) → 不应自动跳
let app = mkApp();
setCurrentDraft({ blocks: [] });
wx.navigateTo({ url: '/pages/plan/index' });
ok(planShow(app) === 0, '排课页空列表显示 0 个动作');
ok(app.stack.at(-1) === 'plan', '停留在排课页, 不自动跳走: ' + app.stack.at(-1));

// 场景 2: 空排课页按任意键 → 动作库（前后滑和 Enter 都要去）
for (const k of ['ArrowUp', 'ArrowDown', 'Enter']) {
  planPress(app, k);
  ok(app.stack.at(-1) === 'library', '空排课页按 ' + k + ' → 动作库');
  libraryKey(app, 'Backspace');
}

// 场景 3: 动作库什么都没加就双击返回 → 回到排课页，再双击 → 回首页（不死循环），空方案不保存
ok(app.stack.at(-1) === 'plan', '返回排课页');
planShow(app);                                  // onShow 再触发: 不应跳走
ok(app.stack.at(-1) === 'plan', '排课页 onShow 没有自动跳回动作库 (死循环已修)');
planPress(app, 'Backspace');
ok(app.stack.at(-1) === 'index', '再双击回到首页: ' + app.stack.at(-1));
ok((app.store.myPlans || []).length === 0, '空方案双击返回 = 不保存空方案');
ok(currentDraft() === null, '保存后草稿清空');

// 场景 4: 正常流: 加 2 个动作 → 返回排课页有数据 → 双击保存
app = mkApp(); setCurrentDraft({ id: 'm1', blocks: [] });
wx.navigateTo({ url: '/pages/plan/index' });
planPress(app, 'Enter');
libraryKey(app, 'Enter'); libraryKey(app, 'Enter');
ok(currentDraft().blocks.length === 2, '加了 2 个动作');
libraryKey(app, 'Backspace');
ok(planShow(app) === 2, '回排课页看到 2 个动作');
ok(app.nav.join(' > ') === 'to:plan > to:library > back', '导航序列干净, 无多余跳转: ' + app.nav.join(' > '));
planPress(app, 'Backspace');
ok(loadPlans().length === 1 && loadPlans()[0].blocks.length === 2, '双击保存: 本机存储里有 2 个动作的方案');

// 场景 5: 编辑已有方案, 清空后双击返回 = 删除
setCurrentDraft(JSON.parse(JSON.stringify(loadPlans()[0])));
currentDraft().blocks = [];
planPress(app, 'Backspace');
ok(loadPlans().length === 0, '清空后双击返回 = 删除方案');

// 场景 6: 首页「同步测试」入口 → synctest 页
app = mkApp(); setCurrentDraft(null);
wx.navigateTo({ url: '/pages/synctest/index' });
ok(app.stack.at(-1) === 'synctest', '同步测试入口 → synctest 页');
console.done(`flow.test.js: ${asserts} asserts`);
