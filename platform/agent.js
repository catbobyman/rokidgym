// 平台接口：被叫醒 → 听一句 → 选工具 → 软件校验、执行 → 效果落地（docs/adr/0006）。
// 存偏好记忆、放草稿、念那句话在这里做；跳转、操作跟练会话交回给页面。
import { listenOnce } from './listen.js';
import { pickCall } from './model.js';
import { speak } from './speech.js';
import { loadMemory, loadRecords, saveMemory } from './storage.js';
import { currentDraft, setCurrentDraft } from './appstate.js';
import { instructions, toolSpecs, checkCall } from '../rules/tools.js';
import { quickCall, run, replyOf, SAY } from '../rules/commands.js';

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
export function submitVoiceText(text, where, apply, onDone) {
  return turn(where, apply, (answer) => { answer(text); }, null, onDone);
}

function turn(where, apply, begin, listening, onDone) {
  if (active) return;
  let muted = false;
  let stopListening, model;
  const unmute = () => {
    if (!muted) return;
    muted = false;
    try { listening(false); } catch (_) { /* 页面可能已卸载 */ }
  };
  const done = (say) => {
    if (active !== cancel) return;
    active = null;
    if (stopListening) stopListening();
    if (model) model.cancel();
    stopListening = model = null;
    unmute();
    if (say) { try { speak(say); } catch (_) { /* 播报错误不影响下一句 */ } }
    if (onDone) onDone();
  };
  const cancel = () => done('');
  active = cancel;
  const ctx = () => Object.assign({ memory: loadMemory(), records: loadRecords(), now: Date.now(), draft: currentDraft() }, where());

  const answer = async (text) => {
    try {
      unmute();
      if (active !== cancel) return;
      const asked = ctx();
      let call = quickCall(text, asked), now = asked;
      if (!call) {
        model = pickCall(instructions(asked), text, toolSpecs(asked));
        const result = await model.result;
        if (active !== cancel) return;
        if (result.err) { done(SAY.offline); return; }
        call = result.call;
        const reply = !call && replyOf(result.text);
        if (reply) { done(reply); return; }
        now = ctx();
      }
      const checked = checkCall(call, now);
      if (!checked) { done(SAY.unheard); return; }
      const res = run(checked, now);
      for (const e of res.effects) {
        if (active !== cancel) return;
        if (e.type === 'saveMemory') saveMemory(e.memory);
        else if (e.type === 'setDraft') setCurrentDraft(e.draft, !!e.overview);
        else {
          const outcome = apply(e);
          if (outcome === false) { done(SAY.cannot); return; }
          if (typeof outcome === 'string' && outcome) { done(outcome); return; }
        }
      }
      done(res.say || (res.ok ? '' : SAY.cannot));
    } catch (_) { done(SAY.cannot); }
  };
  try {
    muted = !!listening;
    if (muted) listening(true);
    stopListening = begin(answer, (why) => done(ASR_SAY[why] || SAY.offline));
  } catch (_) { done(SAY.offline); }
  return cancel;
}
