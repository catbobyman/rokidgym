// 内置方案的规则：内置方案不手写，按规则从动作库算出来。
// 每个「部位 × 难度」一套，取这一格的全部动作；组数和时长按难度定。不碰界面和平台。
// 首页的「系统方案」用它，第一次打开时的默认方案也从这里拿。
import { MOVES } from '../data/moves.js';
import { PARTS, LEVELS } from '../data/plans.js';
import { findMoves } from './library.js';

// 难度 → 每个动作几组、单组做几秒、组间休几秒
export const LEVEL_RULE = {
  '入门': { sets: 2, workSec: 30, restSec: 15 },
  '中等': { sets: 3, workSec: 30, restSec: 20 },
  '进阶': { sets: 3, workSec: 40, restSec: 20 },
};

// 一个「部位 × 难度」格子的方案。这一格有几个动作就用几个；含要哑铃的动作就标 needsDumbbell
export function derivePlan(part, level, moves = MOVES) {
  const slugs = findMoves({ parts: [part], levels: [level] }, moves);
  const { sets, workSec, restSec } = LEVEL_RULE[level];
  return {
    id: `cell-${part}-${level}`,
    name: `${part}${level}`,
    part, level,
    needsDumbbell: slugs.some((slug) => moves[slug].dumbbell),
    blocks: slugs.map((slug) => ({ slug, sets, workSec, restSec })),
  };
}

// 全部内置方案：部位（全身在前）× 难度，共 15 套
export const builtInPlans = (moves = MOVES) => PARTS.reduce((all, part) => all.concat(LEVELS.map((level) => derivePlan(part, level, moves))), []);

// 智能体出厂自带、第一次打开就练的那一套
export const defaultPlan = () => builtInPlans()[0];
