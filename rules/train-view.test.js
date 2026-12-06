require('../tests/tap.js');
// 跟练页要显示什么：node rules/train-view.test.js
// 跟练页有四个状态，三个位置固定：第一行是现在的事加操作，中间是最大的倒计时（加右边的示范动画），最后一行是暗的进度。
// 休息时在第一行下面多一行：下一个动作的发力要点——这时候人有空读，训练中没有。
// 这里把会话快照翻译成要显示的字段。模板不做比较，只看这些字段和开关。
const { trainView } = require('./train-view.js');
const { MOVES } = require('../data/moves.js');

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
console.assert(v.showCue === false && v.cueText === '', '训练中不显示发力要点：人在做动作，读不了');
console.assert(v.showNav === true, '训练中显示「跳过」「倒退」两个提示');

// ---- 休息中：预告下一个动作，连名字带要点 ----
v = trainView(snap({ phase: 'rest', set: 1, remain: 15, doneSets: 1 }), plan);
console.assert(v.title === '下一个：徒手深蹲', '休息时第一行换成接下来要做的动作: ' + v.title);
console.assert(v.showCue === true && v.cueText === '膝与脚尖同向', '休息时显示下一个动作的发力要点');
console.assert(v.phaseLabel === '休息' && v.timerText === '00:15', '休息中：标签换成「休息」，数字是休息倒计时');
console.assert(v.metaText === '第 1/3 组 · 进度 1/3', '休息时已完成组数要算上刚做完的那组: ' + v.metaText);
console.assert(v.showTimer === true && v.showToggle === true && v.showExit === true && v.showNav === true, '休息时数字、操作、跳过倒退都还在');
console.assert(v.toggleText === '暂停', '休息时单击也是暂停（跳过休息用向前滑）');

// 换动作的休息：名字和要点都取下一个动作的
const two = { blocks: [{ slug: 'crunches', sets: 1, workSec: 30, restSec: 15 }, { slug: 'forearm-plank', sets: 1, workSec: 30, restSec: 15 }] };
v = trainView(snap({ phase: 'rest', block: 0, set: 1, remain: 15, doneSets: 1, move: { name: '卷腹', cue: '' }, blockData: two.blocks[0] }), two);
console.assert(v.title === '下一个：前臂平板支撑' && v.cueText === MOVES['forearm-plank'].cue, '换动作的休息：第一行和要点都是下一个动作的: ' + v.title + ' / ' + v.cueText);

// 最后一个动作之后没有休息，所以休息态一定有下一个动作；这里只确认没有动画时那一块留空
v = trainView(snap({ phase: 'rest', set: 2, remain: 15, doneSets: 2 }), two);
console.assert(v.showSprite === false && v.spriteCls === 'sprite hidden' && v.spriteStyle === '', '下一个动作没有动画时那一块留空');

// ---- 暂停 ----
v = trainView(snap({ paused: true, remain: 18, doneSets: 1 }), plan);
console.assert(v.title === '已暂停' && v.toggleText === '继续' && v.showToggle === true, '暂停：第一行写「已暂停」，操作换成继续');
console.assert(v.showTimer === false && v.showCue === false, '暂停时不显示倒计时和要点');
console.assert(v.showNav === false, '暂停时不显示跳过倒退');
console.assert(v.metaText === '第 2/3 组 · 进度 1/3', '暂停时进度照旧显示: ' + v.metaText);

// 暂停发生在休息中：也不显示要点，不显示跳过倒退
v = trainView(snap({ phase: 'rest', paused: true, set: 1, remain: 15, doneSets: 1 }), plan);
console.assert(v.showCue === false && v.showNav === false && v.title === '已暂停', '休息中暂停：同样是「已暂停」，不显示要点和跳过倒退');

// ---- 完成 ----
v = trainView(snap({ phase: 'done', done: true, remain: 0, doneSets: 3, set: 1, move: { name: 'B', cue: '' }, blockData: plan.blocks[1] }), plan);
console.assert(v.title === '训练完成' && v.toggleText === '返回' && v.showExit === false, '完成：第一行「训练完成」，只剩 ▶返回');
console.assert(v.showTimer === false && v.phaseLabel === '' && v.showCue === false && v.showNav === false, '完成后没有倒计时、要点、跳过倒退');
console.assert(v.metaText === '' && v.showSummary === false, '完成页不显示进度；没给小结就不显示小结: ' + v.metaText);
v = trainView(snap({ phase: 'done', done: true, remain: 0, doneSets: 3, set: 1, move: { name: 'B', cue: '' }, blockData: plan.blocks[1] }), plan, { sets: '做满 2 组 / 共 3 组', time: '用时 1 分 40 秒', focus: '训练重点：腿' });
console.assert(v.showSummary === true && v.sumSets === '做满 2 组 / 共 3 组' && v.sumTime === '用时 1 分 40 秒' && v.sumFocus === '训练重点：腿' && v.showFocus === true, '完成页显示三行小结: ' + JSON.stringify([v.sumSets, v.sumTime, v.sumFocus]));
v = trainView(snap({ phase: 'done', done: true, remain: 0, doneSets: 3 }), plan, { sets: '做满 0 组 / 共 3 组', time: '用时 9 秒', focus: '' });
console.assert(v.showSummary === true && v.showFocus === false, '一组都没做满：没有训练重点这一行');
v = trainView(snap({}), plan, { sets: 'x', time: 'y', focus: 'z' });
console.assert(v.showSummary === false && trainView(snap({ paused: true }), plan).showSummary === false, '训练中、暂停时不显示小结');

// ---- 数字格式 ----
console.assert(trainView(snap({ remain: 65 }), plan).timerText === '01:05', '超过一分钟显示分:秒');
console.assert(trainView(snap({ remain: 5 }), plan).timerText === '00:05', '个位数补零');
console.assert(trainView(snap({ remain: 0 }), plan).timerText === '00:00', '归零显示 00:00');

// ---- 示范动作：训练时是当前动作，暂停时小人停住（2026-12-02 小陈定：单击暂停，人物动作也要暂停）；休息时是接下来要做的那个动作；没有动画就什么都不显示 ----
const real = { blocks: [{ slug: 'cardio-jumping-jacks', sets: 2, workSec: 30, restSec: 15 }, { slug: 'forearm-plank', sets: 1, workSec: 30, restSec: 15 }] };
const rsnap = (over) => Object.assign({
  phase: 'work', block: 0, set: 1, remain: 30, done: false, paused: false, total: 3, doneSets: 0,
  move: { name: '开合跳', cue: '' }, slug: 'cardio-jumping-jacks', blockData: real.blocks[0],
}, over);
v = trainView(rsnap({}), real);
console.assert(v.showSprite === true && v.spriteCls === 'sprite sprite-900' && v.spriteStyle === 'background-image:url(/assets/cardio-jumping-jacks.png)', '训练中显示当前动作的动画: ' + JSON.stringify([v.showSprite, v.spriteCls, v.spriteStyle]));
v = trainView(rsnap({ paused: true }), real);
console.assert(v.showSprite === true && v.spriteCls === 'sprite' && v.spriteStyle === 'background-image:url(/assets/cardio-jumping-jacks.png)', '暂停时小人停住：还显示当前动作，但不带让它动起来的样式名: ' + v.spriteCls);
v = trainView(rsnap({ phase: 'rest', set: 1, remain: 15, doneSets: 1 }), real);
console.assert(v.showSprite === true && v.spriteStyle === 'background-image:url(/assets/cardio-jumping-jacks.png)', '两组之间的休息：下一个还是开合跳，动画不变');
v = trainView(rsnap({ phase: 'rest', set: 2, remain: 15, doneSets: 2 }), real);
console.assert(v.showSprite === false && v.spriteCls === 'sprite hidden' && v.spriteStyle === '', '换到前臂平板支撑：它没有动画，休息时那一块留空');
v = trainView(rsnap({ phase: 'done', done: true, remain: 0, doneSets: 3 }), real);
console.assert(v.showSprite === false && v.spriteCls === 'sprite hidden', '完成后没有动画');

console.done('train-view.test.js');
