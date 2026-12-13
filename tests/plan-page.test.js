require('./tap.js');
const assert = require('node:assert/strict');
const { loadPage } = require('./page.js');

// 排课页的页面测试：node tests/plan-page.test.js
// 规则在 rules/plan-edit.test.js 里测；这里测页面本身接得对不对：每一层的按键和点按、调数值（镜腿和手机两套）、
// 去动作库选动作再回来、整套节奏、保存、删除。页面放到假的 wx / getApp 上真跑。界面长什么样只能在模拟器里看。
(async () => {
  const app = { globalData: { draft: null } };
  const store = {}, nav = [];
  global.getApp = () => app;
  global.wx = {
    getStorageSync: (key) => store[key], setStorageSync: (key, value) => { store[key] = value; },
    navigateTo: ({ url }) => nav.push(url), navigateBack: () => nav.push('返回'),
  };
  const open = async (query) => {
    const def = await loadPage('plan');
    const page = { ...def, data: { ...def.data }, setData(data) { Object.assign(this.data, data); } };
    page.onLoad(query); page.onShow();
    return page;
  };
  const texts = (page) => page.data.rows.map((r) => r.text).join();
  const values = (page) => page.data.rows.map((r) => r.meta).join('|');
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  // 点名字叫 name 的那一行（当前屏里的）
  const tap = (page, name) => {
    const item = page.data.rows.find((r) => r.text === name);
    assert.ok(item, `当前屏应显示「${name}」: ${texts(page)}`);
    page.tapRow({ currentTarget: { dataset: { i: String(item.i) } } });
  };

  // ---- 新草稿：方案一，还没有动作。只有 选动作 / 整套节奏 ----
  const plan = await open();
  assert.equal(plan.voiceContext().visiblePlan, null, '空草稿可以编辑，不能宣布有可练方案');
  assert.equal(plan.data.tag, '自己排');
  assert.equal(plan.data.name, '方案一');
  assert.equal(texts(plan), '选动作,整套节奏');
  assert.equal(plan.data.pos, '1 / 2');
  assert.equal(plan.data.showHint, true);
  assert.equal(plan.data.hint, '单击动作改数值 · 双击返回，不自动保存');
  tap(plan, '选动作');
  assert.equal(nav.pop(), '/pages/library/index?pick=1');
  assert.equal(app.globalData.draft.id, 'manual-1', '去动作库之前把草稿放到页面之间共享的地方');

  // ---- 从动作库回来（在详情里点了「加入方案」）：草稿多了动作，选中停在「选动作」上 ----
  app.globalData.draft.blocks.push({ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 });
  plan.onShow();
  assert.equal(plan.voiceContext().visiblePlan, plan.draft, '编辑页的可见方案就是当前草稿');
  assert.equal(texts(plan), '俯卧撑,选动作,整套节奏,保存方案');
  assert.equal(plan.data.rows[0].meta, '2组 · 30秒 · 休15秒');
  assert.equal(plan.data.context, '1 个动作 · 2 组 · 01:15');
  assert.equal(plan.data.rows[1].sel, true, '回来时选中在「选动作」上');
  assert.equal(plan.data.rows[3].main, true, '保存方案是主操作');
  assert.equal(nav.length, 0, '只跳过一次动作库'); assert.equal(store.myPlans, undefined, '草稿不自动保存');

  // ---- 镜腿：单击动作进调数值，单击某一项开始调，前后滑加减，再单击确认；双击回编辑方案 ----
  plan.onKeyUp(key('ArrowDown'));                     // 选中从「选动作」绕回第一行「俯卧撑」
  let e = key('Enter'); plan.onKeyUp(e);
  assert.ok(e.prevented);
  assert.equal(plan.data.tag, '自己排 / 调动作');
  assert.equal(plan.data.name, '俯卧撑');
  assert.equal(texts(plan), '组数,单组时长,组间休息');
  assert.equal(values(plan), '2 组|30 秒|15 秒');
  assert.equal(plan.data.editing, false, '刚进来还没开始调');
  plan.onKeyUp(key('Enter'));
  assert.equal(plan.data.editing, true);
  assert.equal(plan.data.rows[0].ms, 19, '正在调的那一行右栏是 19 号大字');
  assert.equal(plan.data.rows[0].h, 37, '这一行也高一点（照原型）');
  assert.equal(plan.data.valueText, '2 组');
  assert.equal(values(plan), '‹ 2 组 ›|30 秒|15 秒');
  assert.equal(plan.data.rows[0].hotOn, true, '正在调的那一项：选中、右栏的数更大');
  assert.equal(plan.data.hint, '前后滑加减 · 单击确认 · 双击取消');
  e = key('ArrowUp'); plan.onKeyUp(e);
  assert.ok(e.prevented);
  assert.equal(plan.data.valueText, '3 组');
  plan.onKeyUp(key('ArrowUp')); plan.onKeyUp(key('ArrowUp')); plan.onKeyUp(key('ArrowUp')); plan.onKeyUp(key('ArrowUp')); plan.onKeyUp(key('ArrowUp')); plan.onKeyUp(key('ArrowUp')); plan.onKeyUp(key('ArrowUp')); plan.onKeyUp(key('ArrowUp'));
  assert.equal(plan.data.valueText, '10 组', '到 10 组就停');
  plan.onKeyUp(key('Enter'));
  assert.equal(plan.data.editing, false);
  assert.equal(app.globalData.draft.blocks[0].sets, 10, '单击正在调的那一项 = 确认，写进草稿');
  assert.equal(values(plan), '10 组|30 秒|15 秒');
  // 调到一半双击：不写
  plan.onKeyUp(key('ArrowUp'));                       // 选中移到「单组时长」（向后滑会绕到最后一项）
  plan.onKeyUp(key('Enter'));
  assert.equal(plan.data.rows[1].ms, 19, '换到「单组时长」那一行调');
  plan.onKeyUp(key('ArrowDown')); plan.onKeyUp(key('ArrowDown'));
  assert.equal(plan.data.valueText, '20 秒');
  e = key('Backspace'); plan.onKeyUp(e);
  assert.ok(e.prevented);
  assert.equal(plan.data.editing, false);
  assert.equal(app.globalData.draft.blocks[0].workSec, 30, '双击取消，不写草稿');
  assert.equal(plan.data.name, '俯卧撑', '取消只是不调了，还在这动作的数值页');
  plan.onKeyUp(key('Backspace'));
  assert.equal(plan.data.name, '方案一');
  assert.equal(values(plan), '10组 · 30秒 · 休15秒|1 个已选||', '双击回到编辑方案，动作行上的数已经改了');
  assert.equal(nav.length, 0, '还没离开这一页');

  // ---- 手机：点 − ＋ 取消 确认 ----
  tap(plan, '俯卧撑');
  tap(plan, '组间休息');
  assert.equal(plan.data.editing, true);
  plan.tapLess(); plan.tapLess(); plan.tapLess();
  assert.equal(plan.data.valueText, '0 秒', '休息最少 0 秒');
  plan.tapMore();
  assert.equal(plan.data.valueText, '5 秒');
  plan.tapCancel();
  assert.equal(plan.data.editing, false);
  assert.equal(app.globalData.draft.blocks[0].restSec, 15, '取消不写');
  tap(plan, '组间休息');
  plan.tapMore(); plan.tapMore();
  plan.tapConfirm();
  assert.equal(plan.data.editing, false);
  assert.equal(app.globalData.draft.blocks[0].restSec, 25, '确认写进草稿');
  plan.onKeyUp(key('Backspace'));

  // ---- 整套节奏：选一档 → 先确认 → 应用到草稿，回到编辑方案 ----
  tap(plan, '整套节奏');
  assert.equal(plan.data.name, '整套节奏');
  assert.equal(texts(plan), '轻量,标准,进阶');
  assert.equal(values(plan), '2组 / 20秒|2组 / 30秒|3组 / 40秒');
  tap(plan, '标准');
  assert.equal(plan.data.name, '应用标准节奏？');
  assert.equal(texts(plan), '应用到草稿,取消');
  tap(plan, '取消');
  assert.equal(plan.data.name, '整套节奏', '取消：回到整套节奏');
  plan.onKeyUp(key('Backspace'));                       // 回编辑方案
  assert.equal(plan.data.name, '方案一');
  tap(plan, '整套节奏'); tap(plan, '进阶'); tap(plan, '应用到草稿');
  assert.equal(plan.data.name, '方案一');
  assert.deepEqual(app.globalData.draft.blocks, [{ slug: 'push-up', sets: 3, workSec: 40, restSec: 20 }], '整套套用这档节奏');
  assert.equal(plan.data.context, '1 个动作 · 3 组 · 02:40', '3 × 60 秒 − 最后的休息 20 秒');
  assert.equal(plan.data.rows[2].sel, true, '回到编辑方案，选中还在「整套节奏」上');

  // ---- 保存：写进本机存储，离开这一页，草稿清掉 ----
  tap(plan, '保存方案');
  assert.equal(nav.pop(), '返回');
  assert.deepEqual(store.myPlans.map((p) => [p.id, p.name, p.blocks[0].sets]), [['manual-1', '方案一', 3]]);
  assert.equal(app.globalData.draft, null);

  // ---- 再打开一个新草稿：叫方案二；在第一层双击 = 离开这一页 ----
  const second = await open();
  assert.equal(second.data.name, '方案二');
  e = key('Backspace'); second.onKeyUp(e);
  assert.ok(e.prevented);
  assert.equal(nav.pop(), '返回');
  assert.equal(app.globalData.draft, null);

  // ---- 打开存过的方案：动作删光以后出现「删除方案」，确认后才删 ----
  app.globalData.draft = { id: 'manual-1', name: '方案一', blocks: [{ slug: 'push-up', sets: 3, workSec: 40, restSec: 20 }] };
  const again = await open();
  assert.equal(again.data.name, '方案一');
  assert.equal(texts(again), '俯卧撑,选动作,整套节奏,保存方案');
  app.globalData.draft.blocks.length = 0;               // 在动作库里把动作移出了
  again.onShow();
  assert.equal(texts(again), '选动作,整套节奏,删除方案', '存过的方案没了动作：没有保存，换成删除方案');
  tap(again, '删除方案');
  assert.equal(again.data.name, '删除这套方案？');
  assert.equal(texts(again), '取消,删除');
  tap(again, '取消');
  assert.equal(again.data.name, '方案一');
  assert.equal(store.myPlans.length, 1, '取消时不删');
  tap(again, '删除方案'); tap(again, '删除');
  assert.equal(nav.pop(), '返回');
  assert.equal(store.myPlans.length, 0, '确认后才删');

  app.globalData.draft = { id: 'manual-3', name: '晚练', blocks: [{ slug: 'plank', sets: 2, workSec: 30, restSec: 0 }] };
  const edited = await open();
  app.globalData.draft = null;
  tap(edited, '平板支撑'); tap(edited, '组数'); edited.tapMore(); edited.tapMore(); edited.tapConfirm();
  assert.equal(edited.voiceContext().draft.minutes, 2, '手工调参后时长刷新，即使全局草稿被换课清掉，语音也能取得当前草稿');
  console.done('plan-page.test.js');
})().catch((error) => { console.error(error); process.exit(1); });
