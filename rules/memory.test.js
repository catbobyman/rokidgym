require('../tests/tap.js');
// 偏好记忆的规则自检：node rules/memory.test.js
// 六项：常用时长、练过什么、等级、有没有哑铃、排除表、动作好感度。规则来自策划案 §5.3，四处没写死的 2026-12-02 小陈定了：
//   练「全身」记成全身一项；7 天没练默认全身；排课页上手选的难度和哑铃算「明确说了」；默认时长取最近 5 次的中位数并取整到 5 分钟。
const { emptyMemory, noteStart, noteDone, bump, skipSignal, setLevel, setDumbbell, notePick, likesOf, usualMinutes, leastTrained, defaults } = require('./memory.js');

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR, NOW = 1800000000000;
// 一套「正好 N 分钟」的方案：N 组，每组 60 秒不休息
const planOf = (part, minutes) => ({ part, blocks: [{ sets: minutes, workSec: 60, restSec: 0 }] });
const start = (mem, part, minutes, at) => noteDone(noteStart(mem, planOf(part, minutes), at), at);   // 开练并练完
const mem = () => JSON.parse(JSON.stringify(emptyMemory()));

// ---- 冷启动：没有记录时 15 分钟、全身、入门、无哑铃 ----
console.assert(JSON.stringify(defaults(emptyMemory(), NOW)) === JSON.stringify({ minutes: 15, part: '全身', level: '入门', dumbbell: false }), '没有记录时的默认');
console.assert(JSON.stringify(emptyMemory()) === JSON.stringify({ sessions: [], signals: [], level: null, dumbbell: null, exclude: { jump: false, lunge: false, slugs: [] } }), '一张空的记忆表');

// ---- 常用时长：最近 5 次开练的时长，取中位数，取整到 5 分钟 ----
let m = mem();
[15, 20, 20, 10, 30].forEach((min, i) => { m = noteStart(m, planOf('胸', min), NOW - (5 - i) * DAY); });
console.assert(usualMinutes(m) === 20 && defaults(m, NOW).minutes === 20, '15、20、20、10、30 的中位数是 20: ' + usualMinutes(m));
m = noteStart(m, planOf('腿', 60), NOW);
console.assert(usualMinutes(m) === 20, '只看最近 5 次，第 6 次的 60 分钟不算: ' + usualMinutes(m));
let ten = mem();
for (let i = 0; i < 10; i++) ten = noteStart(ten, planOf('胸', i < 5 ? 5 : 20), NOW - (10 - i) * MIN);   // 前五次 5 分钟，后五次 20 分钟
console.assert(usualMinutes(ten) === 20, '开练过十次：只有最近五次算数，是 20 而不是全部的 15: ' + usualMinutes(ten));
let m2 = mem(); [5, 8, 9].forEach((min) => { m2 = noteStart(m2, planOf('肩', min), NOW); });
console.assert(usualMinutes(m2) === 10, '5、8、9 的中位数 8 取整到 5 的倍数是 10: ' + usualMinutes(m2));
let m3 = mem(); [15, 20].forEach((min) => { m3 = noteStart(m3, planOf('肩', min), NOW); });
console.assert(usualMinutes(m3) === 20, '两次的中位数 17.5 取整是 20: ' + usualMinutes(m3));
console.assert(usualMinutes(noteStart(mem(), planOf('腹', 90), NOW)) === 60 && usualMinutes(noteStart(mem(), planOf('腹', 2), NOW)) === 5, '夹在 5 到 60 之间');

// ---- 练过什么：练完的才算；默认部位是最近 7 天练得最少的；并列按 全身、肩、胸、腹、腿 ----
let l = start(mem(), '腿', 5, NOW - HOUR);
console.assert(leastTrained(l, NOW) === '全身', '练完一次腿：练得最少的是全身');
l = start(l, '腿', 5, NOW - MIN);
console.assert(leastTrained(l, NOW) === '全身', '连练两次腿，默认部位不是腿: ' + leastTrained(l, NOW));
l = start(l, '全身', 5, NOW);
console.assert(leastTrained(l, NOW) === '肩', '全身也练过一次了，轮到肩: ' + leastTrained(l, NOW));
console.assert(leastTrained(noteStart(mem(), planOf('腿', 5), NOW), NOW) === '全身', '开了练没练完的不算');
let nd = mem(); ['全身', '肩', '胸', '腹'].forEach((p) => { nd = start(nd, p, 5, NOW); });
nd = noteStart(nd, planOf('腿', 5), NOW);                            // 腿开了练，没练完
console.assert(leastTrained(nd, NOW) === '腿', '别的四个部位各练完一次，腿只开练没练完：缺的还是腿: ' + leastTrained(nd, NOW));
console.assert(leastTrained(start(mem(), '腿', 5, NOW - 8 * DAY), NOW) === '全身', '7 天以前的不算');
console.assert(leastTrained(start(mem(), '腿', 5, NOW - 6 * DAY), NOW) === '全身', '7 天以内都算，哪怕是第六天');
let six = mem(); ['肩', '胸', '腹', '腿', '全身'].forEach((p, i) => { six = start(six, p, 5, NOW - i * MIN); });
six = start(six, '腿', 5, NOW); six = start(six, '腿', 5, NOW);
console.assert(leastTrained(six, NOW) === '全身', '腿练了三次、别的各一次，练得最少的是并列里排最前的全身: ' + leastTrained(six, NOW));
console.assert(defaults(l, NOW).part === '肩', '默认部位的取法一样');

// ---- 等级、有没有哑铃：用户明确说了才有，否则入门、无哑铃 ----
console.assert(defaults(setLevel(mem(), '中等'), NOW).level === '中等' && defaults(setDumbbell(mem(), true), NOW).dumbbell === true, '说了就记');
console.assert(defaults(setLevel(mem(), '中等'), NOW).dumbbell === false && defaults(setDumbbell(mem(), true), NOW).level === '入门', '各记各的，互不影响');
let p = mem();
p = notePick(p, { level: '进阶' }); p = notePick(p, { dumbbell: true }); p = notePick(p, { minutes: 25 });
console.assert(p.level === '进阶' && p.dumbbell === true, '在排课页选了难度、哑铃，都记下来');
console.assert(p.sessions.length === 0 && p.signals.length === 0, '在排课页选时长不记任何东西（时长有专门的算法）');
console.assert(emptyMemory().level === null && emptyMemory().dumbbell === null, '不改原来那张表');

// ---- 动作好感度：练中跳过 −1；点名要 +2、主动加入 +1、换掉删掉 −1；只看最近 10 次训练 ----
console.assert(skipSignal({ phase: 'work', paused: false, done: false, slug: 'push-up' }) === 'push-up', '训练中跳过：这个动作扣分');
console.assert(skipSignal({ phase: 'rest', paused: false, done: false, slug: 'push-up' }) === null, '跳过休息：不扣分');
console.assert(skipSignal({ phase: 'work', paused: true, done: false, slug: 'push-up' }) === null && skipSignal({ phase: 'done', done: true, slug: 'x' }) === null, '暂停时、做完后没有跳过');
let k = bump(bump(bump(mem(), 'push-up', 2, NOW), 'push-up', 1, NOW), 'push-up', -1, NOW);
console.assert(likesOf(k)['push-up'] === 2 && likesOf(k)['crunches'] === undefined, '同一个动作的分数累加，没记过的没有分数: ' + JSON.stringify(likesOf(k)));
k = bump(bump(k, 'crunches', -1, NOW), 'crunches', -1, NOW);
console.assert(likesOf(k).crunches === -2, '负分也累加');
let old = bump(mem(), 'push-up', -1, NOW - 100 * DAY);                   // 很久以前跳过过一次
for (let i = 9; i > 0; i--) old = noteStart(old, planOf('胸', 5), NOW - i * HOUR);   // 之后开练 9 次
console.assert(likesOf(old)['push-up'] === -1, '才 9 次训练，以前的信号还算');
old = noteStart(old, planOf('胸', 5), NOW);                                // 第 10 次
console.assert(!likesOf(old)['push-up'], '第 10 次以后，10 次训练之前的信号淡出: ' + JSON.stringify(likesOf(old)));
let recent = bump(mem(), 'crunches', -1, NOW - 5 * HOUR);
for (let i = 10; i > 0; i--) recent = noteStart(recent, planOf('胸', 5), NOW - i * HOUR);
console.assert(likesOf(recent).crunches === -1, '10 次训练之内的信号还在');
console.assert(likesOf(mem())['push-up'] === undefined, '没有信号就没有分数');

// ---- 只存规则和计数，不存别的话 ----
const KEYS = { sessions: 1, signals: 1, level: 1, dumbbell: 1, exclude: 1 };
const full = bump(setDumbbell(setLevel(start(mem(), '胸', 20, NOW), '中等'), false), 'push-up', -1, NOW);
console.assert(Object.keys(full).every((k) => KEYS[k]) && Object.keys(full.sessions[0]).sort().join() === 'at,done,minutes,part' && Object.keys(full.signals[0]).sort().join() === 'at,delta,slug', '表里只有这几样字段，没有可以放原话的地方: ' + JSON.stringify(full));
console.assert(JSON.stringify(full).indexOf('膝盖') < 0, '不存健康信息原话');

// ---- 还没有记忆表（本机里什么都没存）时，直接当一张空表用 ----
console.assert(defaults(null, NOW).minutes === 15 && defaults(null, NOW).part === '全身', '没有表：默认值就是冷启动那套');
console.assert(noteStart(null, planOf('胸', 20), NOW).sessions.length === 1 && noteDone(null, NOW).sessions.length === 0 && bump(null, 'push-up', -1, NOW).signals.length === 1, '没有表也能直接记');
console.assert(likesOf(null)['push-up'] === undefined && usualMinutes(null) === 15 && leastTrained(null, NOW) === '全身', '没有表：时长、部位、好感度都是空的');

console.done('memory.test.js');
