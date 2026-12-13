// 异步调用只可以作用于原来那次训练。不能保留 session.state 的引用，时钟会原地改它。

export function stageOf(c) {
  const s = c.session || {};
  return { page:c.page, id:c.sessionId, version:c.phaseId, phase:s.phase, block:s.block, set:s.set, paused:s.paused };
}
export function staleReason(before, now, call) {
  if (before.page !== now.page || before.id !== now.sessionId) return '训练已切换，请再说一遍。';
  if (before.page !== 'train') return '';
  const after = stageOf(now);
  const changed = ['version','phase','block','set','paused'].some(k => before[k] !== after[k]);
  if (!changed) return '';
  if (call.name === 'training') {
    if (['pause','quit','exit-agent'].includes(call.args.action)) return '';
    if (before.phase === 'rest' && call.args.action === 'skip') return '休息已经结束。';
    return '已进入下一阶段，这次没操作。';
  }
  return ['extend_rest','adjust_sets','replace_move','preference','plan_make'].includes(call.name)
    ? '训练状态已变化，请再说一遍。' : '';
}
