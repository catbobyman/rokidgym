require('./tap.js');
// 跟练页的页面测试：node tests/train-page.test.js
// 规则在 rules/session.js 和 rules/train-view.js 里测；这里测页面本身接得对不对：
// 定时器只起一个、按键分发给会话、退出；训练记录什么时候存（一组结束、练完、退出、卸载）；训练中跳过给动作扣分。
// 页面放到假的平台（wx / getApp）、假的时钟和假的定时器上真跑。界面长什么样只能在模拟器里看。
// 动作库是 2026-12-04 小陈定的新清单。分两段：先用出厂方案「全身入门」（6 个有氧动作都有动画）走完一遍，
// 再用一套带臀桥（有动画）和一个没有动画的测试动作（临时加进动作库的，出多少张图都不会有动画）的方案验示范小人的接线（图名、一轮多长、暂停停住、没有动画留空）。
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
  const page = await open();                                       // 没带方案进来：用出厂的「全身入门」（6 个动作 × 2 组，共 9 分钟）
  const AT = now;                                                    // 这一次的开练时刻

  // ---- 打开：一进来是第一组；还没有哪一组结束，不留训练记录，也不往偏好记忆里记 ----
  console.assert(recs().length === 0 && mem() === undefined, '刚开练：没有训练记录，偏好记忆也没动: ' + JSON.stringify([recs(), mem()]));
  console.assert(page.data.title === '开合跳' && page.data.phaseLabel === '训练' && page.data.timerText === '00:30' && page.data.spriteCls === 'sprite sprite-1400' && page.data.spriteStyle === 'background-image:url(/assets/kf-jumping-jack.png)' && page.data.showSummary === false, '一进来是第一组，开合跳的小人在动（有氧动作一轮 1.4 秒，比别的动作快），没有小结: ' + page.data.title + ' ' + page.data.timerText);
  console.assert(typeof timer === 'function', '定时器在跑');
  page.onShow(); page.onReady();
  console.assert(typeof timer === 'function' && recs().length === 0, '回来刷新不重开定时器、不多记');

  // ---- 训练中向前滑 = 跳过这一组：这个动作扣一分；这一组结束了（未做满），训练记录有了 ----
  let e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.phaseLabel === '休息' && page.data.title === '下一组：开合跳' && mem().signals.length === 1 && mem().signals[0].slug === 'jumping-jack' && mem().signals[0].delta === -1, '训练中向前滑 = 跳过这一组，开合跳扣一分；休息时第一行写「下一组：开合跳」（同一个动作再来一组，不和换动作的写法混在一起）: ' + page.data.title + ' ' + JSON.stringify(mem().signals));
  console.assert(mem().sessions === undefined, '偏好记忆里不再有开练流水');
  console.assert(recs().length === 1 && recs()[0].at === AT && recs()[0].results.join(' ') === 'pn nn nn nn nn nn' && recs()[0].finished === false, '第一组一结束就存一条训练记录：未做满，其余没做: ' + JSON.stringify(recs()[0] && recs()[0].results));
  console.assert(recs()[0].plan.id === 'cell-全身-入门' && recs()[0].plan.blocks[0].name === '开合跳' && recs()[0].plan.blocks[0].part === '全身' && recs()[0].plan.blocks[0].sets === 2, '记录里带着方案当时的样子，连动作的名称和部位: ' + JSON.stringify(recs()[0].plan.blocks[0]));
  // ---- 休息中向前滑 = 跳过休息：不扣分 ----
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.phaseLabel === '训练' && mem().signals.length === 1 && recs().length === 1, '休息中向前滑 = 跳过休息，不扣分；还是同一条记录');

  // ---- 暂停：暂停时按键没反应，也不扣分 ----
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '已暂停' && page.data.spriteCls === 'sprite', '单击暂停，小人停住');
  e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.title === '已暂停' && mem().signals.length === 1, '暂停时向前滑没反应，不扣分');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '开合跳' && page.data.spriteCls === 'sprite sprite-1400', '单击继续，小人重新动');

  // ---- 做满一组：同一条记录跟着变 ----
  now += 30 * 1000; timer();
  console.assert(page.data.phaseLabel === '休息' && recs().length === 1 && recs()[0].results.join(' ') === 'pf nn nn nn nn nn', '第 2 组做满：同一条记录更新，不多出一条: ' + JSON.stringify(recs()[0].results));

  // ---- 时间过去，练完：记录写成走到了最后；屏幕换成三行小结 ----
  now += 10 * 60 * 1000;
  timer();                                                         // 定时器到点：把欠的时间一次结清，一直走到练完
  console.assert(recs().length === 1 && recs()[0].finished === true && recs()[0].results.join(' ') === 'pf ff ff ff ff ff' && recs()[0].seconds === 480, '练完：还是那一条，走到了最后，补算走完的都是做满，用了 480 秒（做了 11 组各 30 秒，中间休息 10 次各 15 秒）: ' + JSON.stringify(recs()[0]));
  console.assert(page.data.title === '训练完成' && page.data.showSummary === true && page.data.sumSets === '做满 11 组 / 共 12 组' && page.data.sumTime === '用时 8 分 0 秒' && page.data.sumFocus === '训练重点：全身' && page.data.showFocus === true && page.data.metaText === '', '练完显示三行小结: ' + JSON.stringify([page.data.sumSets, page.data.sumTime, page.data.sumFocus]));
  console.assert(page.data.spriteCls === 'sprite hidden' && page.data.showTimer === false, '做完没有小人、没有倒计时');
  const stored = JSON.stringify(recs());
  timer(); timer();
  console.assert(JSON.stringify(recs()) === stored, '练完以后定时器再走也不改记录');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.back === 1 && recs().length === 1 && recs()[0].seconds === 480, '做完以后单击 = 返回；记录还是那一条');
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
  console.assert(recs().length === 2 && recs()[1].results.join(' ') === 'fn nn nn nn nn nn' && recs()[1].finished === false && recs()[1].seconds === 35 && recs()[0].finished === true, '做满一组后退出：多一条未完成的记录，上一条不变: ' + JSON.stringify(recs()[1]));
  third.onUnload();
  console.assert(recs().length === 2 && recs()[1].seconds === 35, '退出后页面卸载，不重复记');

  // ---- 不经过双击、直接被系统收走（只触发卸载）：最后一次也存上 ----
  now += 1000;
  const fourth = await open();
  now += 30 * 1000; timer();
  now += 20 * 1000; timer();                                        // 休息 15 秒走完，第 2 组做了 5 秒
  fourth.onUnload();
  console.assert(recs().length === 3 && recs()[2].results.join(' ') === 'fp nn nn nn nn nn' && recs()[2].seconds === 50, '被收走时正在做的那一组记成未做满，用时存到那一刻: ' + JSON.stringify(recs()[2]));

  // ---- 带着方案进来：臀桥有动画（图名 kf-hip-thrust，一轮 2.4 秒），测试动作没有 ----
  (await import('../data/moves.js')).MOVES['test-bare-move'] = { name: '没有动画的测试动作', part: '腹', level: '入门', cue: '只给测试用', hasSprite: false };   // 页面和这里是同一个动作库对象
  app.globalData.plan = { id: 't', name: '测试', part: '腿', level: '入门', blocks: [{ slug: 'hip-thrust', sets: 2, workSec: 30, restSec: 15 }, { slug: 'test-bare-move', sets: 1, workSec: 30, restSec: 0 }] };
  const anim = await open();
  console.assert(anim.data.title === '臀桥' && anim.data.spriteCls === 'sprite sprite-2400' && anim.data.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '有动画的动作：小人在动，图按动作库里的图名取: ' + JSON.stringify([anim.data.spriteCls, anim.data.spriteStyle]));
  console.assert(recs().length === 3, '刚开练，还没有哪一组结束：不多出记录');
  anim.onKeyUp(key('Enter'));
  console.assert(anim.data.title === '已暂停' && anim.data.spriteCls === 'sprite' && anim.data.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '单击暂停，小人停住（图还在，只是不带让它动起来的样式名）: ' + anim.data.spriteCls);
  anim.onKeyUp(key('Enter'));
  console.assert(anim.data.title === '臀桥' && anim.data.spriteCls === 'sprite sprite-2400', '单击继续，小人重新动');
  anim.onKeyUp(key('ArrowUp')); anim.onKeyUp(key('ArrowUp'));      // 跳过第 1 组、跳过休息 → 第 2 组
  anim.onKeyUp(key('ArrowUp'));                                    // 跳过第 2 组 → 换动作的休息
  console.assert(anim.data.phaseLabel === '休息' && anim.data.title === '下一个：没有动画的测试动作' && anim.data.spriteCls === 'sprite hidden' && anim.data.spriteStyle === '', '换动作的休息：下一个动作没有动画，那一块留空: ' + anim.data.title);
  anim.onKeyUp(key('ArrowUp'));
  console.assert(anim.data.title === '没有动画的测试动作' && anim.data.spriteCls === 'sprite hidden', '开始没有动画的动作：照样留空');
  console.assert(mem().signals.length === 3 && mem().signals[1].slug === 'hip-thrust' && mem().signals[2].slug === 'hip-thrust', '跳过的两组臀桥各扣一分（跳过休息不扣；前面开合跳那一笔还在）: ' + JSON.stringify(mem().signals));
  console.assert(recs().length === 4 && recs()[3].plan.id === 't' && recs()[3].plan.blocks[0].part === '腿' && recs()[3].results.join(' ') === 'pp p', '记的是这套方案当时的样子，部位按动作算: ' + JSON.stringify(recs()[3] && recs()[3].results));

  // ---- 单侧的动作：方案里左边、右边各一段。左边时倒计时上方写「训练 · 左」、小人是左边那张图；换到右边，字和图都换 ----
  app.globalData.plan = { id: 'u', name: '测试', part: '拉伸', level: '放松', blocks: [{ slug: 'neck-side-stretch', side: 'l', sets: 1, workSec: 30, restSec: 15 }, { slug: 'neck-side-stretch', side: 'r', sets: 1, workSec: 30, restSec: 0 }] };
  const uni = await open();
  console.assert(uni.data.phaseLabel === '训练 · 左' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch.png)' && uni.data.spriteCls === 'sprite sprite-1600', '左边那一段: ' + JSON.stringify([uni.data.phaseLabel, uni.data.spriteStyle]));
  uni.onKeyUp(key('ArrowUp'));                     // 跳过左边这一组 → 换边的休息
  console.assert(uni.data.phaseLabel === '休息 · 右' && uni.data.title === '换边：颈部侧向拉伸' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch-r.png)', '换边的休息：第一行写「换边」、倒计时上方写「休息 · 右」，小人先换成右边的镜像图: ' + JSON.stringify([uni.data.title, uni.data.phaseLabel, uni.data.spriteStyle]));
  uni.onKeyUp(key('ArrowUp'));                     // 跳过休息 → 右边
  console.assert(uni.data.phaseLabel === '训练 · 右' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch-r.png)', '右边那一段: ' + uni.data.phaseLabel);
  uni.onKeyUp(key('ArrowUp'));                     // 跳过右边 = 最后一组，直接完成
  console.assert(uni.data.title === '训练完成' && uni.data.sumSets === '做满 0 组 / 共 2 组' && uni.data.showFocus === false, '两边各一组，共 2 组；都是跳过的，没有做满的组，也就没有训练重点: ' + uni.data.sumSets);
  console.assert(recs().at(-1).plan.blocks.map((b) => b.side).join() === 'l,r' && recs().at(-1).results.join(' ') === 'p p', '训练记录里左边、右边各是一段，记着是哪一边: ' + JSON.stringify(recs().at(-1).plan.blocks));
  console.assert(mem().signals.length === 5 && mem().signals.slice(-2).every((g) => g.slug === 'neck-side-stretch' && g.delta === -1), '两边各跳了一组：各扣一分，记在同一个动作上');

  Date.now = real.now; global.setInterval = real.si; global.clearInterval = real.ci;
  console.done('train-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
