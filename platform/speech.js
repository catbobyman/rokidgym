// 平台接口：让眼镜说话、停。全项目只有 platform/ 下的文件调用语音合成。
// immediate 为真时插到队首先播（读数用），否则排在队尾（预告用）。
// 环境里没有语音合成（比如某些模拟器）时什么都不做：语音是增强，不能让它一抛错就把倒计时卡住。
const available = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

export function speak(text, immediate) {
  if (!available()) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  u.rate = 1.3;
  speechSynthesis.speak(u, immediate ? 'immediate' : 'enqueue');
}

export function stop() {
  if (available() && typeof speechSynthesis.cancel === 'function') speechSynthesis.cancel();
}

const quietly = (fn) => { try { fn(); } catch (_) { /* 音频失败时画面继续计时 */ } };

// 跟练播报全部走普通 speak()：聊天回复在眼镜上验证过能出声；流式合成、AudioPlayer、预录音频
// 在 Color 上要么不存在、要么不回调，会把整段播报卡住，一声不响。
// 一次进来的几句按顺序排队念；读数句短一点，预告句留长一点再进下一句。
// 新一段进来时把上一段还没念完的取消掉。
export function createTrainingSpeech() {
  let current = null;
  function clear(cancelSpeak = false) {
    const previous = current;
    current = null;
    if (!previous) return;
    if (cancelSpeak && available() && typeof speechSynthesis.cancel === 'function') quietly(() => speechSynthesis.cancel());
  }

  function play(events) {
    clear(true);
    const next = (i) => {
      const e = events[i];
      if (!e || !e.text) return;
      const request = {};
      current = request;
      const short = e.type === 'count' || e.type === 'start';
      quietly(() => speak(e.text, short));                     // 读数和开始插队，别被上一句预告堵住
      setTimeout(() => {
        if (current !== request) return;
        current = null;
        next(i + 1);
      }, short ? 650 : 2200);
    };
    next(0);
  }
  return { play, stop: () => clear(true) };
}
