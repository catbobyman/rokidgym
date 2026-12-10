// 个人训练记录只读查询，供 Agent 的工具执行层调用。
import { countSets, partSets } from './record.js';

const valid = (r) => !!(r && Number.isFinite(r.at) && Number.isFinite(r.seconds) && r.seconds >= 0 && typeof r.finished === 'boolean' && r.plan && typeof r.plan.id === 'string' && typeof r.plan.name === 'string' && Array.isArray(r.plan.blocks) && r.plan.blocks.length && Array.isArray(r.results) && r.results.length === r.plan.blocks.length && r.plan.blocks.every((b, i) => b && typeof b.name === 'string' && typeof b.part === 'string' && Number.isInteger(b.sets) && b.sets > 0 && typeof r.results[i] === 'string' && r.results[i].length <= b.sets && /^[fpn]*$/.test(r.results[i])));
const listOf = (records) => (Array.isArray(records) ? records.filter(valid).slice().sort((a, b) => a.at - b.at) : []);
const startOfDay = (at) => { const d = new Date(at); d.setHours(0, 0, 0, 0); return d; };

export function queryRecords(records, scope, now = Date.now()) {
  if (!['last', 'today', 'week'].includes(scope)) throw new Error('查询范围无效');
  const list = listOf(records).filter((r) => r.at <= now);
  if (scope === 'last') return list.slice(-1);
  const start = startOfDay(now);
  if (scope === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return list.filter((r) => r.at >= start.getTime());
}

export function recordStats(records) {
  const parts = {};
  for (const r of records) for (const [part, sets] of Object.entries(partSets(r))) parts[part] = (parts[part] || 0) + sets;
  const known = records.filter((r) => Number.isFinite(r.kcal) && r.kcal >= 0);
  return { count: records.length, seconds: records.reduce((n, r) => n + r.seconds, 0), finished: records.filter((r) => r.finished).length, parts, kcal: known.length ? known.reduce((n, r) => n + r.kcal, 0) : null, kcalKnownCount: known.length };
}

export function reviewRecord(records, at, now = Date.now()) {
  const list = listOf(records).filter((r) => r.at <= now);
  const r = at === undefined ? list[list.length - 1] : list.find((item) => item.at === at);
  if (!r) return null;
  const earlier = list.filter((item) => item.at < r.at && item.plan.id === r.plan.id).slice(-1)[0];
  const sets = countSets(r);
  return { at: r.at, planName: r.plan.name, seconds: r.seconds, finished: r.finished, kcal: Number.isFinite(r.kcal) && r.kcal >= 0 ? r.kcal : null, sets, incomplete: r.plan.blocks.filter((_, i) => r.results[i].includes('p')).map((b) => b.name), notDone: r.plan.blocks.filter((_, i) => r.results[i].includes('n')).map((b) => b.name), comparison: earlier ? { previousAt: earlier.at, fullSetsDelta: sets.full - countSets(earlier).full, secondsDelta: r.seconds - earlier.seconds } : null };
}

// 同一入口供页面和 Agent 调用；记录由调用层从本机读取，查询不产生写入。
export function executeRecordAction(action, input = {}, ctx = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { status: 'error', message: '参数格式不正确' };
  const now = ctx.now === undefined ? Date.now() : ctx.now;
  if (!Number.isFinite(now)) return { status: 'error', message: '当前时间无效' };
  if (action === 'records_query') {
    const scope = input.scope === undefined ? 'last' : input.scope;
    if (!['last', 'today', 'week'].includes(scope)) return { status: 'error', message: '查询范围无效' };
    const records = queryRecords(ctx.records, scope, now);
    return records.length ? { status: 'success', data: { scope, ...recordStats(records), records: JSON.parse(JSON.stringify(records)) } } : { status: 'unavailable', message: '这段时间还没有训练记录。' };
  }
  if (action === 'record_review') {
    if (input.at !== undefined && (!Number.isSafeInteger(input.at) || input.at < 0)) return { status: 'error', message: '记录时间无效' };
    const data = reviewRecord(ctx.records, input.at, now);
    return data ? { status: 'success', data } : { status: 'unavailable', message: '还没有这次训练记录。' };
  }
  return { status: 'error', message: '未知的历史记录功能' };
}
