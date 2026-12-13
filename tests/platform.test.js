require('./tap.js');
// 平台接口在假的平台（wx / getApp）上的行为。页面只通过这些函数存取和传状态，所以这里验证的是：
// 存了能读到、没存时得到安全的空值、沿用的存储键没变（老用户的数据不丢）、页面间传的是同一个对象。
global.wx = {
  store: {},
  getStorageSync: (k) => global.wx.store[k],
  setStorageSync: (k, v) => { global.wx.store[k] = v; },
};
// 平台的 App 实例是常驻的：每次 getApp() 必须返回同一个对象，否则页面间传不了状态
const app = { globalData: {} };
global.getApp = () => app;
const storage = require('../platform/storage.js');
const appstate = require('../platform/appstate.js');

// ---- storage：本机存储 ----
console.assert(JSON.stringify(storage.loadPlans()) === '[]', '没存过方案时读到空列表');
const keep = { slug: 'overhead-triceps-extension', sets: 2, workSec: 25, restSec: 10 };
const keepRight = { slug: 'neck-side-stretch', sets: 1, workSec: 20, restSec: 5, side: 'r' };
const removed = { slug: 'skull-crusher', sets: 3, workSec: 40, restSec: 20 };
storage.savePlans([{ id: 'a', name: '旧方案', blocks: [keep, removed, keepRight] }, { id: 'b', blocks: [removed] }]);
const saved = JSON.stringify(global.wx.store.myPlans);
console.assert(JSON.stringify(storage.loadPlans()) === JSON.stringify([{ id: 'a', name: '旧方案', blocks: [keep, keepRight] }]), '读旧方案时跳过已移除的动作，不列空方案，保留其余动作的参数和顺序');
console.assert(global.wx.store.myPlans[0].id === 'a' && JSON.stringify(global.wx.store.myPlans) === saved, '方案沿用 myPlans 键，读的时候不改原数据');

console.assert(storage.hintSeen('index') === 0, '提示次数从 0 开始');
storage.bumpHint('index'); storage.bumpHint('index');
console.assert(storage.hintSeen('index') === 2, '提示次数每记一次加 1');
console.assert(storage.hintSeen('train') === 0, '每个页面的提示次数各算各的');
console.assert(global.wx.store['hint.index'] === 2, '提示次数存在本机的 hint.<页面> 键下（沿用旧键）');

storage.writeLocal('k', 'v');
console.assert(storage.readLocal('k') === 'v', '本机键值写了就能读');
console.assert(storage.readLocal('nope') === undefined, '没写过的本机键值读不到');

// ---- appstate：页面间共享的状态 ----
console.assert(appstate.currentDraft() === null && appstate.currentPlan() === null, '没设置时草稿和当前方案都是 null');
const draft = { id: 'd', blocks: [] }, plan = { id: 'p', blocks: [] };
appstate.setCurrentDraft(draft); appstate.setCurrentPlan(plan);
console.assert(appstate.currentDraft() === draft && appstate.currentPlan() === plan, '设置后取回的是同一个对象（排课页改草稿，首页看到的就是改过的）');
appstate.setCurrentDraft(null);
console.assert(appstate.currentDraft() === null, '清空草稿后是 null');
console.assert(appstate.takeOpenPath() === null, '没设置时没有要让首页打开的层');
appstate.setOpenPath(['plans', 'personal']);
console.assert(JSON.stringify(appstate.takeOpenPath()) === '["plans","personal"]' && appstate.takeOpenPath() === null, '设置了以后取到那一层，只取一次（AI 排课的结果加入自拟方案以后回首页）');


// ---- speech：环境里没有语音合成时不能把页面弄崩 ----
// 模拟器或某些设备上可能没有 SpeechSynthesisUtterance。跟练页每次刷新都会调 speak，
// 它一抛错，倒计时就停在第一秒（2026-12-02 模拟器里实测：屏幕停在 00:30 不动）。
delete global.speechSynthesis; delete global.SpeechSynthesisUtterance;
const speech = require('../platform/speech.js');
let threw = false;
try { speech.speak('第1组'); speech.speak('5', true); speech.stop(); } catch (e) { threw = true; }
console.assert(threw === false, '没有语音合成环境时，speak 和 stop 什么都不做，不抛错');

// 有语音合成时：建一句话，设好中文和语速，按模式播
const spoken = [];
global.speechSynthesis = { speak: (u, mode) => spoken.push([u.text, mode, u.lang, u.rate]), cancel: () => spoken.push(['cancel']) };
global.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
speech.speak('第1组，开合跳'); speech.speak('5', true); speech.stop();
console.assert(spoken.length === 3, '两次 speak 一次 cancel 都调到了平台: ' + JSON.stringify(spoken));
console.assert(spoken[0][1] === 'enqueue' && spoken[1][1] === 'immediate', '预告排队，读数插队');
console.assert(spoken[0][2] === 'zh-CN' && spoken[0][3] === 1.3, '语音设成中文、语速 1.3: ' + JSON.stringify(spoken[0]));

// 没有流式合成（synthesize / SpeechAudioPlayer）时，跟练播报退回普通 speak，不能一声不响
spoken.length = 0;
const training = speech.createTrainingSpeech();
training.play([{ type: 'start', text: '开始' }, { type: 'announce', text: '第1组，波比跳，20秒。' }]);
console.assert(spoken.length === 1 && spoken[0][0] === '开始', '跟练播报走普通语音（眼镜上验证过能出声）: ' + JSON.stringify(spoken));
training.stop();

// ---- 偏好记忆：一张表，存在本机 ----
console.assert(storage.loadMemory() === null, '没存过记忆时读到 null（规则层会当成一张空表）');
storage.saveMemory({ signals: [{ at: 1, slug: 'push-up', delta: -1 }], level: null, gear: true, exclude: { jump: false, lunge: false, slugs: [] } });
console.assert(storage.loadMemory().gear === true && storage.loadMemory().signals[0].slug === 'push-up', '存了记忆就能读到，套在里面内容也在');
console.assert(global.wx.store.memory.signals[0].slug === 'push-up', '记忆存在本机的 memory 键下');

// ---- 训练记录：一张列表，存在本机 ----
console.assert(JSON.stringify(storage.loadRecords()) === '[]', '没存过训练记录时读到空列表');
storage.saveRecord({ at: 1, results: ['fn'] }); storage.saveRecord({ at: 2, results: ['f'] });
storage.saveRecord({ at: 1, results: ['ff'] });                            // 同一次跟练又存了一次
console.assert(storage.loadRecords().length === 2 && storage.loadRecords()[0].results[0] === 'ff' && storage.loadRecords()[1].at === 2, '同一个开练时刻覆盖旧的，新的在后: ' + JSON.stringify(storage.loadRecords()));
console.assert(global.wx.store.records.length === 2, '训练记录存在本机的 records 键下');
for (let i = 3; i <= 60; i++) storage.saveRecord({ at: i, results: ['f'] });
console.assert(storage.loadRecords().length === 50 && storage.loadRecords()[0].at === 11 && storage.loadRecords()[49].at === 60, '只留最近 50 条');
storage.removeRecord(60); storage.removeRecord(999);
console.assert(storage.loadRecords().length === 49 && storage.loadRecords()[48].at === 59, '删一条；没有这条就不动');

console.done('platform.test.js');
