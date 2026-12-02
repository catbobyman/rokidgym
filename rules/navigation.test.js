require('../tests/tap.js');
// 浏览规则自检：node rules/navigation.test.js
const { createGridNav } = require('./navigation.js');
const { dirOf } = require('./input.js');
console.assert(dirOf('ArrowUp') === 1 && dirOf('ArrowRight') === 1 && dirOf('ArrowDown') === -1 && dirOf('ArrowLeft') === -1 && dirOf('Enter') === 0,
  '向前滑 / 右 = 下一项，向后滑 / 左 = 上一项，其他键 = 0');

// 网格：部位 肩→胸→腹→腿→全身，难度 入门→中等→进阶，每格 3 个动作。向前走到头就停，向后退到头也停。
const PARTS = ['肩', '胸', '腹', '腿', '全身'], LEVELS = ['入门', '中等', '进阶'];
const nav = createGridNav(PARTS, LEVELS, () => 3, { part: '全身', level: '入门' });
const at = () => `${nav.part()}·${nav.level()}·${nav.index()}`;

nav.step(1); nav.step(1); console.assert(at() === '全身·入门·2', '入口内滑动: ' + at());
nav.step(1); console.assert(at() === '全身·中等·0', '到边向前 → 下一难度第 0 个: ' + at());
nav.step(-1); console.assert(at() === '全身·入门·2', '向后 → 上一难度最后: ' + at());
nav.step(-1); nav.step(-1); nav.step(-1); console.assert(at() === '腿·进阶·2', '入门第 0 个再向后 → 上一部位最高难度最后: ' + at());
for (let i = 0; i < 10; i++) nav.step(1); console.assert(at() === '全身·进阶·2', '进到最后一格，多走的步不动: ' + at());
nav.step(1); console.assert(at() === '全身·进阶·2', '最后一格 不再进: ' + at());
nav.step(-1); nav.step(-1); console.assert(at() === '全身·进阶·0', '退到进阶第一格: ' + at());
nav.step(-1); console.assert(at() === '全身·中等·2', '退到上一难度最后: ' + at());
for (let i = 0; i < 9; i++) nav.step(-1); console.assert(at() === '腿·中等·2', '连退 9 步: ' + at());
for (let i = 0; i < 40; i++) nav.step(-1); console.assert(at() === '肩·入门·0', '一路退到网格最前，多退的步不动: ' + at());

console.done('navigation.test.js');
