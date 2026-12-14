require('../tests/tap.js');
const assert = require('node:assert/strict');
// 手动排课的规则自检：node rules/plan-edit.test.js
// 数值边界、默认名、选动作、整套节奏、每一层显示什么、按键决策、保存。
const { applyRhythm, chineseNumber, draftKey, draftLevel, manualDraft, persist, planMinutes, planRows, planSeconds, planSummary, stepValue, toggleDraftMove } = require('./plan-edit.js');

// ---- 数值边界：组数 1 到 10（一次 1），单组时长 10 到 120（一次 5），休息 0 到 90（一次 5）----
assert.equal(stepValue('sets', 1, -1), 1);
assert.equal(stepValue('sets', 10, 1), 10);
assert.equal(stepValue('sets', 2, 1), 3);
assert.equal(stepValue('workSec', 30, -1), 25);
assert.equal(stepValue('workSec', 10, -1), 10);
assert.equal(stepValue('workSec', 120, 1), 120);
assert.equal(stepValue('restSec', 15, -1), 10);
assert.equal(stepValue('restSec', 0, -1), 0);
assert.equal(stepValue('restSec', 90, 1), 90);

// ---- 默认名：方案一、方案二……（2026-12-08 小陈定的）----
assert.deepEqual([1, 2, 9, 10, 11, 20, 21, 99].map(chineseNumber), ['一', '二', '九', '十', '十一', '二十', '二十一', '九十九']);

// ---- 选动作和概要 ----
const draft = manualDraft(null);
assert.equal(draft.id, 'manual-1');
assert.equal(draft.name, '方案一');
assert.equal(planSummary(draft), '0 个动作 · 0 组 · 00:00');
toggleDraftMove(draft, 'neck-side-stretch');
assert.deepEqual(draft.blocks, [
  { slug: 'neck-side-stretch', sets: 1, workSec: 30, restSec: 15, side: 'l' },
  { slug: 'neck-side-stretch', sets: 1, workSec: 30, restSec: 15, side: 'r' },
]);
assert.equal(planSummary(draft), '1 个动作 · 2 组 · 01:15', '动作按不同的算（左右算一个），组数左右都算；2 × 45 秒 − 最后的休息 15 秒');
toggleDraftMove(draft, 'neck-side-stretch');
assert.deepEqual(draft.blocks, []);
toggleDraftMove(draft, 'push-up');
assert.equal(planSeconds({ blocks: [{ sets: 2, workSec: 30, restSec: 15 }] }), 75);
assert.equal(planSeconds({ blocks: [] }), 0);
assert.equal(planMinutes({ blocks: [{ sets: 2, workSec: 30, restSec: 15 }] }), 1, '共 75 秒约为 1 分钟，和屏幕一样扣掉末段休息');

// ---- 整套节奏：每个动作改成这档的组数、时长、休息；单侧的左右平分组数 ----
const two = manualDraft(null);
toggleDraftMove(two, 'neck-side-stretch');
toggleDraftMove(two, 'push-up');
applyRhythm(two, ['进阶', 3, 40, 20]);
assert.deepEqual(two.blocks, [
  { slug: 'neck-side-stretch', sets: 2, workSec: 40, restSec: 20, side: 'l' },
  { slug: 'neck-side-stretch', sets: 1, workSec: 40, restSec: 20, side: 'r' },
  { slug: 'push-up', sets: 3, workSec: 40, restSec: 20 },
]);
assert.equal(planSummary(two), '2 个动作 · 6 组 · 05:40', '120 + 60 + 180 − 20 = 340 秒');
assert.deepEqual(planRows(two).map((r) => r.name + '|' + r.value), ['颈部侧向拉伸 · 左|2组 · 40秒 / 休 20秒', '颈部侧向拉伸 · 右|1组 · 40秒 / 休 20秒', '俯卧撑|3组 · 40秒 / 休 20秒'], '方案里的每一段一行');

// ---- 每一层显示什么 ----
const lv = (path, d, saved, adjusting) => draftLevel(path, d, saved, adjusting);
const texts = (l) => l.rows.map((r) => r.name).join();
const values = (l) => l.rows.map((r) => r.value).join('|');
let l = lv([], manualDraft(null), false);
assert.equal(l.tag, '自己排');
assert.equal(l.title, '方案一');
assert.equal(l.context, '0 个动作 · 0 组 · 00:00');
assert.equal(texts(l), '选动作,整套节奏', '空草稿：没有保存，也没有删除');
l = lv([], manualDraft(null, [{ id: 'manual-1', name: '方案一' }]), true);
assert.equal(texts(l), '选动作,整套节奏,删除方案', '存过的方案被删光了动作：给删除方案');
l = lv([], two, true);
assert.equal(l.hint, '单击动作改数值 · 双击返回，不自动保存');
assert.equal(texts(l), '颈部侧向拉伸 · 左,颈部侧向拉伸 · 右,俯卧撑,选动作,整套节奏,保存方案');
assert.equal(values(l), '2组 · 40秒 · 休20秒|1组 · 40秒 · 休20秒|3组 · 40秒 · 休20秒|2 个已选||', '每个动作一行带它的三个数；选动作右边写已选几个');
assert.equal(l.rows[0].next.join(), 'move-0');
assert.equal(l.rows[3].go, 'library');
assert.equal(l.rows[4].next.join(), 'rhythm');
assert.equal(l.rows[5].go, 'save');
assert.equal(l.rows[5].main, true, '保存方案是主操作');
l = lv(['move-2'], two, true, null);
assert.equal(l.tag, '自己排 / 调动作');
assert.equal(l.title, '俯卧撑');
assert.equal(l.hint, '单击数字开始调整 · 双击回方案');
assert.deepEqual(l.rows.map((r) => [r.id, r.name, r.value, r.pick.index, r.pick.field, !!r.hot]), [['sets', '组数', '3 组', 2, 'sets', false], ['workSec', '单组时长', '40 秒', 2, 'workSec', false], ['restSec', '组间休息', '20 秒', 2, 'restSec', false]], '调数值：三项，各带它是第几段的哪一项');
l = lv(['move-2'], two, true, { index: 2, field: 'sets', value: 7 });
assert.equal(l.hint, '前后滑加减 · 单击确认 · 双击取消');
assert.equal(l.rows[0].value, '‹ 7 组 ›');
assert.equal(l.rows[0].hot, true);
assert.equal(l.rows[1].hot, false);
assert.equal(l.rows[1].value, '40 秒', '正在调的那一项写着暂存的数和两头的小箭头，别的项不变');
assert.equal(lv(['move-9'], two, true, null).title, '方案一', '没有那一段：回到编辑方案');
l = lv(['rhythm'], two, true, null);
assert.equal(l.title, '整套节奏');
assert.deepEqual(l.rows.map((r) => [r.name, r.value, r.next.join()]), [['轻量', '2组 / 20秒', 'rhythm,apply-轻量'], ['标准', '2组 / 30秒', 'rhythm,apply-标准'], ['进阶', '3组 / 40秒', 'rhythm,apply-进阶']]);
l = lv(['rhythm', 'apply-标准'], two, true, null);
assert.equal(l.title, '应用标准节奏？');
assert.equal(l.context, '改本套的组数、训练和休息');
assert.deepEqual([l.rows[0].name, l.rows[0].main, l.rows[0].go, l.rows[0].rhythm], ['应用到草稿', true, 'apply', ['标准', 2, 30, 15]], '应用到草稿带着那一档');
assert.deepEqual([l.rows[1].name, l.rows[1].go], ['取消', 'back']);
assert.equal(lv(['rhythm', 'apply-没有这档'], two, true, null).title, '整套节奏', '没有这一档：回到整套节奏');
l = lv(['remove'], two, true, null);
assert.equal(l.title, '删除这套方案？');
assert.deepEqual(l.rows.map((r) => r.name + '/' + r.go), ['取消/back', '删除/remove']);

// ---- 按键决策 ----
assert.equal(draftKey('Enter', ['move-0'], false), 'enter');
assert.equal(draftKey('ArrowUp', ['move-0'], true), 'more', '正在调数值：向前滑 = 加');
assert.equal(draftKey('ArrowDown', ['move-0'], true), 'less');
assert.equal(draftKey('ArrowUp', ['move-0'], false), 'next');
assert.equal(draftKey('ArrowDown', [], false), 'prev');
assert.equal(draftKey('Backspace', ['move-0'], true), 'cancel', '正在调数值时双击 = 取消这次调整');
assert.equal(draftKey('Backspace', ['move-0'], false), 'back');
assert.equal(draftKey('Backspace', [], false), 'back', '编辑方案那一层的双击也是 back：页面据此离开这一页（顺手把草稿清掉）');

// ---- 存回去：下一个草稿叫方案二；草稿不改原方案 ----
const plans = persist([], draft);
const next = manualDraft(null, plans);
assert.equal(next.id, 'manual-2');
assert.equal(next.name, '方案二');
const edit = manualDraft(draft);
edit.blocks[0].sets = 3;
assert.equal(plans[0].blocks[0].sets, 2, '草稿不改原方案');
assert.deepEqual(persist(plans, edit).map((p) => p.blocks[0].sets), [3]);
assert.deepEqual(persist(plans, { ...edit, blocks: [] }), [], '存一个空方案 = 删掉它');
console.done('plan-edit.test.js');
