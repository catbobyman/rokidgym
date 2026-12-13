// 异步调用只可以作用于原来那次训练。不能保留 session.state 的引用，时钟会原地改它。
import { compact } from './voice-mode.js';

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

// 只有直接、肯定的答复可以替换正在练的方案。模型不能猜确认。
export function swapAnswer(text) {
  const p = compact(text);
  if (/^(确认换课|确认更换|确认|换吧|就换这套|换成这套|开始新方案|用这套)$/.test(p)) return 'yes';
  if (/^(不换了?|取消换课|取消|算了|不要换|还是原来那套)$/.test(p)) return 'no';
  return '';
}

// 只补回用户原话中明确要求的限制，防止术语漏填时悄悄降级。
export function clarifyPlan(call, text) {
  if (call?.name !== 'plan_make') return call;
  const args = {...call.args};
  const p = compact(text);
  if (/(刚入坑|我是新手|零基础)/.test(p) && !/(不是|并非|不算|已经过了|拉伸|热身|放松)/.test(p) && !args.level) args.level = '入门';
  if (/(不要|别|不想|不做|不能|禁止)跳(?!过)|楼下.{0,5}(睡|怕吵)/.test(p)) args.noJump = true;
  // 缺省布尔值不能让下一轮意外解除禁跳、禁弓步。
  if (args.noJump === false && !/(可以|允许|恢复|能|加入)跳/.test(p)) delete args.noJump;
  if (args.noLunge === false && !/(可以|允许|恢复|能|加入)(做)?(箭步|弓步)/.test(p)) delete args.noLunge;
  if (/(?:不做|不要|别做|不能做)(弓步|箭步)/.test(p)) args.noLunge = true;
  if (/没(?:有)?器械|只做徒手/.test(p)) args.gear = false;
  return {name:call.name,args};
}

// 模型的 skip 与镜腿共用，但口语可明确限定目标。即使转写本身晚到也不跨阶段。
export function controlForStage(checked, text, current) {
  if (checked.name !== 'training') return {call:checked};
  const p = compact(text), action = checked.args.action;
  // 即使模型选了被否定的动作，也不改变训练状态。
  const negated = {
    pause: /(?:不要|别|没说要|不用)(?:暂)?停/,
    resume: /(?:不要|别|没说要|不用)(?:继续|恢复|动)/,
    quit: /(?:不要|别|没说要)(?:退|结束)/,
    'exit-agent': /(?:不要|别|没说要)(?:退|关|退出)/,
    'next-exercise': /(?:不要|别|没说要)(?:跳|换|切)/,
    'switch-side': /(?:不要|别|没说要)换边/,
  };
  if (negated[action]?.test(p)) return {say:'保持当前进度。'};
  if (action !== 'skip') return {call:checked};
  if (/不歇|别歇|跳过休息|结束休息|不休息|休息.*省|休息.*跳过/.test(p) && current.phase !== 'rest') return {say:'现在不在休息。'};
  if (/^(?:跳过(?:这|当前|本)组|这组不做了)$/.test(p) && current.phase !== 'work') return {say:'这组已经结束。'};
  if (/别跳|不要跳|不跳|没说.*跳|不要换|别换/.test(p)) return {say:'保持当前进度。'};
  if (/下(?:一)?个动作|整个动作|(?:剩下|后面).{0,4}组(?:都|全|统统)跳/.test(p)) {
    return {call:{name:'training',args:{action:'next-exercise'}}};
  }
  return {call:checked};
}
