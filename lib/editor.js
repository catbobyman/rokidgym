// 排课页的纯逻辑：选行 / 切换调哪项 / 调数值（带边界）/ 保存 / 按键决策。
// e.key(code) -> 'library' | 'changed' | null
import { dirOf } from './keys.js';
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
export function builderKey(editor, code) {
  return code === 'Backspace' ? 'save' : editor.key(code);
}

// 保存到已存列表：有动作则覆盖/新增，空则删除。返回新列表。
export function persist(plans, draft) {
  const others = plans.filter(p => p.id !== draft.id);
  return draft.blocks.length ? others.concat([draft]) : others;
}
