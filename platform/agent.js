// 平台接口：被叫醒 → 听一句 → 选工具 → 软件校验、执行 → 效果落地（docs/adr/0006）。
// 存偏好记忆、放草稿、念那句话在这里做；跳转、操作跟练会话交回给页面。
import { listenOnce } from './listen.js';
import { pickCall } from './model.js';
import { speak } from './speech.js';
import { loadMemory, loadRecords, loadPlans, saveMemory, savePlans } from './storage.js';
import { currentDraft, setCurrentDraft, suspendedTraining } from './appstate.js';
import { instructions, toolSpecs, checkCall } from '../rules/tools.js';
import { run, replyOf, SAY } from '../rules/commands.js';
import { stageOf, staleReason } from '../rules/turn.js';

// 仅 Studio 文字预览输出逐轮日志。不要把上下文、历史记录或完整草稿写进日志。
let serial = 0;
function studioTrace() {
  if (typeof getApp !== 'function' || getApp()?.globalData?.studioTextInput !== true) return () => {};
  const id = ++serial;
  return (label, value) => {
    try {
      const line = typeof value === 'string' ? value : JSON.stringify(value);
      console.log('[对话 ' + id + '] ' + label + '　' + line.replace(/[\r\n]+/g, ' '));
    } catch (_) { /* 调试日志不能影响执行 */ }
  };
}

let pending = null;
export function discardProposal(where) {
  if (pending?.owner !== where) return;
  const old = pending;
  pending = null;
  old.apply({type:'proposal', hint:''});
}
let active = null;                                        // 一次只办一句，取消后不必等宿主回调
const ASR_SAY = {
  silence: '没听到，再说一遍。',
  permission: '麦克风权限未开启。',
  microphone: '麦克风暂时用不了。',
  network: '语音识别网络异常，请重试。',
};

// 页面的 onVoiceWakeup 里同步调。where() 返回实时上下文；apply(effect) 落地页面效果，失败时可返回 false 或反馈短句。
// listening 可选，仅在收音时暂停跟练口令。返回本句的取消函数；已有一句在处理时返回 undefined。
export function hear(event, where, apply, listening) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
  return turn(where, apply, listenOnce, listening);
}

// 语音模式已有转写：只办这一句，不再开麦。
export function submitVoiceText(text, where, apply, onDone, origin) {
  return turn(where, apply, (answer) => { answer(text); }, null, onDone, origin);
}

function turn(where, apply, begin, listening, onDone, origin) {
  if (active) return;
  const trace = studioTrace();
  let muted = false, applying = false;
  let stopListening, model, started = origin;
  const unmute = () => {
    if (!muted) return;
    muted = false;
    try { listening(false); } catch (_) { /* 页面可能已卸载 */ }
  };
  const done = (say, silent = '没有执行操作') => {
    if (active !== cancel) return;
    trace('Agent 输出', say || silent);
    active = null;
    if (stopListening) stopListening();
    if (model) model.cancel();
    stopListening = model = null;
    unmute();
    if (say) { try { speak(say, say === '请停止训练并就医。'); } catch (_) { /* 播报错误不影响下一句 */ } }
    if (onDone) onDone();
  };
  // 自己发起的跳转可能同步触发 onHide，此时仍应播完已执行操作的反馈。
  const cancel = () => { if (!applying) done('', '本轮已取消'); };
  active = cancel;
  const ctx = () => {
    const page = where();
    return { memory:loadMemory(), records:loadRecords(), plans:loadPlans(), now:Date.now(),
      draft:currentDraft(), suspended:!!suspendedTraining(), ...page };
  };

  const answer = async (text) => {
    try {
      unmute();
      if (active !== cancel) return;
      trace('用户输入', text);
      const asked = ctx(), stage = started || stageOf(asked);
      const proposal = pending;
      asked.pendingSwap = !!proposal && proposal.owner === where && proposal.id === stage.id && asked.now < proposal.expires;
      if (proposal) discardProposal(proposal.owner);
      model = pickCall(instructions(asked), text, toolSpecs(asked));
      const result = await model.result;
      if (active !== cancel) return;
      if (result.err) { trace('模型异常', result.err); done(SAY.offline); return; }
      trace(asked.page + ' · 模型输出', result.call || result.text || '无有效输出');
      const reply = !result.call && replyOf(result.text);
      if (reply) { done(asked.page === 'train' ? '请说训练指令。' : reply); return; }
      const command = checkCall(result.call, asked);
      if (!command) { done(SAY.unheard); return; }
      const now = ctx(), stale = staleReason(stage, now, command);
      if (stale) { done(stale); return; }
      trace('执行工具', command);
      let res;
      if (command.name === 'confirm_swap') {
        if (!asked.pendingSwap || now.now >= proposal.expires || now.session.done) {
          done('没有待确认的换课。'); return;
        }
        if (!command.args.accept) { done('保留原方案。'); return; }
        res = proposal.result;
      } else {
        res = run(command, now);
        if (res.ok && command.name === 'plan_make') {
          if (now.page === 'train' && !now.session.done) {
            const expires = now.now + 20000;
            const candidate = res.effects.find(e => e.type === 'setDraft').draft;
            pending = { owner:where, id:stage.id, expires, result:res, apply };
            apply({type:'proposal', hint:candidate.name+' · 说“确认换课”或“取消”', expires});
            done(res.say.replace(/。$/, '') + '，要结束当前训练请说“确认换课”。');
            return;
          }
          if (now.page !== 'train') res.say = res.say.replace(/。$/, '') + '，说“开始”跟练。';
        }
      }
      for (const e of res.effects) {
        if (active !== cancel) return;
        if (e.type === 'saveMemory') saveMemory(e.memory);
        else if (e.type === 'savePlans') savePlans(e.plans);
        else if (e.type === 'setDraft') setCurrentDraft(e.draft, !!e.overview);
        else {
          let outcome;
          applying = true;
          try { outcome = apply(e); } finally { applying = false; }
          if (outcome === false) { done(SAY.cannot); return; }
          if (typeof outcome === 'string' && outcome) { done(outcome); return; }
        }
      }
      const changes = res.effects.map(e => [e.type, e.target || e.page || e.action].filter(Boolean).join('/')).join('、');
      const action = command?.name === 'training' ? command.args.action : '';
      const feedback = action === 'pause' ? '已暂停' : action === 'resume' ? '继续' : '';
      done(res.say || (res.ok ? '' : SAY.cannot), feedback || (changes ? '无单独回复，已执行 ' + changes : '保持原状'));
    } catch (error) {
      trace('执行异常', error?.name || '未知错误');
      done(SAY.cannot);
    }
  };
  try {
    muted = !!listening;
    if (muted) { listening(true); started = stageOf(where()); }
    stopListening = begin(answer, (why) => why === 'cancelled' ? done('', '已取消输入') : done(ASR_SAY[why] || SAY.offline));
  } catch (_) { done(SAY.offline); }
  return cancel;
}
