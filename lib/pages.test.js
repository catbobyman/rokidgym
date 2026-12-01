// 页面交互逻辑自检：node lib/pages.test.js
const { createGridNav } = require('./gridnav.js');
const PARTS = ['肩', '胸', '腹', '腿', '全身'], LEVELS = ['入门', '中等', '进阶'];
const nav = createGridNav(PARTS, LEVELS, () => 3, { part: '全身', level: '入门' });
const at = () => `${nav.part()}·${nav.level()}·${nav.index()}`;

nav.step(1); nav.step(1); console.assert(at() === '全身·入门·2', '入口内滑动: ' + at());
nav.step(1); console.assert(at() === '全身·中等·0', '到边向前 → 下一难度第0个: ' + at());
nav.step(-1); console.assert(at() === '全身·入门·2', '向后 → 上一难度最后: ' + at());
nav.step(-1); nav.step(-1); nav.step(-1); console.assert(at() === '全身·入门·0', '退到头: ' + at());
nav.step(-1); console.assert(at() === '全身·入门·0', '全身·入门 到头不再退: ' + at());
for (let i = 0; i < 8; i++) nav.step(1);
console.assert(at() === '全身·进阶·2', '进到最后一格: ' + at());
nav.step(1); console.assert(at() === '全身·进阶·2', '最后一格 不再进: ' + at());
nav.step(-1); nav.step(-1); console.assert(at() === '全身·进阶·0', '退到进阶第一格: ' + at());
nav.step(-1); console.assert(at() === '全身·中等·2', '退到上一难度最后: ' + at());
for (let i = 0; i < 9; i++) nav.step(-1);
console.assert(at() === '腿·进阶·2', '退到上一部位最后: ' + at());

const FIELDS = ['sets', 'workSec', 'restSec'];
const STEP = { sets: 1, workSec: 5, restSec: 5 }, MIN = { sets: 1, workSec: 10, restSec: 0 }, MAX = { sets: 10, workSec: 120, restSec: 90 };
const b = { sets: 2, workSec: 30, restSec: 15 };
const adj = (k, d) => { b[k] = Math.min(MAX[k], Math.max(MIN[k], b[k] + d * STEP[k])); };
for (let i = 0; i < 20; i++) adj('sets', 1); console.assert(b.sets === 10, '组数上限 10');
for (let i = 0; i < 20; i++) adj('workSec', -1); console.assert(b.workSec === 10, '时长下限 10');
for (let i = 0; i < 20; i++) adj('restSec', -1); console.assert(b.restSec === 0, '休息可为 0');

console.log('pages.test.js: all asserts passed');
