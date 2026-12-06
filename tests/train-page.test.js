require('./tap.js');
// 跟练页的页面测试：node tests/train-page.test.js
// 规则在 rules/session.js 和 rules/train-view.js 里测；这里测页面本身接得对不对：
// 定时器只起一个、按键分发给会话、退出；训练记录什么时候存（一组结束、练完、退出、卸载）；训练中跳过给动作扣分。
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
  const recs = () => global.wx.store.records || [];
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const page = await open();
  const AT = now;                                                    // 这一次的开练时刻

  // ---- 打开：一进来是第一组；还没有哪一组结束，不留训练记录，也不往偏好记忆里记 ----
  console.assert(recs().length === 0 && mem() === undefined, '刚开练：没有训练记录，偏好记忆也没动: ' + JSON.stringify([recs(), mem()]));
  console.assert(page.data.title === '开合跳' && page.data.phaseLabel === '训练' && page.data.timerText === '00:30' && page.data.spriteCls === 'sprite sprite-900' && page.data.showSummary === false, '一进来是第一组，小人在动，没有小结: ' + page.data.title + ' ' + page.data.timerText);
  console.assert(typeof timer === 'function', '定时器在跑');
  page.onShow(); page.onReady();
  console.assert(typeof timer === 'function' && recs().length === 0, '回来刷新不重开定时器、不多记');

  // ---- 训练中向前滑 = 跳过这一组：这个动作扣一分；这一组结束了（未做满），训练记录有了 ----
  let e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.phaseLabel === '休息' && mem().signals.length === 1 && mem().signals[0].slug === 'cardio-jumping-jacks' && mem().signals[0].delta === -1, '训练中向前滑 = 跳过这一组，开合跳扣一分: ' + JSON.stringify(mem().signals));
  console.assert(mem().sessions === undefined, '偏好记忆里不再有开练流水');
  console.assert(recs().length === 1 && recs()[0].at === AT && recs()[0].results.join(' ') === 'pn nn nn' && recs()[0].finished === false, '第一组一结束就存一条训练记录：未做满，其余没做: ' + JSON.stringify(recs()[0] && recs()[0].results));
  console.assert(recs()[0].plan.id === 'cell-全身-入门' && recs()[0].plan.blocks[0].name === '开合跳' && recs()[0].plan.blocks[0].part === '全身' && recs()[0].plan.blocks[0].sets === 2, '记录里带着方案当时的样子，连动作的名称和部位: ' + JSON.stringify(recs()[0].plan.blocks[0]));
  // ---- 休息中向前滑 = 跳过休息：不扣分 ----
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.phaseLabel === '训练' && mem().signals.length === 1 && recs().length === 1, '休息中向前滑 = 跳过休息，不扣分；还是同一条记录');

  // ---- 暂停：小人停住；暂停时按键没反应，也不扣分 ----
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '已暂停' && page.data.spriteCls === 'sprite', '单击暂停，小人停住: ' + page.data.spriteCls);
  e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.title === '已暂停' && mem().signals.length === 1, '暂停时向前滑没反应，不扣分');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '开合跳' && page.data.spriteCls === 'sprite sprite-900', '单击继续，小人重新动');

  // ---- 做满一组：同一条记录跟着变 ----
  now += 30 * 1000; timer();
  console.assert(page.data.phaseLabel === '休息' && recs().length === 1 && recs()[0].results.join(' ') === 'pf nn nn', '第 2 组做满：同一条记录更新，不多出一条: ' + JSON.stringify(recs()[0].results));

  // ---- 时间过去，练完：记录写成走到了最后；屏幕换成三行小结 ----
  now += 10 * 60 * 1000;
  timer();                                                         // 定时器到点：把欠的时间一次结清，一直走到练完
  console.assert(recs().length === 1 && recs()[0].finished === true && recs()[0].results.join(' ') === 'pf ff ff' && recs()[0].seconds === 210, '练完：还是那一条，走到了最后，补算走完的都是做满，用了 210 秒（做了 5 组各 30 秒，中间休息 4 次各 15 秒）: ' + JSON.stringify(recs()[0]));
  console.assert(page.data.title === '训练完成' && page.data.showSummary === true && page.data.sumSets === '做满 5 组 / 共 6 组' && page.data.sumTime === '用时 3 分 30 秒' && page.data.sumFocus === '训练重点：全身' && page.data.showFocus === true && page.data.metaText === '', '练完显示三行小结: ' + JSON.stringify([page.data.sumSets, page.data.sumTime, page.data.sumFocus]));
  console.assert(page.data.spriteCls === 'sprite hidden' && page.data.showTimer === false, '做完没有小人、没有倒计时');
  const stored = JSON.stringify(recs());
  timer(); timer();
  console.assert(JSON.stringify(recs()) === stored, '练完以后定时器再走也不改记录');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.back === 1 && recs().length === 1 && recs()[0].seconds === 210, '做完以后单击 = 返回；记录还是那一条');
  page.onUnload();
  console.assert(JSON.stringify(recs()) === stored, '页面卸载时不重复记');

  // ---- 再开一页，一组都没结束就双击退出：不留记录 ----
  now += 1000;
  const again = await open();
  now += 10 * 1000; timer();
  const e2 = key('Backspace'); again.onKeyUp(e2);
  again.onUnload();
  console.assert(e2.prevented && global.wx.back === 2 && recs().length === 1, '一组都没结束就退出：等于没发生，不多出记录');

  // ---- 再开一页，做满第一组后在休息里退出：多一条未完成的记录，用时记到退出那一刻 ----
  now += 1000;
  const third = await open();
  now += 30 * 1000; timer();
  now += 5 * 1000; timer();
  third.onKeyUp(key('Backspace'));
  console.assert(recs().length === 2 && recs()[1].results.join(' ') === 'fn nn nn' && recs()[1].finished === false && recs()[1].seconds === 35 && recs()[0].finished === true, '做满一组后退出：多一条未完成的记录，上一条不变: ' + JSON.stringify(recs()[1]));
  third.onUnload();
  console.assert(recs().length === 2 && recs()[1].seconds === 35, '退出后页面卸载，不重复记');

  // ---- 不经过双击、直接被系统收走（只触发卸载）：最后一次也存上 ----
  now += 1000;
  const fourth = await open();
  now += 30 * 1000; timer();
  now += 20 * 1000; timer();                                        // 休息 15 秒走完，第 2 组做了 5 秒
  fourth.onUnload();
  console.assert(recs().length === 3 && recs()[2].results.join(' ') === 'fp nn nn' && recs()[2].seconds === 50, '被收走时正在做的那一组记成未做满，用时存到那一刻: ' + JSON.stringify(recs()[2]));

  Date.now = real.now; global.setInterval = real.si; global.clearInterval = real.ci;
  console.done('train-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
