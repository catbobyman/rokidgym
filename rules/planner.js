// 排课器：把排课条件变成一套方案。只按规则算，不依赖模型（模型只负责听懂话、挑动作，在后面的票里接）。不碰界面和平台。
import { MOVES } from '../data/moves.js';
import { findMoves } from './library.js';
import { LEVEL_RULE, blocksOf } from './builtin-plans.js';
import { planMinutes } from './plan-edit.js';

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

// 候选动作，按「先紧后松」排好，每个带着它是怎么来的说明（本来就该来的没有说明）：
//   同一格 → 同部位的相邻难度 → 相邻部位（先同难度，再相邻难度）。练全身则是各部位轮流出动作，先同难度，再相邻难度
// likes 是每个动作的好感度（来自偏好记忆）。同一组（同一部位同一难度）里好感度高的排前面，并列的保持原顺序；
// 负分的单独放到最后，只有前面都不够时才轮到它们。好感度只在一组里面调顺序，不改变放宽的先后。
function candidates(cond, moves, likes) {
  const { part, level } = cond;
  const skip = (cond.exclude || []).concat(cond.noLunge ? LUNGES : []);
  const take = (p, lv, note) => findMoves({ parts: [p], levels: [lv], gear: cond.gear ? undefined : false, noJump: cond.noJump, exclude: skip }, moves)   // 有器械 = 不限；没有 = 只要徒手的
    .filter((slug) => !moves[slug].presetOnly)
    .map((slug) => ({ slug, note }));
  const levels = [level].concat(NEXT_LEVELS[level]);
  const other = (p, lv) => (part === '全身' ? `加入了${lv}动作` : `加入了${p}${lv}动作`);
  const noteOf = (p, lv) => (lv === level ? (p === part || part === '全身' ? null : `加入了${p}的动作`) : other(p, lv));
  const score = (c) => likes[c.slug] || 0;
  const split = (list) => {                                          // [ 不扣分的（按好感度排好）, 负分的 ]
    const sorted = list.map((c, i) => ({ c, i })).sort((a, b) => score(b.c) - score(a.c) || a.i - b.i).map((x) => x.c);
    return [sorted.filter((c) => score(c) >= 0), sorted.filter((c) => score(c) < 0)];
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

// cond: minutes 总时长；part 部位；level 难度（拉伸是场景）；gear 有没有器械（有 = 要器械的动作允许出现，不是全用）；
//       noJump 不出带跳跃的；noLunge 不出弓步类；exclude 不做的动作标识。
// likes 每个动作的好感度，可以不传。
// 返回一套方案，blocks 和别的方案形状一样（每个动作带组数、单组时长、组间休息），minutes 是真实时长，notes 说明放宽了什么
export function makePlan(cond, moves = MOVES, likes = {}) {
  const { workSec, restSec } = LEVEL_RULE[cond.level];              // 整套一个节奏：按要的难度（或场景）走，借来的动作也一样
  const minutes = Math.min(60, Math.max(5, cond.minutes));
  const sets = Math.max(MIN_SETS, Math.round(minutes * 60 / (workSec + restSec)));   // 总组数：最接近目标时长
  // 动作数：能装下这些组的最少个数。拉伸是每个动作做一组就换（和系统方案里一样），一个一个往里装，装到目标组数为止
  const once = cond.part === '拉伸';
  const count = once ? sets : Math.ceil(sets / MAX_SETS);
  const cand = candidates(cond, moves, likes);
  const picked = once ? [] : cand.slice(0, count);
  let filled = picked.length * MIN_SETS;                              // 已经装了多少组
  if (once) {
    for (const p of cand) {
      const need = moves[p.slug].spriteR ? 2 : 1;                     // 单侧的动作左边一组、右边一组，算两段
      if (filled + need > sets) break;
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
    name: `${cond.part}${minutes}分钟`,                             // 留存时用它当个人方案的名字（部位加时长）
    part: cond.part,
    level: cond.level,
    needsGear: picked.some((p) => moves[p.slug].gear),               // 选了「有器械」才可能出现要器械的动作
    blocks: picked.reduce((all, p, i) => all.concat(blocksOf(p.slug, setsOf[i], workSec, restSec, moves)), []),
  };
  plan.minutes = planMinutes(plan);
  plan.notes = [];
  picked.forEach((p) => { if (p.note && plan.notes.indexOf(p.note) < 0) plan.notes.push(p.note); });   // 只说用到的
  if (!picked.length) plan.notes.push('没有符合条件的动作');
  else if (filled < sets && plan.minutes !== minutes) plan.notes.push(`动作不够，只排到 ${plan.minutes} 分钟`);
  return plan;
}
