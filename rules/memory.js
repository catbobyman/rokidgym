// 偏好记忆的规则：记住用户的偏好，AI 排课的默认条件和挑动作的顺序跟着变。不碰界面和平台，存取由 platform/ 做。
// 只存规则和计数，不存用户原话，也不存身体数据。
// 每个函数都收一张表、返回一张新表，不改传进来的那张。表可以是 null（本机里还没存过），当成一张空表。
import { planMinutes } from './plan-edit.js';
import { PARTS } from '../data/plans.js';                 // 并列时按这个顺序取第一个（全身在前）

const DAY = 24 * 60 * 60 * 1000;

// 一张空表。sessions：每次开练一条 { at, part, minutes, done }；signals：动作好感度的每一次加减 { at, slug, delta }
// gear：有没有器械（null = 用户还没说）
export const emptyMemory = () => ({ sessions: [], signals: [], level: null, gear: null, exclude: { jump: false, lunge: false, slugs: [] } });
const table = (mem) => mem || emptyMemory();

// 开练：记下部位和时长（常用时长看的是开练）
export const noteStart = (mem, plan, at) => {
  const m = table(mem);
  return Object.assign({}, m, { sessions: m.sessions.concat([{ at, part: plan.part, minutes: planMinutes(plan), done: false }]) });
};

// 练完：把最近一次没练完的记成练完（「练过什么」只看练完的）
export const noteDone = (mem, at) => {
  const m = table(mem);
  const sessions = m.sessions.slice();
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (!sessions[i].done) { sessions[i] = Object.assign({}, sessions[i], { done: true }); break; }
  }
  return Object.assign({}, m, { sessions });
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

// 在排课页选了一个值：难度和器械记下来；时长和部位不记，它们各有各的算法
export const notePick = (mem, pick) => {
  if (pick.level) return setLevel(mem, pick.level);
  if (pick.gear !== undefined) return setGear(mem, pick.gear);
  return table(mem);
};

// 常用时长：最近 5 次开练的时长，取中位数，取整到 5 分钟，夹在 5 到 60 之间；没有记录是 15
export function usualMinutes(mem) {
  const ms = table(mem).sessions.slice(-5).map((s) => s.minutes).sort((a, b) => a - b);
  if (!ms.length) return 15;
  const mid = Math.floor(ms.length / 2);
  const median = ms.length % 2 ? ms[mid] : (ms[mid - 1] + ms[mid]) / 2;
  return Math.max(5, Math.min(60, Math.round(median / 5) * 5));
}

// 没说部位时的默认：最近 7 天练完的次数最少的部位；并列按名单顺序（全身在前）；7 天没练就是全身
export function leastTrained(mem, now) {
  const since = now - 7 * DAY;
  const count = {};
  for (const s of table(mem).sessions) if (s.done && s.at >= since) count[s.part] = (count[s.part] || 0) + 1;
  return PARTS.reduce((best, p) => ((count[p] || 0) < (count[best] || 0) ? p : best), PARTS[0]);
}

// 每个动作的好感度：只算最近 10 次训练里的信号，比它们还早的自动淡出
export function likesOf(mem) {
  const sessions = table(mem).sessions;
  const since = sessions.length >= 10 ? sessions[sessions.length - 10].at : -Infinity;
  const likes = {};
  for (const g of table(mem).signals) if (g.at >= since) likes[g.slug] = (likes[g.slug] || 0) + g.delta;
  return likes;
}

// 没说时用的默认条件
export const defaults = (mem, now) => {
  const m = table(mem);
  return { minutes: usualMinutes(m), part: leastTrained(m, now), level: m.level || '入门', gear: m.gear === true };   // 只有明确记了「有」才算有；旧记忆里没有这一项的当成没有
};
