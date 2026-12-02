// 首页的规则：一个四层的菜单，每一层都是「标题 + 几行」，一屏放得下，不用滚动。
//   跟练教练 → 预设方案 → 系统方案 → 全身 / 肩 / 胸 / 腹 / 腿 → 入门 / 中等 / 进阶（单击开练）
// 不碰界面和平台，页面只调用这里。首页只回答两件事：今天练什么、怎么开始。
import { dirOf } from './input.js';
import { planMinutes } from './plan-edit.js';
import { PARTS } from '../data/plans.js';
import { builtInPlans } from './builtin-plans.js';

// path 是一路选中的行的 id：[] 是第一层，['preset', 'system', '肩'] 是「肩」那一层。
// 返回 { title, rows }。一行是三选一：next 进下一层的 path；plan 可以直接开练的方案；都没有 = 占位行，点了没反应。
export function menuLevel(path, mine = []) {
  const [a, b, c] = path;
  const folder = (id, name, base) => ({ id, name, next: [...base, id] });             // 下一层的 path = 这一路 + 它自己
  const planRow = (plan, name = plan.name) => ({ id: plan.id, name, duration: `${planMinutes(plan)} 分钟`, plan });   // 系统方案里名字只写难度（部位在标题上）
  const todo = { id: 'todo', name: '下一版提供' };
  if (a === undefined) return { title: '跟练教练', rows: [folder('preset', '预设方案', []), { id: 'ai', name: 'AI 排课' }] };
  if (a === 'preset' && b === undefined) return { title: '预设方案', rows: [folder('system', '系统方案', ['preset']), folder('mine', '我的方案', ['preset'])] };
  if (b === 'system' && c === undefined) return { title: '系统方案', rows: PARTS.map((part) => folder(part, part, ['preset', 'system'])) };
  if (b === 'system') {
    const plans = builtInPlans().filter((p) => p.part === c);
    const need = plans.some((p) => p.needsDumbbell);
    return { title: need ? `${c} · 要哑铃` : c, rows: plans.map((p) => planRow(p, p.level)) };
  }
  if (a === 'ai') return { title: 'AI 排课', rows: [todo] };                                   // 票 08 做
  // 剩下的是「我的方案」：有自己排的就列出来；还没有就先占位（票 05、06 做）
  return { title: '我的方案', rows: mine.length ? mine.map((p) => planRow(p)) : [todo] };   // 不能直接写 mine.map(planRow)：map 会把行号当成 name 传进去
}

// 首页的按键决策。返回 'enter'（进入选中的那一项）| 'back'（回上一层）| 'next' | 'prev' | null。
// 第一层的 'back' 是 null：页面不拦双击，交给系统（在首页双击 = 退出智能体）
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
// getMine 给出自己排的方案（每次问一遍，存完新的回来能看到）
export function createMenu(getMine) {
  const m = { path: [], sel: 0 };
  const level = () => menuLevel(m.path, getMine());
  return {
    level,
    path: () => m.path,
    sel: () => m.sel,
    select(i) { m.sel = moveSel(0, i, level().rows.length); },                  // 越界就绕回范围内
    move(d) { m.sel = moveSel(m.sel, d, level().rows.length); },
    // 进入选中的那一项。返回 'down'（进了一层）、一套方案（开练）、null（占位行，没反应）
    enter() {
      const row = level().rows[m.sel];
      if (row && row.next) { m.path = row.next.slice(); m.sel = 0; return 'down'; }
      return (row && row.plan) || null;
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

// 要显示的东西。模板里不做比较，只看每行带的开关：sel 选中、off 未选中、mark 是 ▶ 或空
export function menuView(level, sel, showHint) {
  return {
    title: level.title,
    pos: `${sel + 1}/${level.rows.length}`,
    rows: level.rows.map((r, i) => ({ id: r.id, name: r.name, duration: r.duration || '', sel: i === sel, off: i !== sel, mark: i === sel ? '▶' : '' })),
    showHint,
  };
}
