// 状态机自检：node lib/session.test.js
require('./tap.js');
const { createSession, trainKey } = require('./session.js');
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
// 口令文案按票逐字对：一组开始「第 N 组，动作名，N 秒」，后面接要点
console.assert(ev[0].text === '第1组，A，3秒。a1', '一组开始的口令: ' + ev[0].text);
console.assert(announces.some(a => a.includes('第1组，A')), '应播报第1组A: ' + announces[0]);
console.assert(announces.some(a => a.includes('第2组，A')), '应播报第2组A');
console.assert(announces.some(a => a.includes('第1组，B')), '应播报第1组B');
console.assert(announces.some(a => a.includes('接下来是B')), '休息时应预告下一个');
// 读数发生在 remain 减到 <=5 时: A组3秒→2,1  B组2秒→1  (开始那一秒不读)
const counts = ev.filter(e => e.type === 'count').map(e => e.text);
console.assert(counts.join(',') === '2,1,2,1,1', '读数序列: ' + counts.join(','));
console.assert(announces.at(-1) === '训练完成，共3组。', '最后一条应是完成: ' + announces.at(-1));

// 暂停/恢复：暂停和继续各发一个事件，页面收到 pause 才停播；暂停期间不掉秒，继续后从暂停点接上
const p = createSession(plan, { moves: MOVES }); p.start(); let t2 = Date.now();
console.assert(p.pause()[0].type === 'pause', '暂停要发 pause 事件');
t2 += 5000; const e1 = p.tick(t2);
console.assert(e1.length === 0 && p.snapshot().remain === 3, '暂停期间不掉秒');
console.assert(p.resume()[0].type === 'resume', '继续要发 resume 事件');
t2 += 1000; p.tick(t2);
console.assert(p.snapshot().remain === 2, '恢复后每秒减 1，从暂停点接上');

// 切走 100 秒后回来：应直接推进而不是卡死
const q = createSession(plan, { moves: MOVES }); q.start(); let t3 = Date.now();
t3 += 100000; q.tick(t3);
console.assert(q.snapshot().done, '长时间切走应判定完成: ' + JSON.stringify(q.snapshot()));

// 补算多组时只保留最后一条 announce
const z = createSession(plan, { moves: MOVES }); z.start(); let t4 = Date.now();
t4 += 12000; const ez = z.tick(t4);
console.assert(ez.filter(e => e.type === 'announce').length <= 1, '补算只播最后一条: ' + ez.filter(e => e.type === 'announce').length);

// 跟练页按键决策（页面和测试用同一份）：镜腿单击 = 暂停/继续，双击 = 退出（回首页，不退出智能体）
console.assert(trainKey('Enter') === 'toggle' && trainKey('Backspace') === 'exit', '单击 = 暂停/继续，双击 = 退出');
// 其余键跟练页不处理（页面也就不拦），前后滑交给系统
for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Whatever']) console.assert(trainKey(k) === null, '跟练页不处理的键: ' + k);

// 放最后：中途打印「全过」的话，后面再有断言失败就自相矛盾
console.log('session.test.js: all asserts passed');
