// 首页的规则：一个四层的菜单，每一层都是「标题 + 几行」。
//   Rokidgym → 预设方案 → 系统方案 → 全身 / 胸 / 背 / 肩臂 / 腿 / 腹 / 拉伸 → 入门 / 中等 / 进阶（拉伸是 热身 / 放松 / 久坐；单击开练）
// 第一层另有「动作库」（去动作库页看每个动作的动画）和「AI 排课」（去排课页）。
// 系统方案那一层有 7 行，超过一屏的 5 行：眼镜靠滑动，手机点右上角的 ‹ › 翻一屏（开关 prev / next 由 menuView 给）。
// 菜单的机制（走到哪层、选中怎么移、按键）在 menu.js，这里只定每一层显示什么。不碰界面和平台。
import { draftDuration, planMinutes } from './plan-edit.js';
import { PARTS } from '../data/plans.js';
import { builtInPlans } from './builtin-plans.js';
import { createMenu } from './menu.js';

// path 是一路选中的行的 id：[] 是第一层，['preset', 'system', '肩臂'] 是「肩臂」那一层。
// 返回 { title, rows }。一行是三选一：next 进下一层的 path；go 去别的页面（方案行去跟练页 train 并带着方案，「动作库」去动作库页，「AI 排课」去排课页）；
// 都没有 = 占位行，点了没反应。
export function menuLevel(path, mine = []) {
  const [a, b, c] = path;
  const folder = (id, name, base) => ({ id, name, next: [...base, id] });             // 下一层的 path = 这一路 + 它自己
  const planRow = (plan, name = plan.name) => ({ id: plan.id, name, value: `${planMinutes(plan)} 分钟`, plan, go: 'train' });   // 系统方案里名字只写难度（部位在标题上）
  const manual = { id: 'manual', name: '自己排', go: 'plan' };
  if (a === undefined) return { title: 'Rokidgym', rows: [folder('preset', '预设方案', []), { id: 'library', name: '动作库', go: 'library' }, { id: 'ai', name: 'AI 排课', go: 'ai-plan' }, manual] };
  if (a === 'preset' && b === undefined) return { title: '预设方案', rows: [folder('system', '系统方案', ['preset']), folder('mine', '我的方案', ['preset'])] };
  if (b === 'system' && c === undefined) return { title: '系统方案', rows: PARTS.map((part) => folder(part, part, ['preset', 'system'])) };
  if (b === 'system') {
    const plans = builtInPlans().filter((p) => p.part === c);
    const need = plans.some((p) => p.needsGear);                                   // 这一类里有要器械（哑铃 / 杠铃 / 健身房器械）的动作，标题上提醒
    return { title: need ? `${c} · 要器械` : c, rows: plans.map((p) => planRow(p, p.level)) };
  }
  if (c === undefined) return { title: '我的方案', rows: [
    ...mine.map((p) => ({ ...folder(p.id, p.name, ['preset', 'mine']), value: draftDuration(p) })), manual,
  ] };
  const own = mine.find((p) => p.id === c);
  return own ? { title: own.name, rows: [
    { id: 'train', name: '开练', go: 'train', plan: own }, { id: 'edit', name: '编辑', go: 'plan', plan: own },
  ] } : { title: '我的方案', rows: [manual] };
}

// 首页的菜单。自己排的方案每次问一遍（存完新的回来能看到）
export const createHomeMenu = (getMine) => createMenu((path) => menuLevel(path, getMine()));
