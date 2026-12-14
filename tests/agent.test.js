require('./tap.js');
// Ink 0.20.1 的 clearTimeout 只收整数，传 undefined 会抛 TypeError（Node 里是空操作）。测试按真机的规矩来，没设防的清定时器在这里就会暴露
const realClearTimeout = global.clearTimeout;
global.clearTimeout = (id) => {
  if (id === undefined) throw new TypeError("Error converting from js 'undefined' into type 'i32'");
  return realClearTimeout(id);
};
// 对话这条路的接线测试：node tests/agent.test.js
// 工具表和执行在 rules/tools.test.js、rules/commands.test.js 里测；这里测接得对不对：
// 被叫醒 → 听一句 → 问模型 → 校验执行 → 效果落地（存记忆、放草稿、跳页、操作跟练会话、念那句话）。
// 页面放到假的平台上真跑：假的语音识别（说什么由测试定）、假的模型（挑什么调用由测试定）、假的语音合成（记下念了什么）。
// 模型听不听得懂是 tools/agent-eval 和 tools/agent-probe 的事，这里不测。
const { loadPage } = require('./page.js');

let heard = '', pick = null, modelErr = '', asked = null, recError = '', reply = '';
const spoken = [], nav = [];
global.SpeechRecognition = class {
  start() {
    voiceOrder.push('开始收音');
    if (recError) { setTimeout(() => { this.onerror({ error: recError }); this.onend(); }, 0); return; }
    setTimeout(() => { if (heard) this.onresult({ resultIndex: 0, results: [[{ transcript: heard }]] }); this.onend(); }, 0);
  }
};
global.LanguageModel = {
  create: async (opt) => {
    if (modelErr) throw new Error(modelErr);
    let on = null;
    return {
      addEventListener: (type, fn) => { on = fn; },
      prompt: async (text) => { asked = { text, system: opt.initialPrompts[0].content, tools: opt.tools.map((t) => t.function.name) }; if (pick) on({ functionName: pick.name, arguments: JSON.stringify(pick.args) }); return pick ? '' : reply; },
      destroy() {},
    };
  },
};
global.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
global.speechSynthesis = { speak: (u) => spoken.push(u.text), cancel: () => voiceOrder.push('停播'), async synthesize(u) { return { text: u.text, abort() {} }; } };
const voiceOrder = [];
global.SpeechAudioPlayer = class {
  constructor(task) { this.task = task; this.audioPlayer = { onEnded() {}, onError() {} }; }
  play() { spoken.push(this.task.text); }
  stop() { voiceOrder.push('停播'); }
  destroy() {}
};
const real = { si: global.setInterval, ci: global.clearInterval, log: console.log };
global.setInterval = () => 't1';
global.clearInterval = () => {};
console.log = () => {};                                             // 接线那一层会往控制台记每一步，测试里不看
global.wx = {
  store: {},
  getStorageSync: (k) => global.wx.store[k],
  setStorageSync: (k, v) => { global.wx.store[k] = JSON.parse(JSON.stringify(v)); },
  navigateTo: ({ url }) => nav.push(url),
  navigateBack: () => nav.push('返回'),
};
const app = { globalData: { plan: null, draft: null } };
global.getApp = () => app;

const open = async (name, query) => {
  const def = await loadPage(name);
  const page = { ...def, data: { ...def.data }, setData(data) { Object.assign(this.data, data); } };
  page.onLoad(query); page.onShow();
  return page;
};
const navCall = (target, label) => ({ name:'open_screen', args:{target, ...(label ? {label} : {})} });
const control = action => ({ name:'training', args:{action} });
const startPlan = { name:'plan_start', args:{} };
const wake = (keyword = 'leqi') => ({ keyword, prevented: false, preventDefault() { this.prevented = true; } });
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
// 叫醒一页，说一句话，模型挑 call（null 是不调用），等它办完
// 跟练页一进来先数 3、2、1（这时不认跳过）：把会话拨到数完以后
const begin = (page) => { page.say(page.session.tick(Date.now() + 4000)); return page; };
const say = async (page, text, call) => { page.onShow(); heard = text; pick = call; asked = null; spoken.length = 0; const e = wake(); page.onVoiceWakeup(e); await settle(); return e; };

// 模拟宿主把语音助手键送到前台页：没有说唤醒词，也不走镜腿的普通按键处理。
async function assist(page, text, response, training = false) {
  page.onShow();
  heard = text; pick = response; asked = null; spoken.length = 0; voiceOrder.length = 0;
  const event = wake('clickAiAssist');
  page.onVoiceWakeup(event);
  console.assert(event.prevented && page.data.voiceListening, '语音键按下就显示正在听，不等模型');
  console.assert(voiceOrder.join() === (training ? '停播,开始收音' : '开始收音'), '语音键同步开始收音，跟练先停播: ' + voiceOrder);
  page.onVoiceWakeup(wake('clickAiAssist'));
  console.assert(voiceOrder.filter((step) => step === '开始收音').length === 1, '正在听时重复按键不会再开一轮收音');
  if (training) {
    page.say([{ type: 'announce', text: '收音期间到点的口令' }]);
    await Promise.resolve();
    console.assert(spoken.length === 0, '收音期间新的训练口令也不能播出');
  }
  await settle();
  console.assert(!page.data.voiceListening && asked?.text === text, '短指令也问模型，收音结束后清掉提示');
}

async function testVoiceMode() {
  const Speech = global.SpeechRecognition;
  try {                                                             // 设备没有语音识别：点了直接说原因，不假装开着
    delete global.SpeechRecognition;
    const bare = await open('index');
    bare.tapVoiceMode();
    console.assert(bare.data.voiceModeHint === '这台眼镜不支持语音收音' && !bare.data.voiceModeOn, '没有语音识别的设备：直接说出原因，不假装开着');
  } finally { global.SpeechRecognition = Speech; }
  const microphones = [];
  global.SpeechRecognition = class {
    start() { microphones.push(this); }
    abort() { this.aborted = true; }
  };
  try {
    const page = await open('index');
    const press = (code) => page.onKeyUp({ code, preventDefault() {} });
    console.assert(page.data.hasVoiceMode && page.data.rows[0].sel, '只在首页首屏右上角显示麦克风，默认仍选中开始跟练');
    press('ArrowUp'); press('ArrowUp'); press('ArrowUp');
    console.assert(page.data.rows[0].sel && !page.data.voiceModeHot, '向前滑三步照旧绕回开始跟练，不在麦克风上多停一步');
    press('ArrowDown');
    console.assert(page.data.voiceModeHot && page.data.rows.every((r) => !r.sel), '开始跟练向后滑一步到语音按钮，不提前进入方案');
    press('Enter');
    const mic = microphones[0];
    console.assert(mic?.continuous === true && mic.interimResults === false, '用单击同步开始连续识别，只请求最终结果');
    if (!mic) return;
    const results = [];
    const sayMode = async (transcript, response) => {
      pick = response;
      results.push(Object.assign([{ transcript }], { isFinal: true }));
      mic.onresult({ resultIndex: results.length - 1, results });
      await new Promise(resolve=>setImmediate(resolve));
    };
    asked = null; pick = null; spoken.length = 0;
    await sayMode('系统方案', navCall('presets')); await sayMode('我刚才叫了健健'); await sayMode('系统方案', navCall('presets'));
    console.assert(page.data.name === 'Rokidgym' && asked === null && !spoken.length, '未单独说健健：连可识别的指令也不执行、不问模型');
    await sayMode(' 健健！');
    console.assert(page.data.voiceModeHint === '请说指令', '单独说健健，提示说指令');
    await sayMode('系统方案', navCall('presets'));
    console.assert(page.data.name === '系统方案' && page.data.voiceModeHint.includes('系统方案') && page.data.voiceModeHint.includes('请说指令'), '说过健健后指令直接执行，指令窗口保持打开');
    await sayMode('切到背部', navCall('select','背部'));
    console.assert(page.data.context.startsWith('背部'), '窗口内不用再说健健，直接说下一条指令');
    const setTimer2 = global.setTimeout;
    let expireWindow;
    global.setTimeout = (fn, ms) => { if (ms === 300000) expireWindow = fn; else console.assert(ms === 8000, '模型超时有界'); };
    try { await sayMode('切到上肢', navCall('select','上肢')); }
    finally { global.setTimeout = setTimer2; }
    console.assert(page.data.context.startsWith('上肢'), '窗口内继续直接说');
    expireWindow();
    await sayMode('切到背部', navCall('select','背部'));
    console.assert(page.data.context.startsWith('上肢') && page.data.voiceModeHint.includes('健健'), '窗口到期收回指令状态，再说不算指令');
    await sayMode('健健'); await sayMode('切到背部', navCall('select','背部'));
    console.assert(page.data.context.startsWith('背部') && microphones.length === 1, '重新说健健，复用同一个麦克风会话');
    mic.onresult({ resultIndex: 0, results });
    console.assert(page.data.context.startsWith('背部'), '重复送达的累计结果不重新执行');
    await sayMode('渐渐'); await sayMode('切到上肢', navCall('select','上肢'));
    console.assert(page.data.context.startsWith('上肢'), '识别把健健写成同音字也能唤起，窗口内接着直接说');
    const final = (transcript) => Object.assign([{ transcript }], { isFinal: true });
    const batchStart = results.length;
    results.push(...['健健', '切到拉伸', '健健', '切到背部'].map(final));
    pick = navCall('select','拉伸');
    mic.onresult({ resultIndex: batchStart, results });
    await settle();
    console.assert(asked.text === '切到拉伸，切到背部', '同批交模型判断');
    console.assert(page.data.context.startsWith('拉伸'), '宿主一次送来多句也只执行第一句指令');
    console.assert(!page.data.hasVoiceMode, '进入选方案后不再显示开关');
    await sayMode('健健'); await sayMode('切到背部', navCall('select','背部'));
    await sayMode('健健'); await sayMode('选背部激活', navCall('select','背部激活'));
    console.assert(page.data.name === '背部激活' && !page.data.hasVoiceMode && !mic.aborted, '确认页没有开关，收音不因内部菜单切换而中止');
    await sayMode('健健'); await sayMode('开始这套训练', startPlan);
    console.assert(nav.pop() === '/pages/train/index', '语音开练进入跟练页');
    await sayMode('健健');
    page.onHide();
    await sayMode('健健');                                                 // 页面交接过程中也不能预热下一页
    const training = begin(await open('train'));
    await sayMode('暂停一下', control('pause'));
    console.assert(!training.session.state.paused, '上一页唤起但没说完的指令不跨页');
    training.onVoiceWakeup(wake());
    console.assert(!training.data.hasVoiceMode && microphones.length === 1 && !mic.aborted, '跟练没有开关，也不叠开第二次收音');
    await sayMode('健健');
    console.assert(training.listening && training.data.voiceModeHint === '请说指令', '在跟练唤起时暂停训练播报');
    await sayMode('暂停一下', control('pause'));
    console.assert(training.session.state.paused && !training.listening && training.data.voiceModeHint.includes('健健'), '跟练由当前页处理，待唤起时恢复播报');
    training.onHide(); page.onShow();
    await sayMode('健健'); await sayMode('回首页', navCall('home'));
    console.assert(page.data.name === 'Rokidgym' && page.data.hasVoiceMode && page.data.voiceModeOn, '回首屏能关闭同一个全局会话');
    page.tapVoiceMode();
    await sayMode('健健'); await sayMode('系统方案', navCall('presets'));
    console.assert(mic.aborted && !page.data.voiceModeOn && page.data.name === 'Rokidgym', '关闭后释放麦克风，不处理迟到的指令');
    page.tapVoiceMode();
    const ended = microphones.at(-1);
    const beforeEnd = microphones.length;
    ended.onend();                                                     // 宿主说完一句就断开：空会话 1
    console.assert(page.data.voiceModeOn && microphones.length === beforeEnd + 1 && page.data.voiceModeHint.includes('健健') && !ended.aborted, '宿主每说完一句就结束会话，模式开着就接着听下一句');
    const wakeHint = page.data.voiceModeHint;
    ended.onresult({ resultIndex: 0, results: [final('健健')] });       // 被换掉的那个会话迟到的结果
    console.assert(page.data.voiceModeHint === wakeHint, '旧会话迟到的结果不处理，新会话的进度不被改');
    microphones.at(-1).onend();                                        // 空会话 2
    console.assert(page.data.voiceModeOn, '宿主断一次会话不算结束');
    microphones.at(-1).onend();                                        // 空会话 3
    console.assert(page.data.voiceModeOn && page.data.voiceModeHint.includes('健健'), '一直静音也接着开麦，不用重开');
    const lastMic = microphones.at(-1);
    const lastResults = [final('健健')];
    const setTimer = global.setTimeout;
    let expire;
    global.setTimeout = (fn) => { expire = fn; };
    try { lastMic.onresult({ resultIndex: 0, results: lastResults }); }
    finally { global.setTimeout = setTimer; }
    expire();
    lastResults.push(final('切到拉伸'));
    lastMic.onresult({ resultIndex: 1, results: lastResults });
    console.assert(page.data.name === 'Rokidgym' && page.data.voiceModeHint.includes('健健'), '等指令超时后必须重新唤起');

    const Model = global.LanguageModel;
    let replyModel;
    global.LanguageModel = { create: async () => ({
      addEventListener(_, receive) { this.receive = receive; },
      prompt() { return new Promise((resolve) => { replyModel = () => { this.receive({ functionName: 'open_screen', arguments: '{"target":"library"}' }); resolve(''); }; }); },
      destroy() {},
    }) };
    try {
      const next = lastResults.length;
      lastResults.push(final('健健'), final('我想看看有哪些训练动作'));
      lastMic.onresult({ resultIndex: next, results: lastResults });
      await Promise.resolve();
      console.assert(page.data.voiceModeHint.includes('处理中…') && typeof replyModel === 'function', '需要模型的指令处理期间显示状态');
      const navCount = nav.length;
      page.onHide(); training.onShow();
      replyModel?.();
      await settle();
      console.assert(nav.length === navCount && !lastMic.aborted && training.data.voiceModeOn && training.data.voiceModeHint.includes('健健'), '切页取消旧模型结果，但不关麦也不跳页面');
      const { default: application } = await import('../app.js');
      application.onHide();
      console.assert(microphones.length === 5 && lastMic.aborted && !training.data.voiceModeOn, '整个应用退后台时释放麦克风');
      page.onShow();
      console.assert(microphones.length === 5 && !page.data.voiceModeOn, '回首页不自动重开收音');
    } finally { global.LanguageModel = Model; }
  } finally { global.SpeechRecognition = Speech; }
}

(async () => {
  await testVoiceMode();
  // 语音打开已有方案的菜单，选中只到确认页，明确开练才跳转。
  const voiceMenu = await open('index');
  await say(voiceMenu, '点击系统方案', navCall('presets'));
  console.assert(voiceMenu.data.name === '系统方案', '语音打开系统方案，不是重新排课');
  await assist(voiceMenu, '切到背部', navCall('select','背部'));
  console.assert(voiceMenu.data.context === '背部 · 3 套方案', '说类别就是确认切换');
  await say(voiceMenu, '选背部激活', navCall('select','背部激活'));
  console.assert(voiceMenu.data.name === '背部激活' && nav.length === 0, '语音选方案只到确认页');
  await say(voiceMenu, '开始这套训练', startPlan);
  console.assert(nav.pop() === '/pages/train/index' && app.globalData.plan?.name === '背部激活', '说开始才用确认页上的方案开练');
  const flow = begin(await open('train'));
  await Promise.resolve();                                           // 让模拟合成完成，开练口令进入播放器
  await assist(flow, '暂停一下', control('pause'), true);
  console.assert(flow.session.state.paused && asked?.text === heard, '明确暂停交给模型');
  await say(flow, '继续练', control('resume'));
  console.assert(!flow.session.state.paused && asked?.text === heard, '明确继续交给模型');
  await say(flow, '切换到下一个动作', control('next-exercise'));
  console.assert(flow.session.snapshot().nextBlock === 1 && asked?.text === heard, '明确换动作保留过渡休息');
  await say(flow, '退出训练', control('quit'));
  console.assert(nav.pop() === '返回', '语音退出训练只退回原页');
  app.globalData.plan = null;
  await say(voiceMenu, '返回', navCall('back'));
  console.assert(voiceMenu.data.name === '系统方案' && voiceMenu.data.context === '背部 · 3 套方案', '语音返回保留分类');
  const personal = { id: 'voice-own', name: '我的晨练', blocks: [{ slug: 'push-up', sets: 3, workSec: 20, restSec: 10 }] };
  global.wx.store.myPlans = [personal, { ...personal, id: 'voice-copy' }];
  await say(voiceMenu, '点击自拟方案', navCall('personal'));
  await say(voiceMenu, '选我的晨练', navCall('select','我的晨练'));
  console.assert(voiceMenu.data.name === '自拟方案' && spoken.join().includes('重名'), '重名不替用户猜');
  global.wx.store.myPlans = [personal];
  await say(voiceMenu, '选我的晨练', navCall('select','我的晨练'));
  console.assert(voiceMenu.data.name === '我的晨练', '打开已存的自拟方案');
  delete global.wx.store.myPlans;
  await say(voiceMenu, '回首页', navCall('home'));
  console.assert(voiceMenu.data.name === 'Rokidgym', '语音回首页');
  global.wx.exitMiniProgram = () => nav.push('退出智能体');
  await say(voiceMenu, '退出智能体', navCall('exit'));
  console.assert(nav.pop() === '退出智能体', '非跟练页明确退出调用宿主接口');
  await say(voiceMenu, '退出', navCall('exit'));
  console.assert(nav.pop() === '退出智能体' && voiceMenu.data.name === 'Rokidgym' && asked?.text === heard, '只说「退出」也是退出整个智能体（回上一层说「返回」）');
  delete global.wx.exitMiniProgram;
  heard = '打开动作库'; pick = null;
  voiceMenu.onVoiceWakeup(wake());
  console.assert(voiceMenu.data.voiceListening, '唤醒后立即显示正在听');
  voiceMenu.onHide();
  await settle();
  console.assert(!voiceMenu.data.voiceListening && nav.length === 0, '离开页面后不执行迟到的语音结果');
  voiceMenu.onShow();
  delete global.wx.store.records;

  // ---- 首页：说要练什么 → 排出来放上工作台，去排课页，念一句摘要 ----
  const home = await open('index');
  let e = await say(home, '来套二十分钟练胸的', { name: 'plan_make', args: { minutes: 20, part: '胸' } });
  console.assert(e.prevented, '叫醒事件被拦下：这句话是说给本智能体的');
  console.assert(asked && asked.text === '来套二十分钟练胸的', '模型拿到的就是听到的那句话: ' + JSON.stringify(asked));
  console.assert(asked.tools.join() === 'records_query,record_review,record_repeat,plan_make,preference,safety_pause,demo,profile,open_screen,none', '首页给模型历史查询、复盘、排课和 none: ' + asked.tools);
  console.assert(nav.pop() === '/pages/plan/index', '排完去排课页');
  console.assert(app.globalData.draft && app.globalData.draft.blocks.length > 0, '排出来的方案在工作台上');
  console.assert(spoken.length === 1 && /^胸入门，动作不够，只排到 18 分 30 秒，5 个动作/.test(spoken[0]), '念的是软件的固定句式: ' + spoken);
  console.assert(global.wx.store.memory === undefined, '没说器械，不动偏好记忆');

  // 说了器械：记进偏好记忆
  await say(home, '我在健身房，练胸', { name: 'plan_make', args: { gear: true, part: '胸' } });
  nav.pop();
  console.assert(global.wx.store.memory && global.wx.store.memory.gear === true, '说了有器械，记进偏好记忆: ' + JSON.stringify(global.wx.store.memory));
  delete global.wx.store.memory;

  // 模型没挑调用、挑了现在不能用的、参数全错的：什么都不做，说没听懂
  const before = JSON.stringify(app.globalData.draft);
  await say(home, '今天天气怎么样', null);
  console.assert(nav.length === 0 && JSON.stringify(app.globalData.draft) === before && spoken.join() === '没听懂，再说一遍。', '模型不调用：不跳页、不动草稿、说没听懂: ' + spoken);
  // 闲聊：模型不调用工具、回一句话，软件念出来，不做事
  reply = '你好，今天想练哪儿？';
  await say(home, '你好', null);
  console.assert(nav.length === 0 && JSON.stringify(app.globalData.draft) === before && spoken.join() === '你好，今天想练哪儿？', '闲聊：念模型回的那句，不跳页、不动草稿: ' + spoken);
  reply = '  第一行。\n第二行不念  ';
  await say(home, '你是谁', null);
  console.assert(spoken.join() === '第一行。', '回得啰嗦：只念第一段: ' + spoken);
  reply = '';
  await say(home, '你好', { name: 'none', args: {} });
  console.assert(nav.length === 0 && JSON.stringify(app.globalData.draft) === before && spoken.length === 0, '模型说这句话不用办：不做事，也不出声: ' + spoken);
  await say(home, '开始', { name: 'plan_start', args: {} });
  console.assert(nav.length === 0 && app.globalData.plan === null && spoken.join() === '没听懂，再说一遍。', '首页上来了开练：校验拦下: ' + spoken);
  await say(home, '暂停', { name: 'training', args: { action: 'pause' } });
  console.assert(nav.length === 0 && spoken.join() === '没听懂，再说一遍。', '首页上来了跟练的指令：校验拦下: ' + spoken);

  // 没听到：不问模型，提示重试
  await say(home, '', { name: 'plan_make', args: {} });
  console.assert(asked === null && nav.length === 0 && spoken.join() === '没听到，再说一遍。', '没听到：不问模型，提示重试');
  // 语音识别出错：不问模型
  recError = 'not-allowed';
  await say(home, '练胸', { name: 'plan_make', args: {} });
  console.assert(asked === null && nav.length === 0, '语音识别出错：不问模型、不做事');
  recError = '';
  // 模型出错：说助手用不了
  modelErr = '宿主没给配置';
  await say(home, '练胸', { name: 'plan_make', args: {} });
  console.assert(nav.length === 0 && spoken.join() === '语音助手暂时用不了。', '模型出错：不做事，说助手用不了: ' + spoken);
  modelErr = '';
  // 出过错以后还能接着用
  await say(home, '练腿', { name: 'plan_make', args: { part: '腿' } });
  console.assert(nav.pop() === '/pages/plan/index' && app.globalData.draft.part === '腿', '出过错以后下一句照常办');

  // ---- 排课页：已经在工作台上，新排的直接换上来，不跳页 ----
  const drawn = (p) => (p.data.moveRows || []).flatMap((r) => r.cards);
  const plan = await open('plan');
  console.assert(plan.draft === app.globalData.draft && plan.draft.part === '腿' && plan.data.rows.length > 0, '排课页打开，手上就是刚排的腿');
  const legMoves = [...new Set(plan.draft.blocks.map((b) => b.slug))];
  console.assert(plan.data.showOverview === true && drawn(plan).map((c) => c.id).join() === legMoves.join() && drawn(plan).every((c) => c.src.startsWith('/assets/moves/')), '语音排课进排课页先显示刚排出的腿方案动作图览');
  await say(plan, '换成十分钟拉伸', { name: 'plan_make', args: { minutes: 10, part: '拉伸' } });
  console.assert(nav.length === 0, '在排课页上重排：不跳页');
  console.assert(plan.draft === app.globalData.draft && plan.draft.part === '拉伸', '页面手上换成了新排的那份: ' + plan.draft.part);
  const stretchMoves = [...new Set(plan.draft.blocks.map((b) => b.slug))];
  console.assert(plan.data.showOverview === true && drawn(plan).map((c) => c.id).join() === stretchMoves.join() && drawn(plan).map((c) => c.id).join() !== legMoves.join(), '重排后图览立即换成新排出的拉伸动作');
  // 从图览切回「编辑方案」：保留同一份草稿和所有段，退出图览
  const draftRef = plan.draft, blockCount = plan.draft.blocks.length;
  plan.onKeyUp({ code: 'ArrowUp', preventDefault() {} });
  console.assert(plan.data.overviewRows[1].text === '编辑方案' && plan.data.overviewRows[1].border === '#40FF5E', '图览向前滑选中编辑方案');
  plan.onKeyUp({ code: 'Enter', preventDefault() {} });
  console.assert(plan.data.showOverview === false && plan.draft === draftRef && plan.draft.blocks.length === blockCount, '点编辑方案切回同一份草稿编辑，不丢段');
  // 再次语音重排回到图览，默认选中「开始跟练」单击开练
  await say(plan, '再来十分钟拉伸', { name: 'plan_make', args: { minutes: 10, part: '拉伸' } });
  console.assert(plan.data.showOverview === true && plan.data.overviewRows[0].text === '开始跟练', '再次语音排课重新显示图览，默认选中开始跟练');
  plan.onKeyUp({ code: 'Enter', preventDefault() {} });
  console.assert(nav.pop() === '/pages/train/index' && app.globalData.plan.part === '拉伸', '图览直接单击开始跟练去跟练页');
  plan.onShow();
  console.assert(plan.data.showOverview === true, '从跟练页返回不丢当前图览状态');

  // 说开始：开练手上这一套，和点「开练」一样
  await say(plan, '就照这个走吧', { name: 'plan_start', args: {} });
  console.assert(asked.tools.join() === 'records_query,record_review,plan_make,plan_start,plan_edit,plan_save,preference,safety_pause,open_screen,none', '排课页多给一个 plan_start: ' + asked.tools);
  console.assert(/plan_start/.test(asked.system), '提示里告诉模型屏幕上摆着一套');
  console.assert(nav.pop() === '/pages/train/index', '说开始：去跟练页');
  console.assert(app.globalData.plan && app.globalData.plan.part === '拉伸' && app.globalData.plan.blocks.length === plan.draft.blocks.length, '练的就是工作台上那一套');
  console.assert(spoken.length === 0, '开练不回话');
  // 手动打开已存方案或空工作台：直接进编辑页，不弹图览
  app.globalData.draft = { id: 'manual-1', name: '方案一', blocks: [{ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 }] };
  const manual = await open('plan');
  console.assert(manual.data.showOverview === false, '手动编辑已存方案直接进编辑页，不走语音总览');
  // 工作台是空的：不开练，说为什么
  app.globalData.plan = null; app.globalData.draft = null;
  const blank = await open('plan');
  console.assert(blank.data.showOverview === false, '空工作台不显示图览');
  await say(blank, '开始', { name: 'plan_start', args: {} });
  console.assert(nav.length === 0 && app.globalData.plan === null && spoken.join() === '方案里还没有动作。', '空的工作台说开始：不开练: ' + spoken);
  await say(blank, '练腿', { name: 'plan_make', args: { part: '腿' } });

  // ---- AI 排课页、动作库页：一样去排课页；动作库在挑动作的时候不接 ----
  const ai = await open('ai-plan');
  await say(ai, '练背', { name: 'plan_make', args: { part: '背' } });
  console.assert(nav.pop() === '/pages/plan/index', 'AI 排课页：排完去排课页');
  const lib = await open('library');
  await say(lib, '练腹', { name: 'plan_make', args: { part: '腹' } });
  console.assert(nav.pop() === '/pages/plan/index', '动作库页：排完去排课页');
  const picker = await open('library', { pick: '1' });
  const kept = app.globalData.draft;
  await say(picker, '练胸', { name: 'plan_make', args: { part: '胸' } });
  console.assert(asked.tools.join() === 'records_query,record_review,safety_pause,demo,open_screen,none' && app.globalData.draft === kept && nav.length === 0, '挑动作时禁用重排工具，手上的草稿不被换掉');

  // ---- 跟练页：控制用 training；做不做按会话的状态，和镜腿一样 ----
  app.globalData.plan = null;
  const train = begin(await open('train'));
  await settle();
  voiceOrder.length = 0;
  await say(train, '我去趟门口拿快递', { name: 'training', args: { action: 'pause' } });
  console.assert(voiceOrder[0] === '停播' && voiceOrder[1] === '开始收音', '语音唤醒先停跟练播报，再同步开启麦克风: ' + voiceOrder);
  console.assert(asked.tools.join() === 'records_query,record_review,plan_make,plan_save,preference,safety_pause,training,progress,encourage,adjust_sets,replace_move,open_screen,none', '跟练页给模型历史工具、排课、跟练和 none: ' + asked.tools);
  console.assert(train.session.state.paused === true, '说暂停：暂停了');
  console.assert(spoken.indexOf('已暂停') >= 0 && spoken.indexOf('现在做不了。') < 0, '暂停由会话自己念，接线不再多说: ' + spoken);
  await say(train, '暂停', { name: 'training', args: { action: 'pause' } });
  console.assert(train.session.state.paused === true && spoken.join() === '已经暂停了。', '重复暂停不恢复计时: ' + spoken);
  await say(train, '跳过', { name: 'training', args: { action: 'skip' } });
  console.assert(train.session.state.paused === true && spoken.join() === '请先继续训练。', '暂停中说跳过：不做，和镜腿一样');
  await say(train, '继续', { name: 'training', args: { action: 'resume' } });
  console.assert(train.session.state.paused === false, '说继续：继续了');
  const at = train.session.snapshot();
  await say(train, '这组不做了', { name: 'training', args: { action: 'skip' } });
  console.assert(JSON.stringify(train.session.snapshot()) !== JSON.stringify(at), '说跳过：会话往前走了');
  console.assert(global.wx.store.memory && Object.keys(global.wx.store.memory.likes || global.wx.store.memory).length > 0, '说话跳过一组也给动作扣分，和镜腿向前滑一样: ' + JSON.stringify(global.wx.store.memory));
  const mid = JSON.stringify(train.session.snapshot());
  await say(train, '这个动作好累啊', { name: 'none', args: {} });
  console.assert(JSON.stringify(train.session.snapshot()) === mid && nav.length === 0 && spoken.length === 0, '跟练中说了句闲话：会话不动，不出声: ' + spoken);
  await say(train, '打开不存在的页面', { name: 'none', args: { reason: 'cannot' } });
  console.assert(JSON.stringify(train.session.snapshot()) === mid && nav.length === 0 && spoken.join() === '现在做不了。', '跟练中要一件做不到的事：会话不动，回一句: ' + spoken);
  await say(train, '不练了', { name: 'training', args: { action: 'quit' } });
  console.assert(nav.pop() === '返回', '说退出：回上一页');

  // ---- 跟练里说「换边」「换下一个动作」：短指令也问模型；连着说一次跳一个；没有可去的目标就如实说，会话不动 ----
  app.globalData.plan = { id: 'voice-jump', name: '换动作', part: '核心', level: '入门', minutes: 10, blocks: [
    { slug: 'plank', side: 'l', sets: 2, workSec: 20, restSec: 10 }, { slug: 'plank', side: 'r', sets: 1, workSec: 20, restSec: 10 },
    { slug: 'push-up', sets: 1, workSec: 20, restSec: 10 }, { slug: 'bodyweight-squat', sets: 1, workSec: 20, restSec: 0 }] };
  const jumpPage = begin(await open('train'));
  await say(jumpPage, '换边', control('switch-side'));
  console.assert(jumpPage.session.snapshot().nextBlock === 1 && asked?.text === heard && spoken.join().includes('换边，接下来是右边'), '说换边：只换到右边；休息预告照常念出来: ' + spoken);
  await say(jumpPage, '下一个动作', control('next-exercise'));
  console.assert(jumpPage.session.snapshot().nextBlock === 2 && asked?.text === heard && spoken.join().includes('接下来是俯卧撑'), '换边的休息里说下一个动作：越过右边，去俯卧撑，预告念出来: ' + spoken);
  await say(jumpPage, '换下一个动作', control('next-exercise'));
  console.assert(jumpPage.session.snapshot().nextBlock === 3 && asked?.text === heard, '连着再说一次：再跳一个');
  await say(jumpPage, '换下一个动作', control('next-exercise'));
  console.assert(spoken.join() === '没有下一个动作了。' && jumpPage.session.snapshot().nextBlock === 3 && nav.length === 0, '目标已经是最后一个动作：不再跳，也不结束休息: ' + spoken);
  await say(jumpPage, '下一个', control('skip'));                                    // 结束休息，开始最后一个动作
  await say(jumpPage, '换下一个动作', control('next-exercise'));
  console.assert(spoken.join() === '没有下一个动作了。' && jumpPage.session.state.phase === 'work' && nav.length === 0, '最后一组也不能把换动作当成跳组而结束训练: ' + spoken);
  await say(jumpPage, '退出训练', control('quit'));
  console.assert(nav.pop() === '返回', '跳过几个动作以后照常能退出');
  const readyPage = await open('train');                                // 新的一页先数 3、2、1
  await say(readyPage, '换下一个动作', control('next-exercise'));
  console.assert(spoken.join() === '还没开始，开始后再换。' && readyPage.session.state.phase === 'ready' && readyPage.session.snapshot().nextBlock === null, '准备倒计时里说换：会话不动，如实说还没开始: ' + spoken);
  begin(readyPage);
  await say(readyPage, '下一个', control('skip'));
  console.assert(readyPage.session.snapshot().phase === 'rest' && readyPage.session.snapshot().nextBlock === null && asked?.text === heard, '只说「下一个」照旧是跳过这一组，不是换动作');
  await say(readyPage, '返回', navCall('back'));
  console.assert(nav.pop() === '返回' && asked?.text === heard, '跟练中说「返回」只退回上一页');
  const exitPage = begin(await open('train'));
  await say(exitPage, '下一个', control('skip'));                                   // 有一组结束，休息用时要在退出前补存
  exitPage.say(exitPage.session.tick(exitPage.session.state.lastTick + 2000));
  const exitSeconds = exitPage.session.outcome().seconds;
  global.wx.exitMiniProgram = () => {
    console.assert(global.wx.store.records?.some((r) => r.at === exitPage.at && r.seconds === exitSeconds), '退出整个智能体前已补存这次跟练的最新用时');
    nav.push('退出智能体');
  };
  await say(exitPage, '退出', navCall('exit'));
  console.assert(nav.pop() === '退出智能体' && nav.length === 0 && asked?.text === heard, '跟练中说「退出」关闭整个智能体，不退上一页');
  delete global.wx.exitMiniProgram;

  // ---- 跟练中说换一套：结束这一次、存记录，就在跟练页开练新的那一套 ----
  app.globalData.plan = { id: 'p', name: '腿中等', part: '腿', level: '中等', minutes: 20, blocks: train.plan.blocks };
  delete global.wx.store.records;
  const train2 = begin(await open('train'));
  train2.session.skip(); train2.apply();                              // 跳过一组：有一组结束了，这一次就有训练记录
  const at2 = train2.at;
  await say(train2, '等一下', { name: 'training', args: { action: 'pause' } });
  await say(train2, '换一个轻松的', { name: 'plan_make', args: { change: 'easier' } });
  console.assert(/腿中等，20 分钟/.test(asked.system), '提示里告诉模型正在练的是哪一套');
  console.assert(train2.plan.level === '中等' && spoken.join().includes('确认换课'), '确认以前仍保留原来那套');
  const confirmSwap = async () => {
    spoken.length = 0; heard = '确认换课'; pick = null;
    pick = {name:'confirm_swap',args:{accept:true}};
    train2.onVoiceWakeup(wake()); await settle();
  };
  await confirmSwap();
  console.assert(nav.length === 0, '不跳页也不退回：就在跟练页换（跟练页是最底下那一页时也一样）: ' + nav);
  console.assert(train2.plan.part === '腿' && train2.plan.level === '入门' && app.globalData.plan === train2.plan, '换上的是同一个部位降一档，也是现在要练的那套: ' + train2.plan.part + train2.plan.level);
  console.assert(app.globalData.draft === null, '工作台上那份拿去练了，不留着');
  const snap2 = train2.session.snapshot();
  console.assert(snap2.phase === 'ready' && !snap2.paused && !snap2.done && train2.data.readyCls === 'ready', '新的一套从准备倒计时开始，不带着上一套的暂停');
  console.assert(spoken.some((text) => /^腿入门/.test(text)), '保留新一套的对话摘要: ' + spoken);
  const recs = global.wx.store.records || [];
  console.assert(recs.length === 1 && recs[0].at === at2 && train2.at !== undefined, '没练完的那一次留在训练记录里: ' + JSON.stringify(recs.map((r) => r.at)));
  begin(train2);
  train2.session.skip(); train2.apply();
  console.assert((global.wx.store.records || []).length === 2, '新的一套是另一条训练记录，不盖掉上一条');
  await say(train2, '我要练胸', { name: 'plan_make', args: { part: '胸' } });
  await confirmSwap();
  console.assert(train2.plan.part === '胸' && nav.length === 0, '接着再换一套也行: ' + train2.plan.part);
  await say(train2, '不练了', { name: 'training', args: { action: 'quit' } });
  console.assert(nav.pop() === '返回', '换过以后说退出：照常回上一页');

  // 完成过的真实会话记录，从每个页面的唤醒入口走到历史查询和固定播报。
  const history = await open('history');
  const beforeQuery = JSON.stringify(global.wx.store), heldDraft = app.globalData.draft;
  const beforeSession = JSON.stringify(train2.session.snapshot());
  let historyReply = '';
  for (const p of [home, ai, lib, plan, train2, history, picker]) {
    const event = await say(p, '上次练了什么', { name: 'records_query', args: { scope: 'last' } });
    console.assert(event.prevented && asked.tools.includes('records_query') && asked.tools.includes('record_review'), '各页面唤醒都提供历史工具');
    console.assert(spoken.length === 1 && spoken[0].startsWith('最近一次是'), '本机真实跟练记录经统一链路播报: ' + spoken);
    if (!historyReply) historyReply = spoken[0];
    console.assert(spoken[0] === historyReply && nav.length === 0, '同一历史问题跨页面结果一致、不跳页');
  }
  await say(history, '复盘上次训练', { name: 'record_review', args: {} });
  console.assert(spoken.length === 1 && spoken[0].includes('共') && spoken[0].includes('用时'), '历史页复盘走真实存储与播报');
  console.assert(JSON.stringify(global.wx.store) === beforeQuery && app.globalData.draft === heldDraft && JSON.stringify(train2.session.snapshot()) === beforeSession, '历史功能不写数据、不换草稿、不操作训练会话');
  const savedRecords = global.wx.store.records;
  delete global.wx.store.records;
  await say(home, '今天练了几次', { name: 'records_query', args: { scope: 'today' } });
  console.assert(spoken.join() === '这段时间还没有训练记录。', '无记录时说明没有数据');
  global.wx.store.records = savedRecords;

  global.setInterval = real.si; global.clearInterval = real.ci; console.log = real.log;
  console.done('agent.test.js');
})();
