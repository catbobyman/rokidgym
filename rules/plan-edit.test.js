require('../tests/tap.js');
const assert = require('node:assert/strict');
const { draftSummary, manualDraft, persist, stepValue, toggleDraftMove } = require('./plan-edit.js');

assert.equal(stepValue('sets', 1, -1), 1);
assert.equal(stepValue('sets', 10, 1), 10);
assert.equal(stepValue('sets', 2, 1), 3);
assert.equal(stepValue('workSec', 30, -1), 25);
assert.equal(stepValue('workSec', 10, -1), 10);
assert.equal(stepValue('workSec', 120, 1), 120);
assert.equal(stepValue('restSec', 15, -1), 10);
assert.equal(stepValue('restSec', 0, -1), 0);
assert.equal(stepValue('restSec', 90, 1), 90);

const draft = manualDraft(null);
assert.equal(draftSummary(draft), '0 组 · 0 秒');
toggleDraftMove(draft, 'neck-side-stretch');
assert.deepEqual(draft.blocks, [
  { slug: 'neck-side-stretch', sets: 1, workSec: 30, restSec: 15, side: 'l' },
  { slug: 'neck-side-stretch', sets: 1, workSec: 30, restSec: 15, side: 'r' },
]);
assert.equal(draftSummary(draft), '2 组 · 1 分 15 秒');
toggleDraftMove(draft, 'neck-side-stretch');
assert.deepEqual(draft.blocks, []);
toggleDraftMove(draft, 'push-up');
const plans = persist([], draft);
const next = manualDraft(null, plans);
assert.notEqual(next.id, draft.id);
assert.notEqual(next.name, draft.name);
const edit = manualDraft(draft);
edit.blocks[0].sets = 3;
assert.equal(plans[0].blocks[0].sets, 2, '草稿不改原方案');
assert.deepEqual(persist(plans, edit).map((p) => p.blocks[0].sets), [3]);
assert.deepEqual(persist(plans, { ...edit, blocks: [] }), []);
console.done('plan-edit.test.js');
