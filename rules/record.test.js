require('../tests/tap.js');
// 训练记录的规则自检：node rules/record.test.js
// 一条记录记四样：什么时候练的、方案当时的样子、每一组的结果、用了多久。词汇见 GLOSSARY.md，形状见 docs/skeleton.md 第 4 节。
const { makeRecord, countSets, partSets, focusOf, summary, putRecord, dropRecord, MAX_RECORDS } = require('./record.js');

const MOVES = { squat: { name: '徒手深蹲', part: '腿', cue: '膝与脚尖同向' }, push: { name: '俯卧撑', part: '胸', cue: '' }, plank: { name: '平板支撑', part: '腹', cue: '' } };
const plan = { id: 'p1', name: '腿和胸', part: '腿', level: '入门', needsDumbbell: false,
  blocks: [{ slug: 'squat', sets: 3, workSec: 30, restSec: 15 }, { slug: 'push', sets: 2, workSec: 30, restSec: 15 }] };
const AT = 1800000000000;
const rec = (results, extra) => makeRecord(AT, plan, MOVES, Object.assign({ results, seconds: 412, finished: false, any: true }, extra));

// ---- 拼一条记录：方案的样子抄一份，连动作的名称和部位 ----
const r = rec(['ffp', 'nn']);
console.assert(r.at === AT && r.seconds === 412 && r.finished === false && r.results.join(' ') === 'ffp nn', '时刻、用时、未完成、每组的结果: ' + JSON.stringify(r));
console.assert(JSON.stringify(r.plan) === JSON.stringify({ id: 'p1', name: '腿和胸', part: '腿', level: '入门', blocks: [
  { slug: 'squat', name: '徒手深蹲', part: '腿', sets: 3, workSec: 30, restSec: 15, met: 3 },
  { slug: 'push', name: '俯卧撑', part: '胸', sets: 2, workSec: 30, restSec: 15, met: 3 }] }), '方案的样子：标识、名字、部位、难度，每个动作带名称、部位、三个数和 MET: ' + JSON.stringify(r.plan));
console.assert(Object.keys(r).sort().join() === 'at,finished,kcal,plan,profile,results,seconds' && r.profile.weight === 65 && r.profile.height === 170 && r.profile.age === 30 && r.profile.sex === 'male' && r.kcal > 0, '记录里有 at / seconds / finished / profile（当时的个人资料）/ kcal / plan / results: ' + Object.keys(r) + ' kcal=' + r.kcal);
plan.blocks[0].sets = 9; plan.name = '改过了';
console.assert(r.plan.blocks[0].sets === 3 && r.plan.name === '腿和胸', '原方案之后改了，不影响这条记录');
plan.blocks[0].sets = 3; plan.name = '腿和胸';
console.assert(makeRecord(AT, plan, MOVES, { results: ['pnn', 'nn'], seconds: 3, finished: false, any: false }) === null, '一组都没结束过：没有记录');

// ---- 做满几组、共几组；每个部位做满几组；训练重点 ----
console.assert(JSON.stringify(countSets(r)) === JSON.stringify({ full: 2, total: 5 }), '做满 2 组，共 5 组（未做满的不算）: ' + JSON.stringify(countSets(r)));
console.assert(JSON.stringify(partSets(rec(['ffp', 'fn']))) === JSON.stringify({ 腿: 2, 胸: 1 }), '每个做满的组算到它那个动作的部位上: ' + JSON.stringify(partSets(rec(['ffp', 'fn']))));
console.assert(focusOf(rec(['ffp', 'fn'])).join() === '腿', '训练重点：做满组数最多的部位');
console.assert(focusOf(rec(['ffn', 'ff'])).join() === '腿,胸', '并列时都算');
console.assert(focusOf(rec(['ppp', 'nn'])).length === 0, '一组都没做满：没有训练重点');
// 统计只读记录自己，不回查动作库：动作库里这个动作没了也照样算
const old = rec(['fff', 'ff']); old.plan.blocks[0].slug = 'gone';
console.assert(focusOf(old).join() === '腿' && countSets(old).full === 5, '记录自带部位，不靠动作标识回查');

// ---- 小结：做满几组（数和拼好的一句）、用时、训练重点。练完那屏的大数字用 full / total ----
console.assert(JSON.stringify(summary(rec(['ffp', 'nn']))) === JSON.stringify({ full: 2, total: 5, sets: '做满 2 组 / 共 5 组', time: '用时 6 分 52 秒', clock: '06:52', kcal: 13, focus: '训练重点：腿' }), '小结（带热量）: ' + JSON.stringify(summary(rec(['ffp', 'nn']))));
// 体重大的算得多：换成 80 公斤，热量跟着变
console.assert(makeRecord(AT, plan, MOVES, { results: ['ff', 'ff'], seconds: 145, finished: true, any: true }, 80).kcal > makeRecord(AT, plan, MOVES, { results: ['ff', 'ff'], seconds: 145, finished: true, any: true }, 50).kcal, '80 公斤算出来的热量比 50 公斤多');
console.assert(summary(rec(['ffn', 'ff'], { seconds: 45 })).time === '用时 45 秒' && summary(rec(['ffn', 'ff'])).focus === '训练重点：腿、胸', '不到一分钟只说秒；并列的重点都写上');
console.assert(summary(rec(['fff', 'ff'], { seconds: 120 })).time === '用时 2 分 0 秒', '整分钟');
console.assert(summary(rec(['ppp', 'pp'])).sets === '做满 0 组 / 共 5 组' && summary(rec(['ppp', 'pp'])).focus === '', '一组都没做满：没有训练重点这一行');

// ---- 存进列表：同一个标识覆盖，新的在后，只留最近 50 条；删一条 ----
const at = (n) => ({ at: n, results: ['f'] });
let list = putRecord(putRecord([], at(1)), at(2));
console.assert(list.map((x) => x.at).join() === '1,2', '新的在后');
const again = putRecord(list, { at: 1, results: ['ff'] });
console.assert(again.length === 2 && again.map((x) => x.at).join() === '1,2' && again[0].results[0] === 'ff', '同一个标识：覆盖旧的，位置不变');
console.assert(list[0].results[0] === 'f', '不改传进来的那张列表');
console.assert(putRecord(null, at(1)).length === 1, '还没有列表也能存');
let many = []; for (let i = 1; i <= MAX_RECORDS + 5; i++) many = putRecord(many, at(i));
console.assert(MAX_RECORDS === 50 && many.length === 50 && many[0].at === 6 && many[49].at === 55, '只留最近 50 条，最早的被挤掉: ' + many.length);
console.assert(dropRecord(list, 1).map((x) => x.at).join() === '2' && dropRecord(list, 9).length === 2 && dropRecord(null, 1).length === 0, '删一条；没有这条就不动');

const constraints = { minutes: 10, gear: false, noJump: true, exclude: ['deadlift'] };
const preserved = makeRecord(AT, { ...plan, constraints, minutes: 10 }, MOVES, { any: true, results: ['ffn', 'nn'], seconds: 60, finished: false });
constraints.exclude.push('push');
console.assert(preserved.plan.constraints.exclude.join() === 'deadlift' && preserved.plan.constraints.noJump && preserved.plan.part === '腿' && preserved.plan.minutes === 10, '复练沿用原排课条件，不引用后续可变的排除表');
console.done('record.test.js');
