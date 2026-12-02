// 状态机自检：node lib/session.test.js
require('./tap.js');
const { createSession } = require('./session.js');
const MOVES = { a: { name: 'A', cue: 'a1' }, b: { name: 'B', cue: 'b1' } };
const plan = { blocks: [{ slug: 'a', sets: 2, workSec: 3, restSec: 2 }, { slug: 'b', sets: 1, workSec: 2, restSec: 1 }] };
const s = createSession(plan, { moves: MOVES });
const ev = [];
ev.push(...s.start());
let t = Date.now();
for (let i = 0; i < 40; i++) { t += 1000; ev.push(...s.tick(t)); if (s.state.done) break; }

const snap = s.snapshot();
console.assert(snap.done, '应在 40 秒内完成');
console.assert(snap.total === 3, '共 3 组');
const announces = ev.filter(e => e.type === 'announce').map(e => e.text);
console.assert(announces.some(a => a.includes('第1组，A')), '应播报第1组A: ' + announces[0]);
console.assert(announces.some(a => a.includes('第2组，A')), '应播报第2组A');
console.assert(announces.some(a => a.includes('第1组，B')), '应播报第1组B');
console.assert(announces.some(a => a.includes('接下来是B')), '休息时应预告下一个');
// 读数发生在 remain 减到 <=5 时: A组3秒→2,1  B组2秒→1  (开始那一秒不读)
const counts = ev.filter(e => e.type === 'count').map(e => e.text);
console.assert(counts.join(',') === '2,1,2,1,1', '读数序列: ' + counts.join(','));
console.assert(announces.at(-1).includes('训练完成'), '最后一条应是完成');

// 暂停/恢复
const p = createSession(plan, { moves: MOVES }); p.start(); let t2 = Date.now();
p.pause(); t2 += 5000; const e1 = p.tick(t2);
console.assert(e1.length === 0 && p.snapshot().remain === 3, '暂停期间不掉秒');
p.resume(); t2 += 1000; p.tick(t2);
console.assert(p.snapshot().remain === 2, '恢复后每秒减 1');

// 切走 100 秒后回来：应直接推进而不是卡死
const q = createSession(plan, { moves: MOVES }); q.start(); let t3 = Date.now();
t3 += 100000; q.tick(t3);
console.assert(q.snapshot().done, '长时间切走应判定完成: ' + JSON.stringify(q.snapshot()));

console.log('session.test.js: all asserts passed');

// 补算多组时只保留最后一条 announce
const z = createSession(plan, { moves: MOVES }); z.start(); let t4 = Date.now();
t4 += 12000; const ez = z.tick(t4);
console.assert(ez.filter(e => e.type === 'announce').length <= 1, '补算只播最后一条: ' + ez.filter(e => e.type === 'announce').length);
console.log('compact check passed');
