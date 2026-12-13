// 连续语音只认独立唤起词；说过一次以后，指令窗口内的话都直接当指令（每说一句重新计时）。
export const WAKE_HINT = '说「健健」唤起';

// 识别常把「健健」写成同音的别的字（渐渐、见见、贱贱……），只认字面会唤不醒：两个字都念 jian 就算
const JIAN = '健渐见建简件剑箭间尖检减荐鉴键煎兼肩艰监坚缄溅贱';

export function voiceInput(phase, text) {
  if (!text || phase === 'busy') return null;
  const said = String(text).toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
  const wake = said === 'jianjian' || (said.length >= 2 && said.length <= 4 && [...said].every((ch) => JIAN.includes(ch)));
  if (wake) return 'wake';
  return phase === 'command' ? 'command' : null;
}
