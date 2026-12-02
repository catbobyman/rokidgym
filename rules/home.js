// 首页的规则：方案怎么排、每行显示什么、选中怎么移、按键干什么、要显示什么。
// 不碰界面和平台，页面只调用这里。首页只回答两件事：今天练什么、怎么开始。
import { dirOf } from './input.js';
import { planMinutes } from './plan-edit.js';

// 首页的行：自己排的在前，内置的在后。每行两栏：名字和时长。选方案只看这两样
export function homeRows({ mine, builtin }) {
  return [...mine, ...builtin].map(plan => ({ id: plan.id, name: plan.name, duration: `${planMinutes(plan)} 分钟`, plan }));
}

// 选中怎么移：向前滑下一行，向后滑上一行，到头绕回另一头
export function moveSel(sel, d, n) {
  return n ? (sel + d + n) % n : 0;
}

// 首页的按键决策：单击 = 开始，前后滑 = 移动选中。返回 'start' | 'next' | 'prev' | null。
// 双击不处理，页面也不拦，交给系统（在首页双击 = 退出智能体）
export function homeAction(code) {
  if (code === 'Enter') return 'start';
  const d = dirOf(code);
  return d ? (d > 0 ? 'next' : 'prev') : null;
}

// 首页要显示的东西。模板里不做比较，只看每行带的开关：sel 选中、off 未选中、mark 是 ▶ 或空
export function homeView(rows, sel, showHint) {
  return {
    pos: `${sel + 1}/${rows.length}`,
    rows: rows.map((r, i) => ({ id: r.id, name: r.name, duration: r.duration, sel: i === sel, off: i !== sel, mark: i === sel ? '▶' : '' })),
    showHint,
  };
}
