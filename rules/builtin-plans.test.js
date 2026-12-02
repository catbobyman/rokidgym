require('../tests/tap.js');
// 内置方案派生规则自检：node rules/builtin-plans.test.js
// 内置方案不手写，从动作库按规则算出来：每个「部位 × 难度」一套，取这一格的动作，组数和时长按难度定。
const { derivePlan, builtInPlans, defaultPlan, LEVEL_RULE } = require('./builtin-plans.js');
const { MOVES } = require('../data/moves.js');
const { planMinutes } = require('./plan-edit.js');

const all = builtInPlans();
console.assert(all.length === 15, '每个部位 × 难度一套，共 15 套: ' + all.length);
console.assert(all.map((p) => p.id).join(',').startsWith('cell-全身-入门,cell-全身-中等,cell-全身-进阶,cell-肩-入门'), '全身排在第一个: ' + all.slice(0, 4).map((p) => p.id).join(','));
console.assert(all.every((p) => p.blocks.length === 3), '每一套都是这一格的 3 个动作');
console.assert(all.every((p) => p.blocks.every((b) => MOVES[b.slug].part === p.part && MOVES[b.slug].level === p.level)), '每个动作的部位和难度都对得上这套方案');

// 组数和时长按难度定
for (const p of all) {
  const r = LEVEL_RULE[p.level];
  console.assert(p.blocks.every((b) => b.sets === r.sets && b.workSec === r.workSec && b.restSec === r.restSec), p.name + ' 的组数时长按难度规则: ' + JSON.stringify(r));
}
console.assert(LEVEL_RULE['入门'].sets === 2 && LEVEL_RULE['入门'].workSec === 30 && LEVEL_RULE['入门'].restSec === 15, '入门：2 组 30 秒休 15');
console.assert(LEVEL_RULE['中等'].sets === 3 && LEVEL_RULE['中等'].workSec === 30 && LEVEL_RULE['中等'].restSec === 20, '中等：3 组 30 秒休 20');
console.assert(LEVEL_RULE['进阶'].sets === 3 && LEVEL_RULE['进阶'].workSec === 40 && LEVEL_RULE['进阶'].restSec === 20, '进阶：3 组 40 秒休 20');

// 名字和时长
const byId = (part, level) => all.find((p) => p.part === part && p.level === level);
console.assert(byId('全身', '入门').name === '全身入门' && byId('腿', '进阶').name === '腿进阶', '名字 = 部位 + 难度');
console.assert(byId('全身', '入门').blocks.map((b) => b.slug).join(',') === 'cardio-jumping-jacks,cardio-seal-jacks,cardio-lateral-shuffle', '全身入门 = 全身这一格入门的 3 个动作');
console.assert(planMinutes(byId('全身', '入门')) === 5 && planMinutes(byId('胸', '中等')) === 8 && planMinutes(byId('腿', '进阶')) === 9, '时长：入门 5 分钟、中等 8 分钟、进阶 9 分钟');

// 要哑铃：只有肩的三套
const need = all.filter((p) => p.needsDumbbell).map((p) => p.name);
console.assert(need.join(',') === '肩入门,肩中等,肩进阶', '要哑铃的只有肩的三套: ' + need.join(','));

// 默认方案：智能体出厂自带的那套 = 全身入门
console.assert(defaultPlan().id === 'cell-全身-入门' && defaultPlan().name === '全身入门', '默认方案是全身入门');

// 每次派生都是新对象：以后改一套方案里的数，不会连带改到另一套
console.assert(builtInPlans()[0].blocks[0] !== all[0].blocks[0], '每次派生都是新对象');

// 用假的动作库也能派生：一个格子里不够 3 个就有几个用几个
const fake = { x: { name: 'X', part: '背', level: '入门', dumbbell: false }, y: { name: 'Y', part: '背', level: '入门', dumbbell: true } };
const one = derivePlan('背', '中等', fake);
console.assert(one.blocks.length === 0 && one.needsDumbbell === false, '这一格没有动作就是空方案');
const two = derivePlan('背', '入门', fake);
console.assert(two.blocks.length === 2 && two.needsDumbbell === true && two.id === 'cell-背-入门', '有几个用几个，含哑铃动作就标要哑铃');

console.done('builtin-plans.test.js');
