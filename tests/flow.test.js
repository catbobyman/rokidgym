require('./tap.js');
const assert = require('node:assert/strict');
const { loadPage } = require('./page.js');

// 运行真实页面的镜腿处理函数；只替换 AIUI 的存储与页面栈。
(async () => {
  const defs = {};
  const store = {};
  const stack = [];
  const app = { globalData: {} };
  global.getApp = () => app;
  const current = () => stack[stack.length - 1];
  const open = (url) => {
    const [path, search] = url.split('?');
    const name = path.split('/')[2];
    const page = { ...defs[name], name, data: { ...defs[name].data }, setData(data) { Object.assign(this.data, data); } };
    stack.push(page);
    page.onLoad(Object.fromEntries(new URLSearchParams(search)));
    page.onShow();
  };
  global.wx = {
    getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v; },
    navigateTo: ({ url }) => open(url), navigateBack: () => { stack.pop().onUnload?.(); current().onShow(); },
  };
  global.setInterval = () => 1;
  global.clearInterval = () => {};
  for (const name of ['index', 'library', 'train']) defs[name] = await loadPage(name);
  open('/pages/index/index');
  const press = (code) => current().onKeyUp({ code, preventDefault() {} });
  const row = (label) => {
    for (let i = 0; i < Number(current().data.pos.split('/')[1]); i++) {
      if (current().data.rows.some((r) => r.sel && r.name === label)) { press('Enter'); return; }
      press('ArrowUp');
    }
    assert.fail(`镜腿没有找到「${label}」`);
  };

  assert.ok(current().data.rows.some((r) => r.name === '自己排'), '首页有自己排入口');
  defs.plan = await loadPage('plan');
  row('自己排');
  assert.equal(current().name, 'plan');
  row('添加动作');
  assert.equal(current().name, 'library');
  press('Backspace');
  assert.equal(current().name, 'plan', '空草稿返回时不会反复跳页');
  press('Backspace');
  assert.equal(current().name, 'index');
  assert.equal(store.myPlans, undefined);
  row('自己排');
  row('添加动作');
  row('胸');
  row('俯卧撑');
  assert.match(current().data.title, /已选 1 个/);
  row('俯卧撑');
  assert.match(current().data.title, /已选 0 个/);
  row('俯卧撑');
  press('Backspace'); press('Backspace');
  assert.equal(current().name, 'plan');
  assert.equal(current().data.summary, '2 组 · 1 分 15 秒');
  row('开练');
  assert.equal(current().name, 'train');
  assert.deepEqual(app.globalData.plan.blocks, [{ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 }]);
  assert.equal(store.myPlans, undefined, '开练草稿不自动保存');
  wx.navigateBack();
  row('俯卧撑'); row('组数');
  press('ArrowUp'); press('ArrowUp'); press('Backspace');
  assert.match(current().data.rows.find((r) => r.name === '组数').value, /^2 组$/, '双击取消，不写草稿');
  row('组数');
  for (let i = 0; i < 20; i++) press('ArrowUp');
  press('Enter');
  assert.equal(current().data.rows.find((r) => r.name === '组数').value, '10 组');
  row('单组时长'); press('ArrowDown'); press('Enter');
  row('组间休息');
  for (let i = 0; i < 10; i++) press('ArrowDown');
  press('Enter'); press('Backspace');
  assert.equal(current().data.summary, '10 组 · 4 分 10 秒');
  row('保存');
  assert.equal(current().name, 'index');
  row('预设方案'); row('我的方案'); row('个人方案 1'); row('编辑');
  assert.equal(current().data.summary, '10 组 · 4 分 10 秒');
  row('俯卧撑'); row('组数'); press('ArrowDown'); press('Enter'); press('Backspace'); press('Backspace');
  assert.equal(store.myPlans[0].blocks[0].sets, 10, '离开草稿不会改已存方案');
  row('开练');
  assert.equal(current().name, 'train');
  assert.deepEqual(app.globalData.plan.blocks, [{ slug: 'push-up', sets: 10, workSec: 25, restSec: 0 }]);
  current().say(current().session.tick(current().session.state.lastTick + 25000));
  assert.equal(current().session.state.phase, 'work', '休息设为零时结束一组就进下一组');
  assert.equal(current().session.state.set, 2);
  press('Backspace');
  row('编辑'); row('添加动作'); row('胸'); row('俯卧撑');
  press('Backspace'); row('拉伸'); row('颈部侧向拉伸');
  press('Backspace'); press('Backspace');
  assert.ok(current().data.rows.some((r) => r.sel && r.name === '添加动作'), '动作数变动后仍选中添加动作');
  assert.deepEqual(current().data.rows.slice(0, 2).map((r) => r.name), ['颈部侧向拉伸 · 左', '颈部侧向拉伸 · 右']);
  row('添加动作'); row('拉伸'); row('颈部侧向拉伸'); press('Backspace'); press('Backspace');
  assert.ok(current().data.rows.some((r) => r.sel && r.name === '添加动作'), '移除动作后不会误落到删除等操作上');
  row('删除方案'); row('取消');
  assert.equal(store.myPlans.length, 1, '取消时不删除');
  row('删除方案'); row('确认删除');
  assert.equal(store.myPlans.length, 0, '确认后才删除');
  assert.equal(current().data.title, '我的方案');
  console.done('flow.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
