require('../tests/tap.js');
// 内置方案派生规则自检：node rules/builtin-plans.test.js
// 内置方案不手写，从动作库按规则算出来：每个「部位 × 档位」一套，取这一格的全部动作，组数和时长按档位定。
// 部位 7 类（全身在前，有氧并进全身，肩和臂合成肩臂）；拉伸的三档是三个场景（热身 / 放松 / 久坐）——小陈 2026-12-04 定的。
const { derivePlan, builtInPlans, defaultPlan, LEVEL_RULE, blocksOf } = require('./builtin-plans.js');
const { PARTS, LEVELS, SCENES, levelsOf } = require('../data/plans.js');
const { MOVES } = require('../data/moves.js');
const { planMinutes } = require('./plan-edit.js');

console.assert(PARTS.join() === '全身,胸,背,肩臂,腿,腹,拉伸' && LEVELS.join() === '入门,中等,进阶' && SCENES.join() === '热身,放松,久坐', '部位 7 类（全身在前），难度 3 档，拉伸的 3 个场景');
console.assert(levelsOf('胸') === LEVELS && levelsOf('拉伸') === SCENES, '除了拉伸，别的部位都按难度；拉伸按场景');

const all = builtInPlans();
console.assert(all.length === 21, '7 类 × 3 档，共 21 套: ' + all.length);
console.assert(all.slice(0, 4).map((p) => p.id).join() === 'cell-全身-入门,cell-全身-中等,cell-全身-进阶,cell-胸-入门' && all.slice(-3).map((p) => p.id).join() === 'cell-拉伸-热身,cell-拉伸-放松,cell-拉伸-久坐', '部位按名单排（全身在前），拉伸在最后、按场景排: ' + all.map((p) => p.id).join());
console.assert(all.every((p) => p.blocks.every((b) => MOVES[b.slug].part === p.part && MOVES[b.slug].level === p.level)), '每个动作的部位和档位都对得上这套方案');
console.assert(all.every((p) => p.blocks.length > 0), '每一套都有动作（21 格里没有空格子）');

// 组数和时长按档位定。单侧的动作拆成左边、右边两段，两段的组数加起来等于档位规定的组数（档位只给 1 组时两边各做一组）
const totalOf = (p, slug) => p.blocks.filter((b) => b.slug === slug).reduce((a, b) => a + b.sets, 0);
for (const p of all) {
  const r = LEVEL_RULE[p.level];
  console.assert(p.blocks.every((b) => b.workSec === r.workSec && b.restSec === r.restSec && (b.side ? totalOf(p, b.slug) === Math.max(2, r.sets) && b.sets >= 1 : b.sets === r.sets)), p.name + ' 的组数时长按档位规则: ' + JSON.stringify(r));
}
console.assert(LEVEL_RULE['入门'].sets === 2 && LEVEL_RULE['入门'].workSec === 30 && LEVEL_RULE['入门'].restSec === 15, '入门：2 组 30 秒休 15');
console.assert(LEVEL_RULE['中等'].sets === 3 && LEVEL_RULE['中等'].workSec === 30 && LEVEL_RULE['中等'].restSec === 20, '中等：3 组 30 秒休 20');
console.assert(LEVEL_RULE['进阶'].sets === 3 && LEVEL_RULE['进阶'].workSec === 40 && LEVEL_RULE['进阶'].restSec === 20, '进阶：3 组 40 秒休 20');
console.assert(LEVEL_RULE['热身'].sets === 1 && LEVEL_RULE['热身'].workSec === 20 && LEVEL_RULE['热身'].restSec === 10, '热身：每个动作 1 组 20 秒，歇 10');
console.assert(LEVEL_RULE['放松'].sets === 1 && LEVEL_RULE['放松'].workSec === 30 && LEVEL_RULE['放松'].restSec === 10, '放松：每个动作 1 组 30 秒，歇 10');
console.assert(LEVEL_RULE['久坐'].sets === 1 && LEVEL_RULE['久坐'].workSec === 20 && LEVEL_RULE['久坐'].restSec === 10, '久坐：每个动作 1 组 20 秒，歇 10');

// 名字和内容
const byId = (part, level) => all.find((p) => p.part === part && p.level === level);
console.assert(byId('全身', '入门').name === '全身入门' && byId('肩臂', '进阶').name === '肩臂进阶' && byId('拉伸', '放松').name === '拉伸放松', '名字 = 部位 + 档位');
const beginner = defaultPlan(), advancedArms = byId('肩臂', '进阶');
console.assert(beginner.blocks.map((b) => b.slug).join() === 'jumping-jack,cardio-seal-jacks,march-in-place' && beginner.blocks.reduce((n, b) => n + b.sets, 0) === 6, '出厂的全身入门只取这一格剩下的 3 个动作，共 6 组');
console.assert(advancedArms.blocks.map((b) => b.slug).join() === 'barbell-overhead-press' && planMinutes(advancedArms) === 3, '肩臂进阶只剩站姿哑铃推举，约 3 分钟');
console.assert(byId('背', '入门').blocks.map((b) => b.slug).join() === 'lat-pulldown,seated-cable-row,rowing-machine,superman', '背入门 = 高位下拉、坐姿绳索划船、划船机、小燕飞');
console.assert(byId('拉伸', '热身').blocks.length === 5 && byId('拉伸', '放松').blocks.length === 22 && byId('拉伸', '久坐').blocks.length === 4, '拉伸三套：热身 4 个动作，其中 1 个单侧的拆成左右两段 = 5 段；放松 15 个动作，其中 7 个单侧 = 22 段；久坐 3 个动作，1 个单侧 = 4 段（2026-12-08 删掉俯身摆臂、弓步转体、俯身展臂、转头转体）');
console.assert(planMinutes(beginner) === 5 && planMinutes(byId('腿', '入门')) === 18 && planMinutes(byId('拉伸', '放松')) === 15 && planMinutes(byId('拉伸', '热身')) === 3, '时长：全身入门约 5 分钟（3 个 × 2 组 × 45 秒）、腿入门 18 分钟、拉伸放松 15 分钟（22 段各 40 秒）、拉伸热身 3 分钟（5 段各 30 秒）');

// ---- 单侧的动作（有右边的镜像图）：左边、右边各一段，先左后右。拉伸每个动作只有 1 组，就左边一组、右边一组 ----
const sides = (p, slug) => p.blocks.filter((b) => b.slug === slug).map((b) => b.side + b.sets).join();
console.assert(sides(byId('拉伸', '放松'), 'neck-side-stretch') === 'l1,r1' && byId('拉伸', '放松').blocks.filter((b) => b.side === 'l').length === 7, '放松里单侧的 7 个动作：左边一组、右边一组: ' + sides(byId('拉伸', '放松'), 'neck-side-stretch'));
console.assert(sides(byId('拉伸', '久坐'), 'standing-side-bend') === 'l1,r1', '久坐里单侧的站姿体侧屈：左边一组、右边一组');
console.assert(sides(byId('腿', '进阶'), 'bulgarian-split-squat') === 'l2,r1' && planMinutes(byId('腿', '进阶')) === 9, '保加利亚分腿蹲 3 组：左边 2 组、右边 1 组，总组数和时长不变（3 个动作 × 3 组 = 9 分钟）: ' + sides(byId('腿', '进阶'), 'bulgarian-split-squat'));
console.assert(all.every((p) => p.blocks.every((b) => !b.side || MOVES[b.slug].spriteR)), '只有单侧的动作才带左右');
console.assert(all.every((p) => p.blocks.every((b, i) => !(b.side === 'r' && i === 0) && (b.side !== 'r' || p.blocks[i - 1].side === 'l'))), '右边那一段紧跟在左边那一段后面');
// 组数怎么分：平分，左边先做；单数时左边多一组；再少两边也各有一组
const uni = { p: { name: 'P', part: '腿', level: '进阶', gear: null, spriteR: 'kf-p-r' }, q: { name: 'Q', part: '腿', level: '进阶', gear: null } };
const split = (n) => blocksOf('p', n, 40, 20, uni).map((b) => b.side + b.sets).join();
console.assert(split(1) === 'l1,r1' && split(2) === 'l1,r1' && split(3) === 'l2,r1' && split(4) === 'l2,r2' && split(5) === 'l3,r2', '单侧的动作：组数左右平分，单数左边多一组，至少两边各一组: ' + [1, 2, 3, 4, 5].map(split).join(' '));
console.assert(JSON.stringify(blocksOf('q', 3, 40, 20, uni)) === JSON.stringify([{ slug: 'q', sets: 3, workSec: 40, restSec: 20 }]), '别的动作一段，不带左右: ' + JSON.stringify(blocksOf('q', 3, 40, 20, uni)));
console.assert(JSON.stringify(blocksOf('p', 3, 40, 20, uni)) === JSON.stringify([{ slug: 'p', sets: 2, workSec: 40, restSec: 20, side: 'l' }, { slug: 'p', sets: 1, workSec: 40, restSec: 20, side: 'r' }]), '两段各带 side（l 左边、r 右边），时长和休息照旧: ' + JSON.stringify(blocksOf('p', 3, 40, 20, uni)));

// 要器械：除了全身入门和拉伸的三套，别的套里都有要器械的动作
const free = all.filter((p) => !p.needsGear).map((p) => p.name);
console.assert(free.join() === '全身入门,腿中等,腹入门,拉伸热身,拉伸放松,拉伸久坐', '不用器械的只有这六套（2026-12-08 删掉罗马尼亚硬拉以后，腿中等剩下的全是徒手）: ' + free.join());

// 默认方案：智能体出厂自带的那套 = 全身入门
console.assert(defaultPlan().id === 'cell-全身-入门' && defaultPlan().name === '全身入门', '默认方案是全身入门');

// 每次派生都是新对象：以后改一套方案里的数，不会连带改到另一套
console.assert(builtInPlans()[0].blocks[0] !== all[0].blocks[0], '每次派生都是新对象');

// 用假的动作库也能派生：一个格子里有几个就用几个
const fake = { x: { name: 'X', part: '背', level: '入门', gear: null }, y: { name: 'Y', part: '背', level: '入门', gear: 'machine' } };
const one = derivePlan('背', '中等', fake);
console.assert(one.blocks.length === 0 && one.needsGear === false, '这一格没有动作就是空方案');
const two = derivePlan('背', '入门', fake);
console.assert(two.blocks.length === 2 && two.needsGear === true && two.id === 'cell-背-入门', '有几个用几个，含要器械的动作就标要器械');

console.done('builtin-plans.test.js');
