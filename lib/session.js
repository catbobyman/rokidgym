// 跟练状态机：纯逻辑，不碰界面和语音。
// 用法: s = createSession(plan, {moves}); ev = s.start(); ev = s.tick()  // 每秒一次
// tick 返回事件数组 [{type:'announce'|'count'|'pause'|'resume', text}]，由页面决定怎么播。
// 时间用墙钟补算：页面被切走再回来，一次性把欠的秒数结算掉（每秒一步，不会跳组）。
// trainKey(code) -> 'toggle' | 'exit' | null：跟练页的镜腿键决策，页面和测试用同一份。

// 一次 tick 推进多步时（页面切走后补算），只保留最后一条播报，避免语音队列积压
function compact(events) {
  const lastAnnounce = [...events].reverse().find(e => e.type === 'announce');
  return events.filter(e => e.type !== 'announce' || e === lastAnnounce);
}

// 跟练页的镜腿键决策：单击 = 暂停/继续，双击 = 退出（回首页，不退出智能体）。其余键不处理，页面也不拦。
export function trainKey(code) {
  if (code === 'Enter') return 'toggle';
  if (code === 'Backspace') return 'exit';
  return null;
}

export function createSession(plan, opts) {
  const blocks = plan.blocks;
  const name = (b) => opts.moves[b.slug].name;
  const s = { phase: 'work', block: 0, set: 1, remain: blocks[0].workSec, done: false, paused: false,
    lastTick: null, _events: [] };
  const cur = () => blocks[s.block];
  const push = (type, text) => s._events.push({ type, text });

  function sayWork() { push('announce', `第${s.set}组，${name(cur())}，${cur().workSec}秒。${opts.moves[cur().slug].cue}`); }
  function sayRest() {
    const next = s.set < cur().sets ? `下一组${name(cur())}` : (blocks[s.block + 1] ? name(blocks[s.block + 1]) : '');
    push('announce', `休息${cur().restSec}秒。${next ? '接下来是' + next : '最后一个动作完成'}`);
  }
  // 推进一步：work→rest / rest→下一组或下一动作 / 结束
  function step() {
    if (s.phase === 'work') { s.phase = 'rest'; s.remain = cur().restSec; sayRest(); return; }
    if (s.set < cur().sets) s.set += 1;
    else if (s.block < blocks.length - 1) { s.block += 1; s.set = 1; }
    else { s.done = true; s.phase = 'done'; s.remain = 0; push('announce', '训练完成，共' + totalSets() + '组。'); return; }
    s.phase = 'work'; s.remain = cur().workSec; sayWork();
  }
  const totalSets = () => blocks.reduce((a, b) => a + b.sets, 0);
  const doneSets = () => blocks.slice(0, s.block).reduce((a, b) => a + b.sets, 0) + (s.set - 1) + (s.phase === 'rest' ? 1 : 0);

  return {
    state: s,
    start() { s.lastTick = Date.now(); sayWork(); return s._events.splice(0); },
    pause() { if (!s.done && !s.paused) { s.paused = true; push('pause', ''); } return s._events.splice(0); },
    resume() { if (s.paused) { s.paused = false; s.lastTick = Date.now(); push('resume', ''); } return s._events.splice(0); },
    tick(now = Date.now()) {
      if (s.done || s.paused || s.lastTick === null) return [];
      let secs = Math.floor((now - s.lastTick) / 1000);
      if (secs <= 0) return [];
      s.lastTick += secs * 1000;
      for (let i = 0; i < secs && !s.done; i++) {      // 一秒一步
        s.remain -= 1;
        if (s.remain <= 0) step();
        else if (s.phase === 'work' && s.remain <= 5) push('count', String(s.remain));
      }
      return compact(s._events.splice(0));
    },
    snapshot() {
      return { phase: s.phase, block: s.block, set: s.set, remain: Math.max(0, s.remain), done: s.done, paused: s.paused,
        total: totalSets(), doneSets: doneSets(), move: opts.moves[cur().slug], slug: cur().slug, blockData: cur() };
    },
  };
}
