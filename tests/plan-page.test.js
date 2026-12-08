require('./tap.js');
const assert = require('node:assert/strict');
const { loadPage } = require('./page.js');

(async () => {
  const app = { globalData: { draft: { id: 'manual-1', name: '个人方案 1', blocks: [] } } };
  const store = {}, nav = [];
  global.getApp = () => app;
  global.wx = {
    getStorageSync: (key) => store[key], setStorageSync: (key, value) => { store[key] = value; },
    navigateTo: ({ url }) => nav.push(url), navigateBack: () => nav.push('返回'),
  };
  const open = async (name, query) => {
    const def = await loadPage(name);
    const page = { ...def, data: { ...def.data }, setData(data) { Object.assign(this.data, data); } };
    page.onLoad(query); page.onShow();
    return page;
  };
  const tap = (page, name) => {
    const item = page.data.rows.find((r) => r.name === name);
    assert.ok(item, `当前屏应显示「${name}」`);
    page.tapRow({ currentTarget: { dataset: { i: item.i } } });
  };
  const plan = await open('plan');
  tap(plan, '添加动作');
  assert.equal(nav.pop(), '/pages/library/index?pick=1');
  const library = await open('library', { pick: '1' });
  tap(library, '胸'); tap(library, '俯卧撑');
  assert.match(library.data.title, /已选 1 个/);
  library.tapBack(); library.tapBack();
  assert.equal(nav.pop(), '返回');
  plan.onShow();
  tap(plan, '俯卧撑'); tap(plan, '组数');
  plan.tapMore(); plan.tapCancel();
  assert.equal(plan.data.rows.find((r) => r.name === '组数').value, '2 组');
  tap(plan, '组数'); plan.tapMore(); plan.tapMore(); plan.tapLess(); plan.tapConfirm();
  plan.tapBack(); tap(plan, '保存');
  assert.equal(nav.pop(), '返回');
  assert.equal(store.myPlans[0].blocks[0].sets, 3);
  assert.equal(app.globalData.draft, null);
  console.done('plan-page.test.js');
})().catch((error) => { console.error(error); process.exit(1); });
