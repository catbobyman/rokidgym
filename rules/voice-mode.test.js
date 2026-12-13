require('../tests/tap.js');
// 语音模式的唤起判定自检：node rules/voice-mode.test.js
const { voiceInput, voiceBatch, urgentAction, WAKE_HINT } = require('./voice-mode.js');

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

for (const text of ['我膝盖很疼能停一下吗', '我头晕你停一下', '我膝盖疼怎么办', '现在我头晕',
  '我现在头晕', '我腰疼能换个轻松的吗', '小腿抽筋了', '哎哟，我膝盖一直很疼', '没劲了，但我右肩突然疼起来了',
  '膝盖不疼，不过我现在腰很疼', '没劲了做不动了，肩膀疼']) {
  console.assert(urgentAction(text) === 'safety_pause', '明确的本人疼痛报告优先于后续问句和普通暂停：' + text);
}
for (const text of ['没劲了，真做不动了', '我真的撑不住了', '教练，我实在坚持不住了', '呼，太累了我真做不动了',
  '我没力气了真坚持不下去了', '快撑不住了', '我做不动了你停一下', '等一下，我接个电话', '我喝口水']) {
  console.assert(urgentAction(text) === 'pause', '明确需要暂停：' + text);
}
for (const text of ['小王，腿疼就停', '小李你要是疼就停，我没事', '小王，撑不住了', '我朋友说，腰疼',
  '昨天膝盖疼，今天已经好了', '如果我腿疼怎么办', '要是，膝盖疼呢', '腿疼不疼', '你还坚持得住吗',
  '我现在不疼，别停', '不是我做不动了', '我没有不舒服', '我不是说撑不住了', '我没说要暂停',
  '我只是有点累，给我打打气', '累归累，还能顶，千万别停', '再坚持一下', '他说他不行了']) {
  console.assert(!urgentAction(text), '旁人、否认、假设、单纯疲劳不触发本地抢停：' + text);
}
for (const [lines, expected] of [
  [['健健', '继续', '健健我膝盖疼'], '我膝盖疼'],
  [['健健', '继续', '健健', '暂停'], '暂停'],
  [['健健', '暂停', '健健', '继续'], '暂停'],
  [['健健', '下一组', '健健', '退出'], '下一组'],
  [['健健', '继续', '暂停'], '继续'],
  [['渐渐累了', '慢慢停一下'], ''],
  [['健健康康', '暂停'], ''],
  [['见见，暂停'], '暂停'],
]) {
  console.assert(voiceBatch(lines, 'wake').text === expected, '同批只执行一条，有唤起的紧急指令优先：' + lines);
}
console.done('voice-mode.test.js');
