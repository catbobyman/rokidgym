// 跟练页要显示什么：把会话快照翻译成字段。模板不做比较，只看这些字段和开关。样子和尺寸照 HTML 原型在 480 × 352 上量的数。
// 三个画面的节点一直放着，用样式开关切换（readyCls / runCls / doneCls）：靠 ink:if 进了画面才创建节点的话，眼镜上会黑屏。
//   准备：屏幕正中只有倒计时的数字（3、2、1），没有别的
//   训练 / 休息 / 暂停：顶栏是「训练 / 休息 / 已暂停」和方案名；动作名（右边写第几组）；左边是最大的倒计时和要领，右边是示范小人；
//                      下面是分格进度条（一组一格，做满的亮）和一排同样浅底的操作（倒退 / 暂停 / 跳过本组；休息时是 倒退 / 结束休息），
//                      选中的那个（单击会做的那个）亮框
//   练完：「练完了」、方案名、做满几组（大字）、用时，下面两行 完成 / 查看记录（和别的列表页是同一种行）
// 标题在休息时有三种写法，分清楚是换动作还是同一个动作接着做：换动作「下一个：…」；同一个动作再来一组「下一组：…」；
// 单侧的动作换边「换边：…」（名字后面带 · 左 / · 右）。
// 示范动画：训练时是当前动作；暂停时小人停住；休息时是接下来要做的那个动作（单侧的换边时就是镜像图）。
import { MOVES } from '../data/moves.js';
import { iconOf } from '../data/icons.js';
import { screenView } from './menu.js';

const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const suffix = (x) => (x.side === 'l' ? ' · 左' : x.side === 'r' ? ' · 右' : '');
// 动画：有动画的动作给出样式名和图片地址；没有动画（或没有动作）就隐藏。图片地址用动作库里的图名 sprite（和动作的标识不是一回事）。
// side：单侧的动作现在做的是左边（'l'）还是右边（'r'），别的动作没有；右边的小人用镜像图 spriteR。
// 让小人动起来的是按动画周期命名的那个样式名（sprite-m-2400 这类，m = 这一页的 190 高的小人）；暂停时不给它，小人就停在第一帧不动。
// 没用 animation-play-state：它在眼镜上生不生效没人验证过，平台对不认识的样式会静默忽略，那样小人会照转不误
function spriteOf(slug, still, side) {
  const m = slug ? MOVES[slug] : null;
  const show = !!(m && m.hasSprite);
  const file = show ? (side === 'r' && m.spriteR ? m.spriteR : m.sprite) : '';
  return { showSprite: show, spriteCls: show ? (still ? 'sprite' : 'sprite sprite-m-' + m.cycleMs) : 'sprite hidden', spriteStyle: show ? 'background-image:url(/assets/' + file + '.png)' : '' };
}
const sideOf = (b) => (b ? b.side : null);      // 方案的一段（快照里的 blockData）带不带左右
// 分格进度条：一组一格，做满的亮。results 是会话结局里每一组的结果（f 做满）。整行 442 宽，格与格之间隔 4：
// 每格的宽度给整数，除不尽的余数分给前面几格。gap = 它后面要不要空隙
export const progressBars = (outcome, width = 442) => {
  const chars = ((outcome && outcome.results) || []).join('').split('');
  // 加组后格数可能超过屏幕宽度，先取消间隙，再把过密的格合并。
  const size = Math.max(1, Math.ceil(chars.length / width));
  const groups = [];
  for (let i = 0; i < chars.length; i += size) groups.push(chars.slice(i, i + size).every(c => c === 'f'));
  const n = groups.length, gap = n * 5 - 4 <= width ? 4 : 0;
  const room = width - gap * (n - 1);
  return groups.map((on, i) => ({ i, w: Math.floor(room / n) + (i < room % n ? 1 : 0), on, off: !on, gap: gap > 0 && i < n - 1, color: on ? '#40FF5E' : '#234626' }));
};
const BLANK = {
  tag: '', name: '', nameSize: 23, nameH: 27, context: '', hasContext: false, pos: '', rows: [], gapT: 0, gapB: 0, gapF: 0, blockGap: 10, prev: false, next: false,
  showNext: false, nextText: '', segments: [], ...spriteOf(''),
  showReady: false, showRun: false, showDone: false, planTag: '',
  barTag: '', barRight: '', timerText: '', bigText: '', timeText: '', showRest: false, showWork: false,
  iconBack: iconOf('arrow-left'), iconToggle: iconOf('pause'), iconSkip: iconOf('skip-forward'),
};
const DONE = { tag: '训练小结', title: '练完了', bodyH: 79, rows: [            // bodyH = 大字 39 + 间隔 10 + 用时 20 + 间隔 10
  { id: 'finish', icon: 'check', name: '完成', main: true }, { id: 'history', icon: 'clock', name: '查看记录' }] };
const OFF = { readyCls: 'ready hidden', runCls: 'run hidden', doneCls: 'finish hidden' };

// s 会话快照；plan 方案；sum 这次训练的小结（练完才用得上；一组都没结束过就没有记录，也没有小结）；outcome 会话的结局；
// doneSel 练完那一屏选中的是第几行（0 完成，1 查看记录）
export function trainView(s, plan, sum, outcome, doneSel = 0) {
  const planTag = plan.name || '';
  if (s.phase === 'ready') {
    return { ...BLANK, ...OFF, phase: 'ready', padCls: 'root ready', barCls: 'bar hidden',
      barTag: s.paused ? '已暂停' : '', hint: s.safety ? '请停止训练并就医。' : s.paused ? '已暂停 · 单击继续' : '',
      planTag, timerText: String(Math.max(1, s.remain)), readyCls: 'ready', showReady: true };
  }
  if (s.done) {
    const v = screenView({ ...DONE, context: planTag }, doneSel, true);
    return { ...BLANK, ...v, ...OFF, phase: 'done', padCls: 'root', barCls: 'bar', barTag: v.tag, barRight: v.pos, planTag, doneCls: 'finish', showDone: true,
      bigText: sum ? `${sum.full} / ${sum.total} 组` : '',
      timeText: sum ? `用时 ${sum.clock}${sum.kcal === undefined ? '' : ` · 约 ${sum.kcal} 千卡`}` : '' };   // 热量按 MET × 体重 × 时间估算（rules/energy.js）
  }
  const rest = s.phase === 'rest';
  const side = sideOf(s.blockData);              // 现在这一段是哪一边
  const next = rest ? nextInfo(s, plan) : null;      // 休息时：接下来做什么
  const again = !!next && next.set > 1;
  const shown = rest && next ? next : { slug: s.slug, side, name: s.move.name, cue: s.move.cue, sets: s.blockData.sets };
  const restName = !next ? '休息' : `${again ? '下一组' : next.swap ? '换边' : '下一个'}：${next.name}${suffix(next)}`;
  // 训练中这一组是这个动作的最后一组、后面还有一段时，在要领下面预告接着练什么（同一个动作换边也写出来）
  const after = rest || s.set < s.blockData.sets ? null : plan.blocks[s.block + 1];
  return {
    ...BLANK, ...OFF, phase: s.phase, padCls: 'root run', barCls: 'bar',
    barTag: s.paused ? '已暂停' : rest ? '休息' : '训练',          // 暂停时一律写「已暂停」
    barRight: planTag,
    name: rest ? restName : s.move.name + suffix(shown),
    context: `第 ${rest ? (next ? next.set : 1) : s.set} / ${shown.sets} 组`,
    timerText: mmss(Math.max(0, s.remain)),
    cueLabel: s.safety ? '安全提醒' : rest ? '下组要领' : '动作要领', cueText: s.safety ? '请停止训练并就医。' : shown.cue || '',
    showNext: !s.safety && !rest && !!after,
    nextText: !after ? '' : `接着练：${s.pairedNext ? '换边，' : ''}${MOVES[after.slug].name}${suffix(after)}`,
    segments: progressBars(outcome),
    iconToggle: iconOf(s.paused ? 'play' : 'pause'), toggleText: s.paused ? '继续' : '暂停',   // 单击永远是暂停 / 继续；跳过用向前滑，倒退用向后滑
    showRest: rest && !s.paused, showWork: !rest || s.paused,  // 语音暂停休息后，点按也能继续
    hint: s.safety ? '已暂停 · 双击退出' : s.paused ? '单击继续 · 双击退出' : rest ? '后滑重做上一组 · 单击或前滑结束休息' : '后滑倒退 · 单击暂停 / 继续 · 前滑跳过',
    planTag, runCls: 'run', showRun: true,
    ...spriteOf(shown.slug, s.paused, shown.side),
  };
}

// 优先预告跳动作或换边指定的目标；普通休息照方案顺序。
function nextInfo(s, plan) {
  if (s.nextBlock === null && s.blockData && s.set < s.blockData.sets) return { slug: s.slug, side: s.blockData.side, name: s.move.name, cue: s.move.cue, sets: s.blockData.sets, set: s.set + 1 };
  const index = s.nextBlock ?? (s.block + 1);
  const b = plan.blocks[index];
  return b ? { slug: b.slug, side: b.side, name: MOVES[b.slug].name, cue: MOVES[b.slug].cue, sets: b.sets, set: 1, swap: index === s.block + 1 && s.pairedNext } : null;
}
