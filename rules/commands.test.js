require('../tests/tap.js');
// 执行的自检：node rules/commands.test.js
// 一个调用进来，软件该做什么（效果）、该说什么。期望值来自策划案的算例和手上操作的现有规矩，不由代码重算。决定见 docs/adr/0006。
const { run, replyOf, REPLY_MAX } = require('./commands.js');
const { emptyMemory, setLevel } = require('./memory.js');
const { MOVES } = require('../data/moves.js');
const { LUNGES } = require('./planner.js');

const NOW = 1800000000000;
const HOME = (extra) => Object.assign({ page: 'index', memory: null, records: [], now: NOW }, extra);
const TRAIN = (session) => ({ page: 'train', session: Object.assign({ paused: false, done: false, phase: 'work' }, session) });
const make = (args, ctx) => run({ name: 'plan_make', args }, ctx || HOME());
const effect = (res, type) => res.effects.filter((e) => e.type === type)[0];
const draftOf = (res) => effect(res, 'setDraft').draft;
const partsOf = (draft) => [...new Set(draft.blocks.map((b) => MOVES[b.slug].part))].join();

// ---- plan_make：策划案的算例「来个 20 分钟的胸」 ----
let r = make({ minutes: 20, part: '胸' });
console.assert(r.ok, '排出来了');
console.assert(r.effects.map((e) => e.type).join() === 'setDraft,goto', '两个效果：放上工作台、去排课页: ' + r.effects.map((e) => e.type).join());
console.assert(effect(r, 'goto').page === 'plan', '去的是排课页');
console.assert(draftOf(r).minutes >= 19 && draftOf(r).minutes <= 21, '总时长和说的差不超过一分钟: ' + draftOf(r).minutes);
console.assert(draftOf(r).blocks.every((b) => MOVES[b.slug]), '动作都在动作库里');
console.assert(draftOf(r).level === '入门' && draftOf(r).blocks.every((b) => !MOVES[b.slug].gear), '没说难度和器械：按冷启动的默认，入门、徒手');
console.assert(/^胸入门，\d+ 分钟，\d+ 个动作/.test(r.say), '复述只说摘要: ' + r.say);

// ---- 没说的条件由偏好记忆补：第一次用、什么都没说 = 15 分钟全身入门（策划案第 34 条） ----
r = make({});
console.assert(r.ok && draftOf(r).part === '全身' && draftOf(r).level === '入门' && draftOf(r).minutes >= 14 && draftOf(r).minutes <= 16, '冷启动：15 分钟全身入门: ' + r.say);
r = make({ part: '腿' }, HOME({ memory: setLevel(emptyMemory(), '进阶') }));
console.assert(draftOf(r).level === '进阶', '记忆里的等级是进阶，没说难度就按进阶排');
r = make({ part: '腿', level: '中等' }, HOME({ memory: setLevel(emptyMemory(), '进阶') }));
console.assert(draftOf(r).level === '中等', '这次说了难度，听这次的');
console.assert(!effect(r, 'saveMemory'), '难度是这一次想怎么练，不记进偏好记忆');

// ---- 器械：说了就照办，并且记下来 ----
r = make({ part: '胸', gear: true });
console.assert(effect(r, 'saveMemory').memory.gear === true, '说了有器械：记进偏好记忆');
console.assert(r.effects.map((e) => e.type).join() === 'saveMemory,setDraft,goto', '先记再排: ' + r.effects.map((e) => e.type).join());
r = make({ part: '胸', gear: false }, HOME({ memory: Object.assign(emptyMemory(), { gear: true }) }));
console.assert(draftOf(r).blocks.every((b) => !MOVES[b.slug].gear) && effect(r, 'saveMemory').memory.gear === false, '以前记的是有，这次说没有：全是徒手动作，记忆改成没有');

// ---- 排除：这次说的和记忆里的排除表都算数 ----
r = make({ part: '全身', minutes: 30, noJump: true });
console.assert(draftOf(r).blocks.every((b) => !MOVES[b.slug].jump), '说了不要跳：没有带跳跃的动作');
r = make({ part: '全身', minutes: 30 }, HOME({ memory: Object.assign(emptyMemory(), { exclude: { jump: true, lunge: true, slugs: [] } }) }));
console.assert(draftOf(r).blocks.every((b) => !MOVES[b.slug].jump && LUNGES.indexOf(b.slug) < 0), '排除表里记着不跳、不做弓步类：这次没说也不出');
r = make({ part: '腿', minutes: 30, noLunge: true });
console.assert(draftOf(r).blocks.every((b) => LUNGES.indexOf(b.slug) < 0), '说了不要弓步类');

// ---- 档位要跟部位对得上 ----
r = make({ level: '放松' });
console.assert(draftOf(r).part === '拉伸' && draftOf(r).level === '放松' && partsOf(draftOf(r)) === '拉伸', '只说了场景：部位就是拉伸');
r = make({ part: '拉伸' });
console.assert(draftOf(r).level === '热身', '只说了拉伸：默认的入门对不上，取第一个场景');
r = make({ part: '胸', level: '久坐' });
console.assert(draftOf(r).level === '入门', '部位和档位不是一类：这次说的档位不算，退回默认的: ' + draftOf(r).level);

// ---- 数值范围由软件夹 ----
console.assert(draftOf(make({ part: '腿', minutes: 999 })).minutes <= 61, '说了 999 分钟：夹到 60: ' + draftOf(make({ part: '腿', minutes: 999 })).minutes);
console.assert(draftOf(make({ part: '腿', minutes: 1 })).minutes <= 6, '说了 1 分钟：夹到 5');
r = make({ part: '腿', minutes: 22 });
console.assert(draftOf(r).minutes >= 19 && draftOf(r).minutes <= 21, '22 分钟取整到 20: ' + draftOf(r).minutes);

// ---- 借了要说明；排不出来就如实说，不做任何事 ----
r = make({ part: '背', level: '中等', minutes: 30 });
console.assert(r.ok && /加入了/.test(r.say), '背中等只有一个动作，30 分钟要借：复述里说明借了什么: ' + r.say);
r = run({ name: 'plan_make', args: { part: '胸' } }, HOME({ moves: {} }));
console.assert(!r.ok && r.effects.length === 0 && /没有符合条件的动作/.test(r.say), '一个动作都排不出来：不放上工作台，如实说: ' + r.say);

// ---- 工作台上的那一份是自己的副本 ----
r = make({ part: '胸' });
console.assert(Array.isArray(draftOf(r).blocks) && draftOf(r).id && /^胸\d+分钟$/.test(draftOf(r).name), '草稿带着标识和名字（部位加时长）: ' + draftOf(r).name);

// ---- training：和镜腿是同一份规矩 ----
const act = (action, session) => run({ name: 'training', args: { action } }, TRAIN(session));
const does = (res) => (res.ok ? res.effects[0].action : null);
console.assert(does(act('pause')) === 'toggle' && does(act('resume', { paused: true })) === 'toggle', '暂停、继续都是单击');
console.assert(does(act('pause', { paused: true })) === null, '已经暂停着再说暂停：不做（不然会变成继续）');
console.assert(does(act('resume')) === null, '没暂停说继续：不做（不然会变成暂停）');
console.assert(does(act('skip')) === 'skip' && does(act('back')) === 'back', '跳过、倒退');
console.assert(does(act('skip', { paused: true })) === null && does(act('back', { paused: true })) === null, '暂停中不跳过、不倒退（镜腿也是）');
console.assert(does(act('skip', { done: true })) === null && does(act('pause', { done: true })) === null, '练完以后不跳过、不暂停');
console.assert(does(act('quit')) === 'exit' && does(act('quit', { paused: true })) === 'exit' && does(act('quit', { done: true })) === 'exit', '什么时候都能退出');
console.assert(does(act('pause', { phase: 'ready' })) === null && does(act('skip', { phase: 'ready' })) === null && does(act('quit', { phase: 'ready' })) === 'exit', '开练前数 3、2、1 的时候：暂停、跳过都不做，能退出');
console.assert(does(act('pause', { phase: 'rest' })) === 'toggle' && does(act('resume', { phase: 'rest', paused: true })) === 'toggle', '休息里也能说暂停、继续');
console.assert(act('pause').say === '' && act('quit').say === '', '不回话：口令由会话自己念');
console.assert(act('pause').effects.length === 1 && act('pause').effects[0].type === 'session', '只有一个效果：对会话做一个操作');

// ---- 换下一个动作 / 换边：做不做看会话现在有没有可去的目标（页面把会话的判断带进来）；不做时说清为什么 ----
const jump = (action, ctx = {}) => run({ name: 'training', args: { action } }, Object.assign(TRAIN({ phase: ctx.phase || 'work' }), ctx));
const refused = (res, say) => !res.ok && res.say === say && res.effects.length === 0;
console.assert(jump('next-exercise', { hasNextExercise: true }).effects[0]?.action === 'next-exercise' && jump('next-exercise', { hasNextExercise: true }).say === '', '后面还有动作：换，不回话');
console.assert(jump('switch-side', { canSwitchSide: true }).effects[0]?.action === 'switch-side', '可以换边：换');
console.assert(refused(jump('next-exercise', { hasNextExercise: false }), '没有下一个动作了。'), '已经是最后一个动作：不换，也不顺手结束训练: ' + JSON.stringify(jump('next-exercise', { hasNextExercise: false })));
console.assert(refused(jump('switch-side', { canSwitchSide: false }), '这个动作现在不能换边。'), '不能换边：说清是这个动作不能换边');
console.assert(refused(jump('next-exercise', { phase: 'ready' }), '还没开始，开始后再换。') && refused(jump('switch-side', { phase: 'ready' }), '还没开始，开始后再换。'), '准备倒计时里说换：如实说还没开始，不说成没有下一个动作: ' + jump('next-exercise', { phase: 'ready' }).say);

// ---- 不合法的调用什么都不做 ----
const nothing = (res) => !res.ok && res.say === '' && res.effects.length === 0;
console.assert(nothing(run({ name: 'training', args: { action: 'pause' } }, HOME())), '首页发来暂停');
console.assert(nothing(run({ name: 'training', args: { action: 'pause' } }, { page: 'train' })), '跟练页但没有会话');
console.assert(nothing(run(null, HOME())) && nothing(run({ name: 'nope' }, HOME())), '不是调用、表里没有');

// ---- plan_start：开练工作台上那一套 ----
const PLAN = (draft) => ({ page: 'plan', draft });
r = run({ name: 'plan_start' }, PLAN(draftOf(make({ part: '胸' }))));
console.assert(r.ok && r.effects.length === 1 && r.effects[0].type === 'goto' && r.effects[0].page === 'train', '工作台上有方案：一个效果，去跟练页');
console.assert(r.say === '', '开练不回话：第一个动作由会话自己念');
r = run({ name: 'plan_start' }, PLAN({ blocks: [] }));
console.assert(!r.ok && r.effects.length === 0 && r.say === '方案里还没有动作。', '工作台是空的：不开练，说为什么: ' + r.say);
console.assert(!run({ name: 'plan_start' }, PLAN(null)).ok, '没有草稿：不开练');
console.assert(nothing(run({ name: 'plan_start' }, HOME({ draft: draftOf(make({})) }))), '不在排课页：不开练，哪怕工作台上有方案');

// ---- none：这句话不用办 ----
r = run({ name: 'none' }, HOME());
console.assert(r.ok && r.say === '' && r.effects.length === 0, 'none：算办了，不出声，没有效果');
console.assert(run({ name: 'none' }, TRAIN()).ok, '跟练中也一样');
r = run({ name: 'none', args: { reason: 'not_for_me' } }, HOME());
console.assert(r.ok && r.say === '', '不是对软件说的：不出声');
r = run({ name: 'none', args: { reason: 'cannot' } }, TRAIN());
console.assert(!r.ok && r.say === '现在做不了。' && r.effects.length === 0, '要软件做但做不到：不做，回一句: ' + r.say);

// ---- 模型自己回的那句话，念之前收拾一下 ----
console.assert(replyOf('  加油，还剩两组。 ') === '加油，还剩两组。', '去掉首尾空白');
console.assert(replyOf('第一段。\n\n第二段。') === '第一段。', '只留第一段');
console.assert(replyOf('') === '' && replyOf(null) === '' && replyOf('  \n ') === '', '空的就是空的');
const long = '练得不错。'.repeat(30);
console.assert(replyOf(long).length <= REPLY_MAX && /。$/.test(replyOf(long)), '太长：截到最后一个句号，不超过上限: ' + replyOf(long).length);
console.assert(replyOf('啊'.repeat(200)).length === REPLY_MAX, '没有句号可截：硬截到上限');

// ---- 手上已经有一套时，没说到的条件沿用那一套的 ----
const LEG = { part: '腿', level: '中等', minutes: 20, blocks: [{}] };
r = make({ minutes: 10 }, { page: 'plan', draft: LEG, now: NOW });
console.assert(draftOf(r).part === '腿' && draftOf(r).level === '中等' && draftOf(r).minutes >= 9 && draftOf(r).minutes <= 11, '排课页上只说了十分钟：还是腿、还是中等: ' + r.say);
r = make({ part: '胸' }, { page: 'plan', draft: LEG, now: NOW });
console.assert(draftOf(r).part === '胸' && draftOf(r).level === '中等' && draftOf(r).minutes >= 19 && draftOf(r).minutes <= 21, '只说了换个部位：难度和时长沿用: ' + r.say);
r = make({ minutes: 10 }, HOME({ draft: LEG }));
console.assert(draftOf(r).part === '全身', '不在排课页：不沿用，按默认条件');
r = make({ minutes: 10 }, { page: 'plan', draft: { blocks: [{}] }, now: NOW });
console.assert(draftOf(r).part === '全身', '手上那套是自己一个个挑的，没有部位：按默认条件');

// 比手上这套轻松一点 / 难一点
r = make({ change: 'easier' }, { page: 'plan', draft: LEG, now: NOW });
console.assert(draftOf(r).part === '腿' && draftOf(r).level === '入门', '轻松一点：降一档，部位不变: ' + r.say);
r = make({ change: 'harder' }, { page: 'plan', draft: LEG, now: NOW });
console.assert(draftOf(r).level === '进阶', '难一点：升一档');
r = make({ change: 'easier' }, { page: 'plan', draft: Object.assign({}, LEG, { level: '入门' }), now: NOW });
console.assert(r.ok && draftOf(r).level === '入门', '已经是入门还要轻松：停在入门');
r = make({ change: 'easier', level: '进阶' }, { page: 'plan', draft: LEG, now: NOW });
console.assert(draftOf(r).level === '进阶', '说了具体难度：听具体的');

// ---- 跟练中排一套：沿用正在练的那套；排完不去排课页，直接开练新的（结束这一次、存记录是跟练页换之前做的） ----
r = make({ change: 'easier' }, Object.assign(TRAIN({ paused: true }), { plan: LEG, now: NOW }));
console.assert(r.ok && draftOf(r).part === '腿' && draftOf(r).level === '入门', '跟练中说换个轻松的：同一个部位降一档: ' + r.say);
console.assert(r.effects.map((e) => e.type).join() === 'setDraft,goto' && effect(r, 'goto').page === 'train', '放上工作台，直接开练新的这一套（去的是跟练页）');
r = make({ part: '胸' }, Object.assign(TRAIN(), { plan: LEG, now: NOW }));
console.assert(r.ok && draftOf(r).part === '胸', '练着的时候说我要练胸：照排');

console.done('commands.test.js');
