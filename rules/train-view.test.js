require('../tests/tap.js');
// 跟练页要显示什么：node rules/train-view.test.js
// 三个画面（2026-12-08 照 HTML 原型的「详览」，小陈定的）：
//   准备：屏幕正中只有倒计时的数字；训练 / 休息 / 暂停：顶栏、动作名和组次、倒计时和要领、示范小人、分格进度条、一排带图标的操作；
//   练完：做满几组（大字）、用时、完成 / 查看记录两行。样子和尺寸照 HTML 原型在 480 × 352 上量的数（2026-12-09）。
// 这里把会话快照翻译成要显示的字段。模板不做比较，只看这些字段和开关。
const { trainView, progressBars } = require('./train-view.js');
const { createSession } = require('./session.js');
const { MOVES } = require('../data/moves.js');
// 一个永远没有动画的测试动作：临时加进动作库（页面测试里加的是同一个）。真动作出一张图就少一个「没有动画」的例子，所以不用真动作
MOVES['test-bare-move'] = { name: '没有动画的测试动作', part: '腹', level: '入门', cue: '只给测试用', hasSprite: false };

const plan = { name: '测试方案', blocks: [{ slug: 'a', sets: 2, workSec: 30, restSec: 15 }, { slug: 'plank', sets: 1, workSec: 20, restSec: 10 }] };   // 第二个动作用库里真有的：休息时要报它的名字
// 快照的形状和 rules/session.js 的 snapshot() 一致（blockData 是当前这个动作的那一段方案）
const snap = (over) => Object.assign({
  phase: 'work', block: 0, set: 1, remain: 30, done: false, paused: false,
  nextBlock: null, pairedNext: false, total: 3, doneSets: 0, move: { name: '徒手深蹲', cue: '膝与脚尖同向' }, slug: 'a', blockData: plan.blocks[0],
}, over);
const outcome = { results: ['fn', 'n'] };                                // 会话的结局：第一组做满，其余没做

// ---- 准备倒计时：只有数字 ----
let v = trainView(snap({ phase: 'ready', remain: 3 }), plan, null, outcome);
console.assert(v.showReady === true && v.showRun === false && v.showDone === false && v.timerText === '3', '准备：画面中央只有数字 3');
console.assert(v.readyCls === 'ready' && v.runCls === 'run hidden' && v.doneCls === 'finish hidden', '三个画面靠样式开关切换，节点一直放着');
console.assert(v.padCls === 'root ready' && v.barCls === 'bar hidden' && v.barTag === '', '准备时没有顶栏，四边不留白（数字在屏幕正中）');
console.assert(v.planTag === '测试方案' && v.barTag === '' && v.spriteCls === 'sprite hidden', '准备时没有示范小人');
console.assert(trainView(snap({ phase: 'ready', remain: 1 }), plan).timerText === '1', '数到 1');

// ---- 训练中 ----
v = trainView(snap({}), plan, null, outcome);
console.assert(v.barTag === '训练' && v.planTag === '测试方案' && v.barRight === '测试方案' && v.barCls === 'bar' && v.padCls === 'root run', '顶栏：训练 + 方案名');
console.assert(v.name === '徒手深蹲' && v.context === '第 1 / 2 组', '动作名，右边是第几组: ' + v.name + ' ' + v.context);
console.assert(v.timerText === '00:30' && v.cueLabel === '动作要领' && v.cueText === '膝与脚尖同向', '倒计时，下面是要领（训练中也一直显示）');
console.assert(v.showNext === false && v.nextText === '', '同一个动作还有下一组：不预告接着练');
console.assert(v.segments.length === 3 && v.segments.map((s) => s.on).join() === 'true,false,false' && v.segments[1].off === true, '分格进度条：一组一格，做满的亮');
console.assert(v.toggleText === '暂停' && v.showWork === true && v.showRest === false, '训练时三个操作，中间是暂停');
console.assert(v.iconBack === '' && v.iconSkip === '' && v.iconToggle === '', '操作上的图标：左箭头 / 暂停 / 快进（图标字体里的字符）');
console.assert(v.hint === '后滑倒退 · 单击暂停 / 继续 · 前滑跳过', '底部提示');
console.assert(v.showRun === true && v.runCls === 'run' && v.readyCls === 'ready hidden' && v.doneCls === 'finish hidden' && v.showSprite === false && v.spriteCls === 'sprite hidden', '没有动画的动作：小人那一块留空');
v = trainView(snap({ set: 2, doneSets: 1 }), plan, null, { results: ['ff', 'n'] });
console.assert(v.context === '第 2 / 2 组' && v.showNext === true && v.nextText === '接着练：平板支撑', '这是这个动作的最后一组：预告接着练什么: ' + v.nextText);
console.assert(v.segments.map((s) => s.on).join() === 'true,true,false', '做满两组：两格亮');

// ---- 休息：预告接下来做什么，连名字带要点。标题有三种写法（2026-12-06 小陈提的：同一个动作再来一组，不能写得和换动作一样）----
v = trainView(snap({ phase: 'rest', set: 1, remain: 15, doneSets: 1 }), plan, null, outcome);
console.assert(v.barTag === '休息' && v.name === '下一组：徒手深蹲' && v.context === '第 2 / 2 组', '同一个动作还有下一组：写「下一组」: ' + v.name);
console.assert(v.timerText === '00:15' && v.cueLabel === '下组要领' && v.cueText === '膝与脚尖同向', '休息倒计时 + 下组要领');
console.assert(v.showRest === true && v.showWork === false && v.showNext === false, '休息时两个操作（倒退 / 结束休息），不预告接着练');
console.assert(v.hint === '后滑重做上一组 · 单击或前滑结束休息', '休息时的提示');

// 换动作的休息：名字和要点都取下一个动作的
const two = { name: '两个动作', blocks: [{ slug: 'crunches', sets: 1, workSec: 30, restSec: 15 }, { slug: 'plank', sets: 1, workSec: 30, restSec: 15 }] };
v = trainView(snap({ phase: 'rest', block: 0, set: 1, remain: 15, doneSets: 1, move: { name: '卷腹', cue: '' }, blockData: two.blocks[0] }), two, null, { results: ['f'] });
console.assert(v.name === '下一个：平板支撑' && v.context === '第 1 / 1 组' && v.cueText === MOVES.plank.cue, '换动作的休息：标题和要点都是下一个动作的: ' + v.name + ' / ' + v.cueText);

// 下一个动作没有动画时那一块留空（用上面临时加的那个测试动作：真动作出一张图就少一个「没有动画」的例子）
const bare = { blocks: [{ slug: 'crunches', sets: 1, workSec: 30, restSec: 15 }, { slug: 'test-bare-move', sets: 1, workSec: 30, restSec: 15 }] };
v = trainView(snap({ phase: 'rest', block: 0, set: 2, remain: 15, doneSets: 2, blockData: bare.blocks[0] }), bare, null, { results: ['f'] });
console.assert(v.showSprite === false && v.spriteCls === 'sprite hidden' && v.spriteStyle === '', '下一个动作没有动画时那一块留空');

// ---- 暂停：画面不变，顶栏写「已暂停」，操作换成继续，倒计时和要领还在 ----
v = trainView(snap({ paused: true, remain: 18, set: 2, doneSets: 1 }), plan, null, outcome);
console.assert(v.barTag === '已暂停' && v.name === '徒手深蹲' && v.context === '第 2 / 2 组', '暂停：动作名和组次还在');
console.assert(v.timerText === '00:18' && v.cueText === '膝与脚尖同向' && v.toggleText === '继续' && v.showWork === true, '暂停时倒计时、要领都在，中间的操作是继续');
v = trainView(snap({ phase: 'rest', paused: true, set: 1, remain: 15, doneSets: 1 }), plan, null, outcome);
console.assert(v.barTag === '已暂停' && v.name === '下一组：徒手深蹲' && v.showWork && !v.showRest && v.toggleText === '继续', '休息中暂停：显示可用的继续按钮');

// ---- 练完 ----
const doneSnap = snap({ phase: 'done', done: true, remain: 0, doneSets: 3, set: 1, move: { name: 'B', cue: '' }, blockData: plan.blocks[1] });
v = trainView(doneSnap, plan, { full: 2, total: 3, sets: '做满 2 组 / 共 3 组', time: '用时 1 分 40 秒', clock: '01:40', focus: '训练重点：腿' });
console.assert(v.showDone === true && v.showRun === false && v.showReady === false && v.doneCls === 'finish', '练完：换成练完的画面');
console.assert(v.name === '练完了' && v.barTag === '训练小结' && v.planTag === '测试方案', '标题「练完了」，顶栏是训练小结加方案名');
console.assert(v.bigText === '2 / 3 组' && v.timeText === '用时 01:40' && v.context === '测试方案', '大数字是做满几组，下面一行是分:秒 的用时；标题下是方案名（照原型，不再有「训练重点」那一行）');
console.assert(v.rows.map((r) => r.text).join() === '完成,查看记录' && v.rows[0].main === true && v.rows[0].sel === true && v.rows[1].sel === false && v.pos === '1 / 2', '两行：完成（主操作，一开始就选中它）/ 查看记录');
v = trainView(doneSnap, plan, { full: 2, total: 3, clock: '01:40' }, null, 1);
console.assert(v.rows[1].sel === true && v.rows[0].sel === false && v.pos === '2 / 2' && v.barRight === '2 / 2', '前后滑以后选中的是「查看记录」');
v = trainView(doneSnap, plan, { full: 0, total: 3, sets: '', time: '用时 9 秒', clock: '00:09', focus: '' });
console.assert(v.bigText === '0 / 3 组' && v.timeText === '用时 00:09', '一组都没做满：0 / 3 组');
console.assert(trainView(doneSnap, plan, null).bigText === '' && trainView(doneSnap, plan, null).timeText === '', '没有小结（一组都没结束过）：只有标题');
console.assert(trainView(snap({}), plan, { full: 2, total: 3 }).showDone === false && trainView(snap({ paused: true }), plan, { full: 2, total: 3 }).showDone === false, '训练中、暂停时不在练完的画面');
console.assert(trainView(doneSnap, plan, null).spriteCls === 'sprite hidden', '练完没有小人');

// ---- 数字格式 ----
console.assert(trainView(snap({ remain: 65 }), plan).timerText === '01:05', '超过一分钟显示分:秒');
console.assert(trainView(snap({ remain: 5 }), plan).timerText === '00:05', '个位数补零');
console.assert(trainView(snap({ remain: 0 }), plan).timerText === '00:00', '归零显示 00:00');

// ---- 示范动作：训练时是当前动作，暂停时小人停住（2026-12-02 小陈定：单击暂停，人物动作也要暂停）；休息时是接下来要做的那个动作；没有动画就什么都不显示 ----
// 图名用动作库里的 sprite（臀桥的图叫 kf-hip-thrust，不是动作名），一轮多长用 cycleMs；动作的标识和图名不是一回事
const real = { blocks: [{ slug: 'hip-thrust', sets: 2, workSec: 30, restSec: 15 }, { slug: 'plank', sets: 1, workSec: 30, restSec: 15 }] };
const rsnap = (over) => Object.assign({
  phase: 'work', block: 0, set: 1, remain: 30, done: false, paused: false, nextBlock: null, pairedNext: false, total: 3, doneSets: 0,
  move: { name: '臀桥', cue: '' }, slug: 'hip-thrust', blockData: real.blocks[0],
}, over);
v = trainView(rsnap({}), real);
console.assert(v.showSprite === true && v.spriteCls === 'sprite sprite-m-2400' && v.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '训练中显示当前动作的动画: ' + JSON.stringify([v.showSprite, v.spriteCls, v.spriteStyle]));
v = trainView(rsnap({ paused: true }), real);
console.assert(v.showSprite === true && v.spriteCls === 'sprite' && v.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '暂停时小人停住：还显示当前动作，但不带让它动起来的样式名: ' + v.spriteCls);
v = trainView(rsnap({ phase: 'rest', set: 1, remain: 15, doneSets: 1 }), real);
console.assert(v.showSprite === true && v.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '两组之间的休息：下一个还是臀桥，动画不变');
v = trainView(rsnap({ phase: 'rest', set: 2, remain: 15, doneSets: 2 }), real);
console.assert(v.showSprite === true && v.spriteStyle === 'background-image:url(/assets/kf-plank.png)', '换到平板支撑：休息时小人先换成它的图');

// ---- 单侧的动作：方案里拆成左边、右边两段（快照的 blockData 带 side）。动作名后面带 · 左 / · 右，右边的小人换镜像图；
//      休息时显示下一段的那一边：同一边还有下一组还是这一边，换到另一边就是镜像图 ----
const url = (s) => 'background-image:url(/assets/' + s + '.png)';
const sidePlan = { blocks: [{ slug: 'neck-side-stretch', side: 'l', sets: 1, workSec: 30, restSec: 15 }, { slug: 'neck-side-stretch', side: 'r', sets: 1, workSec: 30, restSec: 0 }] };
const ssnap = (over) => Object.assign({
  phase: 'work', block: 0, set: 1, remain: 30, done: false, paused: false, nextBlock: null, pairedNext: true, total: 2, doneSets: 0,
  move: { name: '颈部侧向拉伸', cue: '' }, slug: 'neck-side-stretch', blockData: sidePlan.blocks[0],
}, over);
v = trainView(ssnap({}), sidePlan);
console.assert(v.name === '颈部侧向拉伸 · 左' && v.barTag === '训练' && v.context === '第 1 / 1 组' && v.showNext === true && v.nextText === '接着练：换边，颈部侧向拉伸 · 右', '左边那一段：动作名带 · 左；这是最后一组，预告接着练换边: ' + v.name + ' / ' + v.nextText);
console.assert(v.spriteCls === 'sprite sprite-m-1600' && v.spriteStyle === url('kf-neck-side-stretch'), '小人是左边那张图');
v = trainView(ssnap({ phase: 'rest', set: 1, remain: 15, doneSets: 1 }), sidePlan);
console.assert(v.name === '换边：颈部侧向拉伸 · 右' && v.context === '第 1 / 1 组' && v.spriteStyle === url('kf-neck-side-stretch-r'), '换边的休息：标题写「换边」，小人先换成下一段（右边）的镜像图: ' + v.name);
v = trainView(ssnap({ block: 1, set: 1, doneSets: 1, blockData: sidePlan.blocks[1] }), sidePlan);
console.assert(v.name === '颈部侧向拉伸 · 右' && v.spriteStyle === url('kf-neck-side-stretch-r') && v.showNext === false, '右边那一段：小人换镜像图，后面没有动作就不预告');
v = trainView(ssnap({ block: 1, set: 1, doneSets: 1, paused: true, blockData: sidePlan.blocks[1] }), sidePlan);
console.assert(v.spriteCls === 'sprite' && v.spriteStyle === url('kf-neck-side-stretch-r'), '右边暂停：镜像图停住');
const multi = { blocks: [{ slug: 'bulgarian-split-squat', side: 'l', sets: 2, workSec: 40, restSec: 20 }, { slug: 'bulgarian-split-squat', side: 'r', sets: 1, workSec: 40, restSec: 20 }] };
const bs = (over) => Object.assign(ssnap({ phase: 'rest', remain: 20, total: 3, slug: 'bulgarian-split-squat', move: { name: '保加利亚分腿蹲', cue: '' }, blockData: multi.blocks[0] }), over);
v = trainView(bs({ set: 1, doneSets: 1 }), multi);
console.assert(v.name === '下一组：保加利亚分腿蹲 · 左' && v.context === '第 2 / 2 组' && v.spriteStyle === url('kf-bulgarian-split-squat') && v.spriteCls === 'sprite sprite-m-2400', '同一边还有下一组：写「下一组」，小人还是这一边（左边）那张图: ' + v.name);
v = trainView(bs({ set: 2, doneSets: 2 }), multi);
console.assert(v.name === '换边：保加利亚分腿蹲 · 右' && v.context === '第 1 / 1 组' && v.spriteStyle === url('kf-bulgarian-split-squat-r'), '左边做完：写「换边」，小人换成右边的镜像图');
console.assert(trainView(snap({}), plan).name === '徒手深蹲', '不带左右的动作：名字后面不加左右');

// 提前换动作休息：预告真实的目标，不读本侧剩余组，也不误报成下一轮的换边。
const jumpPlan = { blocks: [...multi.blocks, ...multi.blocks, plan.blocks[1]] };
const jump = createSession(jumpPlan, { moves: MOVES }); jump.start();
jump.nextExercise();
v = trainView(jump.snapshot(), jumpPlan, null, jump.outcome());
console.assert(v.name === '下一个：保加利亚分腿蹲 · 左' && v.context === '第 1 / 2 组' && v.spriteStyle === url('kf-bulgarian-split-squat'), '跳到下一轮的同一动作：预告下一动作，而不是本轮的下一组');
jump.skip();
jump.switchSide();
v = trainView(jump.snapshot(), jumpPlan, null, jump.outcome());
console.assert(v.name === '换边：保加利亚分腿蹲 · 右' && v.context === '第 1 / 1 组' && v.spriteStyle === url('kf-bulgarian-split-squat-r'), '主动换边休息：接下来是右侧第一组和镜像图');

v = trainView(snap({ phase: 'ready', paused: true, remain: 2 }), plan);
console.assert(v.showReady && v.timerText === '2' && v.hint.includes('已暂停'), '准备暂停可见');
for (const phase of ['work', 'rest', 'ready']) {
  v = trainView(snap({ phase, paused: true, safety: true }), plan);
  console.assert(v.barTag === '已暂停' && (phase === 'ready' ? v.hint : v.cueText).includes('就医') && !v.showNext, '安全提醒替代训练指导和预告：' + phase);
}
for (const n of [3, 89, 90, 111, 500]) {
  const segments = progressBars({ results: ['f'.repeat(n)] });
  console.assert(segments.every(b => b.w > 0 && b.on) && segments.reduce((sum, b) => sum + b.w + (b.gap ? 4 : 0), 0) === 442, '加组后进度条宽度始终有效：' + n);
}
console.done('train-view.test.js');
