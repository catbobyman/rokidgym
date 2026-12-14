// 训练记录页的规则：记录的列表 → 一条记录。不碰界面和平台，存取由 platform/ 做。
// 字、图标、右栏都照 HTML 原型。
import { mmss, playablePlans } from './plan-edit.js';
import { countSets } from './record.js';
import { createMenu } from './menu.js';

// path 是一路选中的行的 id：[] 是列表，['1700000000000'] 是那一条记录（id 是开练时刻）
// 列表新的在最上面，每行「方案名 | 用时 · 做满几组」。一条记录：方案名、做满几组 / 共几组、用了多久，只有一行「再练一次」
// （带着记录里存的那套方案去跟练页）。原型里这一行写的是「再练当前方案」，原型只有一条记录；项目里每条记录各是各的方案，所以写「再练一次」。
export function historyLevel(path, records = []) {
  const [at] = path;
  const list = records.slice().reverse();
  if (at === undefined) return { tag: 'Rokidgym', title: '训练记录', context: list.length ? `共 ${list.length} 条` : '完成训练后，记录出现在这里', rows: list.map((r) => ({ id: String(r.at), icon: 'clock', name: r.plan.name, value: `${mmss(r.seconds)} · ${countSets(r).full}组`, next: [String(r.at)] })) };
  const rec = records.filter((r) => String(r.at) === at)[0];
  if (!rec) return historyLevel([], records);
  const { full, total } = countSets(rec);
  return { tag: '训练记录', title: rec.plan.name, ...(rec.plan.equipment ? { hint: `需准备：${rec.plan.equipment}` } : {}), context: `${full} / ${total} 组 · 用时 ${mmss(rec.seconds)}${rec.kcal === undefined ? '' : ` · 约 ${rec.kcal} 千卡`}`, rows: [{ id: 'again', icon: 'play', name: '再练一次', main: true, go: 'train', plan: rec.plan }] };
}

export const createHistoryMenu = (getRecords) => createMenu((path) => historyLevel(path, getRecords()));

// 序号按列表从新到旧，详情页没报序号就用眼前这一条。失效的选中记录不能退回到最新一条。
export function repeatRecord(records, index, at) {
  if (!records.length) return { say: '还没有训练记录。' };
  const record = index !== undefined ? (Number.isInteger(index) && index > 0 && records[records.length - index])
    : at !== undefined ? records.find((r) => r.at === at) : records[records.length - 1];
  if (!record) return { say: '没找到这条训练记录。' };
  const plan = playablePlans([record.plan])[0];
  return plan ? { plan } : { say: '这条记录的动作已不可用。' };
}
