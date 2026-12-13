// 平台接口：被叫醒 → 听一句 → 选工具 → 软件校验、执行 → 效果落地（docs/adr/0006）。
// 存偏好记忆、放草稿、念那句话在这里做；跳转、操作跟练会话交回给页面。
import { listenOnce } from './listen.js';
import { pickCall } from './model.js';
import { speak } from './speech.js';
import { loadMemory, loadRecords, loadPlans, saveMemory, savePlans } from './storage.js';
import { currentDraft, setCurrentDraft } from './appstate.js';
import { instructions, toolSpecs, checkCall } from '../rules/tools.js';
import { quickCall, run, replyOf, SAY } from '../rules/commands.js';
import { stageOf, staleReason, swapAnswer, clarifyPlan, controlForStage } from '../rules/turn.js';
import { urgentAction } from '../rules/voice-mode.js';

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
  if (urgentAction(text)) active?.();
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
  const ctx = (urgent = false) => {
    const page = where();      // 跟练可能补算刚完成的一组，再读取记录。
    // 紧急指令不依赖历史、草稿或偏好加载。
    if (urgent && page.page === 'train') return { now: Date.now(), ...page };
    return { memory: loadMemory(), records: loadRecords(), plans: loadPlans(), now: Date.now(), draft: currentDraft(), ...page };
  };

  const answer = async (text) => {
    try {
      unmute();
      if (active !== cancel) return;
      trace('用户输入', text);
      const asked = ctx(urgentAction(text)), stage = started || stageOf(asked);
      const choice = asked.page === 'train' && swapAnswer(text);
      const proposal = pending;
      if (proposal) discardProposal(proposal.owner);
      let res, command;
      if (choice) {
        if (!proposal || proposal.owner !== where || proposal.id !== asked.sessionId || asked.now >= proposal.expires || asked.session.done) {
          done('没有待确认的换课。'); return;
        }
        if (choice === 'no') { done('保留原方案。'); return; }
        res = proposal.result;
        trace('确认换课', '采用预览方案');
      } else {
        let call = quickCall(text, asked), now = asked;
        const local = !!call;
        if (!local) {
          model = pickCall(instructions(asked), text, toolSpecs(asked));
          const result = await model.result;
          if (active !== cancel) return;
          if (result.err) { trace('模型异常', result.err); done(SAY.offline); return; }
          trace(asked.page + ' · 模型输出', result.call || result.text || '无有效输出');
          call = clarifyPlan(result.call, text);
          const reply = !call && replyOf(result.text);
          // 跟练期间只允许业务产生的反馈，避免自由文本猜进度或虚报成功。
          if (reply) { done(asked.page === 'train' ? '请说训练指令。' : reply); return; }
          now = ctx();
        }
        const checked = checkCall(call, asked);
        if (!checked) { done(SAY.unheard); return; }
        const stale = staleReason(stage, now, checked);
        if (stale) { done(stale); return; }
        const control = controlForStage(checked, text, stageOf(now));
        if (control.say) { done(control.say); return; }
        command = control.call;
        trace(local ? asked.page + ' · 本地指令' : '执行工具', command);
        res = run(command, now, text);
        if (res.ok && checked.name === 'plan_make') {
          if (now.page === 'train' && !now.session.done) {
            // 不触碰当前草稿、偏好、会话和记录。只在下一次明确确认后提交同一份候选。
            const expires = now.now + 20000;
            const candidate = res.effects.find(e => e.type === 'setDraft').draft;
            pending = { owner:where, id:stage.id, expires, result:res, apply };
            apply({type:'proposal', hint:candidate.name+' · 说“确认换课”或“取消”', expires});
            done(res.say.replace(/。$/, '') + '，要结束当前训练请说“确认换课”。');
            return;
          }
          if (/(开练|开始练|开始训练|开始跟练)/.test(text)) res.say = res.say.replace(/。$/, '') + '，还没开练，请说“开始”。';
        }
      }
      for (const e of res.effects) {
        if (active !== cancel) return;
        if (e.type === 'saveMemory') saveMemory(e.memory);
        else if (e.type === 'savePlans') savePlans(e.plans);
        else if (e.type === 'setDraft') setCurrentDraft(e.draft);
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
