// 连续语音只认独立唤起词；唤起后只把下一句交给指令处理。
export const WAKE_HINT = '说「健健」唤起';

export function voiceInput(phase, text) {
  if (!text || phase === 'busy') return null;
  if (text.replace(/[\s\p{P}]/gu, '') === '健健') return 'wake';
  return phase === 'command' ? 'command' : null;
}
