require('../tests/tap.js');
const assert = require('node:assert/strict');
const { run } = require('./commands.js');
const { MOVES } = require('../data/moves.js');
const { createSession } = require('./session.js');
const { planSeconds, draftLevel, persist } = require('./plan-edit.js');
const { LUNGES } = require('./planner.js');

const home = { page:'home' };
const preview = draft => ({page:'plan', draft});
const make = (args, ctx = home) => run({name:'plan_make', args}, ctx);
const edit = (draft, args) => run({name:'plan_edit', args}, preview(draft));
const result = r => {
  assert.ok(r.ok, r.say);
  return r.effects.find(e => e.type === 'setDraft').draft;
};
const first = make({intent:'preview'});
const defaults = result(first);
assert.equal(first.say.split('？').length, 2);
assert.match(first.say,/今天想练多久.*15分钟.*全身入门.*徒手/);
assert.equal(defaults.constraints.minutes, 15);
assert.equal(defaults.constraints.gear, false);
assert.equal(draftLevel([], defaults).rows[0].go, 'start');
assert.equal(persist([], defaults)[0].askDuration, undefined);
assert.ok(defaults.askDuration);
for (const intent of ['delegate','begin']) {
  const route = make({intent}, {...home, draft:defaults}).effects[0];
  assert.equal(route.target,'train');
  assert.deepEqual(route.plan.blocks,defaults.blocks);
  assert.equal(make({intent}, preview(defaults)).effects[0].page,'train');
}
assert.equal(make({intent:'not-a-mode'}).effects.length,0);
assert.equal(make({minutes:12, intent:'begin', part:'腿'}, {...home,suspended:true}).effects.at(-1).page,'plan');
assert.equal(run({name:'safety_pause',args:{}},preview(defaults)).say,'请停止训练并就医。');

const pending = result(make({part:'腿',noJump:true,noLunge:true,exclude:'徒手深蹲',gear:false}));
const follow = make({minutes:12},preview(pending));
assert.doesNotMatch(follow.say,/多久/);
const leg = result(follow);
assert.equal(leg.constraints.minutes,12);
assert.equal(leg.part,'腿');
assert.ok(!leg.askDuration && leg.constraints.noJump && leg.constraints.noLunge);
assert.ok(leg.blocks.every(b => !MOVES[b.slug].jump && !MOVES[b.slug].gear && !LUNGES.includes(b.slug) && b.slug !== 'bodyweight-squat'));
assert.deepEqual(leg.blocks,result(make({minutes:12,part:'腿',noJump:true,noLunge:true,exclude:'徒手深蹲',gear:false})).blocks);
const tuned = result(edit(leg,{op:'set',sets:3,workSec:40,restSec:20}));
assert.ok(tuned.blocks.every(b => b.workSec===40 && b.restSec===20));
assert.equal(planSeconds(tuned),700);
const change = edit(tuned,{op:'set',index:2,restSec:30});
assert.match(change.say,/超过12分钟.*开始或减少组数/);
const over = result(change);
assert.equal(planSeconds(over),730);
assert.match(draftLevel([],over).hint,/超出目标/);
assert.deepEqual(over.blocks[0],tuned.blocks[0]);
assert.equal(tuned.blocks[1].restSec,20);
assert.deepEqual(result(make({minutes:13},preview(over))).blocks,over.blocks);
assert.equal(make({minutes:10,intent:'begin'},preview(over)).effects.at(-1).page,'plan');
assert.equal(edit(tuned,{op:'set',sets:2,restSec:91}).effects.length,0);
assert.equal(edit(tuned,{op:'set',workSec:9}).effects.length,0);
assert.equal(edit(tuned,{op:'replace',index:1,move:'开合跳'}).effects.length,0);
assert.equal(result(edit(tuned,{op:'reorder',index:2,to:1})).blocks[0].slug,tuned.blocks[1].slug);
for (const args of [{sets:11},{rounds:6},{rounds:0},{workSec:3},{restSec:-1},{minutes:5,sets:10,workSec:120}]) {
  assert.ok(!make(args).ok);
}
const equipment = result(make({part:'肩臂',equipment:'哑铃',minutes:10}));
assert.ok(equipment.blocks.some(b=>MOVES[b.slug].gear==='dumbbell'));
assert.ok(equipment.blocks.every(b=>!MOVES[b.slug].gear || MOVES[b.slug].gear==='dumbbell'));
assert.equal(edit(equipment,{op:'add',move:'杠铃深蹲'}).effects.length,0);
assert.equal(result(make({prefer:'平板支撑',minutes:5})).blocks[0].slug,'plank');
const cardio = result(make({goal:'有氧',noJump:true,minutes:5}));
assert.equal(MOVES[cardio.blocks[0].slug].part,'全身');

// 动作切换和换边实际占用上组休息，末组无休息。准备倒计时不在训练用时内。
for (const minutes of [5,7,10,12,15,22,59,60]) for (const rounds of [1,2,3]) for (const restSec of [0,15,35]) {
  const p = result(make({minutes,rounds,restSec,noJump:true,warmup:true,cooldown:true}));
  assert.equal(MOVES[p.blocks[0].slug].level,'热身');
  assert.equal(MOVES[p.blocks.at(-1).slug].level,'放松');
  assert.ok(planSeconds(p)<=minutes*60);
  const session = createSession(p,{moves:MOVES,readySec:3});
  session.start();
  session.tick(session.state.lastTick+(planSeconds(p)+3)*1000);
  assert.equal(session.outcome().seconds,planSeconds(p));
  assert.equal(session.outcome().finished,true);
}
console.done('light-plan.test.js');
