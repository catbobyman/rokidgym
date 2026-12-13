// 训练记录的规则：一次跟练实际发生了什么，一次一条。不碰界面和平台，存取由 platform/ 做。
// 一条记录：{ at 开练时刻（也当标识）, seconds 用了多久, finished 是否走到最后一组, plan 方案当时的样子, results 每一组的结果 }
// results 每个动作一串，每组一个字：f 做满，p 未做满，n 没做。
// 它是事实，偏好记忆里的常用时长、练过什么从它数出来（rules/memory.js）。为什么这样分见 docs/adr/0005。
// 热量（2026-12-09 加）：按 rules/energy.js 的 MET × 自己的静息代谢在这次练完时算好存进来（kcal），同时存当时的个人资料
// （体重 / 身高 / 年龄 / 性别）和每个动作的 MET，以后调 MET 表也不会把老记录改掉。老记录没有这几个字段，显示时按没有处理。
import { moveMet, energyOf, normalizeProfile } from './energy.js';

export const MAX_RECORDS = 50;                     // 本机只留最近这么多条

// 由开练时刻、方案、动作库、会话的结局（session.outcome()）拼一条记录。一组都没结束过就没有记录，返回 null。
// 方案的样子在这里抄一份，连动作的名称和部位（单侧动作的那一段还带着 side：左边 'l'、右边 'r'）：之后原方案改了、删了，动作库换了，这条记录都不受影响
export function makeRecord(at, plan, moves, outcome, profile) {
  if (!outcome.any) return null;
  const prof = typeof profile === 'number' ? { weight: profile } : normalizeProfile(profile);   // 也接体重数字（老调用）
  const blocks = plan.blocks.map((b) => ({ slug: b.slug, ...(b.side ? { side: b.side } : {}), name: moves[b.slug].name, part: moves[b.slug].part, sets: b.sets, workSec: b.workSec, restSec: b.restSec, met: moveMet(moves[b.slug]) }));
  // 按历史方案重练仍可遵循这次明确说过的限制，不把训练时的可变对象存进记录。
  const context = {};
  for (const field of ['part', 'level', 'minutes', 'needsGear', 'autoName']) {
    if (plan[field] !== undefined) context[field] = plan[field];
  }
  if (plan.constraints) context.constraints = { ...plan.constraints, exclude: (plan.constraints.exclude || []).slice() };
  return { at, seconds: outcome.seconds, finished: outcome.finished, profile: prof, kcal: energyOf(plan, outcome.results, outcome.seconds, moves, prof).kcal,
    plan: { id: plan.id, name: plan.name, ...context, ...(plan.equipment ? { equipment: plan.equipment } : {}), blocks }, results: outcome.results.slice() };
}

// 每个部位做满了几组：每个做满的组算到它那个动作的部位上，不看方案叫什么
export function partSets(record) {
  const count = {};
  record.plan.blocks.forEach((b, i) => {
    const full = record.results[i].split('f').length - 1;
    if (full) count[b.part] = (count[b.part] || 0) + full;
  });
  return count;
}

// 做满几组、共几组
export function countSets(record) {
  const parts = partSets(record);
  return { full: Object.keys(parts).reduce((a, p) => a + parts[p], 0), total: record.plan.blocks.reduce((a, b) => a + b.sets, 0) };
}

// 训练重点：做满组数最多的部位，并列时都算；一组都没做满就没有
export function focusOf(record) {
  const parts = partSets(record);
  const most = Math.max(0, ...Object.keys(parts).map((p) => parts[p]));
  return Object.keys(parts).filter((p) => parts[p] === most);
}

// 练完那一屏的小结：做满几组（full / total 是数，sets 是拼好的一句）、用时、训练重点。没有训练重点时第三句是空的，页面不显示它
export function summary(record) {
  const { full, total } = countSets(record);
  const min = Math.floor(record.seconds / 60), sec = record.seconds % 60;
  const focus = focusOf(record);
  return { full, total, sets: `做满 ${full} 组 / 共 ${total} 组`, time: min ? `用时 ${min} 分 ${sec} 秒` : `用时 ${sec} 秒`, clock: `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`,
    kcal: record.kcal,       // 老记录没有这个字段（undefined），页面按没有处理
    focus: focus.length ? `训练重点：${focus.join('、')}` : '' };      // clock 是 mm:ss 的用时（练完那一屏照原型写「用时 00:30」）
}

// 把一条记录放进列表：同一个标识覆盖旧的，否则接在后面；只留最近 MAX_RECORDS 条。返回新列表
export function putRecord(records, record) {
  const list = records || [];
  const next = list.some((r) => r.at === record.at) ? list.map((r) => (r.at === record.at ? record : r)) : list.concat([record]);
  return next.slice(-MAX_RECORDS);
}

// 删掉一条。返回新列表
export const dropRecord = (records, at) => (records || []).filter((r) => r.at !== at);
