// 偏好记忆的规则：记住用户的偏好，AI 排课的默认条件和挑动作的顺序跟着变。不碰界面和平台，存取由 platform/ 做。
// 只存规则和计数，不存用户原话，也不存身体数据。
// 六项里自己存的是四项：等级、有没有器械、排除表、动作好感度的加减。常用时长、练过什么不存，每次从训练记录里数（rules/record.js，docs/adr/0005）。
// 每个函数都收一张表、返回一张新表，不改传进来的那张。表可以是 null（本机里还没存过），当成一张空表。训练记录的列表也可以是 null。
import { planMinutes } from './plan-edit.js';
import { partSets } from './record.js';
import { PARTS } from '../data/plans.js';                 // 并列时按这个顺序取第一个（全身在前）

const DAY = 24 * 60 * 60 * 1000;

// 一张空表。signals：动作好感度的每一次加减 { at, slug, delta }；gear：有没有器械（null = 用户还没说）
export const emptyMemory = () => ({ signals: [], level: null, gear: null, exclude: { jump: false, lunge: false, slugs: [] } });
// 票 24 之前表里还有一份开练流水 sessions，「器械」那一项以前叫 dumbbell，现在都不用了：读到就当没有，下次存的时候它们就不在了
const table = (mem) => {
  const { sessions, dumbbell, ...rest } = mem || {};
  return { ...emptyMemory(), ...rest, signals: Array.isArray(rest.signals) ? rest.signals : [] };
};

// 动作好感度加或减：点名要 +2、主动加入 +1、换掉删掉 −1、练中跳过 −1（加几减几由调用处定）
export const bump = (mem, slug, delta, at) => {
  const m = table(mem);
  return Object.assign({}, m, { signals: m.signals.concat([{ at, slug, delta }]) });
};

// 训练中跳过一组 = 这个动作扣一分；跳过休息不算。返回要扣分的动作，不该扣时返回 null
export const skipSignal = (snap) => (snap.phase === 'work' && !snap.paused && !snap.done ? snap.slug : null);

// 等级、有没有器械（哑铃 / 杠铃 / 健身房器械都算）：用户明确说了（或在排课页自己选了）才记
export const setLevel = (mem, level) => Object.assign({}, table(mem), { level });
export const setGear = (mem, flag) => Object.assign({}, table(mem), { gear: flag });

// 记住整类或单项的排除。类别和具体动作独立，例如恢复箭步蹲不会取消整类弓步限制。
export function setExclusion(mem, key, skip) {
  const m = table(mem);
  const exclude = { ...emptyMemory().exclude, ...m.exclude };
  if (key === 'jump' || key === 'lunge') exclude[key] = skip;
  else {
    const slugs = new Set(exclude.slugs);
    if (skip) slugs.add(key);
    else slugs.delete(key);
    exclude.slugs = Array.from(slugs);
  }
  return { ...m, exclude };
}

// 在排课页选了一个值：难度和器械记下来；时长和部位不记，它们各有各的算法
export const notePick = (mem, pick) => {
  if (pick.level) return setLevel(mem, pick.level);
  if (pick.gear !== undefined) return setGear(mem, pick.gear);
  return table(mem);
};

// 常用时长：最近 5 条训练记录的方案时长，取中位数，取整到 5 分钟，夹在 5 到 60 之间；没有记录是 15
export function usualMinutes(records) {
  const ms = (records || []).slice(-5).map((r) => planMinutes(r.plan)).sort((a, b) => a - b);
  if (!ms.length) return 15;
  const mid = Math.floor(ms.length / 2);
  const median = ms.length % 2 ? ms[mid] : (ms[mid - 1] + ms[mid]) / 2;
  return Math.max(5, Math.min(60, Math.round(median / 5) * 5));
}

// 练过什么：最近 7 天的训练记录里，每个部位做满了几组。不看方案叫什么，也不看那次练完没有
export function trainedSets(records, now) {
  const since = now - 7 * DAY;
  const count = {};
  for (const r of records || []) {
    if (r.at < since) continue;
    const parts = partSets(r);
    for (const p of Object.keys(parts)) count[p] = (count[p] || 0) + parts[p];
  }
  return count;
}

// 没说部位时的默认：最近 7 天做满组数最少的部位；并列按名单顺序（全身在前）；7 天没练就是全身
export function leastTrained(records, now) {
  const count = trainedSets(records, now);
  return PARTS.reduce((best, p) => ((count[p] || 0) < (count[best] || 0) ? p : best), PARTS[0]);
}

// 每个动作的好感度：只算最近 10 次训练（最近 10 条训练记录）里的信号，比它们还早的自动淡出
export function likesOf(mem, records) {
  const list = records || [];
  const since = list.length >= 10 ? list[list.length - 10].at : -Infinity;
  const likes = {};
  for (const g of table(mem).signals) if (g.at >= since) likes[g.slug] = (likes[g.slug] || 0) + g.delta;
  return likes;
}

// 没说时用的默认条件
export const defaults = (mem, records, now) => {
  const m = table(mem);
  return { minutes: usualMinutes(records), part: leastTrained(records, now), level: m.level || '入门', gear: m.gear === true };   // 只有明确记了「有」才算有；旧记忆里没有这一项的当成没有
};
