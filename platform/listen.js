// 平台接口：听一句话，只接最终结果（interimResults 保持 false，见 docs/aiui-rules.md 第 6 节）。
// start() 必须在用户交互中同步调用；Studio 已验证 onVoiceWakeup 可以启动。
import { voiceInput, WAKE_HINT } from '../rules/voice-mode.js';

const TIMEOUT_MS = 6000;
const COMMAND_WINDOW_MS = 5 * 60 * 1000;                       // 说过「健健」以后，这些话都直接当指令；每说一句重新计时
const EMPTY_LIMIT = 3;                                         // 连续这么多句一句都没听到，就当宿主真的不收音了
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

// 宿主（Studio 模拟器就是这样）每说完一句就结束一次会话：模式还开着就接着开下一句，
// 连续三次一句都没听到才放弃，免得宿主立刻结束时空转。submit 返回这条指令的取消函数。
// holdWindow() 决定说完一句以后还留不留着指令状态：菜单页留 5 分钟；会自己播报的跟练页不留，免得口令被收音。
const clip = (text, n = 12) => { const t = String(text || '').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
export function createVoiceMode(submit, show, holdWindow = () => true) {
  let current = null;
  const dropTimer = (s) => { clearTimer(s.timer); s.timer = undefined; };
  // said 是刚识别出来的那句，放在提示行最前面，让用户看见识别结果
  const waiting = (s, said = '') => { dropTimer(s); s.phase = 'wake'; show(true, said + WAKE_HINT); };
  // 说过「健健」：给一句话的时间说指令，没说就收回
  const expectCommand = (s) => {
    dropTimer(s);
    s.phase = 'command';
    show(true, '请说指令');
    s.timer = setTimeout(() => { if (current === s) waiting(s); }, TIMEOUT_MS);
  };
  const clearCommand = (s) => {
    dropTimer(s);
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
  // 提示显示在底部的提示行里（普通排版），带上识别结果时会更长一点。
  const failure = (event) => failureKind(event) === 'permission' ? '麦克风权限未开启。' : '收音失败，请回首页重开';
  // 说完一句：菜单页把指令状态再留 5 分钟（每说一句重新计时），跟练页回到等唤起
  const afterCommand = (s, heard = '') => {
    const said = heard ? '听到「' + clip(heard) + '」 · ' : '';
    if (!holdWindow()) { waiting(s, said); return; }
    dropTimer(s);
    s.phase = 'command';
    show(true, said + '请说指令');
    s.timer = setTimeout(() => { if (current === s) waiting(s); }, COMMAND_WINDOW_MS);
  };
  const arm = (s) => {
    const fail = (event) => { if (current === s) stop(failure(event)); };
    s.seen = 0;
    s.got = false;
    try {
      const rec = s.rec = new SpeechRecognition();
      rec.lang = 'zh-CN';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onerror = fail;
      rec.onend = () => {
        if (current !== s || s.rec !== rec) return;      // 旧会话迟到的结束事件不管
        s.blank = s.got ? 0 : s.blank + 1;
        if (s.blank >= EMPTY_LIMIT) { stop('收音结束，请回首页重开'); return; }
        arm(s);
      };
      rec.onresult = ({ results, resultIndex }) => {
        if (current !== s || s.rec !== rec || !results) return;      // 被换掉的旧会话迟到的结果不管
        s.got = true;
        for (let i = Math.max(s.seen, resultIndex || 0); i < results.length; i++) {
          const result = results[i];
          if (result?.isFinal === false) break;
          s.seen = i + 1;
          const text = String(result?.[0]?.transcript || '').trim();
          const input = voiceInput(s.phase, text);
          if (input === 'wake') {
            expectCommand(s);
          } else if (input === 'command') {
            dropTimer(s);
            s.phase = 'busy';
            s.seen = results.length;                 // 同批剩余语音不再作为新的一轮唤起
            show(true, '听到「' + clip(text) + '」 · 处理中…');
            const id = s.turn = {};
            const done = () => {
              if (current !== s || s.turn !== id) return;
              s.turn = s.cancel = null;
              afterCommand(s, text);
            };
            const cancel = submit(text, done);
            if (!cancel) done();
            else if (s.turn === id) s.cancel = cancel;
            return;
          }
        }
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
      const s = { phase: 'wake', seen: 0, blank: 0 };
      current = s;
      waiting(s);
      arm(s);
    },
    cancelCommand() {
      const s = current;
      if (!s || s.phase === 'wake') return;
      clearCommand(s);
      afterCommand(s);
    },
  };
}
