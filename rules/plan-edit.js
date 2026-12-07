// 排课页的纯逻辑：选行 / 切换调哪项 / 调数值（带边界）/ 保存 / 按键决策。
// e.key(code) -> 'library' | 'changed' | null
import { dirOf } from './input.js';
import { MOVES } from '../data/moves.js';
const FIELDS = ['sets', 'workSec', 'restSec'];
const STEP = { sets: 1, workSec: 5, restSec: 5 };
const MIN = { sets: 1, workSec: 10, restSec: 0 };
const MAX = { sets: 10, workSec: 120, restSec: 90 };

export function createEditor(draft) {
  const s = { row: 0, f: 0 };
  return {
    state: s,
    blocks: () => draft.blocks,
    key(code) {
      const blocks = draft.blocks;
      if (!blocks.length) return 'library';                       // 空列表：任何操作都去动作库
      if (code === 'ArrowUp' || code === 'ArrowDown') s.row = Math.min(blocks.length - 1, Math.max(0, s.row + dirOf(code)));
      else if (code === 'ArrowLeft' || code === 'ArrowRight') {
        const k = FIELDS[s.f], d = dirOf(code);
        blocks[s.row][k] = Math.min(MAX[k], Math.max(MIN[k], blocks[s.row][k] + d * STEP[k]));
      } else if (code === 'Enter') s.f = (s.f + 1) % 3;
      else return null;
      return 'changed';
    },
  };
}

// 排课页按键决策：双击 = 保存返回（永远优先）；其余交给 editor.key()（空列表 → 'library'）。
// 返回 'save' | 'library' | 'changed' | null
export function planKey(editor, code) {
  return code === 'Backspace' ? 'save' : editor.key(code);
}

// 一套方案练下来大约几分钟：按组数和时长算，四舍五入到整分钟，至少 1 分钟
export function planMinutes(plan) {
  const sec = plan.blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
  return Math.max(1, Math.round(sec / 60));
}

// 读个人方案时跳过已经不在动作库的动作；不再有动作的方案不列出。
export function playablePlans(plans) {
  return plans.map((plan) => ({
    ...plan,
    blocks: plan.blocks.filter((block) => Object.prototype.hasOwnProperty.call(MOVES, block.slug)),
  })).filter((plan) => plan.blocks.length > 0);
}

// 保存到已存列表：有动作则覆盖/新增，空则删除。返回新列表。
export function persist(plans, draft) {
  const others = plans.filter(p => p.id !== draft.id);
  return draft.blocks.length ? others.concat([draft]) : others;
}
