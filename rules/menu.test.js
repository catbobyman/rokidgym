require('../tests/tap.js');
// 通用菜单机制的测试：node rules/menu.test.js
// 首页和 AI 排课页共用这一套：走到哪一层、选中第几行、单击进哪、双击回哪、一屏只显示几行。
// 这里用一个假的三层菜单试机制本身；每一层具体显示什么，各页自己的测试管。
const { createMenu, menuAction, menuView, moveSel } = require('./menu.js');

// 假菜单：第一层三行（进长列表 / 去别的页 / 占位），第二层「长列表」有 12 行，超过一屏
const tree = (path) => {
  const [a] = path;
  if (a === undefined) return { title: '根', rows: [{ id: 'list', name: '长列表', next: ['list'] }, { id: 'page', name: '去别的页', go: 'train', plan: { id: 'p1' } }, { id: 'todo', name: '占位' }] };
  if (a === 'list') return { title: '十二行', rows: Array.from({ length: 12 }, (v, i) => ({ id: 'r' + i, name: '第' + (i + 1) + '行' })) };
  return { title: '?', rows: [] };
};
const names = (v) => v.rows.map((r) => r.name).join();

// ---- 一屏最多显示 5 行，选中的那行始终在里面。位置指示写的是全部行数 ----
const menu = createMenu(tree);
menu.enter();                                                        // 进长列表
let v = menuView(menu.level(), menu.sel(), false);
console.assert(names(v) === '第1行,第2行,第3行,第4行,第5行', '12 行的层一屏只显示 5 行，从第一行开始: ' + names(v));
console.assert(v.pos === '1/12', '位置指示写的是选中第几行 / 共几行: ' + v.pos);
const firstShown = { 0: 1, 2: 1, 3: 2, 6: 5, 11: 8 };                // 选中第几行（从 0 数）→ 一屏第一行是第几行
for (const i of [0, 2, 3, 6, 11]) {
  menu.select(i);
  v = menuView(menu.level(), menu.sel(), false);
  console.assert(v.rows.length === 5 && v.rows[0].name === '第' + firstShown[i] + '行' && v.rows[4].name === '第' + (firstShown[i] + 4) + '行', `选中第 ${i + 1} 行时显示第 ${firstShown[i]} 到 ${firstShown[i] + 4} 行: ` + names(v));
  console.assert(v.rows.filter((r) => r.sel).length === 1 && v.rows[i - firstShown[i] + 1].sel === true && v.pos === `${i + 1}/12`, `选中第 ${i + 1} 行：恰好一行选中，位置指示对得上`);
}
menu.back();                                                         // 回第一层
v = menuView(menu.level(), menu.sel(), false);
console.assert(v.rows.length === 3 && names(v) === '长列表,去别的页,占位' && v.title === '根' && v.prev === false && v.next === false, '不超过 5 行的层全部显示，标题原样带过去，不用翻页');

// ---- 行带着自己在整张列表里的序号；列表比一屏长时告诉页面可以翻页 ----
// （手机点按要用：一屏只显示 5 行时，屏幕上的第几行不等于列表里的第几行；手机没有滑动，靠「‹ ›」翻页）
menu.enter();
menu.select(6);
v = menuView(menu.level(), menu.sel(), false);
console.assert(v.rows[0].i === 4 && v.rows[2].i === 6 && v.rows[2].sel === true, '每行带着它在整张列表里的序号 i');
console.assert(v.prev === true && v.next === true, '列表比一屏长：前后翻页按钮都显示');
menu.select(11);
console.assert(menuView(menu.level(), 11, false).next === false && menuView(menu.level(), 11, false).prev === true, '到最后一行：后面的按钮收起');
console.assert(menuView(menu.level(), 0, false).prev === false && menuView(menu.level(), 0, false).next === true, '在第一行：前面的按钮收起');

// ---- 手机翻一屏：选中跳 5 行，到头就停 ----
menu.select(0); menu.page(1);
console.assert(menu.sel() === 5, '往后翻一屏：从第 1 行到第 6 行');
menu.page(1);
console.assert(menu.sel() === 10, '再翻：到第 11 行');
menu.page(1);
console.assert(menu.sel() === 11, '再翻：停在最后一行');
menu.page(-1);
console.assert(menu.sel() === 6, '往前翻一屏：回到第 7 行');
menu.page(-1); menu.page(-1); menu.page(-1);
console.assert(menu.sel() === 0, '一直往前翻：停在第一行');
menu.back();                                                         // 回第一层

// ---- 行可以通向别的页面：enter() 返回 { go, plan }；占位行返回 null；进入下一层返回 'down' ----
console.assert(menu.enter() === 'down' && menu.level().title === '十二行', '有 next 的行：进入下一层，返回 down');
menu.back();
menu.select(1);
console.assert(menu.row().id === 'page', 'row() 是当前选中的那一行');
const go = menu.enter();
console.assert(go && go.go === 'train' && go.plan && go.plan.id === 'p1' && menu.path().length === 0, '有 go 的行：返回去哪一页、带着哪套方案，层级不变');
menu.select(2);
console.assert(menu.enter() === null && menu.path().length === 0, '既没有 next 也没有 go 的行：占位，没反应');

// ---- 值层：行上带 pick 的，单击 = 把这个值交给页面并回到上一层（选中还原），返回 'picked' ----
const picked = [];
const pm = createMenu((path) => (path.length ? { title: '值', rows: [{ id: 'a', name: '甲', pick: { x: 1 } }, { id: 'b', name: '乙', pick: { x: 2 } }] } : { title: '根', rows: [{ id: 'x', name: '设置', next: ['x'] }] }), (v) => picked.push(v));
pm.enter();                                                         // 进值层
pm.select(1);
console.assert(pm.enter() === 'picked' && picked.length === 1 && picked[0].x === 2 && pm.path().length === 0 && pm.sel() === 0 && pm.level().title === '根', '选了一个值：值交出去了，人回到了上一层，选中还在原来那一行');
pm.enter();                                                         // 再进值层
pm.select(0);
console.assert(pm.back() === true && picked.length === 1 && pm.path().length === 0 && pm.level().title === '根', '值层里双击 = 不选，直接回');
console.assert(createMenu((path) => ({ title: '值', rows: [{ id: 'a', name: '甲', pick: { x: 1 } }] })).enter() === null, '页面没说要怎么处理值时，点它是没反应的');

// ---- 按键：单击进入，前后滑移动，双击回上一层；第一层的双击不处理 ----
console.assert(menuAction('Enter', []) === 'enter' && menuAction('Enter', ['list']) === 'enter', '单击 = 进入');
console.assert(menuAction('ArrowUp', []) === 'next' && menuAction('ArrowRight', []) === 'next', '向前滑 = 下一行');
console.assert(menuAction('ArrowDown', ['list']) === 'prev' && menuAction('ArrowLeft', ['list']) === 'prev', '向后滑 = 上一行');
console.assert(menuAction('Backspace', ['list']) === 'back', '第二层以后双击 = 回上一层');
console.assert(menuAction('Backspace', []) === null, '第一层双击不处理');
console.assert(menuAction('Whatever', []) === null, '不认识的键不处理');

// ---- 选中怎么移：向前滑下一行，向后滑上一行，到头绕回 ----
console.assert(moveSel(0, 1, 5) === 1 && moveSel(3, 1, 5) === 4, '向前滑 = 下一行');
console.assert(moveSel(3, -1, 5) === 2 && moveSel(0, -1, 5) === 4, '向后滑 = 上一行，第一行再向后绕到最后一行');
console.assert(moveSel(4, 1, 5) === 0, '最后一行再向前绕到第一行');
console.assert(moveSel(0, 1, 0) === 0 && moveSel(7, 1, 3) === 2, '没有行时停在 0；选中越界时先绕回范围内再移');

// ---- 按钮：列表下面单独放一个能按的。镜腿滑得到、单击才触发；其余的行点了没反应。
// 一进来选中在第一行，不默认停在按钮上（2026-12-02 小陈定）；按钮要占一行，列表一屏就少显示一行 ----
const withBtn = (path) => (path.length
  ? { title: '列表', rows: Array.from({ length: 12 }, (v, i) => ({ id: 'r' + i, name: '第' + (i + 1) + '行' })).concat([{ id: 'start', name: '开练', button: true, go: 'train', plan: { id: 'p' } }]) }
  : { title: '根', rows: [{ id: 'x', name: '设置', next: ['x'] }, { id: 'go', name: '开始', button: true, go: 'train', plan: { id: 'p' } }] });
const bm = createMenu(withBtn);
console.assert(bm.sel() === 0 && bm.row().id === 'x', '有按钮的层，一进来也选中在第一行');
v = menuView(bm.level(), bm.sel(), false);
console.assert(names(v) === '设置' && v.rows[0].sel === true && v.button && v.button.name === '开始' && v.button.sel === false && v.button.off === true && v.pos === '1/2', '按钮不算列表里的行，单独交给页面；没选中时按钮不亮');
bm.select(1);
const bgo = bm.enter();
console.assert(bm.row().button === true && bgo && bgo.go === 'train' && bgo.plan.id === 'p', '选中按钮单击 = 它通向的地方');
bm.select(0);
console.assert(bm.enter() === 'down' && bm.sel() === 0, '进了有按钮的层：选中也在第一行');
v = menuView(bm.level(), bm.sel(), false);
console.assert(v.rows.length === 4 && names(v) === '第1行,第2行,第3行,第4行' && v.button.sel === false && v.button.off === true && v.pos === '1/13', '有按钮时列表一屏 4 行；按钮在下面，没选中: ' + names(v));
console.assert(v.prev === false && v.next === true, '列表比一屏长：后面的翻页按钮显示');
bm.select(5);
v = menuView(bm.level(), bm.sel(), false);
console.assert(v.rows.length === 4 && names(v) === '第4行,第5行,第6行,第7行' && v.rows[2].sel === true && v.pos === '6/13', '在列表里滑：窗口跟着走，按钮照样在下面');
bm.select(11);
console.assert(names(menuView(bm.level(), 11, false)) === '第9行,第10行,第11行,第12行', '滑到列表最后一行：显示最后 4 行');
console.assert(bm.enter() === null, '列表里的行没有通向的地方：单击没反应');
bm.move(1);
v = menuView(bm.level(), bm.sel(), false);
console.assert(bm.sel() === 12 && v.button.sel === true && names(v) === '第9行,第10行,第11行,第12行' && v.pos === '13/13', '列表最后一行再向前滑，到按钮：按钮亮，窗口停在它上面那 4 行');
console.assert(v.prev === true && v.next === false, '按钮是最后一站：后面的翻页按钮收起');
bm.move(1);
console.assert(bm.sel() === 0 && names(menuView(bm.level(), 0, false)) === '第1行,第2行,第3行,第4行', '按钮再向前滑，绕回第一行');
bm.move(-1);
console.assert(bm.sel() === 12, '第一行向后滑一次，绕到按钮');
bm.select(12);
bm.page(-1);
console.assert(bm.sel() === 8, '手机从按钮往前翻一屏：跳 4 行，和一屏的行数一样');

console.done('menu.test.js');
