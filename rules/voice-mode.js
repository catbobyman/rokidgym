// 连续模式支持分开唤起和连说。菜单可连续下指令，跟练每句需唤起。
// 独立唤醒词兼容识别同音字。连说时仅接受句首的完整唤醒词，避免“渐渐累了”误触。
export const WAKE_HINT = '说「健健」唤起';
const JIAN = '健渐见建简件剑箭间尖检减荐鉴键煎兼肩艰监坚缄溅贱';
export const compact = text => String(text || '').toLowerCase().replace(/[\s。！!，,？?、]/g, '');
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

// 先匹配本人当下的陈述，再检查疑问和假设。后半句“你能停一下吗”不能否决前面的“我腿疼”。
const pain = /^(?:现在|突然|感觉|一直|有点儿?|好|很|真|又|特别|越来越|开始|还是|左|右|小|大|后|前|侧|边|部|关节|骨|肌肉|膝盖?|手腕?|脚腕?|踝|腰|肩膀?|腿|背|胸口?|肚子|胳膊|脖子|头|心口|身体|髋|肘|刺|酸|剧|一阵|这儿|这里|有些|有一点)*(?:疼痛?|痛|不太舒服|不舒服|抽筋|受伤|头晕|胸闷)/;
const exhausted = /^(?:(?:累了|太累了|好累了?|没劲了|没力气了)我?)?(?:真的?|实在是?|已经|快|有点|感觉|完全|确实|再也|现在)*(?:做不动|做不下去|撑不住|坚持不住|坚持不下去|扛不住|不行了)了?[啦啊呀]?(?:你?先?(?:停一下|停下|暂停))?$/;
function personalSignal(text) {
  const parts = String(text).split(/[。！？!?，,、；;]|但(?:是)?|不过|可是/);
  let other = false, tired = false;
  for (const part of parts) {
    const p = compact(part).replace(/^(?:哎哟|哎呀|教练|呼|唉)+/, '');
    if (!p) continue;
    if (/^(?:你|他|她|别人|小(?!腿|臂|腹|肚).|老.|爸|妈|我的?(?:朋友|同学|同事|队友)|如果|要是|假如|以前|上次|昨天|之前|听说|比如|不是说)/.test(p)) other = true;
    if (other && !/^(?:现在我|我现在)/.test(p)) continue;
    const s = p.replace(/^(?:现在)?我的?/, '');
    const report = s.match(pain);
    if (report && !/^(?:吗|不[疼痛]|的话|就|时|了没|还是不疼)/.test(s.slice(report[0].length))) return 'safety_pause';
    if (exhausted.test(s)) tired = true;
  }
  return tired ? 'pause' : null;
}
export const reportsPain = text => personalSignal(text) === 'safety_pause';
export function urgentAction(text) {
  const signal = personalSignal(text);
  if (signal) return signal;
  const p = compact(text);
  if (/^(?:请|快|赶紧|先|马上|帮我)?(?:停|暂停(?:一下|这个动作|训练)?|停一下|停下来|等我?一下|等会儿|歇一下|歇会儿?|等一下我接个电话|(?:我)?接个电话|我喝口水)$/.test(p)) return 'pause';
  return null;
}

// 一批只交付一句。每个候选都要独立唤起，后来的普通命令不能覆盖第一句。
// 若忙时那次唤起跨过上一句的完成时刻，仍只允许紧急指令使用剩余窗口。
export function voiceBatch(lines, phase, interruptArmed = false) {
  let awake = phase === 'command' || interruptArmed, text = '', paused = false;
  let urgentOnly = phase === 'busy' || phase === 'interrupt';
  let heard = false;
  for (const line of lines) {
    const input = voiceInput('command', line);
    if (!input) continue;
    heard = true;
    if (input === 'wake') { awake = true; urgentOnly = phase === 'busy'; continue; }
    const joined = joinedCommand(line);
    if (!awake && !joined) continue;
    awake = false;
    const phrase = joined || line;
    const action = urgentAction(phrase);
    if (action === 'safety_pause') return { text: phrase, awake: false };
    if (action === 'pause' && !paused) { text = phrase; paused = true; }
    else if (!text && (!urgentOnly || (joined && phase !== 'busy'))) text = phrase;
  }
  return heard ? { text, awake } : null;
}
