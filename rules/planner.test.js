require('../tests/tap.js');
// 排课器自检：node rules/planner.test.js
// 排课器把排课条件变成一套方案，只按规则算，不依赖模型。算例按当前动作库手推：
//   「全身」= 腿、胸、背、肩臂、腹、全身轮流出动作；相邻部位：胸 – 肩臂 – 背 一组，腹 – 腿 一组；
//   「有器械」= 允许出现（哑铃 / 杠铃 / 健身房器械都算）；拉伸每个动作做一组就换；弓步类按名字算。
const { makePlan, LUNGES, MINUTES } = require('./planner.js');
const { MOVES } = require('../data/moves.js');
const { PARTS, levelsOf } = require('../data/plans.js');
const { planMinutes } = require('./plan-edit.js');

const cond = (minutes, part, level, extra) => Object.assign({ minutes, part, level, gear: false, noJump: false, noLunge: false, exclude: [] }, extra);
const names = (plan) => plan.blocks.map((b) => MOVES[b.slug].name + '×' + b.sets).join('、');
const NEIGHBORS = { 胸: ['肩臂', '背'], 背: ['肩臂', '胸'], 肩臂: ['胸', '背'], 腹: ['腿'], 腿: ['腹'] };
const PUSHUPS = '俯卧撑、上斜俯卧撑、跪姿俯卧撑、墙壁俯卧撑';                 // 胸入门里徒手的 4 个，动作库里的顺序

// ---- 「20 分钟的胸 · 中等」：总时长正好 20 分钟；这一格全是器械动作，没器械就借 ----
const chest = makePlan(cond(20, '胸', '中等'));
console.assert(planMinutes(chest) === 20 && chest.blocks.every((b) => MOVES[b.slug].part !== undefined), '20 分钟的胸：总时长 20 分钟: ' + planMinutes(chest));
console.assert(names(chest) === '俯卧撑×5、上斜俯卧撑×5、跪姿俯卧撑×5、墙壁俯卧撑×5、小燕飞×4', '胸的中等没有徒手的：先借胸入门的 4 个，再借背入门的小燕飞；先各 3 组，再轮流加到 5: ' + names(chest));
console.assert(chest.notes.join('；') === '加入了胸入门动作；加入了背入门动作', '放宽了就说明，只说明用到的: ' + chest.notes.join('；'));
console.assert(chest.blocks.every((b) => b.workSec === 30 && b.restSec === 20), '整套按要的难度（中等）走：30 秒休 20，借来的入门动作也一样');
console.assert(chest.needsGear === false, '没选有器械，方案就不标要器械');

// ---- 冷启动：15 分钟、入门、全身、无器械。「全身」= 各部位轮流出动作 ----
const cold = makePlan(cond(15, '全身', '入门'));
console.assert(names(cold) === '臀桥×5、俯卧撑×5、小燕飞×5、平板支撑×5', '腿、胸、背、腹轮流出动作（肩臂入门没有徒手的，跳过）: ' + names(cold));
console.assert(planMinutes(cold) === 15 && cold.notes.length === 0, '正好 15 分钟，没有放宽');
console.assert(cold.blocks.every((b) => !MOVES[b.slug].jump && MOVES[b.slug].part !== '全身'), '零跳跃；不是心肺动作');
console.assert(cold.blocks.every((b) => b.workSec === 30 && b.restSec === 15), '入门的节奏：30 秒休 15');

// ---- 组数：每个动作 3 到 5 组；动作数取能装下的最少个数 ----
const five = makePlan(cond(5, '腿', '进阶'));
console.assert(names(five) === '相扑深蹲×5', '5 分钟进阶腿：进阶里没有徒手的，借中等的相扑深蹲，1 个动作 5 组正好 5 分钟: ' + names(five));
console.assert(five.notes.join() === '加入了腿中等动作', '说明里只写真正借来的那一档: ' + five.notes.join());
const fiveAbs = makePlan(cond(5, '腹', '入门'));
console.assert(names(fiveAbs) === '平板支撑×4、死虫式×3', '5 分钟入门腹：7 组最接近 5 分钟（5.3），2 个动作: ' + names(fiveAbs));
console.assert(JSON.stringify(makePlan(cond(20, '胸', '中等'))) === JSON.stringify(chest), '同样的条件排出来永远一样');
console.assert(chest.blocks.length === 5 && chest.blocks.reduce((a, b) => a + b.sets, 0) === 24, '24 组 ÷ 每个最多 5 组 = 5 个动作');

// ---- 放宽到头还不够：有多少排多少，说出真实时长 ----
const long = makePlan(cond(30, '胸', '入门'));
console.assert(names(long) === '俯卧撑×5、上斜俯卧撑×5、跪姿俯卧撑×5、墙壁俯卧撑×5、小燕飞×5', '30 分钟入门的胸：胸入门徒手的 4 个 + 借来的小燕飞，全排满 5 组: ' + names(long));
console.assert(planMinutes(long) === 19 && long.notes.join('；') === '加入了背的动作；动作不够，只排到 18 分 30 秒', '只有这 5 个能排，如实说排到 18 分 30 秒: ' + long.notes.join('；'));
const max = makePlan(cond(60, '肩臂', '中等'));
console.assert(max.blocks.length === 5 && max.blocks.every((b) => b.sets === 5) && planMinutes(max) === 21, '60 分钟中等肩臂、没器械：自己一类没有徒手的，借来 5 个全排满也只有 21 分钟: ' + planMinutes(max));
console.assert(max.notes.join('；') === '加入了胸入门动作；加入了背入门动作；动作不够，只排到 20 分 30 秒', '两步放宽都说明，再说排不满: ' + max.notes.join('；'));

// ---- 拉伸：每个动作做一组就换，要几个动作按组数算 ----
const cool = makePlan(cond(10, '拉伸', '放松'));
console.assert(cool.blocks.length === 15 && cool.blocks.every((b) => b.sets === 1 && MOVES[b.slug].level === '放松' && b.workSec === 30 && b.restSec === 10), '10 分钟拉伸放松：15 段各一组（30 秒歇 10）: ' + cool.blocks.length);
console.assert(planMinutes(cool) === 10 && cool.notes.length === 0, '正好 10 分钟');
// 放松的前 10 个动作：单侧的 5 个各拆成左右两段，所以是 5 + 5 × 2 = 15 段；第 11 个（扶墙臀部拉伸）再放就超了
console.assert(names(cool).split('、').length === 15 && !cool.blocks.some((b) => b.slug === 'wall-glute-stretch' || MOVES[b.slug].name === '扶墙臀部拉伸'), '排到扶墙臀部拉伸之前就停：单侧的算两段，正好 10 分钟: ' + names(cool));
console.assert(cool.blocks.filter((b) => b.slug === 'neck-side-stretch').map((b) => b.side + b.sets).join() === 'l1,r1', '拉伸里的单侧动作：左边一组、右边一组');
console.assert(cool.blocks.slice(0, 4).map((b) => MOVES[b.slug].name + (b.side ? '·' + b.side : '')).join() === '颈部前侧拉伸,颈部侧向拉伸·l,颈部侧向拉伸·r,手臂横拉·l', '顺序：动作库的顺序，单侧的右边紧跟在左边后面: ' + names(cool).split('、').slice(0, 4).join());
const thirty = makePlan(cond(30, '拉伸', '放松'));
console.assert(thirty.blocks.length === 22 && thirty.notes.join() === '动作不够，只排到 14 分 30 秒', '30 分钟拉伸放松：放松只有 15 个动作（7 个单侧的各两段 = 22 段），排满 14 分 30 秒，不往别的场景借: ' + planMinutes(thirty));
console.assert(makePlan(cond(10, '拉伸', '热身')).blocks.length === 5 && makePlan(cond(10, '拉伸', '热身')).notes.join() === '动作不够，只排到 2 分 20 秒', '热身只有 4 个动作（5 段）：末段不算休息，排到 2 分 20 秒');

// ---- 单侧的力量动作：组数左右平分，总组数和时长不变 ----
const legsAdv = makePlan(cond(20, '腿', '进阶', { gear: true }));
const bulg = legsAdv.blocks.filter((b) => b.slug === 'bulgarian-split-squat');
console.assert(bulg.map((b) => b.side + b.sets).join() === 'l3,r2' && planMinutes(legsAdv) === 20 && legsAdv.blocks.reduce((a, b) => a + b.sets, 0) === 20, '20 分钟进阶腿、有器械：保加利亚分腿蹲 5 组 = 左边 3 组、右边 2 组，整套还是 20 分钟: ' + names(legsAdv));
console.assert(names(legsAdv) === '杠铃深蹲×5、硬拉×5、保加利亚分腿蹲×3、保加利亚分腿蹲×2、相扑深蹲×5', '左边那一段排在右边前面，别的动作不受影响: ' + names(legsAdv));

// ---- 把页面上能点的组合都排一遍，守住的规矩 ----
let short = 0;
let combos = 0;
for (const minutes of MINUTES) for (const part of PARTS) for (const level of levelsOf(part)) {
  combos++;
  const plan = makePlan(cond(minutes, part, level));
  const tag = `${minutes} 分钟 ${part} ${level}: `;
  // 组数按动作算（每个动作 3 到 5 组）：单侧的动作在方案里拆成左右两段，单看一段可能不到 3 组
  const total = {};
  plan.blocks.forEach((b) => { total[b.slug] = (total[b.slug] || 0) + b.sets; });
  const setsOK = (b) => (part === '拉伸' ? b.sets === 1 : total[b.slug] >= 3 && total[b.slug] <= 5);
  console.assert((plan.blocks.length > 0 && plan.blocks.every((b) => setsOK(b) && MOVES[b.slug])) || plan.notes.join() === '没有符合条件的动作', tag + '排得出来的守规矩、都是动作库里的；排不出来的如实说');
  console.assert(plan.blocks.every((b) => !MOVES[b.slug].gear), tag + '没器械就不出要器械的动作');
  console.assert(plan.blocks.every((b) => b.workSec === plan.blocks[0].workSec && b.restSec === plan.blocks[0].restSec), tag + '整套一个节奏');
  const diff = Math.abs(planMinutes(plan) - minutes);
  if (!plan.blocks.length) console.assert(plan.notes.join() === '没有符合条件的动作', tag + '一个都排不出来时如实说');
  else if (diff > 1) {
    short++;
    console.assert((part === '拉伸' || plan.blocks.every((b) => total[b.slug] === 5)) && plan.notes.some((n) => n.indexOf('动作不够') === 0), tag + '差得比 1 分钟多，只可能是排满了还不够，说明里写了');
  }
  if (level === '入门') console.assert(plan.blocks.every((b) => MOVES[b.slug].level !== '进阶'), tag + '入门不向进阶放宽');
  if (part === '拉伸') console.assert(plan.blocks.every((b) => MOVES[b.slug].part === '拉伸' && MOVES[b.slug].level === level), tag + '拉伸只在同一个场景里排');
  if (part !== '全身' && part !== '拉伸') {
    const others = [part].concat(NEIGHBORS[part]);
    console.assert(plan.blocks.every((b) => others.indexOf(MOVES[b.slug].part) >= 0), tag + '只借相邻部位');
    const firstOther = plan.blocks.findIndex((b) => MOVES[b.slug].part !== part);
    const lastOwn = plan.blocks.map((b) => MOVES[b.slug].part).lastIndexOf(part);
    console.assert(firstOther < 0 || firstOther > lastOwn, tag + '本部位的动作排在借来的前面');
  }
}
console.assert(combos === 7 * 3 * MINUTES.length, '7 类 × 3 档 × 12 种时长 = 252 个组合都排过了: ' + combos);
console.assert(short >= 1, '上面确实有排不满的组合，这一条检查不是空的: ' + short);
console.assert(MINUTES.length === 12 && MINUTES[0] === 5 && MINUTES[11] === 60, '页面上能点的时长：5 到 60 分钟，步进 5');

// ---- 排不出来的时候：没器械又要进阶的胸 / 背 / 肩臂 —— 这三格全是杠铃和器械动作，进阶又不往入门借，就如实说没有 ----
for (const part of ['胸', '背', '肩臂']) {
  const none = makePlan(cond(5, part, '进阶'));
  console.assert(none.blocks.length === 0 && none.notes.join() === '没有符合条件的动作' && none.needsGear === false, '5 分钟' + part + '进阶、没器械：排不出来，如实说');
}
const adv = makePlan(cond(5, '胸', '进阶', { gear: true }));
console.assert(names(adv) === '双杠臂屈伸×5' && adv.needsGear === true, '有器械：胸进阶排得出来（2026-12-08 删掉上斜哑铃卧推以后只剩双杠臂屈伸）: ' + names(adv));

// ---- 「有器械」：允许出现要器械的动作，不是全用 ----
const bell = makePlan(cond(10, '肩臂', '中等', { gear: true }));
console.assert(names(bell) === '侧平举机×4、绳索侧平举×4、俯身侧平举×4', '有器械：这一格的动作可以出现: ' + names(bell));
console.assert(bell.needsGear === true, '方案标上要器械');
const noBell = makePlan(cond(10, '肩臂', '中等'));
console.assert(names(noBell) === '俯卧撑×4、上斜俯卧撑×4、跪姿俯卧撑×4' && noBell.notes.join() === '加入了胸入门动作', '没器械：换成不用器械的（借胸入门的）: ' + names(noBell));

// ---- 「膝盖不舒服」：不出跳跃和弓步类 ----
console.assert(LUNGES.map((s) => MOVES[s].name).join('、') === '箭步蹲、弓步压腿', '弓步类按名字算（库里没有这个标签）: ' + LUNGES.map((s) => MOVES[s].name).join('、'));
console.assert(LUNGES.indexOf('bulgarian-split-squat') < 0, '保加利亚分腿蹲不算弓步类（小陈定的）');
const lunge = makePlan(cond(15, '腿', '中等')).blocks.filter((b) => b.slug === 'walking-lunge');
console.assert(lunge.length === 1 && !lunge[0].side && lunge[0].sets === 5, 'AI 排课的箭步蹲沿用单段 5 组，新增镜像不改变原方案');
for (const minutes of MINUTES) for (const part of PARTS) for (const level of levelsOf(part)) {
  const plan = makePlan(cond(minutes, part, level, { noJump: true, noLunge: true }));
  console.assert(plan.blocks.every((b) => !MOVES[b.slug].jump && LUNGES.indexOf(b.slug) < 0), `${minutes} 分钟 ${part} ${level}: 膝盖不舒服时不出现跳跃和弓步类`);
}
const knee = makePlan(cond(15, '腿', '入门', { noJump: true, noLunge: true }));
console.assert(names(knee) === '臀桥×5、站姿提踵×5、徒手深蹲×5、靠墙静蹲×5', '腿的入门里没有跳跃和弓步类，照常排: ' + names(knee));
console.assert(knee.notes.length === 0, '没有借动作，就没有说明');
const kneeMid = makePlan(cond(15, '腿', '中等', { noLunge: true }));
console.assert(names(kneeMid) === '相扑深蹲×5、臀桥×5、站姿提踵×4、徒手深蹲×4' && kneeMid.notes.join() === '加入了腿入门动作', '腿的中等去掉箭步蹲只剩相扑深蹲，不够，借腿入门的（18 组：先各 3 组，再轮流加）: ' + names(kneeMid));

// ---- 不做的动作 ----
console.assert(makePlan(cond(15, '腹', '入门', { exclude: ['crunches'] })).blocks.every((b) => b.slug !== 'crunches'), '点名不做的动作不出现');
console.assert(makePlan(cond(15, '腹', '入门')).blocks.some((b) => b.slug === 'crunches'), '没点名时卷腹在（否则上面那条检查是空的）');
const presetMoves = {
  a: { name: '甲', part: '腿', level: '入门', gear: null, presetOnly: true },
  b: { name: '乙', part: '腿', level: '入门', gear: null },
};
const withoutPreset = makePlan(cond(30, '腿', '入门'), presetMoves, { a: 9 });
console.assert(withoutPreset.blocks.map((b) => b.slug).join() === 'b' && withoutPreset.minutes === 4,
  '系统方案专用的动作即使有好感度、排不满也不进入 AI 排课；其他动作照常排');

// ---- 方案自带的名字和时长 ----
console.assert(chest.name === '胸20分钟' && chest.part === '胸' && chest.level === '中等' && chest.minutes === 20, '名字 = 部位加时长（留存时用），带着条件和时长');
console.assert(max.minutes === 21, '排不满时 minutes 是真实时长');
console.assert(makePlan(cond(90, '全身', '入门', { gear: true })).minutes === 60 && makePlan(cond(1, '全身', '入门', { gear: true })).minutes === 5, '超出范围的时长拉回 5 到 60 分钟（用动作够多的全身入门来验）');

// ---- 偏好记忆接进来（第三个参数是每个动作的好感度）：同一组里好感度高的排前面；放宽顺序不变；负分的只有池子不够时才出现 ----
console.assert(names(makePlan(cond(20, '胸', '中等'), undefined, { 'incline-push-up': 5 })) === '上斜俯卧撑×5、俯卧撑×5、跪姿俯卧撑×5、墙壁俯卧撑×5、小燕飞×4', '上斜俯卧撑好感度高：同一组（胸入门）里排到最前面');
console.assert(names(makePlan(cond(20, '胸', '中等'), undefined, { superman: 9 })) === names(chest), '小燕飞是另一个组（背入门）的，好感度再高也不越过前面的组');
console.assert(names(makePlan(cond(20, '胸', '中等'), undefined, { 'push-up': -1 })) === '上斜俯卧撑×5、跪姿俯卧撑×5、墙壁俯卧撑×5、小燕飞×5、俯卧撑×4', '俯卧撑是负分：排到最后，只有还差一个时才轮到: ' + names(makePlan(cond(20, '胸', '中等'), undefined, { 'push-up': -1 })));
console.assert(makePlan(cond(20, '胸', '中等'), undefined, { 'push-up': -1 }).notes.join('；') === '加入了胸入门动作；加入了背入门动作', '顺延以后说明还是只说用到的');
console.assert(makePlan(cond(5, '腿', '入门'), { a: { name: '甲', part: '腿', level: '入门', gear: null } }, { a: -5 }).blocks[0].slug === 'a', '池子不够时负分的也得上');
console.assert(JSON.stringify(makePlan(cond(15, '全身', '入门'), undefined, {})) === JSON.stringify(makePlan(cond(15, '全身', '入门'))), '没有好感度时和以前一模一样');
console.assert(names(makePlan(cond(15, '全身', '入门'), undefined, { 'hip-thrust': -1 })) === '站姿提踵×5、俯卧撑×5、小燕飞×5、平板支撑×5', '练全身时跳过的动作被同部位的下一个顶上，四个部位还是齐的: ' + names(makePlan(cond(15, '全身', '入门'), undefined, { 'hip-thrust': -1 })));

console.done('planner.test.js');
