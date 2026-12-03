require('./tap.js');
// 跟练页的页面测试：node tests/train-page.test.js
// 规则在 rules/session.js 和 rules/train-view.js 里测；这里测页面本身接得对不对：
// 定时器只起一个、按键分发给会话、退出，以及偏好记忆的三个时机（开练、练完、训练中跳过）。
// 页面放到假的平台（wx / getApp）、假的时钟和假的定时器上真跑。界面长什么样只能在模拟器里看。
const { loadPage } = require('./page.js');

let now = 1000000, timer = null;                                   // 假的时钟；假的定时器只记下回调
const real = { now: Date.now, si: global.setInterval, ci: global.clearInterval };
Date.now = () => now;
global.setInterval = (fn, ms) => { timer = fn; return 't1'; };
global.clearInterval = (id) => { if (id === 't1') timer = null; };
global.wx = {
  store: {},
  getStorageSync: (k) => global.wx.store[k],
  setStorageSync: (k, v) => { global.wx.store[k] = JSON.parse(JSON.stringify(v)); },   // 存进去的是一份拷贝，和真平台一样
  back: 0,
  navigateBack() { global.wx.back++; },
};
const app = { globalData: { plan: null, draft: null } };
global.getApp = () => app;

(async () => {
  const open = async () => {
    const p = Object.assign({}, await loadPage('train'));
    p.data = { ...p.data };
    p.setData = (o) => Object.assign(p.data, o);
    p.onLoad(); p.onShow(); p.onReady();
    return p;
  };
  const mem = () => global.wx.store.memory;
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const page = await open();

  // ---- 打开：记一次开练（部位、时长，还没练完）；一进来是第一组 ----
  console.assert(mem() && mem().sessions.length === 1 && mem().sessions[0].part === '全身' && mem().sessions[0].minutes === 5 && mem().sessions[0].done === false, '开练就记一笔：部位、时长，还没练完: ' + JSON.stringify(mem() && mem().sessions[0]));
  console.assert(page.data.title === '开合跳' && page.data.phaseLabel === '训练' && page.data.timerText === '00:30' && page.data.spriteCls === 'sprite sprite-900', '一进来是第一组，小人在动: ' + page.data.title + ' ' + page.data.timerText);
  console.assert(typeof timer === 'function', '定时器在跑');
  page.onShow(); page.onReady();
  console.assert(typeof timer === 'function' && mem().sessions.length === 1, '回来刷新不重开定时器、不重复记账');

  // ---- 训练中向前滑 = 跳过这一组：这个动作扣一分 ----
  let e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.phaseLabel === '休息' && mem().signals.length === 1 && mem().signals[0].slug === 'cardio-jumping-jacks' && mem().signals[0].delta === -1, '训练中向前滑 = 跳过这一组，开合跳扣一分: ' + JSON.stringify(mem().signals));
  // ---- 休息中向前滑 = 跳过休息：不扣分 ----
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.phaseLabel === '训练' && mem().signals.length === 1, '休息中向前滑 = 跳过休息，不扣分');

  // ---- 暂停：小人停住；暂停时按键没反应，也不扣分 ----
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '已暂停' && page.data.spriteCls === 'sprite', '单击暂停，小人停住: ' + page.data.spriteCls);
  e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.title === '已暂停' && mem().signals.length === 1, '暂停时向前滑没反应，不扣分');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '开合跳' && page.data.spriteCls === 'sprite sprite-900', '单击继续，小人重新动');

  // ---- 时间过去，练完：那一笔记成练完，不多记 ----
  now += 10 * 60 * 1000;
  timer();                                                         // 定时器到点：把欠的时间一次结清，一直走到练完
  console.assert(page.data.title === '训练完成' && mem().sessions.length === 1 && mem().sessions[0].done === true, '练完：把那一笔记成练完，不多记: ' + JSON.stringify(mem().sessions));
  console.assert(page.data.spriteCls === 'sprite hidden' && page.data.showTimer === false, '做完没有小人、没有倒计时');
  timer(); timer();
  console.assert(mem().sessions[0].done === true && mem().sessions.length === 1, '练完以后定时器再走也不重复记账');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.back === 1, '做完以后单击 = 返回');

  // ---- 再开一页：再记一笔，上一笔还在 ----
  const again = await open();
  console.assert(mem().sessions.length === 2 && mem().sessions[1].done === false && mem().sessions[0].done === true, '再开一次跟练页，再记一笔');
  const e2 = key('Backspace'); again.onKeyUp(e2);
  console.assert(e2.prevented && global.wx.back === 2, '双击退出');

  Date.now = real.now; global.setInterval = real.si; global.clearInterval = real.ci;
  console.done('train-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
