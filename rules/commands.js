// 执行：一个调用（rules/tools.js 表里的 { name, args }）怎么变成软件要做的事（docs/adr/0006）。不碰界面和平台。
// run(call, ctx) 返回 { ok, say, effects }：
//   ok       做了没有。没做（调用不合法、现在不该做、排不出来）时 effects 是空的
//   say      要念给用户的一句话，句式固定，是软件说的，不是模型说的。没有要说的就是空串
//   effects  要落到软件上的效果，按顺序做，由接线的那一层落地（这里只描述，不动手）。一共这几种：
//              { type: 'saveMemory', memory }   存偏好记忆
//              { type: 'setDraft', draft }      把一套方案放上工作台（草稿）
//              { type: 'goto', page }           去某一页。去跟练页（'train'）就是开练工作台上那一套
//              { type: 'session', action }      对跟练会话做一个操作：'toggle' | 'skip' | 'back' | 'exit'，就是 rules/session.js 里 trainKey 给的那四个
// 软件不信调用的人：进来先过 checkCall（名字现在能不能用、参数合不合类型），数值范围在这里夹。
// 该不该做也是软件定，规矩和手上的操作是同一份：暂停中说「跳过」不做，因为暂停中镜腿向前滑也不做。
import { MOVES } from '../data/moves.js';
import { levelsOf, LEVELS, PARTS, SCENES } from '../data/plans.js';
import { checkCall } from './tools.js';
import { makePlan } from './planner.js';
import { manualDraft } from './plan-edit.js';
import { defaults, likesOf, setGear } from './memory.js';
import { trainKey } from './session.js';
import { executeRecordAction } from './personal-records.js';

const NOT_DONE = { ok: false, say: '', effects: [] };

// ---- plan_make：按条件排一套，放上工作台 ----
// 用户这次说到的条件盖在默认条件上；没说到的由偏好记忆和训练记录补（rules/memory.js 的 defaults），排除表也从记忆里带上。
// 手上已经有一套时（排课页工作台上那套、跟练页正在练的那套），没说到的部位、档位、时长沿用那一套的：「太长了来个十分钟的」还是原来的部位。
// change 是和手上这一套比：easier 降一档、harder 升一档，到头了就停在那一档。说了具体难度就听具体的。
// 跟练中调用：放上工作台以后不去排课页，直接开练新的这一套（goto 的 page 是 'train'）。人正练着，说换一套就是要接着练，不是要停下来看方案。
// 结束手上这一次、存训练记录由跟练页在换之前做。
// 档位要跟部位对得上：只说了场景（热身 / 放松 / 久坐），部位就是拉伸；说的档位和部位不是一类的，这次说的档位不算，退回默认的；还对不上就取这个部位的第一档。
// 说了有没有器械，是用户在讲自己的情况，记进偏好记忆（策划案：说过一次就记）；难度是这一次想怎么练，不记。
const clampMinutes = (n) => Math.max(5, Math.min(60, Math.round(n / 5) * 5));
function planMake(args, ctx) {
  const mem = ctx.memory || null, records = ctx.records || [], now = ctx.now || 0;
  const base = defaults(mem, records, now);
  const held = ctx.page === 'train' ? ctx.plan : ctx.page === 'plan' ? ctx.draft : null;
  if (held && PARTS.indexOf(held.part) >= 0) {
    base.part = held.part;
    if (held.level) base.level = held.level;
    if (held.minutes) base.minutes = clampMinutes(held.minutes);
  }
  const out = (mem && mem.exclude) || {};
  const cond = Object.assign({}, base, { noJump: !!out.jump || args.noJump === true, noLunge: !!out.lunge || args.noLunge === true, exclude: out.slugs || [] });
  if (args.minutes !== undefined) cond.minutes = clampMinutes(args.minutes);
  if (args.gear !== undefined) cond.gear = args.gear;
  if (args.part) cond.part = args.part;
  else if (SCENES.indexOf(args.level) >= 0) cond.part = '拉伸';
  const fits = (lv) => levelsOf(cond.part).indexOf(lv) >= 0;
  cond.level = fits(args.level) ? args.level : fits(base.level) ? base.level : levelsOf(cond.part)[0];
  const rank = LEVELS.indexOf(cond.level);
  if (args.change && !fits(args.level) && rank >= 0) cond.level = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, rank + (args.change === 'easier' ? -1 : 1)))];

  const plan = makePlan(cond, ctx.moves || MOVES, likesOf(mem, records));
  if (!plan.blocks.length) return { ok: false, say: plan.notes.join('。') + '。', effects: [] };
  const effects = [];
  if (args.gear !== undefined) effects.push({ type: 'saveMemory', memory: setGear(mem, args.gear) });
  effects.push({ type: 'setDraft', draft: manualDraft(plan) }, { type: 'goto', page: ctx.page === 'train' ? 'train' : 'plan' });
  return { ok: true, say: readback(plan), effects };
}

// 复述：只说摘要（部位档位、时长、几个动作、放宽了什么），动作明细在屏幕上看。单侧动作拆成的左右两段算一个
export function readback(plan) {
  const count = new Set(plan.blocks.map((b) => b.slug)).size;
  return [`${plan.part}${plan.level}，${plan.minutes} 分钟，${count} 个动作`].concat(plan.notes || []).join('。') + '。';
}

// ---- training：控制跟练 ----
// 每个指令对应镜腿上的一个操作，做不做问 trainKey（rules/session.js），和镜腿是同一份决策：
//   pause / resume = 单击；只在说的和现在的状态对得上时才做（已经暂停着再说「暂停」不做，不然会变成继续）
//   skip = 向前滑，back = 向后滑：暂停中、练完以后都不做
//   quit = 退出：什么时候都能退（暂停中手机上也点得到「退出」）
// 不回话：暂停、继续、下一组是什么，会话自己会念（rules/session.js 给的口令）
const KEY_OF = { skip: 'ArrowUp', back: 'ArrowDown' };
function training(args, ctx) {
  const s = ctx.session;
  if (!s) return NOT_DONE;
  let action = null;
  if (args.action === 'quit') action = 'exit';
  else if (args.action === 'pause') action = !s.done && !s.paused && s.phase !== 'ready' ? 'toggle' : null;   // 开练前数 3、2、1 的时候暂停不了（会话不认）
  else if (args.action === 'resume') action = !s.done && s.paused ? 'toggle' : null;
  else action = s.done ? null : trainKey(s, KEY_OF[args.action]);   // 练完那一屏前后滑是在两行之间换，不是跳过、倒退
  return action ? { ok: true, say: '', effects: [{ type: 'session', action }] } : NOT_DONE;
}

// ---- plan_start：开练工作台上的那一套 ----
// 和排课页上点「开练」是同一件事，页面落地时走的也是同一段。工作台是空的（还没放动作）就不做，说一句为什么。
// 开练以后不回话：第一个动作是什么，会话自己会念
function planStart(args, ctx) {
  const blocks = (ctx.draft && ctx.draft.blocks) || [];
  if (!blocks.length) return { ok: false, say: SAY.empty, effects: [] };
  return { ok: true, say: '', effects: [{ type: 'goto', page: 'train' }] };
}

// ---- none：这句话不用办 ----
// 模型判断这句话不用办。两种情况分开：
//   不是让软件做事（闲聊、旁边的人说话）：什么都不做，也不出声。没人在跟软件说话，软件就不该接话
//   是让软件做事但做不到（reason 是 cannot）：也不做，但要回一句，不然用户以为没听见
const none = (args) => (args.reason === 'cannot' ? { ok: false, say: SAY.cannot, effects: [] } : { ok: true, say: '', effects: [] });

const duration = (seconds) => `${Math.floor(seconds / 60)}分${seconds % 60}秒`;
function recordsQuery(args, ctx) {
  const result = executeRecordAction('records_query', args, ctx);
  if (result.status !== 'success') return { ok: false, say: result.message, effects: [] };
  const stats = result.data, scope = stats.scope;
  const full = Object.values(stats.parts).reduce((a, b) => a + b, 0);
  if (scope === 'last') {
    const r = stats.records[0];
    return { ok: true, data: stats, say: `最近一次是${r.plan.name}，用时${duration(r.seconds)}，做满${full}组。`, effects: [] };
  }
  return { ok: true, data: stats, say: `${scope === 'today' ? '今天' : '本周'}练了${stats.count}次，用时${duration(stats.seconds)}，做满${full}组。`, effects: [] };
}
function recordReview(args, ctx) {
  const result = executeRecordAction('record_review', args, ctx);
  if (result.status !== 'success') return { ok: false, say: result.message, effects: [] };
  const r = result.data, delta = r.comparison && r.comparison.fullSetsDelta;
  const comparison = delta === null ? '' : delta === 0 ? '，做满组数与上次同方案相同' : `，比上次同方案${delta > 0 ? '多' : '少'}做满${Math.abs(delta)}组`;
  return { ok: true, data: r, say: `${r.planName}，做满${r.sets.full}组，共${r.sets.total}组，用时${duration(r.seconds)}${r.kcal === null ? '' : `，约${r.kcal}千卡`}${comparison}。`, effects: [] };
}
const RUN = { plan_make: planMake, training, plan_start: planStart, records_query: recordsQuery, record_review: recordReview, none };

// 没做成时软件说的话（句式固定）。接线的那一层按情况挑：unheard 没听到，或者模型没挑出能用的调用；cannot 听懂了但现在不能做；offline 模型用不了
// empty 是工作台上没有动作时说开练
export const SAY = { unheard: '没听懂，再说一遍。', cannot: '现在做不了。', offline: '语音助手暂时用不了。', empty: '方案里还没有动作。' };

// 模型没调用工具、直接回了一句话（用户在跟它闲聊）：软件念出来之前收拾一下。
// 只留第一段，去掉首尾空白；太长的截到最后一个句号、问号、叹号，还是太长就硬截。空的返回空串（那就当没听懂）。
// 这是全软件唯一一处念模型自己写的字：数字、动作、安全话术照旧都是软件的固定句式
export const REPLY_MAX = 60;
export function replyOf(text) {
  const line = String(text || '').trim().split(/\n+/)[0].trim();
  if (line.length <= REPLY_MAX) return line;
  const cut = line.slice(0, REPLY_MAX);
  const end = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('？'), cut.lastIndexOf('！'));
  return end > 0 ? cut.slice(0, end + 1) : cut;
}

export function run(raw, ctx) {
  const c = ctx || {};
  const call = checkCall(raw, c);
  return call ? RUN[call.name](call.args, c) : NOT_DONE;
}
