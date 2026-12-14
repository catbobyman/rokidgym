require('../tests/tap.js');
// 语音模式的唤起判定自检：node rules/voice-mode.test.js
const { voiceInput, voiceBatch, WAKE_HINT } = require('./voice-mode.js');

// ---- 单独说「健健」能唤起。识别常把它写成同音的别的字，一样认 ----
for (const said of ['健健', ' 健健！', '渐渐', '见见', '贱贱', '健健，健健', 'JianJian']) {
  console.assert(voiceInput('wake', said) === 'wake', `单独说健健（识别写成「${said}」）要能唤起: ` + voiceInput('wake', said));
}

// ---- 别的话既不唤起，也不当成指令 ----
for (const said of ['', '我刚才叫了健健', '系统方案', '健', '健健康康', '见一见']) {
  console.assert(voiceInput('wake', said) === null, `「${said}」不是唤起词，唤起前也不当指令: ` + voiceInput('wake', said));
}

// ---- 唤起以后：下一句是指令；再说一遍唤起词只是重新唤起；处理中什么都不接 ----
console.assert(voiceInput('command', '系统方案') === 'command' && voiceInput('command', '渐渐') === 'wake', '唤起后的下一句是指令，再说一遍唤起词只重新唤起');
console.assert(voiceInput('busy', '系统方案') === null && voiceInput('busy', '健健') === null, '处理中什么都不接');
console.assert(WAKE_HINT.includes('健健'), '提示里写明唤起词');

for (const [lines, expected] of [
  [['健健', '继续', '健健我膝盖疼'], '继续，我膝盖疼'],
  [['健健', '继续', '健健', '暂停'], '继续，暂停'],
  [['健健', '暂停', '健健', '继续'], '暂停，继续'],
  [['健健', '下一组', '健健', '退出'], '下一组，退出'],
  [['健健', '继续', '暂停'], '继续'],
  [['渐渐累了', '慢慢停一下'], ''],
  [['健健康康', '暂停'], ''],
  [['见见，暂停'], '暂停'],
]) {
  console.assert(voiceBatch(lines, 'wake').text === expected, '同批只提交一次，不在本机判断优先级：' + lines);
}
console.done('voice-mode.test.js');
