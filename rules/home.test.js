require('../tests/tap.js');
// 首页规则自检：node rules/home.test.js
// 首页是一个四层的菜单，每一层都是「标题 + 几行」，一屏放得下：
//   Rokidgym → 预设方案 → 系统方案 → 全身 / 肩 / 胸 / 腹 / 腿 → 入门 / 中等 / 进阶（单击开练）
// 这里测的是：每一层显示什么、每一行通向哪。菜单机制本身在 menu.test.js。
const { menuLevel, createHomeMenu } = require('./home.js');
const { menuView } = require('./menu.js');
const { planMinutes } = require('./plan-edit.js');

// ---- 一套方案几分钟：按组数和时长算，四舍五入到整分钟，至少 1 分钟 ----
console.assert(planMinutes({ blocks: [] }) === 1, '空方案也显示 1 分钟');
console.assert(planMinutes({ blocks: [{ sets: 2, workSec: 30, restSec: 15 }] }) === 2, '2 组 × 45 秒 = 90 秒 → 2 分钟');
console.assert(planMinutes({ blocks: [{ sets: 10, workSec: 45, restSec: 15 }] }) === 10, '10 组 × 60 秒 → 10 分钟');

// ---- 每一层显示什么。path 是一路选中的行的 id ----
const none = [];                                                      // 还没有自己的方案
const names = (lv) => lv.rows.map((r) => r.name).join(',');
const root = menuLevel([], none);
console.assert(root.title === 'Rokidgym' && names(root) === '预设方案,AI 排课', '第一层：Rokidgym，两行: ' + names(root));
console.assert(root.rows[1].go === 'ai-plan' && !root.rows[1].next && !root.rows[1].plan, '「AI 排课」通向 AI 排课页');

const preset = menuLevel(['preset'], none);
console.assert(preset.title === '预设方案' && names(preset) === '系统方案,我的方案', '第二层：预设方案下面两行: ' + names(preset));

const system = menuLevel(['preset', 'system'], none);
console.assert(system.title === '系统方案' && names(system) === '全身,肩,胸,腹,腿', '第三层：系统方案 = 五个部位，全身在前: ' + names(system));
console.assert(system.rows.every((r) => r.plan === undefined && r.go === undefined && r.next.length === 3), '部位行是菜单，不是方案');

const whole = menuLevel(['preset', 'system', '全身'], none);
console.assert(whole.title === '全身' && names(whole) === '入门,中等,进阶', '第四层：全身的三个难度: ' + names(whole));
console.assert(whole.rows.map((r) => r.value).join(',') === '5 分钟,8 分钟,9 分钟', '每个难度一行，右边是算出来的时长: ' + whole.rows.map((r) => r.value).join(','));
console.assert(whole.rows.every((r) => r.plan && r.go === 'train' && r.plan.part === '全身' && r.plan.level === r.name && r.plan.id === 'cell-全身-' + r.name && r.next === undefined), '每一行带着可以直接开练的那套方案，通向跟练页');
console.assert(planMinutes(whole.rows[0].plan) === 5, '行上的时长和方案自己对得上');

const shoulder = menuLevel(['preset', 'system', '肩'], none);
console.assert(shoulder.title === '肩 · 要哑铃' && shoulder.rows.every((r) => r.plan.needsDumbbell), '肩的标题提醒要哑铃: ' + shoulder.title);
console.assert(menuLevel(['preset', 'system', '胸'], none).title === '胸', '别的部位不加提醒');

// ---- 占位：还没有自己的方案（票 05、06 做）----
const emptyMine = menuLevel(['preset', 'mine'], none);
console.assert(emptyMine.title === '我的方案' && names(emptyMine) === '下一版提供' && !emptyMine.rows[0].plan && !emptyMine.rows[0].go && !emptyMine.rows[0].next, '没有自己的方案时是占位');

// ---- 我的方案：有自己排的就列出来，单击开练 ----
const mine = [{ id: 'm1', name: '周日胸肩', blocks: [{ sets: 2, workSec: 30, restSec: 15 }] }];
const mineLv = menuLevel(['preset', 'mine'], mine);
console.assert(mineLv.title === '我的方案' && mineLv.rows.length === 1 && mineLv.rows[0].name === '周日胸肩' && mineLv.rows[0].value === '2 分钟', '我的方案：每行名字加时长');
console.assert(mineLv.rows[0].plan === mine[0] && mineLv.rows[0].go === 'train', '行里带着原方案，通向跟练页');

// ---- 走一遍：单击一层层进去，最后一层单击开练；双击一层层回去，选中还原成进来时选的那一行 ----
const menu = createHomeMenu(() => none);
console.assert(menu.path().length === 0 && menu.sel() === 0, '一开始在第一层，选中第一行');
console.assert(menu.enter() === 'down' && menu.level().title === '预设方案' && menu.sel() === 0, '单击「预设方案」进第二层，选中从第一行开始');
console.assert(menu.enter() === 'down' && menu.level().title === '系统方案', '单击「系统方案」进第三层');
menu.select(1);                                                       // 肩
console.assert(menu.enter() === 'down' && menu.level().title === '肩 · 要哑铃', '单击「肩」进第四层');
menu.select(2);                                                       // 进阶
const res = menu.enter();
console.assert(res && res.go === 'train' && res.plan.id === 'cell-肩-进阶' && menu.path().length === 3, '第四层单击 = 带着这一套去跟练页，层级不再往下: ' + (res && res.plan && res.plan.id));
console.assert(menu.back() === true && menu.level().title === '系统方案' && menu.sel() === 1 && menu.level().rows[1].name === '肩', '双击回到第三层，选中还是「肩」');
console.assert(menu.back() === true && menu.level().title === '预设方案' && menu.sel() === 0, '再双击回到第二层，选中还是「系统方案」');
console.assert(menu.back() === true && menu.level().title === 'Rokidgym' && menu.sel() === 0, '再双击回到第一层，选中还是「预设方案」');
console.assert(menu.back() === false && menu.path().length === 0, '第一层没有上一层');

// ---- 第一层点「AI 排课」：去排课页，首页留在第一层 ----
const m2 = createHomeMenu(() => none);
m2.select(1);
const go = m2.enter();
console.assert(go && go.go === 'ai-plan' && go.plan === null && m2.path().length === 0 && m2.level().title === 'Rokidgym', '单击「AI 排课」通向排课页，不改变层级');

// ---- 占位行点了没反应 ----
const m4 = createHomeMenu(() => none);
m4.enter(); m4.select(1); m4.enter();                                 // 预设方案 → 我的方案（还没有方案）
console.assert(m4.enter() === null && m4.level().title === '我的方案', '占位行单击没反应，还留在这一层');

// ---- 我的方案那一层单击开练自己排的 ----
const m3 = createHomeMenu(() => mine);
m3.enter(); m3.select(1); m3.enter();                                 // 预设方案 → 我的方案
const own = m3.enter();
console.assert(m3.level().title === '我的方案' && own.go === 'train' && own.plan === mine[0], '我的方案：单击 = 带着自己排的那套去跟练页');

// ---- 要显示什么：标题、位置指示、每行的开关（模板里不做比较，只看开关）----
const view = menuView(system, 1, true);
console.assert(view.title === '系统方案' && view.pos === '2/5', '标题和位置指示 = 选中第几行 / 共几行: ' + view.pos);
console.assert(view.rows.filter((r) => r.sel).length === 1 && view.rows[1].sel === true, '恰好一行是选中态');
console.assert(view.rows.every((r) => r.off === !r.sel), '未选中开关和选中开关正好相反');
console.assert(view.rows[1].mark === '▶' && view.rows.filter((r) => r.mark).length === 1, '只有选中行带 ▶');
console.assert(view.rows[1].name === '肩' && view.rows[1].value === '', '菜单行没有右栏，给空串');
console.assert(view.showHint === true && menuView(system, 0, false).showHint === false, '提示开关原样带过去（显示过三次之后不再显示）');
const v4 = menuView(whole, 0, false);
console.assert(v4.pos === '1/3' && v4.rows[0].name === '入门' && v4.rows[0].value === '5 分钟', '第四层：难度在左，时长在右');

console.done('home.test.js');
