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
  if (available()) speechSynthesis.cancel();
}
