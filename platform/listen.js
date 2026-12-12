// 平台接口：听一句话，只接最终结果（interimResults 保持 false，见 docs/aiui-rules.md 第 6 节）。
// start() 必须在用户交互中同步调用；Studio 已验证 onVoiceWakeup 可以启动。
const TIMEOUT_MS = 6000;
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
  let rec, timer, settled = false;
  const finish = (fn, value, release = true) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (release && rec) {
      try { rec.abort(); } catch (_) { /* 宿主可能已经结束了收音 */ }
    }
    if (fn) fn(value);
  };
  const fail = (event) => finish(onNothing, failureKind(event));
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
    rec.onend = () => finish(onNothing, 'silence', false);
    timer = setTimeout(() => finish(onNothing, 'silence'), TIMEOUT_MS);
    const started = rec.start();
    if (started && typeof started.then === 'function') Promise.resolve(started).catch(fail);
  } catch (e) { fail(e); }
  return () => finish();
}
