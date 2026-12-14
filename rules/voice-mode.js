// 连续模式支持分开唤起和连说。菜单可连续下指令，跟练每句需唤起。
// 独立唤醒词兼容识别同音字。连说时仅接受句首的完整唤醒词，避免“渐渐累了”误触。
export const WAKE_HINT = '说「健健」唤起';
const JIAN = '健渐见建简件剑箭间尖检减荐鉴键煎兼肩艰监坚缄溅贱';
export function voiceInput(phase, text) {
  if (!text || phase === 'busy') return null;
  const said = String(text).toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
  if (!said) return null;
  if (said === 'jianjian' || (said.length >= 2 && said.length <= 4 && [...said].every(ch => JIAN.includes(ch)))) return 'wake';
  return phase === 'command' ? 'command' : null;
}
export function joinedCommand(text) {
  const m = String(text).trim().match(/^(?:健健|jianjian|(?:渐渐|见见|建建)[，,！!\s]+)[\s，,！!。]*(.+)$/i);
  return m && !/^康康/.test(m[1]) ? m[1].trim() : '';
}

// 只做唤醒和分句。同批已唤醒的内容一次交给模型，优先级也由模型判断。
export function voiceBatch(lines, phase, interruptArmed = false) {
  let awake = phase === 'command' || interruptArmed, heard = false;
  const phrases = [];
  for (const line of lines) {
    const input = voiceInput('command', line);
    if (!input) continue;
    heard = true;
    if (input === 'wake') { awake = true; continue; }
    const joined = joinedCommand(line);
    if (!awake && !joined) continue;
    awake = false;
    phrases.push(joined || line);
  }
  return heard ? { text:phrases.join('，'), awake } : null;
}
