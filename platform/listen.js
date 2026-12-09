// 平台接口：听一句话。全项目只有 platform/ 下的文件调用语音识别。
// 只听一句、只要最终结果（interimResults 保持 false，设成 true 眼镜会报错，见 docs/aiui-rules.md 第 6 节）。
// 平台要求 start() 在用户交互里调用；2026-12-09 在 Studio 模拟器里实测，在 onVoiceWakeup 里调是可以的。
// 环境里没有语音识别时什么都不做，返回 false。
export const canListen = () => typeof SpeechRecognition !== 'undefined';

// 开始听。听到了调 onText(那句话)；没听到、出错、被打断，调 onNothing(原因)。两个里只会调一个，只调一次。返回开没开成
export function listenOnce(onText, onNothing) {
  if (!canListen()) return false;
  let settled = false;
  const finish = (fn, v) => { if (settled) return; settled = true; fn(v); };
  const rec = new SpeechRecognition();
  rec.lang = 'zh-CN';
  rec.continuous = false;
  rec.interimResults = false;
  rec.onresult = (event) => {
    let text = '';
    try { text = String(event.results[event.resultIndex][0].transcript || '').trim(); } catch (e) { text = ''; }
    if (text) finish(onText, text); else finish(onNothing, '没听到');
  };
  rec.onerror = (event) => finish(onNothing, String((event && (event.message || event.error)) || '出错'));
  rec.onend = () => finish(onNothing, '没听到');                    // 正常听到时 onresult 在前，这里就不再动
  try { rec.start(); } catch (e) { finish(onNothing, String((e && e.message) || e)); return false; }
  return true;
}
