// 系统方案是逐套编排的完整课程；动作库的「部位 × 档位」只继续用于 AI 排课和手排。
import { MOVES } from '../data/moves.js';

// AI 排课和手排用的档位 → 每个动作几组、单组做几秒、组间休几秒。
// 后三行是拉伸的三个场景（拉伸按场景分，不按难度）：每个动作做一组就换，热身 / 久坐 20 秒、放松 30 秒，中间歇 10 秒。
// 场景的秒数是 2026-12-04 先定的，小陈看过方案时长后可以再调
export const LEVEL_RULE = {
  '入门': { sets: 2, workSec: 30, restSec: 15 },
  '中等': { sets: 3, workSec: 30, restSec: 20 },
  '进阶': { sets: 3, workSec: 40, restSec: 20 },
  '热身': { sets: 1, workSec: 20, restSec: 10 },
  '放松': { sets: 1, workSec: 30, restSec: 10 },
  '久坐': { sets: 1, workSec: 20, restSec: 10 },
};

// 一个动作在方案里的那几段。单侧的动作（动作库里另有右边的镜像图）拆成左边、右边两段，先左后右：
// 组数左右平分，单数时左边多一组；再少两边也各做一组（拉伸每个动作 1 组 → 左一组、右一组）。两段的组数加起来还是原来的组数，时长不变。
// 别的动作就一段，不带 side。跟练时口令和小人靠 block 上的 side（'l' 左边、'r' 右边）分左右。
export function blocksOf(slug, sets, workSec, restSec, moves = MOVES, split = !moves[slug].explicitSides) {
  const base = { slug, sets, workSec, restSec };
  if (!split || !moves[slug].spriteR) return [base];
  const left = Math.max(1, Math.ceil(sets / 2));
  return [{ ...base, sets: left, side: 'l' }, { ...base, sets: Math.max(1, sets - left), side: 'r' }];
}

// 一项默认一组，单侧每轮左右各做一组；可逐项覆盖工作和休息秒数。
const set = (work, rest, slugs) => slugs.flatMap((item) => {
  const [slug, workSec = work, restSec = rest] = Array.isArray(item) ? item : [item];
  return blocksOf(slug, 1, workSec, restSec, MOVES, true);
});
// 每轮把整串动作展开，不能把轮数填成每个动作的组数。轮间长休替换这一轮最后的休息。
const rounds = (count, work, rest, slugs, between = rest) => Array.from({ length: count }, (_, i) => {
  const blocks = set(work, rest, slugs);
  if (i < count - 1) blocks[blocks.length - 1].restSec = between;
  return blocks;
}).flat();
const course = (id, name, part, level, equipment, ...phases) => {
  const blocks = phases.flat();
  blocks[blocks.length - 1].restSec = 0;
  if (!equipment) equipment = gearOf(blocks);
  return { id: `course-${id}`, name, part, level, needsGear: !!equipment || blocks.some(b => MOVES[b.slug].gear), ...(equipment ? { equipment } : {}), blocks };
};

// 系统方案按「部位 × 三档」逐套编排：每一档是一串动作，按轮展开。拉伸的三档是场景，仍在最后单独写。
const GEAR_NAME = { machine: '器械', dumbbell: '哑铃', barbell: '杠铃' };
const gearOf = (blocks) => {
  const kinds = ['器械', '哑铃', '杠铃'].filter((kind) => blocks.some((b) => GEAR_NAME[MOVES[b.slug].gear] === kind));
  if (blocks.some((b) => b.slug === 'hip-thrust')) kinds.push('训练凳');   // 臀桥的示范带一张平凳
  return kinds.join('、');
};
const PACE = { '入门': [2, 30, 15], '中等': [3, 30, 20], '进阶': [3, 40, 20] };
const training = (key, part, levels) => levels.map(([level, name, slugs]) => {
  const [count, work, rest] = PACE[level];
  const blocks = rounds(count, work, rest, slugs);
  return course(`${key}-${level}`, name, part, level, gearOf(blocks), blocks);
});

export const builtInPlans = () => [
  course('aerobic-base', '全身有氧基础', '全身', '入门', '',
    rounds(2, 30, 15, ['march-in-place', 'walking-jack', 'knee-march', 'squat-tiptoe', 'standing-calf-raise', 'arm-circles'])),
  course('hiit', 'HIIT 间歇', '全身', '进阶', '',
    rounds(3, 40, 20, ['burpee', 'box-jump', 'jump-squats', 'high-knees', 'battle-ropes', 'jump-rope'])),
  course('full-strength', '全身力量循环', '全身', '进阶', '训练凳',
    set(50, 10, ['march-in-place', 'bodyweight-squat', 'knee-circle', 'chest-opener-clasped']),
    rounds(3, 45, 15, ['bodyweight-squat', 'push-up', 'walking-lunge', 'mountain-climber', 'hip-thrust', 'superman', 'plank', 'sumo-squat'], 60),
    set(35, 5, ['standing-quad-stretch', 'hamstring-stretch', 'child-pose', 'chest-opener-behind-head'])),
  course('upper-start', '上肢激活', '肩臂', '入门', '训练凳和墙面',
    set(50, 10, ['arm-circles', 'chest-opener-clasped']),
    rounds(2, 30, 20, ['wall-push-up', 'arm-circles', 'bare-lateral-raise', 'chest-opener-behind-head', 'superman', 'box-dips']),
    set(35, 5, ['cross-body-shoulder-stretch', ['chest-opener-clasped', 40, 0]])),
  course('upper-strength', '上肢力量循环', '肩臂', '中等', '哑铃',
    set(50, 10, ['arm-circles', 'chest-opener-clasped']),
    rounds(3, 30, 15, ['bodyweight-knee-push-ups', 'superman', 'prone-w', 'dumbbell-shoulder-press', 'dumbbell-curl', 'dumbbell-bent-over-row']),
    set(35, 5, ['cross-body-shoulder-stretch', ['chest-opener-clasped', 40, 0]])),
  course('upper-weighted', '上肢负重强化', '肩臂', '进阶', '哑铃和训练凳',
    set(50, 10, ['arm-circles', 'bare-lateral-raise', 'chest-opener-clasped']),
    rounds(3, 45, 30, ['push-up', 'dumbbell-bench-press', 'dumbbell-bent-over-row', 'dumbbell-shoulder-press', 'hammer-curl', 'overhead-triceps-extension'], 60),
    set(32, 5, ['cross-body-shoulder-stretch', 'overhead-triceps-stretch', ['chest-opener-clasped', 32, 0]])),
  ...training('chest', '胸', [
    ['入门', '胸部激活', ['machine-chest-press', 'machine-chest-fly', 'push-up', 'incline-push-up', 'bodyweight-knee-push-ups', 'wall-push-up']],
    ['中等', '胸部力量', ['machine-incline-press', 'cable-crossover', 'barbell-bench-press', 'dumbbell-bench-press', 'dumbbell-fly']],
    ['进阶', '胸部强化', ['barbell-bench-press', 'machine-incline-press', 'chest-dips', 'cable-crossover', 'push-up']],
  ]),
  ...training('back', '背', [
    ['入门', '背部激活', ['lat-pulldown', 'seated-cable-row', 'rowing-machine', 'superman', 'dumbbell-bent-over-row']],
    ['中等', '背部力量', ['lat-pulldown', 'seated-cable-row', 'dumbbell-bent-over-row', 'barbell-bent-over-row', 'superman']],
    ['进阶', '背部强化', ['pull-up', 'barbell-bent-over-row', 'lat-pulldown', 'seated-cable-row', 'dumbbell-bent-over-row']],
  ]),
  ...training('legs', '腿', [
    ['入门', '下肢激活', ['bodyweight-squat', 'wall-sit', 'side-lying-leg-raise', 'standing-calf-raise', 'squat-tiptoe']],
    ['中等', '下肢力量', ['goblet-squat', 'walking-lunge', 'sumo-squat', 'box-step-up', 'hip-thrust']],
    ['进阶', '下肢强化', ['barbell-squat', 'deadlift', 'bulgarian-split-squat', 'leg-curl', 'leg-press']],
  ]),
  ...training('abs', '腹', [
    ['入门', '核心激活', ['plank', 'dead-bug', 'crunches', 'bird-dog', 'kneeling-plank']],
    ['中等', '核心力量', ['bicycle-crunch', 'side-plank', 'cable-crunch', 'crunches', 'dead-bug']],
    ['进阶', '核心强化', ['hanging-leg-raise', 'ab-wheel', 'cable-crunch', 'bicycle-crunch', 'side-plank']],
  ]),
  course('warm-up', '练前动态热身', '拉伸', '热身', '',
    rounds(2, 30, 0, ['march-in-place', 'arm-circles', 'hip-circle', 'lunge-stretch', 'standing-side-bend', 'ankle-circle'])),
  course('cool-down', '练后全身放松', '拉伸', '放松', '',
    set(30, 5, ['standing-quad-stretch', 'hamstring-stretch', 'lunge-stretch', 'standing-side-bend', 'cross-body-shoulder-stretch', ['chest-opener-behind-head', 45], ['cat-cow', 45], ['child-pose', 45]])),
  course('desk-release', '久坐肩颈放松', '拉伸', '久坐', '',
    set(30, 5, ['neck-side-stretch', 'neck-flexion-stretch', 'cross-body-shoulder-stretch', 'overhead-triceps-stretch', ['chest-opener-behind-head', 45], ['chest-opener-clasped', 45], 'standing-side-bend', ['cat-cow', 45]])),
];

export const defaultPlan = () => builtInPlans()[0];
