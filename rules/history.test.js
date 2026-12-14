require('../tests/tap.js');
// 训练记录页的规则自检：node rules/history.test.js
const { historyLevel, createHistoryMenu, repeatRecord } = require('./history.js');
const { screenView } = require('./menu.js');

const rec = (at, name, seconds, results) => ({ at, seconds, finished: true, plan: { id: 'p' + at, name, blocks: results.map((r, i) => ({ slug: i ? 'plank' : 'push-up', sets: r.length, workSec: 30, restSec: 15 })) }, results });
const records = [rec(100, '周日胸肩', 95, ['ff', 'f']), rec(200, '全身入门', 255, ['ff', 'ff', 'fn'])];   // 新的在后

// ---- 没有记录 ----
const empty = historyLevel([], []);
console.assert(empty.title === '训练记录' && empty.tag === 'Rokidgym' && empty.rows.length === 0 && empty.context === '完成训练后，记录出现在这里', '还没有记录：说明一句话（照原型），没有行');
console.assert(screenView(empty, 0, true).pos === '' && screenView(empty, 0, true).rows.length === 0, '没有行：不显示位置指示');

// ---- 列表：新的在最上面，每行是方案名 + 用时 + 做满几组 ----
const list = historyLevel([], records);
console.assert(list.rows.map((r) => r.name).join() === '全身入门,周日胸肩', '新的在最上面');
console.assert(list.rows[0].value === '04:15 · 5组' && list.rows[0].next[0] === '200' && list.rows[1].value === '01:35 · 3组' && list.context === '共 2 条', '右边是「用时 · 做满几组」（照原型的写法），单击进这一条: ' + list.rows.map((r) => r.value).join(' | '));
console.assert(screenView(list, 0, true).rows.map((r) => r.icon).join() === '\uE19A,\uE19A', '每一行是时钟图标');

// ---- 一条记录：只有一行「再练一次」（带着记录里存的那套方案）。照原型，这一屏不列动作 ----
const one = historyLevel(['200'], records);
console.assert(one.title === '全身入门' && one.tag === '训练记录' && one.context === '5 / 6 组 · 用时 04:15', '标题是方案名，下面是做满几组和用时: ' + one.context);
console.assert(one.rows[0].name === '再练一次' && one.rows[0].main === true && one.rows[0].go === 'train' && one.rows[0].plan === records[1].plan, '再练一次：带着记录里的方案去跟练页');
console.assert(one.rows.length === 1 && one.rows[0].icon === 'play' && one.info === undefined, '只有一行，带播放图标，没有动作明细');
console.assert(historyLevel(['999'], records).title === '训练记录', '找不到那一条：回到列表');

// ---- 走一遍 ----
const menu = createHistoryMenu(() => records);
console.assert(menu.enter() === 'down' && menu.level().title === '全身入门', '单击进最新的那一条');
const res = menu.enter();
console.assert(res.go === 'train' && res.plan.id === 'p200', '单击再练一次：去跟练页');
console.assert(menu.back() === true && menu.level().title === '训练记录' && menu.sel() === 0 && menu.back() === false, '双击回列表；列表是第一层');
const v = screenView(historyLevel(['200'], records), 0, true);
console.assert(v.rows[0].sel === true && v.rows[0].main === true && v.rows[0].hasBand === true && v.rows[0].bandColor === '#40FF5E' && v.rows[0].icon === '\uE3D0' && v.pos === '' && v.info.length === 0 && v.hasInfo === false && v.showHint === true && v.hint === '前后滑选中 · 单击确认', '要显示什么：选中在再练一次上（亮绿底的主操作），没有详情块，底部有提示');

console.assert(repeatRecord(records).plan.id === 'p200' && repeatRecord(records, 2).plan.id === 'p100', '重练按列表最新在前，未指定默认最近一次');
console.assert(repeatRecord(records, undefined, 100).plan.id === 'p100' && repeatRecord(records, 1, 100).plan.id === 'p200', '指定序号优先，未指定则用选中详情');
for (const invalid of [0, -1, 1.5, 3, '2', null]) {
  console.assert(!repeatRecord(records, invalid, 100).plan, '非法序号不能改练选中记录或最近一次');
}
console.assert(!repeatRecord(records, undefined, 999).plan && !!repeatRecord([]).say, '失效详情或空记录都拒绝重练');
const old = rec(300, '部分失效', 60, ['f', 'f']);
old.plan.blocks[0].slug = 'gone';
console.assert(repeatRecord([old]).plan.blocks.length === 1 && old.plan.blocks.length === 2, '重练时过滤下架动作但保留历史');

console.done('history.test.js');
