require('../tests/tap.js');
// 首页规则自检：node rules/home.test.js
// 首页只回答两件事：今天练什么、怎么开始。所以这里测的是：行怎么排、每行写什么、选中怎么移、按键干什么、要显示什么。
const { homeRows, moveSel, homeAction, homeView } = require('./home.js');
const { planMinutes } = require('./plan-edit.js');

// ---- 一套方案几分钟：按组数和时长算，向上取整到整分钟，至少 1 分钟 ----
console.assert(planMinutes({ blocks: [] }) === 1, '空方案也显示 1 分钟');
console.assert(planMinutes({ blocks: [{ sets: 2, workSec: 30, restSec: 15 }] }) === 2, '2 组 × 45 秒 = 90 秒 → 2 分钟');
console.assert(planMinutes({ blocks: [{ sets: 10, workSec: 45, restSec: 15 }] }) === 10, '10 组 × 60 秒 → 10 分钟');

// ---- 行：自己排的在前，内置的在后；每行只有名字和时长 ----
const mine = [{ id: 'm1', name: '周日胸肩', blocks: [{ sets: 2, workSec: 30, restSec: 15 }] }];
const builtin = [{ id: 'b1', name: '全身入门', blocks: [] }, { id: 'b2', name: '核心中等', blocks: [{ sets: 3, workSec: 30, restSec: 20 }] }];
const rows = homeRows({ mine, builtin });
console.assert(rows.map(r => r.id).join(',') === 'm1,b1,b2', '自己排的在前、内置的在后: ' + rows.map(r => r.id));
console.assert(rows[0].name === '周日胸肩' && rows[0].duration === '2 分钟', '每行分两栏：名字和时长分开给，页面左名字右时长: ' + JSON.stringify(rows[0]));
console.assert(rows[1].duration === '1 分钟', '内置方案也按同样规则算时长: ' + rows[1].duration);
console.assert(rows[2].duration === '3 分钟', '3 组 × 50 秒 = 150 秒 = 2.5 分钟，四舍五入成 3: ' + rows[2].duration);
console.assert(rows[1].name === '全身入门', '名字原样带过去');
console.assert(rows[0].plan === mine[0], '行里带着原方案，开练时直接用');
console.assert(homeRows({ mine: [], builtin }).length === 2, '没有自己排的方案时只有内置的');

// ---- 选中怎么移：向前滑下一行，向后滑上一行，到头绕回 ----
console.assert(moveSel(0, 1, 5) === 1 && moveSel(3, 1, 5) === 4, '向前滑 = 下一行');
console.assert(moveSel(3, -1, 5) === 2 && moveSel(0, -1, 5) === 4, '向后滑 = 上一行，第一行再向后绕到最后一行');
console.assert(moveSel(4, 1, 5) === 0, '最后一行再向前绕到第一行');
console.assert(moveSel(0, 1, 0) === 0 && moveSel(7, 1, 3) === 2, '没有方案时停在 0；选中越界时先绕回范围内再移（7 ≡ 第 1 行，向前一行是 2）');

// ---- 按键干什么：单击开始，前后滑移动；双击不处理（交给系统 = 退出智能体）----
console.assert(homeAction('Enter') === 'start', '单击 = 开始');
console.assert(homeAction('ArrowUp') === 'next' && homeAction('ArrowRight') === 'next', '向前滑 = 下一行');
console.assert(homeAction('ArrowDown') === 'prev' && homeAction('ArrowLeft') === 'prev', '向后滑 = 上一行');
console.assert(homeAction('Backspace') === null, '双击不处理，页面也不拦');
console.assert(homeAction('Whatever') === null, '不认识的键不处理');

// ---- 要显示什么：位置指示、每行的开关（模板里不做比较，只看开关）、提示只在前几次 ----
const view = homeView(rows, 1, true);
console.assert(view.pos === '2/3', '位置指示 = 选中第几行 / 共几行: ' + view.pos);
console.assert(view.rows.filter(r => r.sel).length === 1 && view.rows[1].sel === true, '恰好一行是选中态');
console.assert(view.rows.every(r => r.off === !r.sel), '未选中开关和选中开关正好相反');
console.assert(view.rows[1].mark === '▶' && view.rows[0].mark === '' && view.rows[2].mark === '', '只有选中行带 ▶');
console.assert(view.rows[1].name === '全身入门' && view.rows[1].duration === '1 分钟' && view.showHint === true, '名字和时长原样带过去，提示开关原样带过去');
console.assert(homeView(rows, 0, false).showHint === false, '提示显示过三次之后不再显示');

console.done('home.test.js');
