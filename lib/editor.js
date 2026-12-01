// 编排页的纯逻辑：选行 / 切换调哪项 / 调数值（带边界）/ 保存。
// 返回/保存在页面层处理。e.key(code) -> 'library' | 'changed' | null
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
      if (code === 'ArrowDown') s.row = Math.min(blocks.length - 1, s.row + 1);
      else if (code === 'ArrowUp') s.row = Math.max(0, s.row - 1);
      else if (code === 'ArrowRight' || code === 'ArrowLeft') {
        const k = FIELDS[s.f], d = code === 'ArrowRight' ? 1 : -1;
        blocks[s.row][k] = Math.min(MAX[k], Math.max(MIN[k], blocks[s.row][k] + d * STEP[k]));
      } else if (code === 'Enter') s.f = (s.f + 1) % 3;
      else return null;
      return 'changed';
    },
  };
}

// 保存到已存列表：有动作则覆盖/新增，空则删除。返回新列表。
export function persist(plans, draft) {
  const others = plans.filter(p => p.id !== draft.id);
  return draft.blocks.length ? others.concat([draft]) : others;
}

if (typeof module !== 'undefined') module.exports = { createEditor, persist, FIELDS };
