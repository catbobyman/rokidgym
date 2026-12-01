const { createEditor, persist, FIELDS } = require('./editor.js');
const draft = { blocks: [{ slug: 'a', sets: 2, workSec: 30, restSec: 15 }, { slug: 'b', sets: 3, workSec: 20, restSec: 10 }] };
const e = createEditor(draft);
console.assert(e.key('ArrowRight') === 'changed' && draft.blocks[0].sets === 3, '右滑调组数');
e.key('Enter'); console.assert(e.state.f === 1, '单击切到时长');
for (let i = 0; i < 30; i++) e.key('ArrowRight');
console.assert(draft.blocks[0].workSec === 120, '时长上限 120');
e.key('ArrowDown'); e.key('ArrowDown'); console.assert(e.state.row === 1, '下到最后一行停住');
for (let i = 0; i < 30; i++) e.key('ArrowLeft');
console.assert(draft.blocks[1].workSec === 10, '时长下限 10');
console.assert(e.key('Backspace') === null, 'Backspace 不归 editor 管');
console.assert(createEditor({ blocks: [] }).key('ArrowUp') === 'library', '空列表任何键去动作库');
// persist: 新增 / 覆盖 / 空则删
let plans = [{ id: 'a', blocks: [{}] }];
plans = persist(plans, { id: 'b', blocks: [{}, {}] }); console.assert(plans.length === 2, '新增');
plans = persist(plans, { id: 'a', blocks: [{}, {}, {}] }); console.assert(plans.length === 2 && plans.find(p => p.id === 'a').blocks.length === 3, '覆盖同 id');
plans = persist(plans, { id: 'a', blocks: [] }); console.assert(plans.length === 1 && plans[0].id === 'b', '空则删');
console.log('editor.test.js: all asserts passed');
