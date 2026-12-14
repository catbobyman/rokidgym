// 平台接口：听一句话，只接最终结果（interimResults 保持 false，见 docs/aiui-rules.md 第 6 节）。
// start() 必须在用户交互中同步调用；Studio 已验证 onVoiceWakeup 可以启动。
import { voiceBatch, WAKE_HINT } from '../rules/voice-mode.js';

const MIC_TIMEOUT_MS = 6000;
const WAKE_WINDOW_MS = 6000;
const COMMAND_WINDOW_MS = 5 * 60 * 1000; // 菜单中完成指令后，五分钟内可直接续说
// Ink 0.20.1 的 clearTimeout 只收整数，传 undefined 会抛 TypeError（Node 里是空操作）：没有在等的定时器就不清
const clearTimer = (id) => { if (id !== undefined) clearTimeout(id); };
export const canListen = () => typeof SpeechRecognition !== 'undefined';

function failureKind(event) {
  switch (event && (event.error || event.name)) {
    case 'no-speech': return 'silence';
    case 'not-allowed': case 'service-not-allowed': case 'NotAllowedError': case 'SecurityError': return 'permission';
    case 'audio-capture': case 'NotFoundError': case 'NotReadableError': return 'microphone';
    case 'network': return 'network';
    default: return 'unavailable';
  }
}

// 只回调一次：onText(那句话) 或 onNothing(固定的原因类别)。主动取消不回调。
export function listenOnce(onText, onNothing) {
  if (!canListen()) { onNothing('unavailable'); return; }
  // Studio 右侧的模拟输入框只有在点击发送时才产生最终结果。真机和未知环境保留收音上限。
  const waitForSend = typeof getApp === 'function' && getApp()?.globalData?.studioTextInput === true;
  let rec, timer, settled = false;
  const finish = (fn, value, release = true) => {
    if (settled) return;
    settled = true;
    clearTimer(timer);
    if (release && rec) {
      try { rec.abort(); } catch (_) { /* 宿主可能已经结束了收音 */ }
    }
    if (fn) fn(value);
  };
  const fail = (event) => finish(onNothing, waitForSend && event?.error === 'aborted' ? 'cancelled' : failureKind(event));
  try {
    rec = new SpeechRecognition();
    rec.lang = 'zh-CN';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let text = '';
      try { text = String(event.results[event.resultIndex][0].transcript || '').trim(); } catch (_) { /* 宿主没给结果 */ }
      if (text) finish(onText, text); else finish(onNothing, 'silence');
    };
    rec.onerror = fail;
    rec.onend = () => finish(onNothing, waitForSend ? 'cancelled' : 'silence', false);
    if (!waitForSend) timer = setTimeout(() => finish(onNothing, 'silence'), MIC_TIMEOUT_MS);
    const started = rec.start();
    if (started && typeof started.then === 'function') Promise.resolve(started).catch(fail);
  } catch (e) { fail(e); }
  return () => finish();
}

// 连续模式在宿主结束识别会话后继续监听。菜单保留续说窗口，跟练需重新唤起以免收进播报。
const heardHint = text => text ? '听到「' + (text.length > 12 ? text.slice(0, 12) + '…' : text) + '」 · ' : '';
export function createVoiceMode(submit, show, holdWindow = () => true) {
  let current = null;
  const dropTimer = (s) => { clearTimer(s.timer); s.timer = undefined; };
  const waiting = (s, said = '') => {
    dropTimer(s);
    s.interruptUntil = 0;
    s.phase = 'wake';
    show(true, said + WAKE_HINT, s.phase);
  };
  const clearCommand = (s) => {
    dropTimer(s);
    s.interruptUntil = 0;
    const cancel = s.cancel;
    s.cancel = null;
    s.turn = null;
    if (cancel) cancel();
  };
  const stop = (message = '') => {
    const s = current;
    if (!s) return;
    current = null;
    clearCommand(s);
    try { s.rec?.abort(); } catch (_) { /* 宿主可能已结束 */ }
    show(false, message);
  };
  // 顶栏显示状态和最近一条识别结果。
  const failure = (event) => failureKind(event) === 'permission' ? '麦克风权限未开启。' : '收音失败，请回首页重开';
  const listenFor = (s, phase, ms, said = '') => {
    dropTimer(s);
    s.phase = phase;
    show(true, said + '请说指令', phase);
    s.timer = setTimeout(() => { if (current === s) waiting(s); }, ms);
  };
  const afterCommand = (s, text = '') => {
    const said = heardHint(text);
    if (holdWindow()) listenFor(s, 'command', COMMAND_WINDOW_MS, said);
    else waiting(s, said);
  };
  function handleBatch(s, lines) {
    const now = Date.now();
    const batch = voiceBatch(lines, s.phase, s.interruptUntil > now);
    if (!batch) return;                  // 只有标点时不消费也不延长唤起窗口
    const { text, awake } = batch;
    if (!text) {
      if (s.phase === 'busy') s.interruptUntil = awake ? now + WAKE_WINDOW_MS : 0;
      else if (awake) { s.interruptUntil = 0; listenFor(s, 'command', WAKE_WINDOW_MS); }
      else if (s.phase === 'interrupt') { dropTimer(s); waiting(s); }
      return;
    }
    clearCommand(s);
    s.phase = 'busy';
    if (awake) s.interruptUntil = now + WAKE_WINDOW_MS;
    show(true, heardHint(text) + '处理中…', s.phase);
    const id = s.turn = {};
    const done = () => {
      if (current !== s || s.turn !== id) return;
      s.turn = s.cancel = null;
      const remaining = s.interruptUntil - Date.now();
      if (remaining > 0) listenFor(s, 'interrupt', remaining);
      else afterCommand(s, text);
    };
    const cancel = submit(text, done);
    if (!cancel) done();
    else if (s.turn === id) s.cancel = cancel;
  }
  const arm = (s) => {
    let rec;
    const fail = (event) => { if (current === s && (!rec || s.rec === rec)) stop(failure(event)); };
    s.seen = 0;
    try {
      rec = s.rec = new SpeechRecognition();
      rec.lang = 'zh-CN';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onerror = fail;
      rec.onend = () => {
        if (current !== s || s.rec !== rec) return;      // 旧会话迟到的结束事件不管
        arm(s);
      };
      rec.onresult = ({ results, resultIndex }) => {
        if (current !== s || s.rec !== rec || !results) return;
        const lines = [];
        for (let i = Math.max(s.seen, resultIndex || 0); i < results.length; i++) {
          const result = results[i];
          if (result?.isFinal === false) break;
          s.seen = i + 1;
          const text = String(result?.[0]?.transcript || '').trim();
          if (text) lines.push(text);
        }
        if (lines.length) handleBatch(s, lines);
      };
      const started = rec.start();
      if (started && typeof started.then === 'function') Promise.resolve(started).catch(fail);
    } catch (e) { fail(e); }
  };
  return {
    isOn: () => current !== null,
    stop,
    start() {
      if (current) return;
      if (!canListen()) { show(false, '这台眼镜不支持语音收音'); return; }
      const s = { phase: 'wake', seen: 0, interruptUntil: 0 };
      current = s;
      waiting(s);
      arm(s);
    },
    cancelCommand() {
      const s = current;
      if (!s || s.phase === 'wake') return;
      const interrupted = s.phase === 'interrupt';
      clearCommand(s);
      if (interrupted) waiting(s);
      else afterCommand(s);
    },
  };
}
