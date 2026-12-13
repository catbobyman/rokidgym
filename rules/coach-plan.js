// 语音排课、改草稿、保存和长期偏好。仅返回效果，页面和本机存储由接线层处理。
import { MOVES } from '../data/moves.js';
import { levelsOf, LEVELS, PARTS, SCENES } from '../data/plans.js';
import { defaults, likesOf, setGear, setExclusion } from './memory.js';
import { makeGuidedPlan, effectiveLimits, replacementSlug } from './planner.js';
import { manualDraft, persist, durationText, planMinutes, fieldLabel, editValue, validValue, refreshDraft, overBudget, resizeDraft } from './plan-edit.js';
import { blocksOf, LEVEL_RULE } from './builtin-plans.js';

const refuse = say => ({ ok: false, say, effects: [] });
const putDraft = draft => [{ type: 'setDraft', draft }, { type: 'goto', page: 'plan' }];
const clampMinutes = n => Math.max(5, Math.min(60, Math.round(n)));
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
  return !(limits.equipment && m.gear && m.gear !== limits.equipment) && !(limits.gear === false && m.gear) && !(limits.noJump && m.jump) && !limits.exclude.includes(slug);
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
export function planMake(args, ctx, again = false, direct = false) {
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
  const old = held?.constraints || {};
  const onlyTime = args.minutes !== undefined && Object.keys(args).every(k => k === 'minutes');
  const reuse = !onlyTime && !held?.askDuration && !direct && !args.change &&
    Object.keys(args).every(k => args[k] === undefined || args[k] === (old[k] ?? cond[k]));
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
  const asking = !held?.blocks?.length && ctx.page !== 'train' && !ctx.planConditions?.minutes && args.minutes === undefined && !direct;
  if (!held?.blocks?.length && !ctx.planConditions) {
    Object.assign(cond, { minutes:15, part:'全身', level:'入门', gear:false });
  }
  Object.assign(cond, old);
  for (const key of ['sets','workSec','restSec','rounds','goal','warmup','cooldown','brief']) {
    if (args[key] !== undefined) cond[key] = args[key];
  }
  for (const field of ['sets','workSec','restSec']) {
    if (cond[field] !== undefined && !validValue(field, cond[field])) return refuse('请选1到10组、每组10到120秒、休息0到90秒。');
  }
  if (cond.rounds !== undefined && (!Number.isInteger(cond.rounds) || cond.rounds < 1 || cond.rounds > 5)) return refuse('循环可选1到5轮。');
  if (args.prefer) {
    cond.prefer = moveSlug(args.prefer);
    if (!cond.prefer) return refuse('想加哪个动作？请说动作全名。');
  }
  cond.noJump = args.noJump === undefined ? !!old.noJump : args.noJump === true;
  cond.noLunge = args.noLunge === undefined ? !!old.noLunge : args.noLunge === true;
  cond.exclude = (old.exclude || []).slice();
  if (args.exclude !== undefined) {
    const slug = moveSlug(args.exclude);
    if (!slug) return refuse('要排除哪个动作？请说动作全名。');
    if (!cond.exclude.includes(slug)) cond.exclude.push(slug);
  }
  if (args.minutes !== undefined) {
    if (!Number.isInteger(args.minutes) || args.minutes < 5 || args.minutes > 60) return refuse('总时间支持5到60分钟，请换个时长。');
    cond.minutes = args.minutes;
  }
  if (args.gear !== undefined) cond.gear = args.gear;
  if (args.gear === false) delete cond.equipment;
  if (args.equipment) {
    if (args.gear === false) return refuse('这次要徒手还是使用器械？');
    cond.gear = true;
    cond.equipment = { 哑铃:'dumbbell', 杠铃:'barbell', 健身房器械:'machine' }[args.equipment];
  }
  if (args.part) cond.part = args.part;
  else if (SCENES.includes(args.level)) cond.part = '拉伸';
  const fits = lv => levelsOf(cond.part).includes(lv);
  cond.level = fits(args.level) ? args.level : fits(cond.level) ? cond.level : levelsOf(cond.part)[0];
  const rank = LEVELS.indexOf(cond.level);
  if (args.change && !fits(args.level) && rank >= 0) cond.level = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, rank + (args.change === 'easier' ? -1 : 1)))];

  if (previous) cond.previous = [...new Set(previous.map(b => b.slug))];
  const resizing = held?.customized && old.minutes && onlyTime;
  const plan = resizing ? resizeDraft(held, cond.minutes) : makeGuidedPlan(cond, ctx.moves || MOVES, likesOf(mem, records), mem);
  if (!plan.blocks.length) return refuse(plan.notes.join('。') + '。');
  let change = '';
  if (cond.prefer && !plan.blocks.some(b => b.slug === cond.prefer)) plan.notes.push('未能加入' + MOVES[cond.prefer].name);
  if (previous && !resizing) {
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
  if (resizing && ctx.page !== 'plan') plan.id = freshId(ctx);
  else if (!resizing && ctx.plans?.some(p => p.id === plan.id)) plan.id = freshId(ctx);
  const effects = [];
  if (args.gear !== undefined) effects.push({ type: 'saveMemory', memory: setGear(mem, args.gear) });
  if (asking) plan.askDuration = true;
  const conflict = overBudget(plan);
  if (direct && ctx.page !== 'train' && !conflict && !ctx.suspended) {
    effects.push({ type:'route', target:'train', plan });
    return { ok:true, say:'', effects };
  }
  effects.push({ type: 'setDraft', draft: manualDraft(plan) }, { type: 'goto', page: ctx.page === 'train' ? 'train' : 'plan' });
  if (change && ctx.page === 'plan') effects[effects.length - 1].hint = change;
  const question = '今天想练多久？不确定就按15分钟，' + plan.part + plan.level + (plan.needsGear ? '，需要器械' : '，徒手') +
    (plan.shortage ? '，' + plan.shortage : '') + '，可直接开始或调整。';
  const say = conflict || (asking ? question : (change ? change + '，' : '') + readback(plan));
  return { ok:true, say, effects, preview:!asking && !conflict && ctx.page !== 'train' };
}

// 手动调整与语音共用时长、组数和冲突规则，页面只需应用返回的草稿。
export function confirmAdjustment({index, field, value}, ctx) {
  const draft = ctx.draft;
  if (field === 'minutes') {
    if (value === draft.constraints.minutes) {
      delete draft.askDuration;
      return { draft };
    }
    const result = planMake({minutes:value}, ctx);
    return result.ok ? { draft:result.effects.find(e => e.type === 'setDraft').draft } : { hint:result.say };
  }
  if (!validValue(field, value) || !draft.blocks[index]) return { hint:'数值超出可调范围，方案未改。' };
  if (field === 'sets' && draft.constraints) draft.blocks[index].fixedSets = true;
  draft.blocks[index][field] = value;
  refreshDraft(draft);
  return {};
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
  const { op, name, index, move } = args;
  const all = args.all ?? (op === 'set' && !name && index === undefined);
  if (index !== undefined && (!Number.isInteger(index) || index < 1)) return refuse('请说方案里的动作序号。');
  const groups = groupsOf(draft.blocks);
  let say;
  if (op === 'add') {
    const slug = moveSlug(move || name);
    if (!slug) return refuse('请说出要加入的动作全名。');
    if (!allowedMove(slug, draft, ctx.memory)) return refuse('这个动作不符合当前器械或排除条件。');
    if (draft.blocks.some(b => b.slug === slug)) return refuse('方案里已经有这个动作了。');
    const pace = { ...(LEVEL_RULE[draft.level] || LEVEL_RULE['入门']), ...draft.constraints };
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
      const changes = ['sets','workSec','restSec'].filter(k => args[k] !== undefined).map(field => ({field,value:args[field]}));
      if (args.field || args.value !== undefined || args.delta !== undefined) changes.push(args);
      if (!changes.length || new Set(changes.map(c => c.field)).size !== changes.length) return refuse('请说清要调的数值。');
      const labels = [];
      for (const change of changes) {
        const error = changeValues(change, rows);
        if (error) return error;
        const { field, value, delta } = change;
        if (field === 'sets' && draft.constraints) for (const row of rows) for (const b of row.blocks) b.fixedSets = true;
        if (all && draft.constraints) {
          if (value !== undefined) draft.constraints[field] = value;
          else delete draft.constraints[field];
        }
        labels.push(fieldLabel(field) + (value !== undefined ? '改为' + editValue(field, value) :
          (delta > 0 ? '增加' : '减少') + editValue(field, Math.abs(delta))));
      }
      say = (all ? '整套' : label) + labels.join('，') + '。';
    } else if (op === 'reorder') {
      const target = groups.findIndex(g => args.to > g.start && args.to <= g.start + g.blocks.length);
      if (target < 0) return refuse('请说要移到第几项。');
      groups.splice(groups.indexOf(targets[0]), 1);
      groups.splice(target, 0, targets[0]);
      draft.blocks = groups.flatMap(g => g.blocks);
      say = '已调整' + label + '的顺序。';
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
      if (blocks.some(b => b.fixedSets)) for (const b of replacement) b.fixedSets = true;
      if (replacement.some(b => !validValue('sets', b.sets))) return refuse('合并后组数过多，请先调整组数。');
      draft.blocks.splice(start, blocks.length, ...replacement);
      say = label + '已换成' + MOVES[slug].name + '。';
    } else return refuse('请说清要改哪一项。');
  }
  refreshDraft(draft);
  if (ctx.page !== 'plan') draft.id = freshId(ctx);
  if (draft.constraints && draft.blocks.length) {
    say = say.slice(0,-1) + '，' + (overBudget(draft) || '含休息共' + durationText(draft) + '。');
  }
  return { ok: true, say, effects: putDraft(draft) };
}

export function savePlan(args, ctx) {
  const source = visible(ctx), plans = ctx.plans || [];
  if (!source?.blocks?.length) return refuse('方案里还没有动作。');
  const draft = manualDraft(source);
  delete draft.askDuration;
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
