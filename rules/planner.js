// 排课器只按规则计算。语音和手选条件共用 makeGuidedPlan。
import { MOVES } from '../data/moves.js';
import { findMoves } from './library.js';
import { LEVEL_RULE, blocksOf, builtInPlans } from './builtin-plans.js';
import { planMinutes, planSeconds, durationText } from './plan-edit.js';

const MIN_SETS = 3, MAX_SETS = 5;                    // 每个动作几组（拉伸除外：每个动作做一组就换）
export const MINUTES = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];   // 能排的总时长

// 这一档动作不够时往哪一档放：入门只往中等放，不往进阶；中等先入门后进阶；进阶往中等。
// 拉伸的三档是三个场景，互不借用（放松就是放松，不往热身或久坐里借）
const NEXT_LEVELS = { '入门': ['中等'], '中等': ['入门', '进阶'], '进阶': ['中等'], '热身': [], '放松': [], '久坐': [] };
// 相邻部位：这个部位的动作不够时借它们的。上身 胸 – 肩臂 – 背 互相借，下身 腹 – 腿 互相借；拉伸不借别的部位
const NEIGHBORS = { '胸': ['肩臂', '背'], '背': ['肩臂', '胸'], '肩臂': ['胸', '背'], '腹': ['腿'], '腿': ['腹'] };
// 练「全身」= 这些部位轮流出动作。动作库里的「全身」是有氧和爆发力动作，光靠它排不成一套均衡的全身训练
const WHOLE_PARTS = ['腿', '胸', '背', '肩臂', '腹', '全身'];
// 弓步类在动作库里没有标签，按名字算（箭步蹲、弓步转体、弓步压腿；保加利亚分腿蹲不算，小陈定的）
const LUNGE_NAME = /弓步|箭步/;
export const LUNGES = Object.keys(MOVES).filter((slug) => LUNGE_NAME.test(MOVES[slug].name));

// 本次限制跟随方案，长期排除每次从记忆读取。取消长期排除不会抹掉本次用户明确的条件。
export function effectiveLimits(cond, memory) {
  const out = memory?.exclude || {};
  const noLunge = cond.noLunge || out.lunge;
  return {
    gear: cond.gear,
    noJump: !!(cond.noJump || out.jump),
    exclude: (cond.exclude || []).concat(out.slugs || [], noLunge ? LUNGES : []),
  };
}

// 候选动作，按「先紧后松」排好，每个带着它是怎么来的说明（本来就该来的没有说明）：
//   同一格 → 同部位的相邻难度 → 相邻部位（先同难度，再相邻难度）。练全身则是各部位轮流出动作，先同难度，再相邻难度
// likes 是每个动作的好感度（来自偏好记忆）。同一组（同一部位同一难度）里好感度高的排前面，并列的保持原顺序；
// 负分的单独放到最后，只有前面都不够时才轮到它们。好感度只在一组里面调顺序，不改变放宽的先后。
function candidates(cond, moves, likes) {
  const { part, level } = cond;
  const take = (p, lv, note) => findMoves({ parts: [p], levels: [lv], gear: cond.gear ? undefined : false, noJump: cond.noJump, exclude: cond.exclude }, moves)   // 有器械 = 不限；没有 = 只要徒手的
    .filter((slug) => !moves[slug].presetOnly)
    .map((slug) => ({ slug, note }));
  const levels = [level].concat(NEXT_LEVELS[level]);
  const other = (p, lv) => (part === '全身' ? `加入了${lv}动作` : `加入了${p}${lv}动作`);
  const noteOf = (p, lv) => (lv === level ? (p === part || part === '全身' ? null : `加入了${p}的动作`) : other(p, lv));
  const score = (c) => likes[c.slug] || 0;
  // 只在相同部位、档位、好感分组内轮换，不借更难的动作来制造差异。
  const rotate = list => {
    if (!cond.previous || list.length < 2) return list;
    const previous = cond.previous.filter(slug => list.some(c => c.slug === slug));
    if (!previous.length) return list;
    // 候选全用过时把上次首项移到后面，否则从上次最后一项之后选起。
    const anchor = previous.length === list.length ? previous[0] : previous[previous.length - 1];
    const start = list.findIndex(c => c.slug === anchor) + 1;
    const next = list.slice(start).concat(list.slice(0, start));
    return next.filter(c => !previous.includes(c.slug)).concat(next.filter(c => previous.includes(c.slug)));
  };
  const split = (list) => {                                          // [ 不扣分的（按好感度排好）, 负分的 ]
    const sorted = list.map((c, i) => ({ c, i })).sort((a, b) => score(b.c) - score(a.c) || a.i - b.i).map((x) => x.c);
    return [rotate(sorted.filter((c) => score(c) >= 0)), rotate(sorted.filter((c) => score(c) < 0))];
  };
  const good = [], bad = [];
  if (part === '全身') {
    for (const lv of levels) {                                      // 每一档难度里，各部位轮流出动作
      const parts = WHOLE_PARTS.map((p) => split(take(p, lv, noteOf(p, lv))));
      for (let i = 0; parts.some((l) => i < l[0].length); i++) for (const l of parts) if (i < l[0].length) good.push(l[0][i]);
      for (const l of parts) bad.push(...l[1]);
    }
  } else {
    const groups = levels.map((lv) => take(part, lv, noteOf(part, lv)));
    for (const nb of NEIGHBORS[part] || []) for (const lv of levels) groups.push(take(nb, lv, noteOf(nb, lv)));
    for (const g of groups) { const s = split(g); good.push(...s[0]); bad.push(...s[1]); }
  }
  return good.concat(bad);
}

// 原地替换优先选同部位、同档位的候选，不重复已有动作。
export function replacementSlug(part, level, limits, occupied, likes) {
  return candidates({ ...limits, part, level, exclude: limits.exclude.concat(occupied) }, MOVES, likes)[0]?.slug;
}

// cond: minutes 总时长；part 部位；level 难度（拉伸是场景）；gear 有没有器械（有 = 要器械的动作允许出现，不是全用）；
//       noJump 不出带跳跃的；noLunge 不出弓步类；exclude 不做的动作标识。
// likes 每个动作的好感度，可以不传。
// 返回一套方案，blocks 和别的方案形状一样（每个动作带组数、单组时长、组间休息），minutes 是真实时长，notes 说明放宽了什么
export function makePlan(cond, moves = MOVES, likes = {}, memory = null) {
  const { workSec, restSec } = LEVEL_RULE[cond.level];              // 整套一个节奏：按要的难度（或场景）走，借来的动作也一样
  const minutes = Math.min(60, Math.max(5, cond.minutes));
  const sets = Math.max(MIN_SETS, Math.round(minutes * 60 / (workSec + restSec)));   // 总组数：最接近目标时长
  // 动作数：能装下这些组的最少个数。拉伸是每个动作做一组就换（和系统方案里一样），一个一个往里装，装到目标组数为止
  const once = cond.part === '拉伸';
  const count = once ? sets : Math.ceil(sets / MAX_SETS);
  const cand = candidates({ ...cond, ...effectiveLimits(cond, memory) }, moves, likes);
  const picked = once ? [] : cand.slice(0, count);
  if (once) {
    let filled = 0;
    for (const p of cand) {
      const need = moves[p.slug].spriteR ? 2 : 1;                     // 单侧的动作左边一组、右边一组，算两段
      if (filled + need > sets) {
        if (cond.previous && filled < sets) continue;   // 还差一段时，找完整的非单侧动作
        break;
      }
      picked.push(p);
      filled += need;
    }
  }
  const setsOf = picked.map(() => (once ? 1 : MIN_SETS));               // 先每个 3 组，再轮流往上加，加到 5 为止；拉伸每个就 1 组，不加
  for (let i = 0; !once && setsOf.length && setsOf.reduce((a, b) => a + b, 0) < sets && setsOf.some((s) => s < MAX_SETS); i = (i + 1) % setsOf.length) {
    if (setsOf[i] < MAX_SETS) setsOf[i]++;
  }
  const plan = {
    id: `ai-${cond.part}-${cond.level}-${minutes}`,
    autoName: true,
    constraints: { minutes, gear: !!cond.gear, noJump: !!cond.noJump, noLunge: !!cond.noLunge, exclude: (cond.exclude || []).slice() },
    part: cond.part,
    level: cond.level,
    needsGear: picked.some((p) => moves[p.slug].gear),               // 选了「有器械」才可能出现要器械的动作
    blocks: picked.reduce((all, p, i) => all.concat(blocksOf(p.slug, setsOf[i], workSec, restSec, moves)), []),
  };
  plan.minutes = picked.length ? planMinutes(plan) : 0;
  const short = picked.length && plan.blocks.reduce((n, b) => n + b.sets, 0) < sets;
  plan.name = plan.part + (short ? durationText(plan).replace(/ /g, '') : `${plan.minutes}分钟`);
  plan.notes = [];
  picked.forEach((p) => { if (p.note && plan.notes.indexOf(p.note) < 0) plan.notes.push(p.note); });   // 只说用到的
  if (!picked.length) plan.notes.push('没有符合条件的动作');
  else if (short) {
    plan.shortage = `动作不够，只排到 ${durationText(plan)}`;
    plan.notes.push(plan.shortage);
  }
  return plan;
}

// 拉伸的单动作库可能很小。排不满时，另找同一场景已编排的系统课，从头连续取完整动作。
// 保留原顺序和节奏，不跨课拼接、不重复轮次、不截断左右侧、不为了凑时间越过用户的限制。
export function makeGuidedPlan(cond, moves = MOVES, likes = {}, memory = null) {
  const draft = makePlan(cond, moves, likes, memory);
  const target = draft.constraints.minutes * 60;
  if (moves !== MOVES || cond.part !== '拉伸' || !draft.shortage || target - planSeconds(draft) <= 60) return draft;
  const limits = effectiveLimits(cond, memory);
  let best = draft, bestSec = planSeconds(draft);
  for (const course of builtInPlans()) {
    if (course.part !== draft.part || course.level !== draft.level || (course.needsGear && !limits.gear)) continue;
    const taken = new Set(), blocks = [];
    for (const b of course.blocks) {
      const m = moves[b.slug];
      if (limits.exclude.includes(b.slug) || (limits.noJump && m.jump) || (!limits.gear && m.gear)) break;
      if (b.side !== 'r' && taken.has(b.slug)) break;
      taken.add(b.slug);
      blocks.push({ ...b });
      if (b.side === 'l') continue;
      const sec = planSeconds({ blocks });
      if (sec > target) break;
      if (sec <= bestSec || target - sec > 60) continue;
      bestSec = sec;
      best = { ...draft, blocks: blocks.slice(), needsGear: course.needsGear, notes: ['选自系统方案' + course.name] };
      delete best.shortage;
      best.minutes = planMinutes(best);
      best.name = draft.level + '拉伸' + durationText(best).replace(/ /g, '');
    }
  }
  return best;
}
