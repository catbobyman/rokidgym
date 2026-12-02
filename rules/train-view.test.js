require('../tests/tap.js');
// 跟练页要显示什么：node rules/train-view.test.js
// 跟练页有四个状态，三个位置固定：第一行是现在的事加操作，中间是最大的倒计时，最后一行是暗的进度。
// 这里把会话快照翻译成要显示的字段。模板不做比较，只看这些字段和开关。
const { trainView } = require('./train-view.js');

const plan = { blocks: [{ slug: 'a', sets: 2, workSec: 30, restSec: 15 }, { slug: 'b', sets: 1, workSec: 20, restSec: 10 }] };
// 快照的形状和 rules/session.js 的 snapshot() 一致（blockData 是当前这个动作的那一段方案）
const snap = (over) => Object.assign({
  phase: 'work', block: 0, set: 1, remain: 30, done: false, paused: false,
  total: 3, doneSets: 0, move: { name: '徒手深蹲', cue: '膝与脚尖同向' }, slug: 'a', blockData: plan.blocks[0],
}, over);

// ---- 训练中 ----
let v = trainView(snap({}), plan);
console.assert(v.title === '徒手深蹲', '第一行左边是当前动作名: ' + v.title);
console.assert(v.toggleText === '暂停' && v.showToggle === true && v.showExit === true, '训练中：▶暂停 ◀退出');
console.assert(v.showTimer === true && v.phaseLabel === '训练' && v.timerText === '00:30', '训练中：标签「训练」+ 倒计时 00:30: ' + JSON.stringify(v));
console.assert(v.metaText === '第 1/3 组 · 进度 0/3', '最后一行是第几组和进度: ' + v.metaText);

// ---- 休息中 ----
v = trainView(snap({ phase: 'rest', set: 1, remain: 15, doneSets: 1 }), plan);
console.assert(v.title === '下一个：徒手深蹲', '休息时第一行换成接下来要做的动作: ' + v.title);
console.assert(v.phaseLabel === '休息' && v.timerText === '00:15', '休息中：标签换成「休息」，数字是休息倒计时');
console.assert(v.metaText === '第 1/3 组 · 进度 1/3', '休息时已完成组数要算上刚做完的那组: ' + v.metaText);
console.assert(v.showTimer === true && v.showToggle === true && v.showExit === true, '休息时数字和操作都还在');

// 最后一个动作之后的休息：没有下一个动作，第一行只说休息
v = trainView(snap({ phase: 'rest', block: 1, set: 1, remain: 10, doneSets: 3, move: { name: 'B', cue: '' }, blockData: plan.blocks[1] }), plan);
console.assert(v.title === '休息' && v.phaseLabel === '休息', '最后一个动作做完的休息：第一行只写「休息」: ' + v.title);

// 一个动作的全部组做完、下一个是另一个动作：第一行写下一个动作的名字（从动作库里查）
const two = { blocks: [{ slug: 'crunches', sets: 1, workSec: 30, restSec: 15 }, { slug: 'forearm-plank', sets: 1, workSec: 30, restSec: 15 }] };
v = trainView(snap({ phase: 'rest', block: 0, set: 1, remain: 15, doneSets: 1, move: { name: '卷腹', cue: '' }, blockData: two.blocks[0] }), two);
console.assert(v.title === '下一个：前臂平板支撑', '换动作的休息：第一行是下一个动作的名字: ' + v.title);

// ---- 暂停 ----
v = trainView(snap({ paused: true, remain: 18, doneSets: 1 }), plan);
console.assert(v.title === '已暂停' && v.toggleText === '继续' && v.showToggle === true, '暂停：第一行写「已暂停」，操作换成继续');
console.assert(v.showTimer === false, '暂停时不显示倒计时，位置留给空白，一行不多不少');
console.assert(v.metaText === '第 2/3 组 · 进度 1/3', '暂停时进度照旧显示: ' + v.metaText);

// ---- 完成 ----
v = trainView(snap({ phase: 'done', done: true, remain: 0, doneSets: 3, set: 1, move: { name: 'B', cue: '' } }), plan);
console.assert(v.title === '训练完成' && v.toggleText === '返回' && v.showExit === false, '完成：第一行「训练完成」，只剩 ▶返回');
console.assert(v.showTimer === false && v.phaseLabel === '', '完成后没有倒计时');
console.assert(v.metaText === '共 3 组 · 2 分钟', '完成页显示总组数和方案时长（2×45 秒 + 1×30 秒 = 120 秒 = 2 分钟）: ' + v.metaText);

// ---- 数字格式 ----
console.assert(trainView(snap({ remain: 65 }), plan).timerText === '01:05', '超过一分钟显示分:秒');
console.assert(trainView(snap({ remain: 5 }), plan).timerText === '00:05', '个位数补零');
console.assert(trainView(snap({ remain: 0 }), plan).timerText === '00:00', '归零显示 00:00');

// ---- 示范动作：训练和暂停时显示当前动作的动画；休息时显示接下来要做的那个动作的动画；没有动画就什么都不显示 ----
const real = { blocks: [{ slug: 'cardio-jumping-jacks', sets: 2, workSec: 30, restSec: 15 }, { slug: 'forearm-plank', sets: 1, workSec: 30, restSec: 15 }] };
const rsnap = (over) => Object.assign({
  phase: 'work', block: 0, set: 1, remain: 30, done: false, paused: false, total: 3, doneSets: 0,
  move: { name: '开合跳', cue: '' }, slug: 'cardio-jumping-jacks', blockData: real.blocks[0],
}, over);
v = trainView(rsnap({}), real);
console.assert(v.showSprite === true && v.spriteCls === 'sprite sprite-900' && v.spriteStyle === 'background-image:url(/assets/cardio-jumping-jacks.png)', '训练中显示当前动作的动画: ' + JSON.stringify([v.showSprite, v.spriteCls, v.spriteStyle]));
v = trainView(rsnap({ paused: true }), real);
console.assert(v.showSprite === true && v.spriteCls === 'sprite sprite-900', '暂停时动画还在');
v = trainView(rsnap({ phase: 'rest', set: 1, remain: 15, doneSets: 1 }), real);
console.assert(v.showSprite === true && v.spriteStyle === 'background-image:url(/assets/cardio-jumping-jacks.png)', '两组之间的休息：下一个还是开合跳，动画不变');
v = trainView(rsnap({ phase: 'rest', set: 2, remain: 15, doneSets: 2 }), real);
console.assert(v.showSprite === false && v.spriteCls === 'sprite hidden' && v.spriteStyle === '', '换到前臂平板支撑：它没有动画，休息时什么都不显示');
v = trainView(rsnap({ phase: 'done', done: true, remain: 0, doneSets: 3 }), real);
console.assert(v.showSprite === false && v.spriteCls === 'sprite hidden', '完成后没有动画');

console.done('train-view.test.js');
