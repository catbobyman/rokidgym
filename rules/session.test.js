// 跟练会话自检：node rules/session.test.js
require('../tests/tap.js');
const { createSession, trainKey } = require('./session.js');
const MOVES = { a: { name: 'A', cue: 'a1，后面的长要领不读' }, b: { name: 'B', cue: 'b1' } };
const FINAL = '最后一组了，加油。';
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
// 每组报动作名；首次才念短要领，整套最后一组才加油
console.assert(ev[0].text === '第1组，A，3秒。a1', '首次只读短要领: ' + ev[0].text);
console.assert(announces.includes('第2组，A，3秒。'), '第二组报动作名，不重复要领，也不是整套最后一组');
console.assert(announces.filter(a => a.includes(FINAL)).length === 1 && announces.some(a => a.startsWith('第1组，B，2秒。') && a.includes('b1') && a.includes(FINAL)), '只在整套最后一组加油: ' + JSON.stringify(announces));
console.assert(announces.some(a => a.includes('接下来是B')), '休息时应预告下一个');
// 读数发生在 remain 减到 <=3 时: A组3秒→2,1  B组2秒→1  (开始那一秒不读)
const counts = ev.filter(e => e.type === 'count').map(e => e.text);
console.assert(counts.join(',') === '2,1,2,1,1', '读数序列: ' + counts.join(','));
console.assert(announces.at(-1) === '训练完成，共3组。', '最后一条应是完成: ' + announces.at(-1));

// 暂停/恢复：暂停和继续各发一个事件，页面收到 pause 才停播；暂停期间不掉秒，继续后从暂停点接上
const p = createSession(plan, { moves: MOVES }); p.start(); let t2 = Date.now();
console.assert(p.pause()[0].type === 'pause', '暂停要发 pause 事件');
t2 += 5000; const e1 = p.tick(t2);
console.assert(e1.length === 0 && p.snapshot().remain === 3, '暂停期间不掉秒');
console.assert(p.resume(t2)[0].type === 'resume', '继续要发 resume 事件');   // 传入模拟时钟，不依赖真实时间，测试才稳定
t2 += 1000; p.tick(t2);
console.assert(p.snapshot().remain === 2, '恢复后每秒减 1，从暂停点接上');

// 切走 100 秒后回来：应直接推进而不是卡死
const q = createSession(plan, { moves: MOVES }); q.start(); let t3 = Date.now();
t3 += 100000; q.tick(t3);
console.assert(q.snapshot().done, '长时间切走应判定完成: ' + JSON.stringify(q.snapshot()));

// 跨过多个状态补算到完成：不读旧读数，也不念已经做完的最后一组
const z = createSession(plan, { moves: MOVES }); z.start(); let t4 = Date.now();
t4 += 12000; const ez = z.tick(t4);
console.assert(ez.length === 1 && ez[0].type === 'announce' && ez[0].text === '训练完成，共3组。', '补算到完成只播完成口令: ' + JSON.stringify(ez));

// 工作最后三秒读数；休息到 15 秒才读最后三秒，不改变状态切换的时点
for (const restSec of [14, 15]) {
  const timer = createSession({ blocks: [{ slug: 'a', sets: 2, workSec: 6, restSec }] }, { moves: MOVES });
  timer.start(); let time = Date.now();
  const countAt = () => timer.tick(time += 1000).filter(e => e.type === 'count').map(e => e.text);
  const work = Array.from({ length: 6 }, countAt).flat();
  const rest = Array.from({ length: restSec }, countAt).flat();
  console.assert(work.join() === '3,2,1' && rest.join() === (restSec === 15 ? '3,2,1' : '') && timer.snapshot().remain === 6, '工作和休息的读数不改变计时: ' + JSON.stringify({ work, rest }));
}

// ---- 跟练页的三个操作（页面和测试用同一份决策）：单击 = 暂停/继续，向前滑 = 跳过，向后滑 = 倒退，双击 = 退出 ----
const W = { phase: 'work', paused: false }, R = { phase: 'rest', paused: false };
console.assert(trainKey(W, 'Enter') === 'toggle' && trainKey(R, 'Enter') === 'skip', '训练中单击 = 暂停；休息里单击 = 结束休息（照原型：单击做的是亮框的那个按钮）');
console.assert(trainKey({ phase: 'work', paused: true }, 'Enter') === 'toggle', '暂停中单击 = 继续');
console.assert(trainKey(W, 'ArrowUp') === 'skip' && trainKey(R, 'ArrowUp') === 'skip', '向前滑 = 跳过（训练中跳过这一组，休息中跳过休息）');
console.assert(trainKey(W, 'ArrowDown') === 'back' && trainKey(R, 'ArrowDown') === 'back', '向后滑 = 倒退');
console.assert(trainKey(W, 'Backspace') === 'exit' && trainKey(R, 'Backspace') === 'exit', '双击 = 退出');
for (const phase of ['work', 'rest']) {
  const paused = { phase, paused: true };
  console.assert(trainKey(paused, 'Enter') === 'toggle' && trainKey(paused, 'Backspace') === 'exit', '暂停中单击继续、双击退出: ' + phase);
  console.assert(['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].every(k => trainKey(paused, k) === null), '暂停中不靠滑动跳过或倒退: ' + phase);
}
const D = { phase: 'done', done: true, paused: false };
console.assert(trainKey(D, 'Enter') === 'exit' && trainKey(D, 'Enter', 1) === 'history', '练完：单击进选中的那行（完成 / 查看记录）');
console.assert(trainKey(D, 'ArrowUp') === 'next' && trainKey(D, 'ArrowDown') === 'prev' && trainKey(D, 'Backspace') === 'exit', '练完：前后滑在两行之间换，双击 = 完成');
console.assert([W, R, D].map(s => trainKey(s, 'ArrowRight')).join() === 'skip,skip,next' && [W, R, D].map(s => trainKey(s, 'ArrowLeft')).join() === 'back,back,prev', '横向键也识别为相同的镜腿滑动');
console.assert(trainKey(W, 'Whatever') === null, '跟练页不处理其他键');

// ---- 跳过休息 ----
const k = createSession(plan, { moves: MOVES }); k.start(); let t5 = Date.now();
for (let i = 0; i < 3; i++) { t5 += 1000; k.tick(t5); }          // 第 1 组做完，进入休息
console.assert(k.snapshot().phase === 'rest' && k.snapshot().remain === 2, '第 1 组 3 秒后进入休息，休息 2 秒');
t5 += 1000; k.tick(t5);
console.assert(k.snapshot().remain === 1, '休息过了 1 秒，还剩 1 秒');
t5 += 30000;                                                    // 假设这 30 秒里定时器没跑（页面被切走），用户一回来就向前滑
const ek = k.skip(t5);
console.assert(k.snapshot().phase === 'work' && k.snapshot().remain === 3 && k.snapshot().set === 2, '休息时跳过：立刻开始下一组，计时回到 3 秒');
console.assert(ek.length === 1 && ek[0].type === 'announce' && ek[0].text === '第2组，A，3秒。', '跳过时播下一组的开始口令，不重复要领: ' + JSON.stringify(ek));
t5 += 1000; k.tick(t5);
console.assert(k.snapshot().remain === 2 && k.snapshot().set === 2, '跳过之后下一组每秒减 1；跳过之前积压的时间不会算到新的一组头上: ' + JSON.stringify(k.snapshot()));

// ---- 跳过当前这一组 ----
const w = createSession(plan, { moves: MOVES }); w.start(); let tw = Date.now();
tw += 1000; w.tick(tw);
const ew = w.skip(tw);
console.assert(w.snapshot().phase === 'rest' && w.snapshot().remain === 2 && w.snapshot().doneSets === 1, '训练中向前滑：这一组不做了，进入休息，进度算它完成');
console.assert(ew.length === 1 && ew[0].text === '休息2秒。接下来是下一组A', '跳过这一组时播休息预告: ' + JSON.stringify(ew));
tw += 1000; w.tick(tw);
console.assert(w.snapshot().remain === 1, '跳进来的休息每秒减 1');
// 最后一组向前滑：直接完成
const w2 = createSession(plan, { moves: MOVES }); w2.start(); let tw2 = Date.now();
for (let i = 0; i < 10 && !w2.state.done; i++) { tw2 += 1000; w2.tick(tw2); }
console.assert(w2.snapshot().phase === 'work' && w2.snapshot().block === 1, '走到最后一个动作的第 1 组: ' + JSON.stringify(w2.snapshot().phase));
const ew2 = w2.skip(tw2);
console.assert(w2.snapshot().done && ew2.length === 1 && ew2[0].text === '训练完成，共2组。', '最后一组向前滑 = 直接完成，口令里只数做满的 2 组: ' + JSON.stringify(ew2));
// 暂停时不能跳
const kp = createSession(plan, { moves: MOVES }); kp.start();
kp.pause();
console.assert(kp.skip().length === 0 && kp.snapshot().phase === 'work' && kp.snapshot().paused, '暂停中不能跳过');

// ---- 倒退 ----
// 休息中向后滑：重做刚做完的那一组
const b1 = createSession(plan, { moves: MOVES }); b1.start(); let tb = Date.now();
for (let i = 0; i < 3; i++) { tb += 1000; b1.tick(tb); }
console.assert(b1.snapshot().phase === 'rest' && b1.snapshot().doneSets === 1, '先进入第 1 组后的休息');
tb += 30000;                                                    // 假设这 30 秒里定时器没跑（页面被切走），用户一回来就向后滑
const eb1 = b1.back(tb);
console.assert(b1.snapshot().phase === 'work' && b1.snapshot().set === 1 && b1.snapshot().remain === 3 && b1.snapshot().doneSets === 0, '休息中向后滑：回到刚做完的那一组，从头做，进度退回去');
console.assert(eb1.length === 1 && eb1[0].text === '第1组，A，3秒。', '倒退时播这一组的开始口令，不重复要领: ' + JSON.stringify(eb1));
tb += 1000; b1.tick(tb);
console.assert(b1.snapshot().remain === 2, '倒退回来的这一组每秒减 1；倒退之前积压的时间不会算到它头上');
// 训练中向后滑：回到上一组，从头做（跨动作也一样）
const b2 = createSession(plan, { moves: MOVES }); b2.start(); let tb2 = Date.now();
for (let i = 0; i < 6 && !b2.state.done; i++) { tb2 += 1000; b2.tick(tb2); }   // 3 + 休 2 + 1：第 2 组做了 1 秒
console.assert(b2.snapshot().set === 2 && b2.snapshot().phase === 'work', '正在做第 2 组');
b2.back(tb2);
console.assert(b2.snapshot().set === 1 && b2.snapshot().phase === 'work' && b2.snapshot().remain === 3 && b2.snapshot().doneSets === 0, '训练中向后滑：回到上一组从头做');
tb2 += 1000; b2.tick(tb2);
console.assert(b2.snapshot().remain === 2, '倒退回来的这一组每秒减 1，之前的时间不算到它头上');
// 第 1 组向后滑：没有上一组，什么都不发生
const b3 = createSession(plan, { moves: MOVES }); b3.start();
console.assert(b3.back().length === 0 && b3.snapshot().set === 1 && b3.snapshot().phase === 'work' && b3.snapshot().remain === 3, '第 1 组向后滑：没有上一组，什么都不发生');
// 跨动作：在做 B 的第 1 组时向后滑，回到 A 的最后一组
const b4 = createSession(plan, { moves: MOVES }); b4.start(); let tb4 = Date.now();
for (let i = 0; i < 11 && !b4.state.done; i++) { tb4 += 1000; b4.tick(tb4); }   // 10 秒后进入 B
console.assert(b4.snapshot().block === 1 && b4.snapshot().phase === 'work', '正在做 B: ' + JSON.stringify([b4.snapshot().block, b4.snapshot().phase]));
b4.back(tb4);
console.assert(b4.snapshot().block === 0 && b4.snapshot().set === 2 && b4.snapshot().phase === 'work', '做 B 时向后滑：回到 A 的最后一组');
// 暂停时不能倒退
const b5 = createSession(plan, { moves: MOVES }); b5.start(); b5.pause();
console.assert(b5.back().length === 0 && b5.snapshot().paused, '暂停中不能倒退');

// ---- 最后一组做完直接完成，不再休息 ----
const f = createSession(plan, { moves: MOVES }); f.start(); let t7 = Date.now(); const fev = []; let prev = 'work';
for (let i = 0; i < 40 && !f.state.done; i++) { prev = f.state.phase; t7 += 1000; const e = f.tick(t7); fev.push(...e); }
console.assert(prev === 'work', '结束前一刻一定在训练态，不能是从休息里结束的: ' + prev);
const fa = fev.filter(e => e.type === 'announce').map(e => e.text);
console.assert(!fa.some(a => a.includes('最后一个动作完成')), '最后一组之后没有休息，也就没有「最后一个动作完成」这句');
console.assert(fa.at(-1) === '训练完成，共3组。', '最后一组做完直接播完成: ' + fa.at(-1));
// 完成之后跳过、倒退、计时都什么都不做
console.assert(f.skip().length === 0 && f.back().length === 0 && f.tick(t7 + 5000).length === 0 && f.snapshot().done, '完成之后不再响应');

// ---- 休息预告的句式（票里逐字规定）----
const r = createSession(plan, { moves: MOVES }); r.start(); let t8 = Date.now(); const rev = [];
for (let i = 0; i < 3; i++) { t8 += 1000; rev.push(...r.tick(t8)); }
console.assert(rev.some(e => e.text === '休息2秒。接下来是下一组A'), '两组之间的休息预告: ' + JSON.stringify(rev));
for (let i = 0; i < 6; i++) { t8 += 1000; rev.push(...r.tick(t8)); }     // 休 2 + 第 2 组 3 秒 → 进入换动作的休息
console.assert(rev.some(e => e.text === '休息2秒。接下来是B'), '换动作的休息预告: ' + JSON.stringify(rev.slice(-3)));

// ---- 这次的结局：每一组的结果（f 做满，p 未做满，n 没做）、走过的秒数、是否走到了最后一组 ----
// 方案：A 两组（做 3 秒休 2 秒），B 一组（做 2 秒）。全程 3+2+3+2+2 = 12 秒
const run = (steps) => {                          // steps：数字 = 过几秒；字符串 = 调会话的那个操作
  const x = createSession(plan, { moves: MOVES }); x.start(); let tx = Date.now();
  for (const st of steps) { if (typeof st === 'number') for (let i = 0; i < st; i++) { tx += 1000; x.tick(tx); } else x[st](tx); }
  return x.outcome();
};
const res = (steps) => run(steps).results.join(' ');
console.assert(res([12]) === 'ff f' && run([12]).finished === true && run([12]).seconds === 12 && run([12]).any === true, '倒计时都走到 0：每组做满，走到了最后，用了 12 秒: ' + JSON.stringify(run([12])));
console.assert(res([1]) === 'pn n' && run([1]).any === false && run([1]).finished === false, '第一组做到一半就停：这一组未做满，后面没做；还没有哪一组结束过: ' + JSON.stringify(run([1])));
console.assert(res([1, 'skip']) === 'pn n' && run([1, 'skip']).any === true, '训练中向前滑跳过：未做满；这一组算结束过');
console.assert(res([3]) === 'fn n' && res([3, 'skip']) === 'fp n', '休息中跳过休息：刚做满的那组不变；下一组已经开始，这时停下它是未做满: ' + res([3, 'skip']));
console.assert(res([3, 'back']) === 'pn n' && run([3, 'back']).any === true, '休息中向后滑重做，做到一半停：只留最后一次，未做满: ' + res([3, 'back']));
console.assert(res([3, 'back', 3]) === 'fn n', '重做的这次做满了：做满');
console.assert(res([6, 'back']) === 'pn n', '训练中向后滑回到上一组：离开的那组改回没做，上一组重做到一半是未做满: ' + res([6, 'back']));
console.assert(res([6, 'back', 3, 2, 3]) === 'ff n', '回去重做以后两组又都做满');
console.assert(res([3, 2, 1, 'skip', 'back', 'back']) === 'pn n', '第 2 组跳过后倒回去重做，再倒回第 1 组：第 2 组改回没做: ' + res([3, 2, 1, 'skip', 'back', 'back']));
console.assert(res([100]) === 'ff f' && run([100]).seconds === 12, '页面切走 100 秒回来：补算走完的每一组都是做满；练完以后的时间不算: ' + run([100]).seconds);
console.assert(res([10, 'skip']) === 'ff p' && run([10, 'skip']).finished === true, '最后一组向前滑：未做满，但走到了最后');
console.assert(res([11]) === 'ff p' && run([11]).finished === false, '最后一组做到一半停：未做满，没走到最后');
console.assert(run([1, 'pause', 30, 'resume', 1]).seconds === 2, '暂停的时间不算进用了多久: ' + run([1, 'pause', 30, 'resume', 1]).seconds);
const full2 = createSession(plan, { moves: MOVES }); full2.start(); let tf = Date.now(); const fe = [];
tf += 1000; full2.tick(tf); full2.skip(tf);                                   // 第 1 组跳过
for (let i = 0; i < 20 && !full2.state.done; i++) { tf += 1000; fe.push(...full2.tick(tf)); }
console.assert(fe.filter(e => e.type === 'announce').at(-1).text === '训练完成，共2组。', '完成的口令只数做满的组: ' + JSON.stringify(fe.at(-1)));

// ---- 跳到下一个动作：训练时只把在做的组记成未做满，休息一次再开下一动作 ----
const jumpPlan = { blocks: [{ ...plan.blocks[0], sets: 3 }, plan.blocks[1]] };
const jump = createSession(jumpPlan, { moves: MOVES }); jump.start(); const jumpTime = jump.state.lastTick;
jump.tick(jumpTime + 6000); // 第一组做满，第二组做了 1 秒，第三组没开始
console.assert(jump.hasNextExercise(), 'A 后面还有另一个动作');
const jumpEvents = jump.nextExercise(jumpTime + 6000);
console.assert(jump.snapshot().phase === 'rest' && jump.snapshot().remain === 2 && jump.snapshot().doneSets === 2 && jump.outcome().results.join() === 'fpn,n', '这次只结束正在做的组，已经做满和没做的组原样保留');
console.assert(jumpEvents.length === 1 && jumpEvents[0].text === '休息2秒。接下来是B', '休息只预告真正要做的下一动作');
jump.tick(jumpTime + 8000);
console.assert(jump.snapshot().phase === 'work' && jump.snapshot().slug === 'b' && jump.snapshot().set === 1 && jump.snapshot().doneSets === 2, '一次休息后开始 B 的第 1 组，没有把 A 没做的组算进去');

// 相邻两轮动作即使同名，也是分开的；没有休息则马上开始下一动作。
const repeat = createSession({ blocks: [null, null].map(side => ({ ...plan.blocks[0], side, restSec: 0 })) }, { moves: MOVES });
repeat.start(); const repeatTime = repeat.state.lastTick;
console.assert(repeat.hasNextExercise() && !repeat.canSwitchSide(), '同名而没有有效侧别的下一段算独立动作，不能换边');
repeat.nextExercise(repeatTime);
console.assert(repeat.snapshot().block === 1 && repeat.snapshot().phase === 'work' && repeat.snapshot().set === 1 && repeat.outcome().results[0] === 'pn', '零休息直接去下一轮，不会越过连续的同名动作');
const checkNoJump = (session, now) => {
  const before = JSON.stringify([session.snapshot(), session.outcome(), session.state.lastTick]);
  console.assert(!session.hasNextExercise() && !session.canSwitchSide() && session.nextExercise(now).length === 0 && session.switchSide(now).length === 0 && JSON.stringify([session.snapshot(), session.outcome(), session.state.lastTick]) === before, '没有可到达的目标，两个操作都不改变任何状态: ' + session.snapshot().phase);
};
checkNoJump(repeat, repeatTime + 100);

// 已在休息时只改目标，保留休息的时间和做满记录；暂停不会因跳动作自动解除。
const restJump = createSession(jumpPlan, { moves: MOVES }); restJump.start(); const restJumpTime = restJump.state.lastTick;
restJump.tick(restJumpTime + 4000);
restJump.nextExercise(restJumpTime + 4900);
restJump.tick(restJumpTime + 5000);
console.assert(restJump.snapshot().slug === 'b' && restJump.outcome().results[0] === 'fnn', '休息中的跳动作不延长休息，也不改刚做满的组');
const pauseJump = createSession(jumpPlan, { moves: MOVES }); pauseJump.start(); const pauseJumpTime = pauseJump.state.lastTick;
pauseJump.pause(); pauseJump.nextExercise(pauseJumpTime);
pauseJump.tick(pauseJumpTime + 10000);
console.assert(pauseJump.snapshot().paused && pauseJump.snapshot().remain === 2 && pauseJump.outcome().seconds === 0, '暂停时跳动作不启动计时');
pauseJump.resume(pauseJumpTime + 10000); pauseJump.tick(pauseJumpTime + 12000);
console.assert(pauseJump.snapshot().slug === 'b' && !pauseJump.snapshot().paused, '继续后走完休息，开始下一动作');

// 连着说「换下一个动作」：已经在去 B 的路上再说一次，改成去 B 后面那个动作；休息接着走、不重新计时，没做的组不算
const chainPlan = { blocks: [{ ...plan.blocks[0], sets: 3 }, plan.blocks[1], { ...plan.blocks[0], sets: 1 }] };
const chain = createSession(chainPlan, { moves: MOVES }); chain.start(); const chainTime = chain.state.lastTick;
chain.tick(chainTime + 6000);                                     // 第 1 组做满，第 2 组做了 1 秒
chain.nextExercise(chainTime + 6000);
console.assert(chain.snapshot().nextBlock === 1 && chain.snapshot().remain === 2, '第一遍：去 B，休息 2 秒');
console.assert(chain.hasNextExercise(), '去 B 的路上后面还有动作：还能再换');
chain.tick(chainTime + 7000);                                     // 休息走了 1 秒
const chainEvents = chain.nextExercise(chainTime + 9000);
console.assert(chain.snapshot().nextBlock === 2 && chain.snapshot().remain === 1 && chain.state.lastTick === chainTime + 7000 &&
  chainEvents.length === 1 && chainEvents[0].text === '休息1秒。接下来是A', '第二遍：目标改成 B 后面那个动作，休息不重新计时: ' + JSON.stringify(chainEvents));
console.assert(chain.outcome().results.join() === 'fpn,n,n', '被跳过的组都不算：只在做的第二组记未做满: ' + chain.outcome().results.join());
chain.tick(chainTime + 9000);
console.assert(chain.snapshot().slug === 'a' && chain.snapshot().block === 2 && chain.snapshot().set === 1 && chain.outcome().results.join() === 'fpn,n,p', '休息走完直接开始 B 后面那个动作，B 没做: ' + chain.outcome().results.join());
console.assert(!chain.hasNextExercise() && chain.nextExercise().length === 0, '已经是最后一个动作：不能再换');

// 去 B 的路上说「倒退」：回来重做刚做完的那一组；重做完照常是本动作的下一组，不再跳去 B
const undo = createSession(jumpPlan, { moves: MOVES }); undo.start(); const undoTime = undo.state.lastTick;
undo.tick(undoTime + 4000);                                      // A 第 1 组做满，休息走了 1 秒
undo.nextExercise(undoTime + 4900);
const undoEvents = undo.back(undoTime + 4900);
console.assert(undo.snapshot().nextBlock === null && undo.snapshot().phase === 'work' && undo.snapshot().set === 1 && undoEvents[0].text === '第1组，A，3秒。', '去 B 的路上倒退：回来重做刚做完的那一组: ' + JSON.stringify(undoEvents));
const redo = undo.tick(undoTime + 7900);
console.assert(redo.some(e => e.text === '休息2秒。接下来是下一组A') && undo.snapshot().block === 0 && undo.snapshot().nextBlock === null, '重做完接着是本动作的第 2 组，不再跳去 B: ' + JSON.stringify(redo));

// ---- 单侧动作：方案里拆成左边、右边两段（block 带 side），先左后右。口令说清左边右边，从左换到右的休息里提示换边 ----
const sidePlan = { blocks: [{ slug: 'a', side: 'l', sets: 2, workSec: 3, restSec: 2 }, { slug: 'a', side: 'r', sets: 1, workSec: 3, restSec: 2 }, { slug: 'b', sets: 1, workSec: 2, restSec: 0 }] };
const sd = createSession(sidePlan, { moves: MOVES }); const sev = sd.start(); let ts = Date.now(); const said = [];
for (let i = 0; i < 40 && !sd.state.done; i++) { ts += 1000; sev.push(...sd.tick(ts)); }
for (const e of sev) if (e.type === 'announce') said.push(e.text);
console.assert(sev[0].text === '第1组，左边A，3秒。a1', '左边那一组的口令: ' + sev[0].text);
console.assert(said.includes('休息2秒。接下来是下一组左边A'), '同一边的下一组，照旧预告: ' + JSON.stringify(said));
console.assert(said.includes('休息2秒。换边，接下来是右边A'), '从左边换到右边：休息预告里说换边: ' + JSON.stringify(said));
console.assert(said.includes('第1组，右边A，3秒。'), '右边那一组要报侧别，不重复要领: ' + JSON.stringify(said));
console.assert(said.includes('休息2秒。接下来是B') && !said.some((t) => t.includes('换边，接下来是B')), '右边做完换别的动作：不说换边: ' + JSON.stringify(said.slice(-3)));
console.assert(sd.snapshot().total === 4 && said.at(-1) === '训练完成，共4组。', '组数把左右两边都算上（左 2 + 右 1 + B 1）: ' + said.at(-1));
// 向后滑跨过换边：在做右边第 1 组时向后滑，回到左边最后一组
const sb = createSession(sidePlan, { moves: MOVES }); sb.start(); let tsb = Date.now();
for (let i = 0; i < 12 && sb.state.block === 0; i++) { tsb += 1000; sb.tick(tsb); }   // 左 3 + 休 2 + 左 3 + 休 2 + 2 秒：右边第 1 组做了 2 秒
console.assert(sb.state.block === 1 && sb.state.phase === 'work', '正在做右边: ' + JSON.stringify([sb.state.block, sb.state.phase]));
const esb = sb.back(tsb);
console.assert(sb.state.block === 0 && sb.state.set === 2 && esb[0].text === '第2组，左边A，3秒。', '做右边时向后滑：回到左边的最后一组: ' + JSON.stringify(esb));

for (const [side, nextSide] of [[undefined, undefined], ['l', 'l'], [undefined, 'r'], ['r', 'l']]) {
  const sides = createSession({ blocks: [side, nextSide].map(side => ({ slug: 'a', side, sets: 1, workSec: 6, restSec: 2 })) }, { moves: MOVES });
  sides.start();
  const text = sides.skip()[0].text;
  console.assert(text.includes('换边') === (side === 'r'), '只有同动作在两个实际侧别间切换才说换边: ' + text);
}

// 明确换边只跳过本侧的剩余组，不能越过右侧跳到下一轮的左侧。
const switchPlan = { blocks: [{ ...sidePlan.blocks[0], sets: 3 }, sidePlan.blocks[1], sidePlan.blocks[0], sidePlan.blocks[1]] };
const readyJump = createSession(switchPlan, { moves: MOVES, readySec: 3 });
readyJump.start(); checkNoJump(readyJump, readyJump.state.lastTick + 100);
checkNoJump(f, t7 + 100);
const pairOnly = createSession({ blocks: sidePlan.blocks.slice(0, 2) }, { moves: MOVES });
pairOnly.start();
console.assert(!pairOnly.hasNextExercise() && pairOnly.nextExercise().length === 0 && pairOnly.canSwitchSide(), '只有左右两侧是同一个动作，不能跳动作，但可以换边');
const sides = createSession(switchPlan, { moves: MOVES }); sides.start(); const switchTime = sides.state.lastTick;
sides.tick(switchTime + 6000); // 左边第一组做满，第二组做了 1 秒，第三组没开始
console.assert(sides.canSwitchSide(), '左侧有同一动作的右侧，可以换边');
const switchEvents = sides.switchSide(switchTime + 6000);
console.assert(switchEvents[0]?.text === '休息2秒。换边，接下来是右边A' && sides.outcome().results.join() === 'fpn,n,nn,n', '只结束左侧正在做的组，休息时预告右侧');
sides.skip(switchTime + 6000);
console.assert(sides.snapshot().block === 1 && !sides.canSwitchSide() && sides.switchSide(switchTime + 6000).length === 0, '已经在右侧时，下一轮的左侧不算同一动作的换边');
// 跳过整个动作离开左侧以后，人就不在这个动作的左侧了：不能再换边
const sidesJump = createSession(switchPlan, { moves: MOVES }); sidesJump.start();
console.assert(sidesJump.nextExercise(sidesJump.state.lastTick).length === 1 && sidesJump.snapshot().nextBlock === 2 &&
  !sidesJump.canSwitchSide() && sidesJump.switchSide(sidesJump.state.lastTick).length === 0 && sidesJump.snapshot().nextBlock === 2, '跳动作离开左侧以后不能再换边');

// 补算跨入最后一组的倒计时：错过的开场不占用首次要领和最后一组加油
const retry = createSession({ blocks: [{ slug: 'a', sets: 1, workSec: 6, restSec: 0 }, { slug: 'b', sets: 1, workSec: 6, restSec: 0 }] }, { moves: MOVES });
retry.start(); const retryTime = Date.now();
const lateFinal = retry.tick(retryTime + 10000);
retry.back(retryTime + 10000);
const heardFinal = retry.skip(retryTime + 10000)[0].text;
retry.back(retryTime + 10000);
const repeatedFinal = retry.skip(retryTime + 10000)[0].text;
console.assert(lateFinal.length === 1 && lateFinal[0].type === 'count' && lateFinal[0].text === '2' && heardFinal.includes('b1') && heardFinal.includes(FINAL) && repeatedFinal === '第1组，B，6秒。', '丢掉的最后一组开场不占次数；实际返回口令后不再重复: ' + JSON.stringify({ lateFinal, heardFinal, repeatedFinal }));

// ---- 准备倒计时：开练前读 3、2、1；不算训练用时、不留记录；允许暂停，双击取消开练 ----
const sr = createSession(plan, { moves: MOVES, readySec: 3 });
console.assert(sr.state.phase === 'ready' && sr.snapshot().remain === 3, '给了 readySec：一开始在准备倒计时，从 3 开始');
const er = sr.start();
let tr = Date.now();
console.assert(trainKey(sr.state, 'Enter') === 'toggle' && trainKey(sr.state, 'ArrowUp') === null && trainKey(sr.state, 'Backspace') === 'exit', '准备时允许暂停，双击取消开练');
console.assert(sr.pause()[0].type === 'pause' && sr.skip(tr).length === 0 && sr.back(tr).length === 0 && sr.state.phase === 'ready', '准备时只允许暂停和退出');
tr += 8000;
console.assert(sr.tick(tr).length === 0 && sr.state.remain === 3 && !sr.outcome().any, '准备中暂停不会自动开练或生成记录');
console.assert(sr.resume(tr)[0].type === 'resume', '主动继续后再开始倒数');
tr += 1000; er.push(...sr.tick(tr));
console.assert(sr.state.phase === 'ready' && sr.snapshot().remain === 2, '第一秒准备倒计时减到 2');
tr += 1000; er.push(...sr.tick(tr));
tr += 1000; er.push(...sr.tick(tr));
console.assert(sr.state.phase === 'work' && sr.snapshot().remain === 3 && er.map(e => `${e.type}:${e.text}`).join() === 'count:3,count:2,count:1,start:开始,announce:第1组，A，3秒。a1', '准备读 3、2、1，第一组另播「开始」再念口令: ' + JSON.stringify(er));
console.assert(sr.outcome().seconds === 0 && sr.outcome().any === false, '准备的 3 秒不算训练用时，也没有记录');
tr += 5000; sr.tick(tr);                                               // 第一组 3 秒做完 + 休息 2 秒 → 第 2 组刚开始（正在做的那一组在结局里记成未做满）
console.assert(sr.state.phase === 'work' && sr.state.set === 2 && sr.outcome().seconds === 5 && sr.outcome().results[0] === 'fp', '数完以后时间照常算，准备那 3 秒没算进去');
// 准备时被切走：只读当前数字；数完直接接着做第一组，不补播过时的开始信号
const sc = createSession(plan, { moves: MOVES, readySec: 3 });
sc.start(); let tc = Date.now();
const pc = sc.tick(tc + 2000);
console.assert(pc.length === 1 && pc[0].type === 'count' && pc[0].text === '1', '准备时补算只读当前这一个数字: ' + JSON.stringify(pc));
const ec = sc.tick(tc + 5000);
console.assert(sc.state.phase === 'work' && sc.snapshot().remain === 1 && sc.outcome().seconds === 2 && ec.length === 1 && ec[0].type === 'count' && ec[0].text === '1', '补算进最后三秒时只播当前读数: ' + JSON.stringify(ec));

// ---- 组内教练提示：只在足够长的常见动作中点，每个动作一次，并留全套的间隔 ----
const coachMoves = { ...MOVES, plank: { name: '平板支撑', cue: '夹臀收腹，不塌腰' }, 'push-up': { name: '俯卧撑', cue: '手在肩下，身体直线' }, 'bodyweight-squat': { name: '徒手深蹲', cue: '膝与脚尖同向，蹲至大腿平行' } };
const coachBlock = (slug, sets = 1, workSec = 30) => ({ slug, sets, workSec, restSec: 0 });
const coaching = createSession({ blocks: [coachBlock('plank'), coachBlock('push-up'), coachBlock('bodyweight-squat'), coachBlock('plank'), coachBlock('a')] }, { moves: coachMoves });
coaching.start(); const coachTime = Date.now();
const coachedAt = [];
for (let i = 1; i <= 150; i++) {
  for (const e of coaching.tick(coachTime + i * 1000)) if (e.type === 'coach') coachedAt.push([i, e.text]);
}
console.assert(coachedAt.map(([i]) => i).join() === '15,75' && coachedAt.every(([, text]) => text.length > 0 && text.length <= 12), '中点短提示不重复、不太密、不读陌生动作: ' + JSON.stringify(coachedAt));

const missedCoach = createSession({ blocks: [coachBlock('plank', 2)] }, { moves: coachMoves });
missedCoach.start(); const missedTime = Date.now();
console.assert(!missedCoach.tick(missedTime + 16000).some(e => e.type === 'coach') && missedCoach.tick(missedTime + 45000).some(e => e.type === 'coach'), '错过中点不补读，也不消耗本动作的提示次数');
for (const [id, workSec] of [['personal', 29], ['course-hiit', 30]]) {
  const quiet = createSession({ id, blocks: [coachBlock('plank', 1, workSec)] }, { moves: coachMoves });
  const spoken = quiet.start(); const quietTime = Date.now();
  for (let i = 1; i <= workSec; i++) spoken.push(...quiet.tick(quietTime + i * 1000));
  console.assert(!spoken.some(e => e.type === 'coach') && (id !== 'course-hiit' || !spoken[0].text.includes('夹臀收腹')), '短组没有中点提示，HIIT 也不读长要领: ' + JSON.stringify(spoken));
}

// 进度随实际会话变化，不读计划标题；休息加秒只改这一段。
const live = createSession(plan, { moves: MOVES, readySec: 3 });
live.start();
const t0 = live.state.lastTick;
console.assert(live.progress('remaining') === '整套还剩15秒。' && live.progress('sets') === '还剩3组。' && live.progress('moves') === '后面还有2个动作。', '准备在总倒计时内，不算训练用时');
const startId = live.snapshot().phaseId;
live.tick(t0 + 4000);
const workId = live.snapshot().phaseId;
console.assert(workId > startId && live.progress('seconds') === '本组还剩2秒。' && live.progress('elapsed') === '已练1秒。' && live.progress('remaining') === '整套还剩11秒。', '准备切到训练，墙钟与剩余时间一致');
console.assert(live.progress('sets') === '含本组，还剩3组。' && live.progress('current').includes('A，第1组') && live.progress('next') === '接着练B。', '查询当前动作、下个动作、剩余组数');
console.assert(live.extendRest(15).includes('不在休息') && live.snapshot().remain === 2, '训练中不能延长本组');
live.tick(t0 + 6000);
const restId = live.snapshot().phaseId;
console.assert(restId > workId && live.progress('sets') === '还剩2组。' && live.progress('remaining') === '整套还剩9秒。', '自然进入休息时阶段号改变');
for (const bad of [0, -1, 301, 1.2, NaN, '15']) live.extendRest(bad);
console.assert(live.state.remain === 2 && live.extendRest(15).includes('17秒') && live.progress('remaining') === '整套还剩24秒。', '只接受有效的延时秒数');
live.tick(t0 + 23000);
console.assert(live.snapshot().phaseId > restId && live.state.set === 2 && live.state.remain === 3, '精确在加时后的休息结束时进入第二组');
live.tick(t0 + 26000);
console.assert(live.state.remain === 2 && plan.blocks[0].restSec === 2, '后续休息和保存的方案不被改变');
live.tick(t0 + 30000);
console.assert(live.progress('elapsed') === '已练27秒。' && live.progress('remaining') === '训练已完成。', '完成后用时准确');
const skipped = createSession(chainPlan, { moves: MOVES });
skipped.start(); skipped.nextExercise(); skipped.nextExercise();
console.assert(skipped.progress('moves') === '后面还有1个动作。' && skipped.progress('sets') === '还剩1组。' && skipped.progress('remaining') === '整套还剩5秒。', '提前离开动作后，不算没做的几组和已跳过动作');

const futurePlan = { blocks: [plan.blocks[0], sidePlan.blocks[0], sidePlan.blocks[1], { ...plan.blocks[1], sets: 3 }] };
const edit = createSession(futurePlan, { moves: MOVES });
edit.start(); edit.tick(edit.state.lastTick + 3000);
console.assert(edit.adjustSets(-1).includes('2个动作共减少2组') && edit.outcome().results.join() === 'fn,n,n,nn' && edit.snapshot().total === 6, '后续左右两侧合计减一次，当前动作和成绩不动');
console.assert(edit.adjustSets(1).includes('共增加2组') && edit.outcome().results.join() === 'fn,nn,n,nnn', '增加后组数与成绩对齐');
edit.adjustSets(-9); edit.adjustSets(-9);
console.assert(edit.outcome().results.join() === 'fn,n,n,n' && futurePlan.blocks[3].sets === 3, '每侧至少一组，原件不变');
edit.tick(edit.state.lastTick + 30000);
console.assert(edit.outcome().finished && edit.outcome().results.join() === 'ff,f,f,f', '调整后仍可正常结算');

const looping = createSession({ blocks: [plan.blocks[0], ...sidePlan.blocks, ...sidePlan.blocks] }, { moves: MOVES });
looping.start();
console.assert(looping.adjustSets(-1).includes('2个动作共减少2组') && looping.outcome().results.join() === 'pn,nn,n,n,n,n', '循环课同动作只减一次，先减后轮。同侧只剩一组时保留配对');
looping.adjustSets(-2);
console.assert(looping.outcome().results.join() === 'pn,nn,n,n', '减两组时成对删去重复轮次，不改变前面一轮');
looping.nextExercise();
looping.skip();
console.assert(looping.canSwitchSide(), '减轮后仍识别左右配对');
const change = createSession(jumpPlan, { moves: MOVES });
change.start();
const changeTime = change.state.lastTick;
change.tick(changeTime + 6000);
change.pause();
const before = change.snapshot().phaseId;
console.assert(change.replaceMove('unknown').includes('没有') && change.snapshot().phaseId === before, '换成未知动作不生效');
console.assert(change.replaceMove('b', changeTime + 6000).includes('换成B') && change.snapshot().paused && change.snapshot().phaseId > before, '暂停中换动作不恢复');
console.assert(change.plan.blocks.map(b => b.slug + b.sets).join() === 'a1,b2,b1' && change.outcome().results.join() === 'f,pn,n', '已做满仍属于原动作，未完成部分从本组重计');
console.assert(change.state.remain === 3 && change.state.set === 1 && jumpPlan.blocks[0].sets === 3, '换动作仅修改会话的副本');
change.resume(changeTime + 6000);
change.tick(changeTime + 18000);
console.assert(change.outcome().results.join() === 'f,ff,f' && change.outcome().seconds === 18, '替换后训练计时和记录都能结束');
const between = createSession(jumpPlan, { moves: { ...MOVES, c: { name: 'C', spriteR: '右图' } } });
between.start(); between.tick(between.state.lastTick + 3000);
between.replaceMove('c');
console.assert(between.state.phase === 'rest' && between.progress('current').includes('左边C') && between.outcome().results.join() === 'f,n,n,n', '休息时从下一组开始替换，两侧各保留一组');
between.skip();
console.assert(between.canSwitchSide() && between.snapshot().pairedNext && between.progress('moves') === '后面还有1个动作。' && between.progress('next') === '接着练B。', '换成单侧动作后重新识别配对');
between.replaceMove('a');
console.assert(!between.canSwitchSide() && between.outcome().results.join() === 'f,pn,n', '换成双侧动作后不再重复另一侧');
const { replaceExercise } = require('./training-adjust.js');
const pair = [{slug:'a',side:'l',sets:1}, {slug:'a',side:'r',sets:1}];
const pairedResults = [['n'], ['f']];
const refusedEdit = replaceExercise('b', {phase:'work',block:0,set:1}, pair, pairedResults, new Set([0]), null, MOVES);
console.assert(refusedEdit.index === undefined && pairedResults[1][0] === 'f' && pair[0].slug === 'a', '右侧有成绩时不能用换动作抹掉整对成绩');
const safe = createSession(plan, { moves: MOVES });
safe.start();
console.assert(safe.safetyPause() === '请停止训练并就医。' && safe.snapshot().safety && safe.state.paused, '疼痛暂停返回固定安全提示');
safe.safetyPause(); safe.tick(safe.state.lastTick + 50000);
console.assert(safe.state.paused && safe.outcome().seconds === 0, '重复安全暂停不意外恢复');
// 放最后：中途打印「全过」的话，后面再有断言失败就自相矛盾
console.done('session.test.js');
