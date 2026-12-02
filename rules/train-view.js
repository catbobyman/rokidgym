// 跟练页要显示什么：把会话快照翻译成字段。模板不做比较，只看这些字段和开关。
// 四个状态，三个位置固定：第一行是现在的事加操作，中间是最大的倒计时（上方小字写明是训练还是休息）加右边的示范动画，
// 最后一行是暗的进度，右边是「跳过」「倒退」两个提示。
// 发力要点只在休息时显示，连同下一个动作的名字：这时候人有空读。训练中不显示，要点由语音在一组开始时念。
// 示范动画：训练时是当前动作；暂停时小人停住；休息时是接下来要做的那个动作。
import { MOVES } from '../data/moves.js';
import { planMinutes } from './plan-edit.js';

const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const progress = (s) => `第 ${s.doneSets + (s.phase === 'work' ? 1 : 0)}/${s.total} 组 · 进度 ${s.doneSets}/${s.total}`;
// 跳过和倒退只在训练中、休息中显示；暂停和完成之后不显示
const NAV = { showNav: true }, NO_NAV = { showNav: false };
// 动画：有动画的动作给出样式名和图片地址；没有动画（或没有动作）就隐藏。
// 让小人动起来的是按动画周期命名的那个样式名（sprite-900 这类）；暂停时不给它，小人就停在第一帧不动。
// 没用 animation-play-state：它在眼镜上生不生效没人验证过，平台对不认识的样式会静默忽略，那样小人会照转不误
function spriteOf(slug, still) {
  const m = slug ? MOVES[slug] : null;
  const show = !!(m && m.hasSprite);
  return { showSprite: show, spriteCls: show ? (still ? 'sprite' : 'sprite sprite-' + m.cycleMs) : 'sprite hidden', spriteStyle: show ? 'background-image:url(/assets/' + slug + '.png)' : '' };
}

export function trainView(s, plan) {
  if (s.done) {
    return { title: '训练完成', toggleText: '返回', showToggle: true, showExit: false,
      showTimer: false, phaseLabel: '', timerText: '', metaText: `共 ${s.total} 组 · ${planMinutes(plan)} 分钟`,
      showCue: false, cueText: '', ...NO_NAV, ...spriteOf('') };
  }
  if (s.paused) {
    return { title: '已暂停', toggleText: '继续', showToggle: true, showExit: true,
      showTimer: false, phaseLabel: '', timerText: '', metaText: progress(s),
      showCue: false, cueText: '', ...NO_NAV, ...spriteOf(s.slug, true) };
  }
  const rest = s.phase === 'rest';
  const next = rest ? nextInfo(s, plan) : null;
  return {
    title: rest ? (next ? `下一个：${next.name}` : '休息') : s.move.name,
    toggleText: '暂停',                         // 单击永远是暂停；跳过用向前滑，倒退用向后滑
    showToggle: true, showExit: true, ...NAV,
    showTimer: true, phaseLabel: rest ? '休息' : '训练', timerText: mmss(Math.max(0, s.remain)),
    metaText: progress(s),
    showCue: !!(rest && next), cueText: (rest && next && next.cue) || '',
    ...spriteOf(rest ? (next && next.slug) : s.slug),
  };
}

// 休息完接下来做什么：同一动作还有下一组就是它自己，否则是方案里的下一个动作；都没有就返回 null
function nextInfo(s, plan) {
  if (s.blockData && s.set < s.blockData.sets) return { slug: s.slug, name: s.move.name, cue: s.move.cue };
  const next = plan.blocks[s.block + 1];
  return next ? { slug: next.slug, name: MOVES[next.slug].name, cue: MOVES[next.slug].cue } : null;
}
