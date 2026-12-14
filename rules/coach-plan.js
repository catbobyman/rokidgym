// 语音排课、改草稿、保存和长期偏好。仅返回效果，页面和本机存储由接线层处理。
import { MOVES } from '../data/moves.js';
import { levelsOf, LEVELS, PARTS, SCENES } from '../data/plans.js';
import { defaults, likesOf, setGear, setExclusion } from './memory.js';
import { makeGuidedPlan, effectiveLimits, replacementSlug } from './planner.js';
import { manualDraft, persist, durationText, planMinutes, fieldLabel, editValue, validValue, refreshDraft } from './plan-edit.js';
import { blocksOf, LEVEL_RULE } from './builtin-plans.js';

const refuse = say => ({ ok: false, say, effects: [] });
const putDraft = draft => [{ type: 'setDraft', draft }, { type: 'goto', page: 'plan' }];
const clampMinutes = n => Math.max(5, Math.min(60, Math.round(n / 5) * 5));
const visible = ctx => ctx.page === 'train' ? ctx.plan : ctx.page === 'plan' ? ctx.draft : ctx.visiblePlan;
const compact = name => String(name || '').replace(/\s/g, '').toLowerCase();
// 返回编辑页时仍能保存原草稿。分配新标识时，未存的草稿和当前方案也占位。
function freshId(ctx, copy = false) {
  const occupied = [...(ctx.plans || []), ctx.draft, ctx.plan, ctx.visiblePlan].filter(Boolean);
  if (!copy) return manualDraft(null, occupied).id;
  // 确认换课时共享草稿已清空，后台编辑页仍可能持有 manual-*。异页另存不用这类标识。
  let i = 1;
  while (occupied.some(p => p.id === `copy-${i}`)) i++;
  return `copy-${i}`;
}

// 只匹配明确的动作，不把“平板”模糊命中“侧平板”“跪姿平板支撑”等。
const aliases = { 深蹲: 'bodyweight-squat', 弓步蹲: 'walking-lunge', 侧平板支撑: 'side-plank', 波比: 'burpee' };
export function moveSlug(name) {
  const text = compact(name);
  if (!text) return null;
  if (Object.prototype.hasOwnProperty.call(aliases, text)) return aliases[text];
  return Object.keys(MOVES).find(slug => text === slug || compact(MOVES[slug].name) === text) || null;
}

function limitsOf(plan, memory) {
  const limits = plan?.constraints || {};
  return effectiveLimits({ gear: memory?.gear, ...limits }, memory);
}

export function allowedMove(slug, plan, memory) {
  if (!Object.prototype.hasOwnProperty.call(MOVES, slug)) return false;
  const limits = limitsOf(plan, memory);
  const m = MOVES[slug];
  return !(limits.gear === false && m.gear) && !(limits.noJump && m.jump) && !limits.exclude.includes(slug);
}

export function alternateMove(plan, index, memory, records) {
  const original = MOVES[plan.blocks[index]?.slug];
  if (!original) return null;
  const level = levelsOf(original.part).includes(plan.level) ? plan.level : original.level;
  const limits = limitsOf(plan, memory);
  if (limits.gear == null) limits.gear = !!plan.needsGear;
  return replacementSlug(original.part, level, limits, plan.blocks.map(b => b.slug), likesOf(memory, records)) || null;
}

// 重新排课只改明确说到的值。目标时长和实算时长分开，排不满也不缩短下次要求。
export function planMake(args, ctx, again = false) {
  const mem = ctx.memory || null, records = ctx.records || [];
  const cond = defaults(mem, records, ctx.now || 0);
  if (ctx.page === 'ai-plan' && ctx.planConditions) Object.assign(cond, ctx.planConditions);
  const held = visible(ctx);
  if (held && PARTS.includes(held.part)) {
    cond.part = held.part;
    if (held.level) cond.level = held.level;
    if (held.minutes || held.blocks?.length) {
      const minutes = held.minutes || planMinutes(held);
      if (Number.isFinite(minutes)) cond.minutes = clampMinutes(minutes);
    }
  }
  // 模型常把“给我换个练法”识别为无参排课，或复述当前条件。两种情况都要参考眼前方案。
  const reuse = !args.change && ['minutes', 'part', 'level', 'gear'].every(k => args[k] === undefined || args[k] === cond[k] || args[k] === held?.constraints?.[k]);
  const previous = (again || reuse) && held?.blocks?.length ? held.blocks : null;
  if (previous && !PARTS.includes(held.part)) {
    // 手排草稿没有排课条件，尽量从当前动作及实际时长还原。
    const moves = previous.map(b => MOVES[b.slug]).filter(Boolean);
    if (moves.length) {
      cond.part = moves.every(m => m.part === moves[0].part) ? moves[0].part : '全身';
      if (moves.every(m => m.level === moves[0].level)) cond.level = moves[0].level;
      cond.minutes = clampMinutes(planMinutes(held));
      if (moves.some(m => m.gear)) cond.gear = true;
    }
  }
  const old = held?.constraints || {};
  if (old.minutes) cond.minutes = old.minutes;
  if (typeof old.gear === 'boolean') cond.gear = old.gear;
  cond.noJump = args.noJump === undefined ? !!old.noJump : args.noJump === true;
  cond.noLunge = args.noLunge === undefined ? !!old.noLunge : args.noLunge === true;
  cond.exclude = (old.exclude || []).slice();
  if (args.exclude !== undefined) {
    const slug = moveSlug(args.exclude);
    if (!slug) return refuse('要排除哪个动作？请说动作全名。');
    if (!cond.exclude.includes(slug)) cond.exclude.push(slug);
  }
  if (args.minutes !== undefined) cond.minutes = clampMinutes(args.minutes);
  if (args.gear !== undefined) cond.gear = args.gear;
  if (args.part) cond.part = args.part;
  else if (SCENES.includes(args.level)) cond.part = '拉伸';
  const fits = lv => levelsOf(cond.part).includes(lv);
  cond.level = fits(args.level) ? args.level : fits(cond.level) ? cond.level : levelsOf(cond.part)[0];
  const rank = LEVELS.indexOf(cond.level);
  if (args.change && !fits(args.level) && rank >= 0) cond.level = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, rank + (args.change === 'easier' ? -1 : 1)))];

  if (previous) cond.previous = [...new Set(previous.map(b => b.slug))];
  const plan = makeGuidedPlan(cond, ctx.moves || MOVES, likesOf(mem, records), mem);
  if (!plan.blocks.length) return refuse(plan.notes.join('。') + '。');
  let change = '';
  if (previous) {
    const same = fields => previous.length === plan.blocks.length &&
      previous.every((b,i) => fields.every(key => b[key] === plan.blocks[i][key]));
    const fresh = [...new Set(plan.blocks.map(b => b.slug))].filter(slug => !cond.previous.includes(slug));
    if (fresh.length) change = '已重排，换入' + fresh.map(slug => MOVES[slug]?.name || slug).slice(0,2).join('、');
    else if (!same(['slug','side'])) {
      const index = plan.blocks.findIndex((b,i) => b.slug !== previous[i]?.slug || b.side !== previous[i]?.side);
      const move = plan.blocks[index];
      change = move ? '已重排，第' + (index + 1) + '项改为' + (MOVES[move.slug]?.name || move.slug) : '已重排，减少了动作';
    }
    else if (!same(['sets','workSec','restSec'])) change = '已重排组数或时长';
    else if (held.constraints && JSON.stringify(held.constraints) !== JSON.stringify(plan.constraints)) change = '动作不变，已更新排课条件';
    else return refuse('没排出不同的方案，已保留原课，可改时长或部位。');
  }
  // 同样条件会得到同一个 ai-* 标识。新草稿不能冒充已存方案，避免随后手动保存时覆盖。
  if (ctx.plans?.some(p => p.id === plan.id)) plan.id = freshId(ctx);
  const effects = [];
  if (args.gear !== undefined) effects.push({ type: 'saveMemory', memory: setGear(mem, args.gear) });
  const toPlan = ctx.page !== 'train';
  effects.push({ type: 'setDraft', draft: manualDraft(plan), overview: toPlan }, { type: 'goto', page: toPlan ? 'plan' : 'train' });
  if (change && ctx.page === 'plan') effects[effects.length - 1].hint = change;
  return { ok: true, say: (change ? change + '，' : '') + readback(plan), effects };
}

export function readback(plan) {
  const count = new Set(plan.blocks.map(b => b.slug)).size;
  const notes = plan.notes || [];
  const duration = plan.shortage || durationText(plan);
  return [plan.part + plan.level, duration, count + ' 个动作'].concat(notes.filter(n => n !== plan.shortage)).join('，') + '。';
}

// 行号对应编辑页的一行；点名时，相邻左右两段只算一个动作。
// 同名出现在多轮中需明确行号；换、删任意一侧都带上另一侧。
function groupsOf(blocks) {
  const groups = [];
  for (let i = 0; i < blocks.length;) {
    const b = blocks[i], next = blocks[i + 1];
    const pair = b.side && b.slug === next?.slug && next.side && b.side !== next.side;
    groups.push({ start: i, blocks: blocks.slice(i, i + (pair ? 2 : 1)) });
    i += pair ? 2 : 1;
  }
  return groups;
}

function changeValues(args, groups) {
  const { field, delta, value } = args;
  if ((delta === undefined) === (value === undefined) || !['sets', 'restSec', 'workSec'].includes(field)) return refuse('请说清要改哪项和具体数字。');
  const nextValue = current => value === undefined ? current + delta : value;
  for (const { blocks } of groups) {
    if (field === 'sets' && blocks.length === 2) {
      const target = nextValue(blocks[0].sets + blocks[1].sets);
      if (!validValue(field, target)) return refuse('数值超出可调范围，方案未改。');
      if (target < 2) return refuse('左右两侧至少各一组。');
      blocks[0].sets = Math.ceil(target / 2);
      blocks[1].sets = Math.floor(target / 2);
    } else {
      for (const b of blocks) {
        const next = nextValue(b[field]);
        if (!validValue(field, next)) return refuse('数值超出可调范围，方案未改。');
        b[field] = next;
      }
    }
  }
  return null;
}

export function editPlan(args, ctx) {
  const source = visible(ctx);
  if (!source?.blocks || ctx.page === 'train') return refuse('请先打开要改的方案。');
  const draft = manualDraft(source);
  const { op, name, index, move, all } = args;
  if (index !== undefined && (!Number.isInteger(index) || index < 1)) return refuse('请说方案里的动作序号。');
  const groups = groupsOf(draft.blocks);
  let say;
  if (op === 'add') {
    const slug = moveSlug(move || name);
    if (!slug) return refuse('请说出要加入的动作全名。');
    if (!allowedMove(slug, draft, ctx.memory)) return refuse('这个动作不符合当前器械或排除条件。');
    if (draft.blocks.some(b => b.slug === slug)) return refuse('方案里已经有这个动作了。');
    const pace = LEVEL_RULE[draft.level] || LEVEL_RULE['入门'];
    draft.blocks.push(...blocksOf(slug, pace.sets, pace.workSec, pace.restSec));
    say = '已加入' + MOVES[slug].name + '。';
  } else {
    if (all && (index !== undefined || name || op !== 'set')) return refuse('请只指定整套或一个动作。');
    if (!all && index === undefined && !name) return refuse('要改第几个动作？');
    const requested = name ? moveSlug(name) : null;
    if (name && !requested) return refuse('请说出方案里的动作全名。');
    const targets = groups.filter(g => (!requested || g.blocks[0].slug === requested) &&
      (index === undefined || (index > g.start && index <= g.start + g.blocks.length)));
    if (!targets.length) return refuse('方案里没有这一项。');
    if (!all && targets.length > 1) return refuse('有多个同名动作，请说第几项。');
    const { start, blocks } = targets[0], old = blocks[0];
    const label = MOVES[old.slug]?.name || old.name || old.slug;
    if (op === 'set') {
      const rows = index === undefined ? targets : [{ blocks: [draft.blocks[index - 1]] }];
      const error = changeValues(args, rows);
      if (error) return error;
      const value = args.value !== undefined ? '改为' + editValue(args.field, args.value) :
        (args.delta > 0 ? '增加' : '减少') + editValue(args.field, Math.abs(args.delta));
      say = (all ? '整套' : label) + fieldLabel(args.field) + value + '。';
    } else if (op === 'remove') {
      draft.blocks.splice(start, blocks.length);
      say = '已移出' + label + '。';
    } else if (op === 'replace') {
      const slug = move === undefined ? alternateMove(draft, start, ctx.memory, ctx.records) : moveSlug(move);
      if (!slug) return refuse(move ? '找不到要换入的动作。' : '没有其他符合条件的动作。');
      if (slug === old.slug) return refuse('已经是这个动作了。');
      if (!allowedMove(slug, draft, ctx.memory)) return refuse('这个动作不符合当前器械或排除条件。');
      const sets = blocks.reduce((n, b) => n + b.sets, 0);
      const replacement = blocksOf(slug, sets, old.workSec, old.restSec);
      if (replacement.some(b => !validValue('sets', b.sets))) return refuse('合并后组数过多，请先调整组数。');
      draft.blocks.splice(start, blocks.length, ...replacement);
      say = label + '已换成' + MOVES[slug].name + '。';
    } else return refuse('请说清要改哪一项。');
  }
  refreshDraft(draft);
  if (ctx.page !== 'plan') draft.id = freshId(ctx);
  return { ok: true, say, effects: putDraft(draft) };
}

export function savePlan(args, ctx) {
  const source = visible(ctx), plans = ctx.plans || [];
  if (!source?.blocks?.length) return refuse('方案里还没有动作。');
  const draft = manualDraft(source);
  const named = args.name !== undefined;
  const name = (named ? args.name : source.name || '').trim();
  if (!name || name.length > 18 || /[\u0000-\u001f]/.test(name)) return refuse('请给方案取一个十八字以内的名字。');
  const editing = ctx.page === 'plan' && plans.some(p => p.id === draft.id);
  if (plans.some(p => compact(p.name) === compact(name) && (!editing || p.id !== draft.id))) return refuse('已有同名方案，请换个名字。');
  if (!editing) draft.id = freshId(ctx, ctx.page !== 'plan');
  draft.name = name;
  if (named) draft.autoName = false;
  const effects = [{ type: 'savePlans', plans: persist(plans, manualDraft(draft)) }];
  if (ctx.page === 'plan') effects.push(...putDraft(draft));
  return { ok: true, say: '已保存到自拟方案，' + name + '。', effects };
}

export function preference(args, ctx) {
  const text = compact(args.name);
  const here = /^(当前动作|这个动作|这项)$/.test(text);
  if (here && (ctx.page !== 'train' || ctx.session?.phase !== 'work')) return refuse('请说出要记住的动作全名。');
  const key = /^(跳|跳跃|跳跃类|跳跃动作|带跳的动作)$/.test(text) ? 'jump'
    : /^(弓步|箭步|弓步类|箭步类|弓步动作|箭步动作)$/.test(text) ? 'lunge'
    : moveSlug(here ? ctx.plan?.blocks?.[ctx.session.block]?.slug : text);
  if (!key || typeof args.exclude !== 'boolean') return refuse('请说清要排除或恢复的动作。');
  const label = key === 'jump' ? '跳跃动作' : key === 'lunge' ? '弓步类动作' : MOVES[key].name;
  const memory = setExclusion(ctx.memory, key, args.exclude);
  const say = args.exclude ? '以后排课会避开' + label + '。' : '已取消对' + label + '的排除。';
  return { ok: true, say, effects: [{ type: 'saveMemory', memory }] };
}
