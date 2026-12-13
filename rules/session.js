// 跟练会话：纯逻辑，不碰界面和语音。
// 用法: s = createSession(plan, {moves}); ev = s.start(); ev = s.tick()  // 每秒一次
// tick 返回事件数组 [{type:'announce'|'count'|'start'|'coach'|'pause'|'resume', text}]，由页面决定怎么播。
// 时间用墙钟补算：页面被切走再回来，一次性把欠的秒数结算掉（每秒一步，不会跳组）。
// s.outcome() 给出这次的结局：每一组的结果、走过的秒数、是否走到了最后一组。训练记录由它拼出来（rules/record.js）。
// trainKey(state, code, doneSel) -> 'toggle' | 'skip' | 'back' | 'exit' | 'history' | 'next' | 'prev' | null：跟练页的镜腿键决策，页面和测试用同一份。

import { dirOf } from './input.js';
import { manualDraft, refreshDraft } from './plan-edit.js';
import { progressOf, adjustFuture, replaceExercise } from './training-adjust.js';

// 补算时当秒的口令优先；当秒没口令才补播最后一次状态切换，不追读错过的数字。
function compact(events, currentStart) {
  if (currentStart < events.length) return events.slice(currentStart);
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].type === 'announce') return [events[i]];
  }
  return [];
}

// 只给这些常见动作一条已写好的组中要领，不拼动作库里的长文案。
const MIDPOINT_CUES = {
  plank: '保持呼吸，别憋气。',
  'push-up': '身体保持一条线。',
  'bodyweight-squat': '脚掌踩稳。',
  deadlift: '杠铃贴腿，控制下放。',
  'barbell-bench-press': '脚踩稳，控制下放。',
  'dumbbell-bench-press': '手腕稳住，慢慢下放。',
  'leg-press': '脚踩稳，膝盖别锁死。',
  'jumping-jack': '落地轻一点。',
  'hip-thrust': '顶端收紧臀部。',
  'walking-lunge': '躯干保持直立。',
};

// 跟练页的操作（页面和测试用同一份决策，照 HTML 原型）：
//   训练里：单击 = 暂停 / 继续（按钮上亮框的那个），向前滑 = 跳过本组，向后滑 = 倒退到上一组，双击 = 退出（回首页，不退出智能体）。
//   休息里：单击或向前滑 = 结束休息，向后滑 = 重做刚做完的那组，双击 = 退出。
//   练完：那一屏有两行（完成 / 查看记录，doneSel 是选中的是第几行），前后滑移动选中，单击进选中的那行，双击 = 完成。
//   准备倒计时（开练前数 3 秒）允许单击暂停和继续，双击取消开练。
// 暂停中单击继续、双击退出；滑动不跳过也不倒退。
export function trainKey(s, code, doneSel = 0) {
  if (code === 'Backspace') return 'exit';
  const dir = dirOf(code);
  if (s.done) {
    if (code === 'Enter') return doneSel === 1 ? 'history' : 'exit';
    return dir > 0 ? 'next' : dir < 0 ? 'prev' : null;
  }
  if (s.phase === 'ready') return code === 'Enter' ? 'toggle' : null;
  if (s.paused) return code === 'Enter' ? 'toggle' : null;       // 休息时也能用语音暂停；这时单击是继续，不是结束休息
  if (code === 'Enter') return s.phase === 'rest' ? 'skip' : 'toggle';
  return dir > 0 ? 'skip' : dir < 0 ? 'back' : null;
}

// opts.moves 是动作库；opts.readySec 给了就在第一组之前先数这么多秒（准备倒计时，屏幕正中只显示数字），不给就直接开始
export function createSession(plan, opts) {
  // 自拟、历史重练、内置方案都只读原件；训练中的调整随本次记录保存。
  const activePlan = manualDraft(plan);
  const blocks = activePlan.blocks;
  const readySec = (opts && opts.readySec) || 0;
  // 单侧的动作在方案里拆成左边、右边两段（block 带 side: 'l' | 'r'），口令里说清左边右边；别的动作不加
  const name = (b) => (b.side === 'l' ? '左边' : b.side === 'r' ? '右边' : '') + opts.moves[b.slug].name;
  const s = { phase: readySec ? 'ready' : 'work', block: 0, set: 1, remain: readySec || blocks[0].workSec, done: false, paused: false,
    lastTick: null, phaseId: 0, safety: false };
  const hiit = plan.id === 'course-hiit';
  const cued = new Set();
  const coached = new Set();
  let lastCoachSecond = -Infinity;
  let finalSaid = false;
  const events = [];
  // 每一组的结果，一个动作一行，一组一个字：f 做满，p 未做满，n 没做。同一组重做过只留最后一次
  const results = blocks.map((b) => Array(b.sets).fill('n'));
  let seconds = 0;                                  // 训练和休息实际走过的秒数，暂停不算
  const mark = (r) => { results[s.block][s.set - 1] = r; };
  const fullSets = () => results.reduce((a, row) => a + row.filter((r) => r === 'f').length, 0);
  const cur = () => blocks[s.block];
  const push = (type, text) => events.push({ type, text });

  const totalSets = () => blocks.reduce((a, b) => a + b.sets, 0);
  const hasNext = () => s.set < cur().sets || s.block < blocks.length - 1;
  let nextBlock = null;  // 跳动作时休息的目标；保留实际离开的组，休息中倒退还能重做它
  const pairedStarts = new Set();
  function pairSides() {
    pairedStarts.clear();
    for (let i = 0; i < blocks.length - 1; i++) {
      const [a, b] = [blocks[i], blocks[i + 1]];
      if (a.slug === b.slug && ((a.side === 'l' && b.side === 'r') || (a.side === 'r' && b.side === 'l'))) {
        pairedStarts.add(i);
        i += 1;            // 两段只能配一次，不能把上一轮的右边和下一轮的左边也配起来
      }
    }
  }
  pairSides();
  // 已经在去某个动作的路上（nextBlock 定了）再跳，就从那个动作往后数：连着说「换下一个动作」，一次跳一个
  const at = () => (nextBlock === null ? s.block : nextBlock);
  const exerciseAfter = () => at() + (pairedStarts.has(at()) ? 2 : 1);
  const canJump = () => !s.done && s.phase !== 'ready';
  const hasNextExercise = () => canJump() && exerciseAfter() < blocks.length;
  const canSwitchSide = () => canJump() && pairedStarts.has(s.block) && nextBlock === null;

  // 补算丢弃的口令不占次数：只在返回口令时加上首次要领和最后一组加油。
  function takeEvents(currentStart = 0) {
    return compact(events.splice(0), currentStart).map(({ type, text, slug, final }) => {
      if (type === 'coach') {
        coached.add(slug);
        lastCoachSecond = seconds;
      } else if (slug && !plan.constraints?.brief && !hiit && !cued.has(slug)) {
        cued.add(slug);
        const cue = (opts.moves[slug].cue || '').split(/[，。；、！？,.!?;\n]/, 1)[0].trim();
        if (cue.length <= 12) text += cue;
      }
      if (final && !finalSaid) {
        finalSaid = true;
        if (!text.endsWith('。')) text += '。';
        text += '最后一组了，加油。';
      }
      return { type, text };
    });
  }
  function sayWork() {
    s.phaseId++;
    const { slug, workSec } = cur();
    events.push({ type: 'announce', text: `第${s.set}组，${name(cur())}，${workSec}秒。`, slug, final: !hasNext() });
  }
  // 休息只在「后面还有下一组或下一个动作」时出现，所以总能说出接下来是什么
  function sayRest() {
    s.phaseId++;
    if (nextBlock === null && s.set < cur().sets) { push('announce', `休息${s.remain}秒。接下来是下一组${name(cur())}`); return; }
    const nextIndex = nextBlock === null ? s.block + 1 : nextBlock;
    const swap = pairedStarts.has(s.block) && nextIndex === s.block + 1 ? '换边，' : '';
    push('announce', `休息${s.remain}秒。${swap}接下来是${name(blocks[nextIndex])}`);
  }
  function finish() { s.phaseId++; s.done = true; s.phase = 'done'; s.remain = 0; push('announce', '训练完成，共' + fullSets() + '组。'); }
  // 准备倒计时数完：先给开始信号，再报第一组
  function begin() { s.phase = 'work'; s.remain = cur().workSec; push('start', '开始'); sayWork(); }
  // 休息结束：下一组，或者下一个动作的第 1 组
  function startNext() {
    if (nextBlock !== null) { s.block = nextBlock; s.set = 1; nextBlock = null; }
    else if (s.set < cur().sets) s.set += 1;
    else { s.block += 1; s.set = 1; }
    s.phase = 'work'; s.remain = cur().workSec; sayWork();
  }
  function jumpTo(block, now) {
    if (s.phase === 'work') { mark('p'); s.remain = cur().restSec; s.lastTick = now; }
    nextBlock = block;
    if (s.remain > 0) { s.phase = 'rest'; sayRest(); }
    else startNext();
    return takeEvents();
  }
  // 推进一步。训练完：记下这一组的结果（倒计时走完是做满，被跳过是未做满），后面还有就进休息，最后一组直接完成，不再休息。休息完：开始下一组。
  function step(result) {
    if (s.phase === 'work') {
      mark(result);
      if (!hasNext()) { finish(); return; }
      if (cur().restSec === 0) { startNext(); return; }
      s.phase = 'rest'; s.remain = cur().restSec; sayRest(); return;
    }
    startNext();
  }
  const doneSets = () => results.reduce((count, row, i) => {
    const limit = i < s.block ? row.length : i === s.block ? s.set - (s.phase === 'work' ? 1 : 0) : 0;
    return count + row.slice(0, limit).filter(r => r !== 'n').length;
  }, 0);

  return {
    state: s,
    plan: activePlan,
    progress(field) { return progressOf(field, s, blocks, pairedStarts, nextBlock, seconds, name); },
    extendRest(extra) {
      if (s.phase !== 'rest') return '现在不在休息。';
      if (!Number.isInteger(extra) || extra < 1 || extra > 300) return '一次可加一到三百秒。';
      s.remain += extra;
      return `这次休息还剩${s.remain}秒。`;
    },
    adjustSets(delta) {
      const old = totalSets();
      const say = adjustFuture(delta, s, blocks, results, pairedStarts, nextBlock);
      if (totalSets() !== old) { pairSides(); refreshDraft(activePlan); }
      return say;
    },
    replaceMove(slug, now = Date.now()) {
      const changed = replaceExercise(slug, s, blocks, results, pairedStarts, nextBlock, opts.moves);
      if (changed.index === undefined) return changed.say;
      pairSides();
      s.phaseId++;
      if (s.phase === 'rest') nextBlock = changed.index;
      else if (s.phase === 'work') {
        s.block = changed.index;
        s.set = 1;
        s.remain = cur().workSec;
        s.lastTick = now;
      }
      refreshDraft(activePlan);
      return changed.say;
    },
    safetyPause() {
      if (!s.done) {
        s.paused = true;
        s.safety = true;
        s.phaseId++;
      }
      return '请停止训练并就医。';
    },
    start() {
      s.lastTick = Date.now();
      if (s.phase === 'work') sayWork();
      else if (s.phase === 'ready' && s.remain <= 3) push('count', String(s.remain));
      return takeEvents();
    },
    pause() { if (!s.done && !s.paused) { s.paused = true; s.phaseId++; push('pause', ''); } return takeEvents(); },
    resume(now = Date.now()) { if (s.paused) { s.paused = false; s.safety = false; s.phaseId++; s.lastTick = now; push('resume', ''); } return takeEvents(); },
    // 跳过（向前滑）：休息中 = 立刻开始下一组；训练中 = 这一组不做了，进入休息（最后一组则直接完成）。
    // 只在没有暂停、没有做完、不在准备倒计时里时有效，其余时候什么都不做。
    skip(now = Date.now()) {
      if (s.done || s.paused || s.phase === 'ready') return [];
      s.lastTick = now;                       // 新的一段从现在开始计，补算不能把之前的时间算到它头上
      if (s.phase === 'rest') startNext();
      else step('p');
      return takeEvents();
    },
    // 跳动作：剩余没做的组不记成绩；如果已经在休息，不再重新计时。原来暂停就保持暂停。
    hasNextExercise,
    nextExercise(now = Date.now()) { return hasNextExercise() ? jumpTo(exerciseAfter(), now) : []; },
    canSwitchSide,
    switchSide(now = Date.now()) { return canSwitchSide() ? jumpTo(s.block + 1, now) : []; },
    // 倒退（向后滑）：休息中 = 重做刚做完的那一组；训练中 = 回到上一组从头做。第 1 组没有上一组，什么都不做。
    back(now = Date.now()) {
      if (s.done || s.paused || s.phase === 'ready') return [];
      if (s.phase === 'work') {
        if (s.set === 1 && s.block === 0) return [];
        mark('n');                              // 离开的这一组改回没做；回去的那一组等重做的这次有了结局再改
        if (s.set > 1) s.set -= 1;
        else { s.block -= 1; s.set = cur().sets; }
      }
      nextBlock = null;
      s.lastTick = now;
      s.phase = 'work'; s.remain = cur().workSec; sayWork();
      return takeEvents();
    },
    tick(now = Date.now()) {
      if (s.done || s.paused || s.lastTick === null) return [];
      const secs = Math.floor((now - s.lastTick) / 1000);
      if (secs <= 0) return [];
      s.lastTick += secs * 1000;
      let currentStart = 0;
      for (let i = 0; i < secs && !s.done; i++) {      // 一秒一步
        currentStart = events.length;
        s.remain -= 1;
        if (s.phase === 'ready') {                     // 准备倒计时：这几秒不算训练用时
          if (s.remain <= 0) begin();
          else if (s.remain <= 3) push('count', String(s.remain));
          continue;
        }
        seconds += 1;
        if (s.remain <= 0) step('f');
        else if (s.remain <= 3 && (s.phase === 'work' || cur().restSec >= 15)) push('count', String(s.remain));
        else if (i === secs - 1 && s.phase === 'work' && !hiit && seconds - lastCoachSecond >= 45) {
          const { slug, workSec } = cur();
          const text = MIDPOINT_CUES[slug];
          if (!plan.constraints?.brief && workSec >= 30 && s.remain === Math.ceil(workSec / 2) && !coached.has(slug) && typeof text === 'string') {
            events.push({ type: 'coach', text, slug });
          }
        }
      }
      return takeEvents(currentStart);
    },
    // 这次的结局。正在做的那一组还没有结局，这时停下它就是未做满，所以给出去的那份里把它记成 p。
    // any：有没有哪一组已经结束过（做满，或被跳过）。一组都没结束过的不留训练记录
    outcome() {
      const rows = results.map((row) => row.slice());
      if (!s.done && s.phase === 'work') rows[s.block][s.set - 1] = 'p';
      return { results: rows.map((row) => row.join('')), seconds, finished: s.done, any: results.some((row) => row.some((r) => r !== 'n')) };
    },
    snapshot() {
      return { phase: s.phase, phaseId: s.phaseId, safety: s.safety, block: s.block, set: s.set, remain: Math.max(0, s.remain), done: s.done, paused: s.paused,
        total: totalSets(), doneSets: doneSets(), move: opts.moves[cur().slug], slug: cur().slug, blockData: cur(), nextBlock,
        pairedNext: pairedStarts.has(s.block) };
    },
  };
}
