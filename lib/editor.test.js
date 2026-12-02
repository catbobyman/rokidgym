require('./tap.js');
const { createEditor, persist, builderKey } = require('./editor.js');
const draft = { blocks: [{ slug: 'a', sets: 2, workSec: 30, restSec: 15 }, { slug: 'b', sets: 3, workSec: 20, restSec: 10 }] };
const e = createEditor(draft);
console.assert(e.key('ArrowRight') === 'changed' && draft.blocks[0].sets === 3, '右滑调组数');
e.key('Enter'); console.assert(e.state.f === 1, '单击切到时长');
for (let i = 0; i < 30; i++) e.key('ArrowRight');
console.assert(draft.blocks[0].workSec === 120, '时长上限 120');
e.key('ArrowUp'); e.key('ArrowUp'); console.assert(e.state.row === 1, '向前滑 = 下一行，到最后一行停住');
for (let i = 0; i < 30; i++) e.key('ArrowLeft');
console.assert(draft.blocks[1].workSec === 10, '时长下限 10');
e.key('ArrowDown'); e.key('ArrowDown'); console.assert(e.state.row === 0, '向后滑 = 上一行，到第一行停住');
console.assert(e.key('Backspace') === null, 'Backspace 不归 editor 管');
const empty = createEditor({ blocks: [] });
console.assert(empty.key('ArrowUp') === 'library', '空列表任何键去动作库');

// 按键决策：双击永远先保存返回；空列表时其余键（含 Enter）都去动作库
console.assert(builderKey(e, 'Backspace') === 'save' && builderKey(empty, 'Backspace') === 'save', '双击 = 保存返回，空列表也一样');
for (const k of ['Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) console.assert(builderKey(empty, k) === 'library', '空列表按 ' + k + ' 去动作库');
console.assert(builderKey(e, 'Enter') === 'changed' && builderKey(e, 'Whatever') === null, '有列表时 Enter = 换项，未知键不处理');

// persist: 新增 / 覆盖 / 空则删
let plans = [{ id: 'a', blocks: [{}] }];
plans = persist(plans, { id: 'b', blocks: [{}, {}] }); console.assert(plans.length === 2, '新增');
plans = persist(plans, { id: 'a', blocks: [{}, {}, {}] }); console.assert(plans.length === 2 && plans.find(p => p.id === 'a').blocks.length === 3, '覆盖同 id');
plans = persist(plans, { id: 'a', blocks: [] }); console.assert(plans.length === 1 && plans[0].id === 'b', '空则删');
console.log('editor.test.js: all asserts passed');
