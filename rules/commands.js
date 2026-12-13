// 模型选择工具，软件校验和执行。只生成效果，不碰页面或存储。
import { trainKey } from './session.js';
import { openScreen } from './screens.js';
import { checkCall, visible } from './tools.js';
import { executeRecordAction } from './personal-records.js';
import { allowedMove, alternateMove, moveSlug, planMake, editPlan, savePlan, preference } from './coach-plan.js';
export { readback } from './coach-plan.js';
// 旧版离线评测脚本仍用此接口筛选样本，所有输入均需模型。
export const quickCall = () => null;

const refuse = say => ({ ok: false, say, effects: [] });
const effect = e => ({ ok: true, say: '', effects: [e] });
const session = (action, args = {}) => effect({ type: 'session', action, ...args });
const NOT_DONE = refuse('');
const KEY_OF = { skip: 'ArrowUp', back: 'ArrowDown' };
function training({action, phase}, ctx) {
  const s = ctx.session;
  if (!s) return NOT_DONE;
  if (action === 'quit') return session('exit');
  if (action === 'exit-agent' || action === 'history') return session(action);
  if (s.done) return refuse('这次训练已结束。');
  if (action === 'pause') return s.paused ? refuse('已经暂停了。') : session('toggle');
  if (action === 'resume') return s.paused ? session('toggle') : refuse('已经在练了。');
  if (s.phase === 'ready') return refuse('还没开始，开始后再换。');
  if (action === 'next-exercise') return ctx.hasNextExercise ? session(action) : refuse('没有下一个动作了。');
  if (action === 'switch-side') return ctx.canSwitchSide ? session(action) : refuse('这个动作现在不能换边。');
  if (action === 'back' && s.phase === 'work' && s.block === 0 && s.set === 1) return refuse('已经是第一组了。');
  if (action === 'skip' && phase && phase !== s.phase) return refuse(phase === 'rest' ? '现在不在休息。' : '这组已经结束。');
  const key = trainKey(s, KEY_OF[action]);
  return key ? session(key) : refuse(s.paused ? '请先继续训练。' : SAY.cannot);
}
function replaceMove({move}, ctx) {
  const {plan, session: s, memory, records} = ctx;
  if (!plan?.blocks?.[s.block]) return NOT_DONE;
  const slug = move ? moveSlug(move) : alternateMove(plan, s.block, memory, records);
  if (!slug) return refuse(move ? '请说出要换入的动作全名。' : '没有其他符合条件的动作。');
  if (!allowedMove(slug, plan, memory)) return refuse('这个动作不符合器械或排除条件。');
  return session('replace-move', {slug});
}
function planStart(_, ctx) {
  if (ctx.page !== 'plan') return effect({ type: 'screen', target: 'begin' });
  return ctx.draft?.blocks?.length ? effect({ type: 'goto', page: 'train' }) : refuse(SAY.empty);
}
const none = args => args.reason === 'cannot' ? refuse(SAY.cannot) : {ok:true, say:'', effects:[]};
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
  if (args.selected && !Number.isSafeInteger(ctx.selectedAt)) return refuse('请先选中一条记录。');
  const result = executeRecordAction('record_review', args.selected ? { at:ctx.selectedAt } : args, ctx);
  if (result.status !== 'success') return { ok: false, say: result.message, effects: [] };
  const r = result.data, delta = r.comparison && r.comparison.fullSetsDelta;
  if (args.incomplete) {
    const names = [...new Set(r.incomplete.concat(r.notDone))];
    return { ok:true, data:r, say:names.length ? '未完成的动作有' + names.join('、') + '。' : '每组都做满了。', effects:[] };
  }
  const comparison = delta === null ? '' : delta === 0 ? '，做满组数与上次同方案相同' : `，比上次同方案${delta > 0 ? '多' : '少'}做满${Math.abs(delta)}组`;
  return { ok: true, data: r, say: `${r.planName}，做满${r.sets.full}组，共${r.sets.total}组，用时${duration(r.seconds)}${r.kcal === null ? '' : `，约${r.kcal}千卡`}${comparison}。`, effects: [] };
}
function demo({op, move, right}, ctx) {
  const slug = moveSlug(move || ctx.currentMove);
  if (!slug) return refuse('请说出动作全名。');
  return effect({type:'demo', slug, op, right:!!right});
}
function remember(args, ctx) {
  const name = /^(当前|这|这个)(动作)?$/.test(args.name)
    ? ctx.currentMove || '当前动作'
    : args.name;
  return preference({...args, name}, ctx);
}
const RUN = {
  plan_edit: editPlan, plan_save: savePlan, plan_start: planStart,
  records_query: recordsQuery, record_review: recordReview, open_screen: openScreen,
  record_repeat: ({index}) => effect({type:'screen',target:'repeat',index}),
  training, none, demo, preference:remember,
  profile: ({weight}) => effect({ type:'profile',weight }),
  progress: ({field}) => session('progress', {field}),
  extend_rest: ({seconds}) => seconds > 0 && seconds <= 300 ? session('extend-rest',{seconds}) : refuse('请说一到三百秒。'),
  adjust_sets: ({delta}) => delta && Math.abs(delta) <= 9 ? session('adjust-sets',{delta}) : refuse('每个动作最多调整九组。'),
  replace_move: replaceMove,
  encourage: () => ({ok:true, say:'稳住节奏，量力而行。', effects:[]}),
  safety_pause: (_,ctx) => ctx.page === 'train' && !ctx.session?.done ? session('safety-pause') : refuse('请停止训练并就医。'),
};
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
  if (!call || call.name === 'confirm_swap') return NOT_DONE;
  if (call.name === 'plan_make') {
    const {intent, ...options} = call.args;
    const direct = intent === 'begin' || intent === 'delegate';
    if (c.page !== 'train' && visible(c)?.blocks?.length) {
      if (direct && !Object.keys(options).length) return planStart({}, c);
      if (!direct && Object.keys(options).length && Object.keys(options).every(k => ['sets','workSec','restSec'].includes(k))) {
        return editPlan({ op:'set', all:true, ...options }, c);
      }
    }
    return planMake(options, c, options.again, direct);
  }
  return RUN[call.name](call.args, c);
}
