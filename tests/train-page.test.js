require('./tap.js');
// 跟练页的页面测试：node tests/train-page.test.js
// 规则在 rules/session.js 和 rules/train-view.js 里测；这里测页面本身接得对不对：
// 定时器只起一个、按键分发给会话、退出，以及偏好记忆的三个时机（开练、练完、训练中跳过）。
// 页面放到假的平台（wx / getApp）、假的时钟和假的定时器上真跑。界面长什么样只能在模拟器里看。
// 动作库是 2026-12-04 小陈定的新清单。分两段：先用出厂方案「全身入门」（6 个有氧动作都有动画）走完一遍，
// 再用一套带臀桥（有动画）和坐姿夹胸（还没出图）的方案验示范小人的接线（图名、一轮多长、暂停停住、没有动画留空）。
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
  const page = await open();                                       // 没带方案进来：用出厂的「全身入门」（6 个动作 × 2 组，共 9 分钟）

  // ---- 打开：记一次开练（部位、时长，还没练完）；一进来是第一组 ----
  console.assert(mem() && mem().sessions.length === 1 && mem().sessions[0].part === '全身' && mem().sessions[0].minutes === 9 && mem().sessions[0].done === false, '开练就记一笔：部位、时长，还没练完: ' + JSON.stringify(mem() && mem().sessions[0]));
  console.assert(page.data.title === '开合跳' && page.data.phaseLabel === '训练' && page.data.timerText === '00:30' && page.data.spriteCls === 'sprite sprite-1400' && page.data.spriteStyle === 'background-image:url(/assets/kf-jumping-jack.png)', '一进来是第一组，开合跳的小人在动（有氧动作一轮 1.4 秒，比别的动作快）: ' + page.data.title + ' ' + page.data.timerText + ' ' + page.data.spriteStyle);
  console.assert(typeof timer === 'function', '定时器在跑');
  page.onShow(); page.onReady();
  console.assert(typeof timer === 'function' && mem().sessions.length === 1, '回来刷新不重开定时器、不重复记账');

  // ---- 训练中向前滑 = 跳过这一组：这个动作扣一分 ----
  let e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.phaseLabel === '休息' && page.data.title === '下一组：开合跳' && mem().signals.length === 1 && mem().signals[0].slug === 'jumping-jack' && mem().signals[0].delta === -1, '训练中向前滑 = 跳过这一组，开合跳扣一分；休息时第一行写「下一组：开合跳」（同一个动作再来一组，不和换动作的写法混在一起）: ' + page.data.title + ' ' + JSON.stringify(mem().signals));
  // ---- 休息中向前滑 = 跳过休息：不扣分 ----
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.phaseLabel === '训练' && mem().signals.length === 1, '休息中向前滑 = 跳过休息，不扣分');

  // ---- 暂停：暂停时按键没反应，也不扣分 ----
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '已暂停' && page.data.spriteCls === 'sprite', '单击暂停，小人停住');
  e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.title === '已暂停' && mem().signals.length === 1, '暂停时向前滑没反应，不扣分');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '开合跳' && page.data.spriteCls === 'sprite sprite-1400', '单击继续，小人重新动');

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

  // ---- 带着方案进来：臀桥有动画（图名 kf-hip-thrust，一轮 2.4 秒），坐姿夹胸没有 ----
  app.globalData.plan = { id: 't', name: '测试', part: '腿', level: '入门', blocks: [{ slug: 'hip-thrust', sets: 2, workSec: 30, restSec: 15 }, { slug: 'machine-chest-fly', sets: 1, workSec: 30, restSec: 0 }] };
  const anim = await open();
  console.assert(anim.data.title === '臀桥' && anim.data.spriteCls === 'sprite sprite-2400' && anim.data.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '有动画的动作：小人在动，图按动作库里的图名取: ' + JSON.stringify([anim.data.spriteCls, anim.data.spriteStyle]));
  console.assert(mem().sessions.length === 3 && mem().sessions[2].part === '腿' && mem().sessions[2].minutes === 2, '记的是这套方案的部位和时长（2×45 秒 + 30 秒 = 2 分钟）: ' + JSON.stringify(mem().sessions[2]));
  anim.onKeyUp(key('Enter'));
  console.assert(anim.data.title === '已暂停' && anim.data.spriteCls === 'sprite' && anim.data.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '单击暂停，小人停住（图还在，只是不带让它动起来的样式名）: ' + anim.data.spriteCls);
  anim.onKeyUp(key('Enter'));
  console.assert(anim.data.title === '臀桥' && anim.data.spriteCls === 'sprite sprite-2400', '单击继续，小人重新动');
  anim.onKeyUp(key('ArrowUp')); anim.onKeyUp(key('ArrowUp'));      // 跳过第 1 组、跳过休息 → 第 2 组
  anim.onKeyUp(key('ArrowUp'));                                    // 跳过第 2 组 → 换动作的休息
  console.assert(anim.data.phaseLabel === '休息' && anim.data.title === '下一个：坐姿夹胸' && anim.data.spriteCls === 'sprite hidden' && anim.data.spriteStyle === '', '换动作的休息：下一个是坐姿夹胸，它没有动画，那一块留空: ' + anim.data.title);
  anim.onKeyUp(key('ArrowUp'));
  console.assert(anim.data.title === '坐姿夹胸' && anim.data.spriteCls === 'sprite hidden', '开始坐姿夹胸：没有动画，照样留空');
  console.assert(mem().signals.length === 3 && mem().signals[1].slug === 'hip-thrust' && mem().signals[2].slug === 'hip-thrust', '跳过的两组臀桥各扣一分（跳过休息不扣；前面开合跳那一笔还在）: ' + JSON.stringify(mem().signals));

  // ---- 单侧的动作：方案里左边、右边各一段。左边时倒计时上方写「训练 · 左」、小人是左边那张图；换到右边，字和图都换 ----
  app.globalData.plan = { id: 'u', name: '测试', part: '拉伸', level: '放松', blocks: [{ slug: 'neck-side-stretch', side: 'l', sets: 1, workSec: 30, restSec: 15 }, { slug: 'neck-side-stretch', side: 'r', sets: 1, workSec: 30, restSec: 0 }] };
  const uni = await open();
  console.assert(uni.data.phaseLabel === '训练 · 左' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch.png)' && uni.data.spriteCls === 'sprite sprite-1600', '左边那一段: ' + JSON.stringify([uni.data.phaseLabel, uni.data.spriteStyle]));
  uni.onKeyUp(key('ArrowUp'));                     // 跳过左边这一组 → 换边的休息
  console.assert(uni.data.phaseLabel === '休息 · 右' && uni.data.title === '换边：颈部侧向拉伸' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch-r.png)', '换边的休息：第一行写「换边」、倒计时上方写「休息 · 右」，小人先换成右边的镜像图: ' + JSON.stringify([uni.data.title, uni.data.phaseLabel, uni.data.spriteStyle]));
  uni.onKeyUp(key('ArrowUp'));                     // 跳过休息 → 右边
  console.assert(uni.data.phaseLabel === '训练 · 右' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch-r.png)', '右边那一段: ' + uni.data.phaseLabel);
  uni.onKeyUp(key('ArrowUp'));                     // 跳过右边 = 最后一组，直接完成
  console.assert(uni.data.title === '训练完成' && uni.data.metaText === '共 2 组 · 1 分钟', '两边各一组，共 2 组（30 + 休 15 + 30 = 75 秒，约 1 分钟）: ' + uni.data.metaText);
  console.assert(mem().signals.length === 5 && mem().signals.slice(-2).every((g) => g.slug === 'neck-side-stretch' && g.delta === -1), '两边各跳了一组：各扣一分，记在同一个动作上');

  Date.now = real.now; global.setInterval = real.si; global.clearInterval = real.ci;
  console.done('train-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
