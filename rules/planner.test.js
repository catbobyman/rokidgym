require('../tests/tap.js');
// 排课器自检：node rules/planner.test.js
// 排课器把排课条件变成一套方案，只按规则算，不依赖模型。算例来自策划案 §5 和 2026-12-02 小陈定的四点：
//   「全身」= 腿、胸、腹、肩、全身轮流出动作；相邻部位是一条链 肩–胸–腹–腿；「有哑铃」= 允许出现；弓步类按名字算三个。
const { makePlan, LUNGES, MINUTES } = require('./planner.js');
const { MOVES } = require('../data/moves.js');
const { planMinutes } = require('./plan-edit.js');

const cond = (minutes, part, level, extra) => Object.assign({ minutes, part, level, dumbbell: false, noJump: false, noLunge: false, exclude: [] }, extra);
const names = (plan) => plan.blocks.map((b) => MOVES[b.slug].name + '×' + b.sets).join('、');
const PARTS = ['全身', '肩', '胸', '腹', '腿'], LEVELS = ['入门', '中等', '进阶'];
const NEIGHBORS = { 肩: ['胸'], 胸: ['肩', '腹'], 腹: ['胸', '腿'], 腿: ['腹'] };

// ---- 「20 分钟的胸」：总时长 19 到 21 分钟、全是胸（规格里的算例）----
const chest = makePlan(cond(20, '胸', '中等'));
console.assert(planMinutes(chest) >= 19 && planMinutes(chest) <= 21, '20 分钟的胸：总时长在 19 到 21 分钟之间: ' + planMinutes(chest));
console.assert(chest.blocks.every((b) => MOVES[b.slug].part === '胸'), '20 分钟的胸：全是胸');
console.assert(names(chest) === '俯卧撑×5、下斜俯卧撑×5、钻石跪姿俯卧撑×5、上斜俯卧撑×5、跪姿俯卧撑×4', '同一格的 3 个先排，再借入门的 2 个；先各 3 组，再轮流加到 5: ' + names(chest));
console.assert(chest.notes.join() === '加入了胸入门动作', '放宽了就说明，只说明用到的: ' + chest.notes.join());
console.assert(chest.blocks.every((b) => b.workSec === 30 && b.restSec === 20), '整套按要的难度（中等）走：30 秒休 20，借来的入门动作也一样');

// ---- 冷启动：15 分钟、入门、全身、无哑铃。「全身」= 各部位轮流出动作 ----
const cold = makePlan(cond(15, '全身', '入门'));
console.assert(names(cold) === '徒手深蹲×5、上斜俯卧撑×5、卷腹×5、手臂向前画圈×5', '第一次打开的那一套: ' + names(cold));
console.assert(planMinutes(cold) === 15 && cold.notes.length === 0, '正好 15 分钟，没有放宽');
console.assert(cold.blocks.every((b) => !MOVES[b.slug].jump && MOVES[b.slug].part !== '全身'), '零跳跃；不是四个心肺动作');
console.assert(cold.blocks.every((b) => b.workSec === 30 && b.restSec === 15), '入门的节奏：30 秒休 15');

// ---- 组数：每个动作 3 到 5 组；动作数取能装下的最少个数 ----
const five = makePlan(cond(5, '腿', '进阶'));
console.assert(names(five) === '深蹲跳×5', '5 分钟进阶腿：1 个动作 5 组正好 5 分钟: ' + names(five));
const fiveAbs = makePlan(cond(5, '腹', '入门'));
console.assert(names(fiveAbs) === '卷腹×4、死虫式×3', '5 分钟入门腹：7 组最接近 5 分钟（5.3），2 个动作: ' + names(fiveAbs));
console.assert(JSON.stringify(makePlan(cond(20, '胸', '中等'))) === JSON.stringify(chest), '同样的条件排出来永远一样');
console.assert(chest.blocks.length === 5 && chest.blocks.reduce((a, b) => a + b.sets, 0) === 24, '24 组 ÷ 每个最多 5 组 = 5 个动作');

// ---- 放宽的顺序：先同部位的相邻难度，再相邻部位 ----
const long = makePlan(cond(30, '胸', '入门'));
console.assert(names(long) === '上斜俯卧撑×5、跪姿俯卧撑×5、凳上臂屈伸×5、俯卧撑×5、下斜俯卧撑×5、钻石跪姿俯卧撑×5、手臂向前画圈×5、向后画手臂圈×5', '30 分钟入门的胸：胸的 6 个排满，再借肩的 2 个: ' + names(long));
console.assert(long.notes.join('；') === '加入了胸中等动作；加入了肩的动作', '两步放宽都说明: ' + long.notes.join('；'));

// ---- 放宽到头还不够：有多少排多少，说出真实时长 ----
const max = makePlan(cond(60, '肩', '中等'));
console.assert(max.blocks.length === 13 && max.blocks.every((b) => b.sets === 5) && planMinutes(max) === 54, '60 分钟中等肩、没哑铃：肩 4 个加胸 9 个全排满也只有 54 分钟: ' + max.blocks.length + ' 个动作，' + planMinutes(max) + ' 分钟');
console.assert(max.notes.indexOf('动作不够，只排到 54 分钟') >= 0, '如实说明排不满: ' + max.notes.join('；'));

// ---- 把页面上能点的 180 个组合都排一遍，守住的规矩 ----
let short = 0;
for (const minutes of MINUTES) for (const part of PARTS) for (const level of LEVELS) {
  const plan = makePlan(cond(minutes, part, level));
  const tag = `${minutes} 分钟 ${part} ${level}: `;
  console.assert(plan.blocks.every((b) => b.sets >= 3 && b.sets <= 5 && MOVES[b.slug]), tag + '每个动作 3 到 5 组，都是动作库里的');
  console.assert(plan.blocks.every((b) => !MOVES[b.slug].dumbbell), tag + '没哑铃就不出哑铃动作');
  console.assert(plan.blocks.every((b) => b.workSec === plan.blocks[0].workSec && b.restSec === plan.blocks[0].restSec), tag + '整套一个节奏');
  const diff = Math.abs(planMinutes(plan) - minutes);
  if (diff > 1) {
    short++;
    console.assert(plan.blocks.every((b) => b.sets === 5) && plan.notes.some((n) => n.indexOf('动作不够') === 0), tag + '差得比 1 分钟多，只可能是排满了还不够');
  }
  if (level === '入门') console.assert(plan.blocks.every((b) => MOVES[b.slug].level !== '进阶'), tag + '入门不向进阶放宽');
  if (part !== '全身') {
    const others = [part].concat(NEIGHBORS[part]);
    console.assert(plan.blocks.every((b) => others.indexOf(MOVES[b.slug].part) >= 0), tag + '只借相邻部位');
    const firstOther = plan.blocks.findIndex((b) => MOVES[b.slug].part !== part);
    const lastOwn = plan.blocks.map((b) => MOVES[b.slug].part).lastIndexOf(part);
    console.assert(firstOther < 0 || firstOther > lastOwn, tag + '本部位的动作排在借来的前面');
  }
}
console.assert(short >= 1, '上面确实有排不满的组合，这一条检查不是空的');
console.assert(MINUTES.length === 12 && MINUTES[0] === 5 && MINUTES[11] === 60, '页面上能点的时长：5 到 60 分钟，步进 5');

// ---- 「家里有哑铃」：允许出现哑铃动作，不是全用 ----
const bell = makePlan(cond(10, '肩', '中等', { dumbbell: true }));
console.assert(names(bell) === '哑铃侧平举×4、坐姿哑铃推举×4、自重派克俯卧撑×4', '有哑铃：哑铃动作可以出现，不用哑铃的也在: ' + names(bell));
const noBell = makePlan(cond(10, '肩', '中等'));
console.assert(names(noBell) === '自重派克俯卧撑×4、手臂向前画圈×4、向后画手臂圈×4', '没哑铃：换成不用哑铃的: ' + names(noBell));

// ---- 「膝盖不舒服」：不出跳跃和弓步类 ----
console.assert(LUNGES.map((s) => MOVES[s].name).join('、') === '前箭步蹲、后交叉弓步、侧弓步', '弓步类按名字算三个（库里没有这个标签）: ' + LUNGES.map((s) => MOVES[s].name).join('、'));
console.assert(LUNGES.indexOf('bulgarian-split-squat') < 0, '保加利亚分腿蹲不算弓步类（小陈定的）');
console.assert(makePlan(cond(15, '腿', '中等')).blocks.some((b) => LUNGES.indexOf(b.slug) >= 0), '没说不舒服时，弓步类会出现（否则下面这条检查是空的）');
for (const minutes of MINUTES) for (const part of PARTS) for (const level of LEVELS) {
  const plan = makePlan(cond(minutes, part, level, { noJump: true, noLunge: true }));
  console.assert(plan.blocks.every((b) => !MOVES[b.slug].jump && LUNGES.indexOf(b.slug) < 0), `${minutes} 分钟 ${part} ${level}: 膝盖不舒服时不出现跳跃和弓步类`);
}
const knee = makePlan(cond(15, '腿', '入门', { noJump: true, noLunge: true }));
console.assert(names(knee) === '徒手深蹲×5、臀桥×5、提踵×5、卷腹×5', '腿的中等全是弓步类，一个没借，改借相邻部位（腹）的动作: ' + names(knee));
console.assert(knee.notes.join('；') === '加入了腹的动作', '说明里只写真正借来的，不写被跳过的那一档: ' + knee.notes.join('；'));

// ---- 不做的动作 ----
console.assert(makePlan(cond(15, '腹', '入门', { exclude: ['crunches'] })).blocks.every((b) => b.slug !== 'crunches'), '点名不做的动作不出现');
console.assert(makePlan(cond(15, '腹', '入门')).blocks.some((b) => b.slug === 'crunches'), '没点名时卷腹在（否则上面那条检查是空的）');

// ---- 方案自带的名字和时长 ----
console.assert(chest.name === '胸20分钟' && chest.part === '胸' && chest.level === '中等' && chest.minutes === 20, '名字 = 部位加时长（留存时用），带着条件和时长');
console.assert(max.minutes === 54, '排不满时 minutes 是真实时长');
console.assert(makePlan(cond(90, '胸', '中等')).minutes === 60 && makePlan(cond(1, '胸', '中等')).minutes === 5, '超出范围的时长拉回 5 到 60 分钟');

// ---- 偏好记忆接进来（第三个参数是每个动作的好感度）：同一组里好感度高的排前面；放宽顺序不变；负分的只有池子不够时才出现 ----
console.assert(names(makePlan(cond(20, '胸', '中等'), undefined, { 'decline-push-up': 5 })) === '下斜俯卧撑×5、俯卧撑×5、钻石跪姿俯卧撑×5、上斜俯卧撑×5、跪姿俯卧撑×4', '下斜俯卧撑好感度高：同一组里排到最前面');
console.assert(names(makePlan(cond(20, '胸', '中等'), undefined, { 'incline-push-up': 9 })) === names(chest), '上斜俯卧撑是借来的（入门那一档），好感度再高也不越过本档');
console.assert(names(makePlan(cond(20, '胸', '中等'), undefined, { 'push-up': -1 })) === '下斜俯卧撑×5、钻石跪姿俯卧撑×5、上斜俯卧撑×5、跪姿俯卧撑×5、凳上臂屈伸×4', '俯卧撑是负分：不出现，往后顺延一个');
console.assert(makePlan(cond(20, '胸', '中等'), undefined, { 'push-up': -1 }).notes.join() === '加入了胸入门动作', '顺延以后说明还是只说用到的');
console.assert(makePlan(cond(5, '腿', '入门'), { a: { name: '甲', part: '腿', level: '入门', dumbbell: false } }, { a: -5 }).blocks[0].slug === 'a', '池子不够时负分的也得上');
console.assert(JSON.stringify(makePlan(cond(15, '全身', '入门'), undefined, {})) === JSON.stringify(makePlan(cond(15, '全身', '入门'))), '没有好感度时和以前一模一样');
console.assert(names(makePlan(cond(15, '全身', '入门'), undefined, { 'bodyweight-squat': -1 })) === '臀桥×5、上斜俯卧撑×5、卷腹×5、手臂向前画圈×5', '练全身时跳过的动作被同部位的下一个顶上，四个部位还是齐的: ' + names(makePlan(cond(15, '全身', '入门'), undefined, { 'bodyweight-squat': -1 })));

console.done('planner.test.js');
