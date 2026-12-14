require('../tests/tap.js');
const assert = require('node:assert/strict');
const { planMake, editPlan, savePlan, preference, allowedMove, alternateMove, moveSlug } = require('./coach-plan.js');
const { planSeconds, manualDraft, persist } = require('./plan-edit.js');
const { createAiMenu } = require('./ai-plan.js');
const { defaults, emptyMemory } = require('./memory.js');
const { MOVES } = require('../data/moves.js');
const { PARTS, levelsOf } = require('../data/plans.js');
const { LUNGES, MINUTES } = require('./planner.js');
const { builtInPlans } = require('./builtin-plans.js');

const home = { page: 'home' };
const edit = (draft, args, extra) => editPlan(args, { page: 'plan', draft, ...extra });
const draftOf = res => res.effects.find(e => e.type === 'setDraft')?.draft;
const memoryOf = res => res.effects.find(e => e.type === 'saveMemory')?.memory;
const rejected = res => assert.ok(!res.ok && res.say && !res.effects.length, JSON.stringify(res));
const make = (args, ctx = home) => draftOf(planMake(args, ctx));
const has = (plan, slug) => plan.blocks.some(b => b.slug === slug);

// 枚举两类排除 × 所有部位、难度、器械和时长；只改时间仍要保持首轮条件。
for (const mode of ['noJump', 'noLunge']) {
  let checked = 0;
  for (const part of PARTS) for (const level of levelsOf(part)) for (const gear of [false, true]) for (const minutes of MINUTES) {
    const first = make({ part, level, gear, minutes, [mode]: true });
    if (!first) continue;
    const second = make({ minutes: minutes === 60 ? 55 : minutes + 5 }, { page: 'plan', draft: first, memory: { ...emptyMemory(), gear: !gear } });
    assert.ok(second);
    const rerun = planMake({}, { page:'plan', draft:first });
    const alternate = draftOf(rerun);
    if (alternate) {
      assert.notDeepEqual(alternate.blocks, first.blocks, '不能用相同的动作与节奏冒充重排');
      assert.deepEqual(alternate.constraints,first.constraints);
      assert.match(rerun.say,/已重排/);
    } else {
      rejected(rerun);
      assert.match(rerun.say,/已保留原课/);
    }
    for (const p of [first, second, alternate].filter(Boolean)) {
      assert.equal(p.constraints.gear, gear);
      assert.equal(p.constraints[mode], true);
      assert.ok(p.blocks.every(b => gear || !MOVES[b.slug].gear));
      assert.ok(p.blocks.every(b => mode === 'noJump' ? !MOVES[b.slug].jump : !LUNGES.includes(b.slug)));
    }
    checked++;
  }
  assert.equal(checked, 468, '排满与不足的组合都需保留限制');
}

const stretch = planMake({ part: '拉伸', level: '久坐', minutes: 5 }, home);
assert.equal(draftOf(stretch).name, '久坐拉伸4分50秒');
assert.equal(planSeconds(draftOf(stretch)), 290);
assert.match(stretch.say, /4 分 50 秒.*系统方案久坐肩颈放松/);
const desk = builtInPlans().find(p => p.level === '久坐');
assert.deepEqual(draftOf(stretch).blocks, desk.blocks.slice(0, 8));
assert.equal(draftOf(stretch).constraints.minutes, 5);
const deskMenu = createAiMenu({ initial: { part: '拉伸', level: '久坐', minutes: 5, gear: false } });
deskMenu.select(4);
deskMenu.enter();
assert.deepEqual(deskMenu.level().plan.blocks, draftOf(stretch).blocks);
const limited = planMake({ part: '拉伸', level: '久坐', minutes: 5, exclude: MOVES[desk.blocks[0].slug].name }, home);
assert.equal(draftOf(limited).name, '拉伸1分50秒');
assert.equal(planSeconds(draftOf(limited)), 110);
assert.match(limited.say, /动作不够，只排到 1 分 50 秒/);
assert.ok(!has(draftOf(limited), desk.blocks[0].slug));
const warm = make({ part: '拉伸', level: '热身', minutes: 5, noLunge: true });
assert.ok(warm.blocks.every(b => !LUNGES.includes(b.slug)));
assert.ok(warm.shortage);
const constrained = make({ part: '胸', minutes: 45, noJump: true, gear: false, exclude: '俯卧撑' });
assert.ok(constrained.minutes < 45);
assert.equal(make({ part: '全身' }, { page: 'train', plan: constrained }).constraints.minutes, 45);
assert.deepEqual(make({ minutes: 20 }, { page: 'ai-plan', visiblePlan: constrained }).constraints.exclude, ['push-up']);
assert.equal(make({ noJump: false }, { page: 'plan', draft: constrained }).constraints.noJump, false);
rejected(planMake({ exclude: '不存在的动作' }, home));

// 现场十句流程开头：只换第 2 个动作，原方案、剩余动作、器械和禁跳条件不变。
const legs = make({ part: '腿', minutes: 20, noJump: true });
const before = JSON.stringify(legs);
const replaced = draftOf(edit(legs, { op: 'replace', index: 2 }));
assert.notEqual(replaced.blocks[1].slug, legs.blocks[1].slug);
assert.deepEqual(replaced.blocks[0], legs.blocks[0]);
assert.deepEqual(replaced.blocks.slice(2), legs.blocks.slice(2));
assert.deepEqual(replaced.constraints, legs.constraints);
assert.equal(JSON.stringify(legs), before);
assert.ok(replaced.blocks.every(b => !MOVES[b.slug].jump && !MOVES[b.slug].gear));
assert.equal(moveSlug('深蹲'), 'bodyweight-squat');
assert.equal(moveSlug('侧平板支撑'), 'side-plank');
assert.equal(moveSlug('平板'), null);
assert.equal(moveSlug('constructor'), null);
assert.equal(alternateMove(legs, 999, null, []), null);
for (const move of ['开合跳', '杠铃深蹲', '不存在的动作']) {
  rejected(edit(legs, { op: 'replace', index: 2, move }));
  rejected(edit(legs, { op: 'add', move }));
}
rejected(edit(legs, { op: 'replace', index: 33 }));
rejected(edit(legs, { op: 'replace', index: 1, name: '俯卧撑' }));
rejected(edit(legs, { op: 'set', field: 'sets', value: 1 }));
rejected(edit(legs, { op: 'set', all: true, index: 3, field: 'sets', value: 1 }));
rejected(edit(legs, { op: 'set', index: 1, field: 'sets', delta: -99 }));
rejected(edit(legs, { op: 'set', index: 1, field: 'restSec', value: 91 }));
rejected(edit(legs, { op: 'set', index: 1, field: 'workSec', value: 45, delta: 5 }));
assert.equal(JSON.stringify(legs), before);
const second = draftOf(edit(legs, { op: 'set', index: 2, field: 'sets', value: 4 }));
assert.equal(second.blocks[1].sets, 4);
const rest = draftOf(edit(second, { op: 'set', all: true, field: 'restSec', value: 0 }));
assert.ok(rest.blocks.every(b => b.restSec === 0));
const work = draftOf(edit(rest, { op: 'set', name: '臀桥', field: 'workSec', delta: 5 }));
assert.equal(work.blocks[0].workSec, 35);
assert.equal(work.blocks[1].workSec, 30);
const preset = builtInPlans()[0];
rejected(editPlan({ op: 'remove', name: '原地踏步' }, { page: 'home', visiblePlan: preset }));
assert.equal(draftOf(editPlan({ op: 'remove', index: 1 }, { page: 'home', visiblePlan: preset })).blocks.length, preset.blocks.length - 1);

// 按名称与“整套”调整组数时分配左右；屏幕序号只调对应的一行。换和删以左右配对为单位。
const two = draftOf(edit(manualDraft(null), { op: 'add', move: '侧平板' }));
assert.deepEqual(two.blocks.map(b => b.side), ['l', 'r']);
const paired = draftOf(edit(two, { op: 'set', name: '侧平板', field: 'sets', value: 5 }));
assert.deepEqual(paired.blocks.map(b => b.sets), [3, 2]);
assert.deepEqual(draftOf(edit(paired, { op: 'set', index: 2, field: 'sets', value: 4 })).blocks.map(b => b.sets), [3, 4]);
assert.deepEqual(draftOf(edit(paired, { op: 'set', all: true, field: 'sets', delta: -1 })).blocks.map(b => b.sets), [2, 2]);
rejected(edit(paired, { op: 'set', name: '侧平板', field: 'sets', value: 1 }));
assert.deepEqual(draftOf(edit(paired, { op: 'remove', index: 2 })).blocks, []);
const single = draftOf(edit(paired, { op: 'replace', index: 2, move: '深蹲' }));
assert.equal(single.blocks.length, 1);
assert.equal(single.blocks[0].sets, 5);
assert.equal(single.blocks[0].slug, 'bodyweight-squat');

// 只保存副本，不可用空方案删除，不得按相同条件、同名或别处打开的记录覆盖已有自拟方案。
const plans = [{ ...legs, id: 'manual-1', name: '我的腿日' }];
const save = (draft, name) => savePlan({ name }, { page: 'plan', draft, plans });
const saved = save(legs, '周末腿日');
assert.ok(saved.ok);
const list = saved.effects.find(e => e.type === 'savePlans').plans;
assert.deepEqual(list.map(p => p.name), ['我的腿日', '周末腿日']);
assert.equal(list[1].id, 'manual-2');
draftOf(saved).blocks[0].sets = 1;
assert.equal(list[1].blocks[0].sets, legs.blocks[0].sets);
assert.equal(draftOf(edit(list[1], { op: 'set', index: 1, field: 'sets', value: 6 })).name, '周末腿日');
rejected(save(legs, '我的 腿日'));
rejected(save(legs, '  '));
rejected(save(manualDraft(null), '不要保存'));
assert.notEqual(make({ part: '腿', minutes: 20 }, { ...home, plans: [legs] }).id, legs.id);
rejected(savePlan({}, { page: 'history', visiblePlan: plans[0], plans }));

// 先在训练页保存新副本，再退回自己排保存原草稿，不能互相覆盖。
const unsaved = manualDraft(null);
unsaved.blocks = single.blocks;
const fromTrain = savePlan({ name: '周末腿日' }, { page: 'train', plan: manualDraft(unsaved), draft: unsaved, plans: [] });
const snapshot = fromTrain.effects.find(e => e.type === 'savePlans').plans;
assert.notEqual(snapshot[0].id, unsaved.id);
assert.deepEqual(persist(snapshot, unsaved).map(p => p.name), ['周末腿日', '方案一']);
const secondCopy = savePlan({ name: '另存' }, { page: 'train', draft: unsaved, plan: { ...unsaved, id: 'manual-2' }, plans: [] });
assert.ok(!['manual-1', 'manual-2'].includes(secondCopy.effects[0].plans[0].id));
const afterSwap = savePlan({ name: '换课后保存' }, { page: 'train', draft: null, plan: legs, plans: snapshot });
assert.deepEqual(persist(afterSwap.effects[0].plans, unsaved).map(p => p.name), ['周末腿日', '换课后保存', '方案一']);
const update = savePlan({ name: '已改名' }, { page: 'plan', plans: snapshot, draft: manualDraft(snapshot[0]) });
assert.deepEqual(update.effects[0].plans.map(p => p.id), [snapshot[0].id], '编辑已存方案仍正常更新');

// 长期规则只存标识和类别，按下次排课生效。当前语音明确的限制和长期限制取并集。
const prefer = (name, exclude, memory) => memoryOf(preference({ name, exclude }, { ...home, memory }));
const one = prefer('箭步蹲', true, null);
assert.deepEqual(one.exclude, { slugs: ['walking-lunge'], jump: false, lunge: false });
const twoRules = prefer('跳跃', true, one);
assert.equal(one.exclude.jump, false);
const three = prefer('弓步', true, twoRules);
assert.equal(allowedMove('lunge-stretch', null, three), false);
assert.equal(allowedMove('lunge-stretch', null, twoRules), true);
assert.equal(allowedMove('walking-lunge', null, prefer('箭步蹲', false, three)), false);
assert.equal(allowedMove('walking-lunge', null, prefer('箭步蹲', false, twoRules)), true);
assert.equal(allowedMove('jumping-jack', legs, prefer('跳跃', false, twoRules)), false);
const noArrow = make({ part: '腿', level: '中等', minutes: 20 }, { ...home, memory: twoRules });
assert.equal(has(noArrow, 'walking-lunge'), false);
const merged = make({ minutes: 30, exclude: '相扑深蹲' }, { page: 'plan', draft: noArrow, memory: { exclude: twoRules.exclude } });
assert.ok(merged.blocks.every(b => !MOVES[b.slug].jump && b.slug !== 'walking-lunge' && b.slug !== 'sumo-squat'));
assert.deepEqual(merged.constraints.exclude, ['sumo-squat'], '长期排除不固化到草稿中');
assert.equal(has(make({ minutes: 25 }, { page: 'plan', draft: merged, memory: null }), 'walking-lunge'), true);
rejected(edit(noArrow, { op: 'add', move: '箭步蹲' }, { memory: twoRules }));
rejected(preference({ name: '不存在的动作', exclude: true }, home));
const skipHere = preference({ name: '当前动作', exclude: true }, { page: 'train', plan: legs, session: { phase: 'work', block: 0 } });
assert.ok(memoryOf(skipHere).exclude.slugs.includes(legs.blocks[0].slug));
let memory = one;
const menu = createAiMenu({ initial: { ...defaults(null, [], 0), part: '腿', level: '中等' }, getMemory: () => memory });
menu.select(4);
menu.enter();
assert.equal(has(menu.level().plan, 'walking-lunge'), false);
memory = prefer('箭步蹲', false, memory);
assert.equal(has(menu.enter().plan, 'walking-lunge'), false, '当前结果已经展示，修改长期偏好不改变这套方案');
menu.back();
menu.enter();
assert.equal(has(menu.level().plan, 'walking-lunge'), true);

console.done('coach-plan.test.js');
