require('../tests/tap.js');
// 系统方案取逐套编排的成课，旧档位仍供 AI 排课和手排使用。
const { builtInPlans, defaultPlan, LEVEL_RULE, blocksOf } = require('./builtin-plans.js');
const { MOVES } = require('../data/moves.js');
const { planSeconds } = require('./plan-edit.js');

const all = builtInPlans();
const expected = ['全身有氧基础','HIIT 间歇','全身力量循环','上肢激活','上肢力量循环','上肢负重强化','胸部激活','胸部力量','胸部强化','背部激活','背部力量','背部强化','下肢激活','下肢力量','下肢强化','核心激活','核心力量','核心强化','练前动态热身','练后全身放松','久坐肩颈放松'];
console.assert(all.map((p) => p.name).join() === expected.join(), '系统方案 7 类 × 3 套，共 21 套: ' + all.map((p) => p.name).join());
console.assert(all.length === 21 && !all.some((p) => p.id.startsWith('cell-')) && defaultPlan().name === '全身有氧基础', '默认是全身有氧基础');
const beginner = defaultPlan();
const aerobic = 'march-in-place,walking-jack,knee-march,squat-tiptoe,standing-calf-raise,arm-circles';
console.assert(beginner.blocks.map((b) => b.slug).join() === `${aerobic},${aerobic}` && beginner.blocks.every((b, i) => b.sets === 1 && b.workSec === 30 && b.restSec === (i === beginner.blocks.length - 1 ? 0 : 15)), '全身有氧基础按两轮依序做，六个动作都不跳');
console.assert(planSeconds(beginner) === 525 && !beginner.needsGear, '全身有氧基础 8:45，徒手');
const movesOf = (p) => [...new Set(p.blocks.map((b) => b.slug))];
const byName = (name) => all.find((p) => p.name === name);
for (const p of all) console.assert(p.blocks.length && p.blocks.every((b) => MOVES[b.slug]?.hasSprite), p.name + ' 有动作且都有示范');
console.assert(byName('HIIT 间歇').blocks.length === 18 && byName('全身力量循环').blocks.length >= 30, 'HIIT 三分钟一档、全身力量循环包含热身和放松');
for (const name of ['胸部激活','胸部力量','胸部强化','背部激活','背部力量','背部强化','下肢激活','下肢力量','下肢强化','核心激活','核心力量','核心强化']) console.assert(byName(name), name + ' 在目录里');
for (const name of ['背部激活', '背部力量', '背部强化', '核心激活', '核心力量', '核心强化']) console.assert(movesOf(byName(name)).length >= 5, name + ' 至少五个动作');
console.assert(movesOf(byName('胸部强化')).length === 5 && movesOf(byName('上肢负重强化')).length >= 5, '胸、上肢的强化课五个以上动作');
console.assert(all.every((p) => p.blocks.every((b, i) => b.side !== 'r' || (p.blocks[i - 1]?.side === 'l' && p.blocks[i - 1]?.slug === b.slug))), '换边的段落紧跟同动作左侧');
const sides = (p, slug) => byName(p).blocks.filter((b) => b.slug === slug).map((b) => b.side).join();
console.assert(sides('下肢力量', 'walking-lunge') === 'l,r,l,r,l,r' && sides('核心力量', 'side-plank') === 'l,r,l,r,l,r' && sides('全身力量循环', 'walking-lunge').startsWith('l,r'), '单侧动作每轮左右各一次');
console.assert(byName('胸部力量').equipment === '器械、哑铃、杠铃' && byName('全身力量循环').equipment === '训练凳' && byName('上肢负重强化').equipment === '哑铃和训练凳', '器械提示按实际动作写，臀桥标训练凳');
console.assert(LEVEL_RULE['入门'].sets === 2 && LEVEL_RULE['入门'].workSec === 30 && LEVEL_RULE['入门'].restSec === 15, '手排默认节奏保留');
console.assert(builtInPlans()[0].blocks[0] !== all[0].blocks[0], '每次取方案都是新对象');

// 组数怎么分：平分，左边先做；单数时左边多一组；再少两边也各有一组
const uni = { p: { name: 'P', part: '腿', level: '进阶', gear: null, spriteR: 'kf-p-r' }, q: { name: 'Q', part: '腿', level: '进阶', gear: null } };
const split = (n) => blocksOf('p', n, 40, 20, uni).map((b) => b.side + b.sets).join();
console.assert(split(1) === 'l1,r1' && split(2) === 'l1,r1' && split(3) === 'l2,r1' && split(4) === 'l2,r2' && split(5) === 'l3,r2', '单侧的动作：组数左右平分，单数左边多一组，至少两边各一组: ' + [1, 2, 3, 4, 5].map(split).join(' '));
console.assert(JSON.stringify(blocksOf('q', 3, 40, 20, uni)) === JSON.stringify([{ slug: 'q', sets: 3, workSec: 40, restSec: 20 }]), '别的动作一段，不带左右: ' + JSON.stringify(blocksOf('q', 3, 40, 20, uni)));
console.assert(JSON.stringify(blocksOf('p', 3, 40, 20, uni)) === JSON.stringify([{ slug: 'p', sets: 2, workSec: 40, restSec: 20, side: 'l' }, { slug: 'p', sets: 1, workSec: 40, restSec: 20, side: 'r' }]), '两段各带 side（l 左边、r 右边），时长和休息照旧: ' + JSON.stringify(blocksOf('p', 3, 40, 20, uni)));

console.done('builtin-plans.test.js');
