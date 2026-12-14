require('./tap.js');
// 在假的宿主上走真正的语音接线；训练规则和副作用不替换。
const assert = require('node:assert/strict');
const { hear } = require('../platform/agent.js');
const spoken = [], effects = [], playback = [], microphones = [], prompts = [];
const store = {};
const app = { globalData: {} };
global.getApp = () => app;
global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v; } };
global.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
global.speechSynthesis = { speak: (u) => spoken.push(u.text) };
class Microphone {
  start() { microphones.push(this); }
  abort() { this.aborted = true; }
  say(text) { this.onresult({ resultIndex: 0, results: [[{ transcript: text }]] }); }
}
global.SpeechRecognition = Microphone;
const sessions = [];
const modelSession = () => ({
  addEventListener(_, tool) { this.tool = tool; },
  prompt(text) { return new Promise((resolve) => prompts.push({ text, reply: (name, args) => { this.tool({ functionName: name, arguments: args }); resolve(''); } })); },
  destroy() { this.destroyed = (this.destroyed || 0) + 1; },
});
const createModel = async () => {
  const session = modelSession();
  sessions.push(session);
  return session;
};
global.LanguageModel = { create: createModel };
const where = () => ({ page: 'train', session: { phase: 'work', paused: false } });
const wake = (apply = (e) => effects.push(e)) => hear({ preventDefault() {} }, where, apply, (active) => playback.push(active));
const flush = () => new Promise((resolve) => setImmediate(resolve));

async function test() {
  const first = wake();
  assert.deepEqual(playback, [true]);
  assert.equal(microphones.length, 1, '唤醒的调用栈里同步开启收音');
  assert.equal(wake(), undefined, '收音中再唤醒不抢当前句');
  microphones[0].say('动作先停一会好吗');
  await flush();
  assert.deepEqual(playback, [true, false], '收音结束就恢复口令，不等模型');
  assert.equal(prompts.length, 1);
  assert.equal(wake(), undefined, '模型处理期间不接第二句');
  assert.equal(typeof first, 'function', '页面拿到当前句的取消函数');
  first();
  assert.equal(sessions[0].destroyed, 1, '取消正在等待的模型请求也释放该会话');
  const next = wake();
  assert.equal(typeof next, 'function', '取消后立即接受下一句');
  first();
  prompts[0].reply('training', { action: 'pause' });
  await flush();
  assert.deepEqual(effects, [], '迟到的模型结果不能改变跟练会话');
  assert.equal(sessions[0].destroyed, 1, '迟到的结果不重复销毁会话');
  assert.deepEqual(spoken, [], '取消不播报');
  assert.equal(wake(), undefined, '旧句的取消和模型结果不影响下一句');
  next();
  assert.equal(microphones[1].aborted, true);
  microphones[1].say('动作先停一会好吗');
  await flush();
  assert.equal(prompts.length, 1, '迟到的识别结果不提交给模型');
  assert.deepEqual(playback, [true, false, true, false]);
}

async function recognitionFailures() {
  spoken.length = 0;
  delete global.SpeechRecognition;
  wake();
  assert.equal(spoken.pop(), '语音助手暂时用不了。', '无语音能力也要告知，且不占住下一句');
  global.SpeechRecognition = class { constructor() { throw new Error('不应读出的内部错误'); } };
  wake();
  assert.equal(spoken.pop(), '语音助手暂时用不了。', '构造异常不堵住下一句，也不念内部错误');
  global.SpeechRecognition = class extends Microphone { start() { throw { name: 'NotAllowedError' }; } };
  wake();
  assert.equal(spoken.pop(), '麦克风权限未开启。', '识别权限错误有明确反馈');
  global.SpeechRecognition = class extends Microphone { async start() { throw { name: 'NotReadableError' }; } };
  wake();
  await flush();
  assert.equal(spoken.pop(), '麦克风暂时用不了。', '异步启动失败同样释放当前句');
  global.SpeechRecognition = Microphone;
  wake();
  microphones.at(-1).onend();
  assert.equal(spoken.pop(), '没听到，再说一遍。');
  wake();
  const silent = microphones.at(-1);
  silent.onerror({ error: 'no-speech' });
  silent.onend();
  assert.deepEqual(spoken.splice(0), ['没听到，再说一遍。'], '识别错误与 end 只反馈一次');
  wake();
  const frozen = microphones.at(-1);
  assert.equal(timers.size, 1, '宿主没有回调时仍有收音时限');
  const [id, timeout] = timers.entries().next().value;
  timers.delete(id);
  assert.ok(timeout.ms > 0 && timeout.ms <= 10000, '设置了有界的收音时限');
  timeout.fn();
  assert.equal(frozen.aborted, true, '超时释放麦克风');
  frozen.say('动作先停一会好吗');
  frozen.onend();
  await flush();
  assert.equal(prompts.length, 1, '超时后不提交迟到的识别结果');
  assert.deepEqual(spoken.splice(0), ['没听到，再说一遍。']);
  const retry = wake();
  assert.equal(typeof retry, 'function');
  retry();
  assert.equal(timers.size, 0, '主动取消清除收音时限');
  assert.equal(playback.at(-1), false, '失败或取消都恢复跟练口令');
}

async function studioInput() {
  app.globalData.studioTextInput = true;
  const before = prompts.length;
  try {
    const cancel = wake();
    const pending = microphones.at(-1);
    assert.equal(timers.size, 0, 'Studio 等待手动发送，不能用真机超时关闭输入框');
    assert.equal(wake(), undefined, '重复唤醒不另开会话');
    cancel();
    pending.say('暂停');
    pending.onend();
    assert.ok(pending.aborted && !playback.at(-1), '离开页面释放输入，忽略迟到内容');
    wake();
    const dismissed = microphones.at(-1);
    dismissed.onerror({error:'aborted'});
    dismissed.onend();
    assert.equal(playback.at(-1), false);
    wake();
    microphones.at(-1).onend();
    assert.deepEqual(spoken, [], '主动取消输入不提示没听到');
    wake();
    const submitted = microphones.at(-1);
    submitted.say('暂停');
    submitted.onend();
    submitted.say('暂停');
    await flush();
    assert.equal(prompts.length,before+1);
    prompts.at(-1).reply('training',{action:'pause'});
    await flush();
    assert.deepEqual(effects.splice(0), [{type:'session',action:'toggle'}], '发送后只执行一次');

    assert.equal(playback.at(-1),false);
    assert.equal(timers.size,0);
  } finally { delete app.globalData.studioTextInput; }
}

async function modelTimeout() {
  let create;
  global.LanguageModel.create = () => new Promise((resolve) => { create = resolve; });
  wake();
  microphones.at(-1).say('动作先停一会好吗');
  assert.equal(timers.size, 1, '识别结束后只有模型时限');
  const [id, timeout] = timers.entries().next().value;
  timers.delete(id);
  timeout.fn();
  await flush();
  assert.deepEqual(spoken.splice(0), ['语音助手暂时用不了。']);
  const retry = wake();
  assert.equal(typeof retry, 'function');
  const late = modelSession();
  create(late);
  await flush();
  assert.equal(late.destroyed, 1, '超时后迟到的模型会话也释放');
  assert.equal(prompts.length, 2, '超时后不发送原来的话');
  retry();
  global.LanguageModel.create = createModel;
}

async function executeReply(apply) {
  // 训练中的换课需二次确认，这里用首页排课单独测试 apply 的失败反馈。
  hear({ preventDefault() {} }, () => ({page:'home'}), apply);
  const mic = microphones.at(-1), before = prompts.length;
  mic.say('我想练十分钟的腿，徒手');
  mic.say('我想练十分钟的腿，徒手');
  mic.onend();
  await flush();
  assert.equal(prompts.length, before + 1, '重复识别事件不会重复调用模型');
  prompts.at(-1).reply('plan_make', { minutes: 10, part: '腿', gear: false });
  prompts.at(-1).reply('plan_make', { minutes: 15, part: '胸' });
  await flush();
}

async function effectFeedback() {
  let applications = 0;
  await executeReply(() => { applications++; return false; });
  assert.equal(applications, 1, '重复的识别和模型事件只落地一次');
  assert.deepEqual(spoken.splice(0), ['现在做不了。'], '页面返回失败时不念成功摘要');
  await executeReply(() => { throw new Error('内部异常原文'); });
  assert.deepEqual(spoken.splice(0), ['现在做不了。'], '页面抛错时也只给安全反馈');
  await executeReply(() => '请说出完整的方案名称。');
  assert.deepEqual(spoken.splice(0), ['请说出完整的方案名称。'], '页面可返回更明确的反馈，取代规则的摘要');
}

async function offlineCommand() {
  const before = prompts.length;
  let creates = 0;
  global.LanguageModel.create = () => { creates++; throw new Error('模型不可用'); };
  wake();
  const mic = microphones.at(-1);
  mic.say('暂停。');
  mic.say('暂停。');
  await flush();
  assert.deepEqual(effects, [], '模型不可用时不猜测意图');
  assert.equal(creates, 1, '简单指令也要模型处理');
  assert.equal(prompts.length, before);
  assert.deepEqual(spoken, ['语音助手暂时用不了。']);
  global.LanguageModel.create = createModel;
}

const timers = new Map();
const realSetTimeout = global.setTimeout, realClearTimeout = global.clearTimeout;
let timerID = 0;
async function main() {
  await test();
  global.setTimeout = (fn, ms) => { timers.set(++timerID, { fn, ms }); return timerID; };
  global.clearTimeout = (id) => { if (id === undefined) throw new TypeError("Error converting from js 'undefined' into type 'i32'"); timers.delete(id); };
  try {
    await recognitionFailures();
    await studioInput();
    await modelTimeout();
    await effectFeedback();
    await offlineCommand();
    assert.equal(timers.size, 0, '收音和模型时限均已清除');
  } finally { global.setTimeout = realSetTimeout; global.clearTimeout = realClearTimeout; }
}

main().then(() => console.done('voice-turn.test.js'));
