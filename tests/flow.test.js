require('./tap.js');
const assert = require('node:assert/strict');
const { loadPage } = require('./page.js');

// 页面之间的跳转流：node tests/flow.test.js
// 运行真实页面的镜腿处理函数，从首页一路走到排课、动作库、跟练再回来；只替换 AIUI 的存储与页面栈。
// 这一条是 2026-12-08 照 HTML 原型改版后的主路：自己排一套 → 选动作 → 调数值 → 整套节奏 → 保存 → 开练 → 编辑 → 删除。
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
  for (const name of ['index', 'library', 'plan', 'train']) defs[name] = await loadPage(name);
  open('/pages/index/index');
  const press = (code) => current().onKeyUp({ code, preventDefault() {} });
  const texts = () => current().data.rows.map((r) => r.text).join();
  const row = (label) => {
    for (let i = 0; i < 40; i++) {                                     // 最多滑 40 次找这一行（只有一行的层不显示位置指示，不能拿它当上限）
      if (current().data.rows.some((r) => r.sel && r.text === label)) { press('Enter'); return; }
      press('ArrowUp');
    }
    assert.fail(`镜腿没有找到「${label}」: ${texts()}`);
  };

  // ---- 首页 → 方案与动作 → 自拟方案 → 自己排：空草稿也能去选动作 ----
  assert.ok(current().data.rows.some((r) => r.text === '方案与动作'), '首页有方案与动作入口');
  row('方案与动作'); row('自拟方案'); row('自己排');
  assert.equal(current().name, 'plan');
  assert.equal(current().data.name, '方案一');
  row('选动作');
  assert.equal(current().name, 'library');
  assert.equal(texts(), '坐姿推胸,坐姿夹胸,俯卧撑,上斜俯卧撑,跪姿俯卧撑');
  press('Backspace');                                                   // 选动作里双击 = 选完了 = 回排课页
  assert.equal(current().name, 'plan', '一个都没选也能回来');
  assert.equal(texts(), '选动作,整套节奏');

  // ---- 选一个：进详情、加入方案、回动作列表、回排课页 ----
  row('选动作'); row('俯卧撑');
  assert.equal(texts(), '加入方案,返回动作列表');
  row('加入方案');
  assert.equal(texts(), '移出方案,返回动作列表');
  row('返回动作列表');
  assert.equal(current().data.count, '全部 102 个 · 已选 1 个');
  press('Backspace');
  assert.equal(current().name, 'plan');
  assert.equal(texts(), '俯卧撑,选动作,整套节奏,保存方案');
  assert.equal(current().data.rows[1].sel, true, '回来时选中停在「选动作」上');
  assert.deepEqual(app.globalData.draft.blocks, [{ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 }]);
  assert.equal(store.myPlans, undefined, '草稿不自动保存');

  // ---- 调数值：组数加到 10，确认，回编辑方案 ----
  row('俯卧撑');
  assert.equal(current().data.name, '俯卧撑');
  row('组数');
  for (let i = 0; i < 20; i++) press('ArrowUp');
  assert.equal(current().data.valueText, '10 组');
  press('Enter');
  press('Backspace');
  assert.equal(current().data.rows[0].meta, '10组 · 30秒 · 休15秒');

  // ---- 整套节奏：标准（2 组 / 30 秒 / 休 15 秒）→ 应用到草稿，回到编辑方案 ----
  row('整套节奏'); row('标准'); row('应用到草稿');
  assert.equal(current().data.name, '方案一');
  assert.equal(current().data.rows[0].meta, '2组 · 30秒 · 休15秒');

  // ---- 保存 → 回到首页的自拟方案列表，新方案在列表里 ----
  row('保存方案');
  assert.equal(current().name, 'index');
  assert.equal(texts(), '方案一,自己排');
  assert.equal(store.myPlans[0].name, '方案一');
  assert.equal(app.globalData.draft, null);

  // ---- 打开它 → 编辑方案：改了数值不保存就离开，已存的不变 ----
  press('Enter');                                                       // 列表里选中的就是方案一
  assert.equal(texts(), '开始跟练,编辑方案');
  assert.equal(current().data.info.map((r) => r.text).join(), '俯卧撑');            // 动作在下面的详情块里，只给人看
  row('编辑方案');
  assert.equal(current().data.name, '方案一');
  row('俯卧撑'); row('组数');
  press('ArrowUp');
  assert.equal(current().data.valueText, '3 组');
  press('Enter');                                                       // 确认写进草稿
  press('Backspace'); press('Backspace');                               // 回编辑方案，再双击 = 离开这一页
  assert.equal(current().name, 'index');
  assert.equal(store.myPlans[0].blocks[0].sets, 2, '离开草稿不会改已存方案');
  assert.equal(app.globalData.draft, null);

  // ---- 开始跟练 → 确认方案 → 开始这套训练：带着存着的那套去跟练页 ----
  row('开始跟练');
  assert.equal(texts(), '开始这套训练,返回换方案');
  row('开始这套训练');
  assert.equal(current().name, 'train');
  assert.deepEqual(app.globalData.plan.blocks, [{ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 }]);
  current().say(current().session.tick(current().session.state.lastTick + 3000 + 25000));   // 先数 3 秒准备，再做 25 秒
  assert.equal(current().session.state.phase, 'work');
  assert.equal(current().session.state.remain, 5);
  press('Backspace');                                                   // 双击 = 退出跟练
  assert.equal(current().name, 'index');
  assert.equal(texts(), '开始这套训练,返回换方案', '回到确认方案');
  row('返回换方案');
  assert.equal(texts(), '开始跟练,编辑方案', '回到这套的详情');
  press('Backspace');
  assert.equal(texts(), '方案一,自己排');

  // ---- 删掉这套：编辑方案 → 把动作移出 → 删除方案（确认后才删）----
  press('Enter'); row('编辑方案');
  row('选动作');
  assert.equal(texts(), '坐姿推胸,坐姿夹胸,俯卧撑,上斜俯卧撑,跪姿俯卧撑');
  assert.equal(current().data.rows[2].meta, '已选 · 入门', '已经在方案里的动作，列表里写着已选');
  row('俯卧撑');
  assert.equal(texts(), '移出方案,返回动作列表');
  row('移出方案');
  row('返回动作列表');
  assert.equal(current().data.count, '全部 102 个 · 已选 0 个');
  press('Backspace');
  assert.equal(current().name, 'plan');
  assert.equal(texts(), '选动作,整套节奏,删除方案');
  assert.ok(current().data.rows.some((r) => r.sel && r.text === '选动作'), '移除动作后仍选中选动作');
  row('删除方案'); row('取消');
  assert.equal(texts(), '选动作,整套节奏,删除方案');
  assert.equal(store.myPlans.length, 1, '取消时不删除');
  row('删除方案'); row('删除');
  assert.equal(store.myPlans.length, 0, '确认后才删除');
  assert.equal(current().name, 'index');
  assert.equal(current().data.name, '自拟方案');
  assert.equal(texts(), '自己排');

  // ---- 排课页说「开始」开练（排课页留在页面栈里）→ 跟练里换一套 → 退回排课页 → 再进选动作：动作库里是排课页手里那份草稿 ----
  row('自己排'); row('选动作'); row('俯卧撑'); row('加入方案'); row('返回动作列表');
  press('Backspace');
  current().start();                                                    // 语音「开始」走的就是它
  assert.equal(current().name, 'train');
  app.globalData.draft = { id: 'swap-1', name: '换上的', blocks: [{ slug: 'plank', sets: 1, workSec: 20, restSec: 10 }] };
  current().swap();                                                     // 语音「换一套」走的就是它：工作台上那份拿去练了，清掉
  assert.equal(app.globalData.draft, null);
  press('Backspace');                                                   // 退出跟练，回到排课页
  assert.equal(current().name, 'plan');
  row('选动作');
  assert.equal(current().name, 'library');
  row('俯卧撑');
  assert.equal(texts(), '移出方案,返回动作列表', '换过一套以后再进选动作，单击动作进得了详情，而且认得草稿里已经有俯卧撑');
  assert.equal(current().data.count, '全部 102 个 · 已选 1 个', '动作库看到的是排课页手里那份草稿，不是空的');
  console.done('flow.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
