require('../tests/tap.js');
// 偏好记忆的规则自检：node rules/memory.test.js
// 六项：常用时长、练过什么、等级、有没有器械、排除表、动作好感度。规则来自策划案 §5.3。
// 常用时长、练过什么不存在记忆表里，从训练记录里数（票 24，docs/adr/0005）；表里只存等级、器械、排除表、好感度的加减。
// 2026-12-02 小陈定的：7 天没练默认全身；排课页上手选的难度和器械算「明确说了」；默认时长取最近 5 次的中位数并取整到 5 分钟。
// 2026-12-06：练过什么按做满的组数比，算到动作的部位上，不看那次练完没有。
const { emptyMemory, bump, skipSignal, setLevel, setGear, notePick, likesOf, usualMinutes, trainedSets, leastTrained, defaults } = require('./memory.js');
const { dropRecord } = require('./record.js');

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR, NOW = 1800000000000;
// 一条训练记录：一个动作、练 part、方案正好 minutes 分钟（minutes 组，每组 60 秒不休息），做满了 full 组
const rec = (at, part, minutes, full = minutes) => ({ at, seconds: full * 60, finished: full === minutes,
  plan: { id: 'x', name: 'x', blocks: [{ slug: 's', name: 's', part, sets: minutes, workSec: 60, restSec: 0 }] }, results: ['f'.repeat(full) + 'n'.repeat(minutes - full)] });
const mem = () => JSON.parse(JSON.stringify(emptyMemory()));

// ---- 冷启动：没有记录时 15 分钟、全身、入门、无器械 ----
console.assert(JSON.stringify(defaults(emptyMemory(), [], NOW)) === JSON.stringify({ minutes: 15, part: '全身', level: '入门', gear: false }), '没有记录时的默认');
console.assert(JSON.stringify(emptyMemory()) === JSON.stringify({ signals: [], level: null, gear: null, exclude: { jump: false, lunge: false, slugs: [] } }), '一张空的记忆表：里面没有训练流水');

// ---- 常用时长：最近 5 条训练记录的方案时长，取中位数，取整到 5 分钟 ----
let rs = [15, 20, 20, 10, 30].map((min, i) => rec(NOW - (5 - i) * DAY, '胸', min));
console.assert(usualMinutes(rs) === 20 && defaults(mem(), rs, NOW).minutes === 20, '15、20、20、10、30 的中位数是 20: ' + usualMinutes(rs));
console.assert(usualMinutes(rs.concat([rec(NOW, '腿', 60)])) === 20, '只看最近 5 条，再加一条 60 分钟，最早的 15 被挤出去，中位数还是 20');
const ten = []; for (let i = 0; i < 10; i++) ten.push(rec(NOW - (10 - i) * MIN, '胸', i < 5 ? 5 : 20));   // 前五次 5 分钟，后五次 20 分钟
console.assert(usualMinutes(ten) === 20, '练过十次：只有最近五次算数，是 20 而不是全部的 15: ' + usualMinutes(ten));
console.assert(usualMinutes([5, 8, 9].map((m) => rec(NOW, '肩臂', m))) === 10, '5、8、9 的中位数 8 取整到 5 的倍数是 10');
console.assert(usualMinutes([15, 20].map((m) => rec(NOW, '肩臂', m))) === 20, '两次的中位数 17.5 取整是 20');
console.assert(usualMinutes([rec(NOW, '腹', 90)]) === 60 && usualMinutes([rec(NOW, '腹', 2)]) === 5, '夹在 5 到 60 之间');
console.assert(usualMinutes([rec(NOW, '胸', 20, 1)]) === 20, '看的是方案的时长，不是实际做了多久：20 分钟的方案做满 1 组就退出，也算一次 20 分钟');

// ---- 练过什么：每个做满的组算到动作的部位上；默认部位是最近 7 天做满组数最少的；并列按名单顺序（全身、胸、背、肩臂、腿、腹、拉伸）----
let l = [rec(NOW - HOUR, '腿', 5)];
console.assert(leastTrained(l, NOW) === '全身', '练过腿：练得最少的是全身');
l = l.concat([rec(NOW - MIN, '腿', 5)]);
console.assert(leastTrained(l, NOW) === '全身', '连练两次腿，默认部位不是腿: ' + leastTrained(l, NOW));
l = l.concat([rec(NOW, '全身', 5)]);
console.assert(leastTrained(l, NOW) === '胸' && defaults(mem(), l, NOW).part === '胸', '全身也练过了，轮到名单上的下一个（胸）: ' + leastTrained(l, NOW));
const six = ['全身', '胸', '背', '肩臂', '腹', '拉伸'].map((p) => rec(NOW, p, 5));
console.assert(leastTrained(six.concat([rec(NOW, '腿', 5, 0)]), NOW) === '腿', '腿那次一组都没做满：不算练过，缺的还是腿');
console.assert(leastTrained(six.concat([rec(NOW, '腿', 9, 2)]), NOW) === '腿', '腿那次没练完，但做满了 2 组：算 2 组，比别的部位的 5 组少，默认还是腿');
console.assert(JSON.stringify(trainedSets(six.concat([rec(NOW, '腿', 9, 2)]), NOW)) === JSON.stringify({ 全身: 5, 胸: 5, 背: 5, 肩臂: 5, 腹: 5, 拉伸: 5, 腿: 2 }), '没练完的那次，做满的 2 组照样算: ' + JSON.stringify(trainedSets(six.concat([rec(NOW, '腿', 9, 2)]), NOW)));
// 按组数比，不按次数比：肩臂练了两次共 4 组，腿练了一次 9 组，别的各一次 5 组 → 最少的是肩臂
const bySets = [rec(NOW, '全身', 5), rec(NOW, '肩臂', 2), rec(NOW, '肩臂', 2), rec(NOW, '胸', 5), rec(NOW, '背', 5), rec(NOW, '腹', 5), rec(NOW, '拉伸', 5), rec(NOW, '腿', 9)];
console.assert(leastTrained(bySets, NOW) === '肩臂', '按做满的组数比，不按练了几次比: ' + leastTrained(bySets, NOW));
console.assert(leastTrained([rec(NOW - 8 * DAY, '全身', 5)], NOW) === '全身', '7 天以前的不算');
console.assert(leastTrained([rec(NOW - 6 * DAY, '全身', 5)], NOW) === '胸', '7 天以内都算，哪怕是第六天');
// 一套方案里有两个部位的动作：各算各的，不看方案叫什么
const mixed = { at: NOW, seconds: 0, finished: true, plan: { id: 'm', name: '全身入门', blocks: [
  { slug: 'a', name: 'a', part: '腿', sets: 2, workSec: 30, restSec: 0 }, { slug: 'b', name: 'b', part: '胸', sets: 3, workSec: 30, restSec: 0 }] }, results: ['ff', 'ffp'] };
console.assert(JSON.stringify(trainedSets([mixed], NOW)) === JSON.stringify({ 腿: 2, 胸: 2 }), '按动作的部位算，方案叫「全身」也不算到全身上: ' + JSON.stringify(trainedSets([mixed], NOW)));
// 删掉一条训练记录，由它数出来的跟着变
const before = [rec(NOW - DAY, '全身', 5), rec(NOW, '全身', 30)];
console.assert(defaults(mem(), before, NOW).part === '胸' && usualMinutes(before) === 20, '删之前：全身练过，时长是 5 和 30 的中位数取整');
const after = dropRecord(dropRecord(before, NOW), NOW - DAY);
console.assert(defaults(mem(), after, NOW).part === '全身' && usualMinutes(after) === 15, '两条都删掉：回到没有记录时的默认');
console.assert(usualMinutes(dropRecord(before, NOW)) === 5 && leastTrained(dropRecord(before, NOW), NOW) === '胸', '只删一条：按剩下的那条重算');

// ---- 等级、有没有器械：用户明确说了才有，否则入门、无器械 ----
console.assert(defaults(setLevel(mem(), '中等'), [], NOW).level === '中等' && defaults(setGear(mem(), true), [], NOW).gear === true, '说了就记');
console.assert(defaults(setLevel(mem(), '中等'), [], NOW).gear === false && defaults(setGear(mem(), true), [], NOW).level === '入门', '各记各的，互不影响');
let p = mem();
p = notePick(p, { level: '进阶' }); p = notePick(p, { gear: true }); p = notePick(p, { minutes: 25 });
console.assert(p.level === '进阶' && p.gear === true, '在排课页选了难度、器械，都记下来');
console.assert(p.signals.length === 0 && Object.keys(p).sort().join() === 'exclude,gear,level,signals', '在排课页选时长不记任何东西（时长有专门的算法）');
console.assert(emptyMemory().level === null && emptyMemory().gear === null, '不改原来那张表');

// ---- 动作好感度：练中跳过 −1；点名要 +2、主动加入 +1、换掉删掉 −1；只看最近 10 次训练 ----
console.assert(skipSignal({ phase: 'work', paused: false, done: false, slug: 'push-up' }) === 'push-up', '训练中跳过：这个动作扣分');
console.assert(skipSignal({ phase: 'rest', paused: false, done: false, slug: 'push-up' }) === null, '跳过休息：不扣分');
console.assert(skipSignal({ phase: 'work', paused: true, done: false, slug: 'push-up' }) === null && skipSignal({ phase: 'done', done: true, slug: 'x' }) === null, '暂停时、做完后没有跳过');
let k = bump(bump(bump(mem(), 'push-up', 2, NOW), 'push-up', 1, NOW), 'push-up', -1, NOW);
console.assert(likesOf(k, [])['push-up'] === 2 && likesOf(k, [])['crunches'] === undefined, '同一个动作的分数累加，没记过的没有分数: ' + JSON.stringify(likesOf(k, [])));
k = bump(bump(k, 'crunches', -1, NOW), 'crunches', -1, NOW);
console.assert(likesOf(k, []).crunches === -2, '负分也累加');
const old = bump(mem(), 'push-up', -1, NOW - 100 * DAY);                   // 很久以前跳过过一次
const nine = []; for (let i = 9; i > 0; i--) nine.push(rec(NOW - i * HOUR, '胸', 5));   // 之后练了 9 次
console.assert(likesOf(old, nine)['push-up'] === -1, '才 9 次训练，以前的信号还算');
console.assert(!likesOf(old, nine.concat([rec(NOW, '胸', 5)]))['push-up'], '第 10 次以后，10 次训练之前的信号淡出');
const recent = bump(mem(), 'crunches', -1, NOW - 5 * HOUR);
const tenRecs = []; for (let i = 10; i > 0; i--) tenRecs.push(rec(NOW - i * HOUR, '胸', 5));
console.assert(likesOf(recent, tenRecs).crunches === -1, '10 次训练之内的信号还在');
console.assert(likesOf(mem(), [])['push-up'] === undefined, '没有信号就没有分数');

// ---- 只存规则和计数，不存别的话 ----
const KEYS = { signals: 1, level: 1, gear: 1, exclude: 1 };
const full = bump(setGear(setLevel(mem(), '中等'), false), 'push-up', -1, NOW);
console.assert(Object.keys(full).every((k) => KEYS[k]) && Object.keys(full).length === 4 && Object.keys(full.signals[0]).sort().join() === 'at,delta,slug', '表里只有这几样字段，没有可以放原话的地方: ' + JSON.stringify(full));
console.assert(JSON.stringify(full).indexOf('膝盖') < 0, '不存健康信息原话');
// 票 24 之前存下的表里还带着开练流水 sessions，「器械」那一项以前叫 dumbbell：读到都当没有，再存的时候它们就不在了
const legacy = { sessions: [{ at: 1, part: '胸', minutes: 20, done: true }], signals: [], level: '中等', dumbbell: true, exclude: { jump: false, lunge: false, slugs: [] } };
console.assert(bump(legacy, 'x', -1, NOW).sessions === undefined && setLevel(legacy, '进阶').sessions === undefined && notePick(legacy, { minutes: 5 }).sessions === undefined, '旧表里的流水不带进新表');
console.assert(bump(legacy, 'x', -1, NOW).dumbbell === undefined && defaults(legacy, [], NOW).gear === false, '旧表里的 dumbbell 不带进新表，也不当成有器械');
console.assert(defaults(legacy, [], NOW).minutes === 15 && defaults(legacy, [], NOW).level === '中等' && legacy.sessions.length === 1, '旧流水不再算时长；等级照旧；传进来的那张表不改');

// ---- 还没有记忆表、还没有训练记录（本机里什么都没存）时，直接当空的用 ----
console.assert(defaults(null, null, NOW).minutes === 15 && defaults(null, null, NOW).part === '全身', '都没有：默认值就是冷启动那套');
console.assert(bump(null, 'push-up', -1, NOW).signals.length === 1, '没有表也能直接记');
console.assert(likesOf(null, null)['push-up'] === undefined && usualMinutes(null) === 15 && leastTrained(null, NOW) === '全身', '都没有：时长、部位、好感度都是空的');

console.done('memory.test.js');
