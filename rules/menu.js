// 通用菜单机制：首页和 AI 排课页共用。不碰界面和平台。
// 一个菜单是若干层，每一层是 { title, rows }。path 是一路选中的行的 id：[] 是第一层。
// 一行是四选一：next 进下一层的 path；pick 在值层里，单击 = 把这个值交给页面并回到上一层；
// go 去别的页面（可以带着一套方案 plan）；都没有 = 点了没反应的行（占位，或者只给人看的行）。
// 一层可以在最后放一个按钮（button: true）：不混在列表里，页面把它单独放在列表下面。一进来选中在第一行，滑到最后才到按钮。
// 镜腿：前后滑移动选中，单击进入，双击回上一层（选中还原成进来时那一行）。第一层的双击不处理，交给系统。
import { dirOf } from './input.js';

const WINDOW = 5;                      // 一屏最多显示几行
const WINDOW_WITH_BUTTON = 4;          // 下面放了按钮，按钮要占一行，列表就少显示一行

// 这一层的列表一屏显示几行
export const windowSize = (level) => (level.rows.some((r) => r.button) ? WINDOW_WITH_BUTTON : WINDOW);

// 按键决策。返回 'enter'（进入选中的那一项）| 'back'（回上一层）| 'next' | 'prev' | null。
// 第一层的 'back' 是 null：页面不拦双击，交给系统（在首页双击 = 退出智能体，在别的页 = 返回上一页）
export function menuAction(code, path) {
  if (code === 'Enter') return 'enter';
  if (code === 'Backspace') return path.length ? 'back' : null;
  const d = dirOf(code);
  return d ? (d > 0 ? 'next' : 'prev') : null;
}

// 选中怎么移：向前滑下一行，向后滑上一行，到头绕回另一头
export function moveSel(sel, d, n) {
  return n ? (sel + d + n) % n : 0;
}

// 菜单的当前状态：走到哪一层、选中第几行。页面只持有它、调它的方法。
// levelOf(path) 给出某一层显示什么；onPick(value) 是在值层里选了一个值之后页面要做的事
export function createMenu(levelOf, onPick) {
  const m = { path: [], sel: 0 };
  const level = () => levelOf(m.path);
  return {
    level,
    path: () => m.path,
    sel: () => m.sel,
    row: () => level().rows[m.sel],
    select(i) { m.sel = moveSel(0, i, level().rows.length); },                  // 越界就绕回范围内
    move(d) { m.sel = moveSel(m.sel, d, level().rows.length); },
    // 手机翻一屏：选中跳过一屏的行数，到头就停。手机没有滑动，列表比一屏长时靠它翻页（眼镜用滑动就行）
    page(d) { const n = level().rows.length; m.sel = moveSel(0, Math.min(n - 1, Math.max(0, m.sel + d * windowSize(level()))), n); },
    // 进入选中的那一行。返回 'down'（进了一层）、'picked'（在值层选了一个值，已经回到上一层）、
    // { go, plan }（去别的页面，plan 是要带过去的方案）、null（这一行点了没反应）
    enter() {
      const row = level().rows[m.sel];
      if (row && row.next) { m.path = row.next.slice(); m.sel = 0; return 'down'; }              // 进了下一层：选中从第一行开始，有按钮也不默认停在按钮上
      if (row && row.pick) {
        if (!onPick) return null;
        onPick(row.pick);
        this.back();
        return 'picked';
      }
      return row && row.go ? { go: row.go, plan: row.plan || null } : null;
    },
    // 回上一层，选中还原成进来时选的那一行。第一层没有上一层，返回 false
    back() {
      if (!m.path.length) return false;
      const id = m.path.pop();
      m.sel = Math.max(0, level().rows.findIndex((r) => r.id === id));
      return true;
    },
  };
}

// 要显示的东西：标题、位置指示（选中第几行 / 共几行，按钮也算一行）、一屏之内的列表行、按钮。
// 每行带 i（它在整层里的序号，手机点按要用）和 value（右栏：时长、当前值、组数；没有就给空串）。
// 选中的那行始终在屏里；滑到按钮上时，窗口停在它上面那一屏。
// button：{ i, name, sel, off }，这一层没有按钮就是 null。
// prev / next：列表比一屏长时，前、后翻页按钮显示与否（手机没有滑动，靠它翻页）。
// 模板里不做比较，只看每行带的开关：sel 选中、off 未选中、mark 是 ▶ 或空
export function menuView(level, sel, showHint) {
  const size = windowSize(level);
  const items = level.rows.filter((r) => !r.button);
  const from = Math.max(0, Math.min(sel - 2, items.length - size));
  const btn = level.rows.filter((r) => r.button)[0];
  return {
    title: level.title,
    pos: `${sel + 1}/${level.rows.length}`,
    rows: items.slice(from, from + size).map((r) => {
      const i = level.rows.indexOf(r);
      return { i, id: r.id, name: r.name, value: r.value || '', sel: i === sel, off: i !== sel, mark: i === sel ? '▶' : '' };
    }),
    showHint,
    button: btn ? { i: level.rows.indexOf(btn), name: btn.name, sel: level.rows.indexOf(btn) === sel, off: level.rows.indexOf(btn) !== sel } : null,
    prev: items.length > size && sel > 0,
    next: items.length > size && sel < level.rows.length - 1,
  };
}
