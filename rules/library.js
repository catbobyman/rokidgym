// 动作库的规则：按条件筛动作。不碰界面和平台。AI 排课和动作库页都用它。
import { MOVES } from '../data/moves.js';

// cond 的每一项都可以不传：
//   parts    部位列表，比如 ['胸', '肩']
//   levels   难度列表，比如 ['入门']
//   dumbbell true 只要是哑铃的；false 只要不要哑铃的；不传不限
//   noJump   true 排除带跳跃的
//   exclude  不做的动作标识列表
// 返回动作标识列表，顺序和动作库一致。
export function findMoves(cond, moves = MOVES) {
  const { parts, levels, dumbbell, noJump, exclude } = cond || {};
  const skip = new Set(exclude || []);
  return Object.keys(moves).filter((slug) => {
    const m = moves[slug];
    if (skip.has(slug)) return false;
    if (parts && parts.indexOf(m.part) < 0) return false;
    if (levels && levels.indexOf(m.level) < 0) return false;
    if (dumbbell !== undefined && !!m.dumbbell !== dumbbell) return false;   // false 是一个条件，不能当成「不限」
    if (noJump && m.jump) return false;
    return true;
  });
}
