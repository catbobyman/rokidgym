// 内置方案的规则：内置方案不手写，按规则从动作库算出来。
// 每个「部位 × 档位」一套，取这一格的全部动作；组数和时长按档位定。不碰界面和平台。
// 首页的「系统方案」用它，第一次打开时的默认方案也从这里拿。
import { MOVES } from '../data/moves.js';
import { PARTS, levelsOf } from '../data/plans.js';
import { findMoves } from './library.js';

// 档位 → 每个动作几组、单组做几秒、组间休几秒。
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
export function blocksOf(slug, sets, workSec, restSec, moves = MOVES) {
  const base = { slug, sets, workSec, restSec };
  if (!moves[slug].spriteR) return [base];
  const left = Math.max(1, Math.ceil(sets / 2));
  return [{ ...base, sets: left, side: 'l' }, { ...base, sets: Math.max(1, sets - left), side: 'r' }];
}

// 一个「部位 × 档位」格子的方案。这一格有几个动作就用几个；含要器械的动作（哑铃 / 杠铃 / 健身房器械）就标 needsGear
export function derivePlan(part, level, moves = MOVES) {
  const slugs = findMoves({ parts: [part], levels: [level] }, moves);
  const { sets, workSec, restSec } = LEVEL_RULE[level];
  return {
    id: `cell-${part}-${level}`,
    name: `${part}${level}`,
    part, level,
    needsGear: slugs.some((slug) => moves[slug].gear),
    blocks: slugs.reduce((all, slug) => all.concat(blocksOf(slug, sets, workSec, restSec, moves)), []),
  };
}

// 全部内置方案：部位（全身在前）× 这个部位的档位，共 7 类 × 3 档 = 21 套
export const builtInPlans = (moves = MOVES) => PARTS.reduce((all, part) => all.concat(levelsOf(part).map((level) => derivePlan(part, level, moves))), []);

// 智能体出厂自带、第一次打开就练的那一套
export const defaultPlan = () => builtInPlans()[0];
