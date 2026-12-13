require('./tap.js');
// 跟练页的页面测试：node tests/train-page.test.js
// 规则在 rules/session.js 和 rules/train-view.js 里测；这里测的是页面本身接得对不对：
// 开练前先数 3 秒、定时器只起一个、按键分发给会话、退出；训练记录什么时候存（一组结束、练完、退出、卸载）；训练中跳过给动作扣分。
// 页面放到假的平台（wx / getApp）、假的时钟和假的定时器上真跑。界面长什么样只能在模拟器里看。
// 先用一套小课验证暂停、跳过和记录；最后另验新的出厂方案。
// 再用一套带臀桥（有动画）和一个没有动画的测试动作（临时加进动作库的，出多少张图都不会有动画）的方案验示范小人的接线；
// 最后用一套单侧动作验左右。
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
  const { MOVES } = await import('../data/moves.js');
  const open = async () => {
    const p = Object.assign({}, await loadPage('train'));
    p.data = { ...p.data };
    p.setData = (o) => Object.assign(p.data, o);
    p.onLoad(); p.onShow(); p.onReady();
    return p;
  };
  const tick = (n) => { for (let i = 0; i < n; i++) { now += 1000; timer(); } };   // 定时器走 n 秒
  const mem = () => global.wx.store.memory;
  const recs = () => global.wx.store.records || [];
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  app.globalData.plan = { id: 'cell-全身-入门', name: '全身入门', blocks: ['jumping-jack', 'cardio-seal-jacks', 'march-in-place'].map(slug => ({ slug, sets: 2, workSec: 30, restSec: 15 })) };
  const page = await open();
  const AT = now;                                                    // 这一次的开练时刻

  // ---- 打开：先数 3 秒，屏幕正中只有数字。没有记录，可提前暂停 ----
  console.assert(page.data.showReady === true && page.data.timerText === '3' && page.data.readyCls === 'ready' && page.data.runCls === 'run hidden' && page.data.doneCls === 'finish hidden', '一进来是准备倒计时 3');
  console.assert(recs().length === 0 && mem() === undefined && typeof timer === 'function', '准备时没有训练记录、偏好记忆没动，定时器在跑');
  let e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.showReady && page.data.hint.includes('已暂停'), '准备时单击可以暂停');
  tick(4);
  console.assert(page.data.showReady && page.data.timerText === '3' && recs().length === 0, '准备暂停后不自动开始');
  page.tapToggle();
  e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.showReady === true, '准备时向前滑没反应，也不交给系统');
  page.onShow(); page.onReady();
  console.assert(typeof timer === 'function' && recs().length === 0, '回来刷新不重开定时器、不多记');
  tick(2);
  console.assert(page.data.showReady === true && page.data.timerText === '1', '数到 1');
  tick(1);
  console.assert(page.data.showRun === true && page.data.barTag === '训练' && page.data.planTag === '全身入门' && page.data.name === '开合跳' && page.data.context === '第 1 / 2 组' && page.data.timerText === '00:30' && page.data.showReady === false, '数完开始第一组: ' + [page.data.barTag, page.data.name, page.data.context, page.data.timerText].join(' '));
  console.assert(page.data.spriteCls === 'sprite sprite-m-1400' && page.data.spriteStyle === 'background-image:url(/assets/kf-jumping-jack.png)', '开合跳的小人在动（这一页用 190 高的缩小版，有氧动作一轮 1.4 秒，比别的动作快）');
  console.assert(page.data.cueLabel === '动作要领' && page.data.cueText === MOVES['jumping-jack'].cue && page.data.showNext === false && page.data.nextText === '', '训练中也显示要领；第一组不预告接着练');
  console.assert(page.data.segments.length === 6 && page.data.segments.every((s) => !s.on && s.off) && page.data.showWork === true && page.data.showRest === false && page.data.toggleText === '暂停', '进度条 6 格都没亮；三个操作');
  console.assert(page.data.hint === '后滑倒退 · 单击暂停 / 继续 · 前滑跳过' && page.data.showDone === false && page.data.iconToggle === '\uE39E' && page.data.iconBack === '\uE058' && page.data.iconSkip === '\uE5A6', '底部的提示；三个操作带图标（左箭头 / 暂停 / 快进）');
  console.assert(recs().length === 0, '第一组还没结束，不留记录');

  // ---- 训练中向前滑 = 跳过这一组：进休息，这个动作扣一分；这一组结束了（未做满），训练记录有了 ----
  e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.barTag === '休息' && page.data.name === '下一组：开合跳' && page.data.context === '第 2 / 2 组' && page.data.cueLabel === '下组要领' && page.data.showRest === true && page.data.showWork === false, '向前滑 = 跳过这一组 → 休息；休息时标题写「下一组」，要领换成下组要领: ' + page.data.name);
  console.assert(page.data.spriteStyle === 'background-image:url(/assets/kf-jumping-jack.png)' && page.data.spriteCls === 'sprite sprite-m-1400', '休息时小人换成接下来要做的动作（下一组还是开合跳）');
  console.assert(mem().signals.length === 1 && mem().signals[0].slug === 'jumping-jack' && mem().signals[0].delta === -1, '跳过的动作扣一分: ' + JSON.stringify(mem().signals));
  console.assert(mem().sessions === undefined, '偏好记忆里不再有开练流水');
  console.assert(recs().length === 1 && recs()[0].at === AT && recs()[0].results.join(' ') === 'pn nn nn' && recs()[0].finished === false, '第一组一结束就存一条训练记录：未做满，其余没做: ' + JSON.stringify(recs()[0].results));
  console.assert(recs()[0].plan.id === 'cell-全身-入门' && recs()[0].plan.blocks[0].name === '开合跳' && recs()[0].plan.blocks[0].part === '全身' && recs()[0].plan.blocks[0].sets === 2, '记录里带着方案当时的样子，连动作的名称和部位');
  console.assert(page.data.segments.map((s) => s.on).join() === 'false,false,false,false,false,false', '跳过的组不亮');
  // 休息中向前滑 = 结束休息：不扣分
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.barTag === '训练' && page.data.context === '第 2 / 2 组' && page.data.showNext === true && page.data.nextText === '接着练：海豹式开合跳' && mem().signals.length === 1 && recs().length === 1, '休息中向前滑 = 结束休息 → 第 2 组；这是开合跳的最后一组，预告接着练海豹式开合跳');
  // 向后滑 = 倒退：回到上一组重做
  e = key('ArrowDown'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.barTag === '训练' && page.data.context === '第 1 / 2 组', '向后滑 = 倒退：回到第 1 组重做');
  page.onKeyUp(key('ArrowUp'));                                     // 再跳过第 1 组 → 休息
  console.assert(page.data.barTag === '休息' && page.data.name === '下一组：开合跳' && mem().signals.length === 2, '又一次跳过第 1 组 → 休息，再扣一分');

  // ---- 暂停：画面不变，操作换成继续；暂停时滑动没反应，也不扣分 ----
  page.onKeyUp(key('ArrowUp'));                                     // 结束休息 → 第 2 组
  page.onKeyUp(key('Enter'));
  console.assert(page.data.barTag === '已暂停' && page.data.name === '开合跳' && page.data.context === '第 2 / 2 组' && page.data.toggleText === '继续' && page.data.timerText === '00:30' && page.data.cueText === MOVES['jumping-jack'].cue, '单击暂停：动作名、组次、倒计时、要领都还在，操作换成继续');
  console.assert(page.data.spriteCls === 'sprite' && page.data.spriteStyle === 'background-image:url(/assets/kf-jumping-jack.png)', '小人停住（图还在，只是不带让它动起来的样式名）');
  e = key('ArrowUp'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.barTag === '已暂停' && mem().signals.length === 2, '暂停时向前滑没反应，不扣分，也不交给系统');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.barTag === '训练' && page.data.toggleText === '暂停' && page.data.iconToggle === '\uE39E' && page.data.spriteCls === 'sprite sprite-m-1400', '单击继续，小人重新动，中间的图标回到暂停');

  // ---- 做满一组：同一条记录跟着变，进度条亮一格 ----
  tick(30);
  console.assert(page.data.barTag === '休息' && page.data.name === '下一个：海豹式开合跳' && recs().length === 1 && recs()[0].results.join(' ') === 'pf nn nn', '第 2 组做满：同一条记录更新，不多出一条: ' + JSON.stringify(recs()[0].results));
  console.assert(page.data.segments.map((s) => s.on).join() === 'false,true,false,false,false,false' && page.data.spriteStyle === 'background-image:url(/assets/' + MOVES['cardio-seal-jacks'].sprite + '.png)', '做满的第 2 组亮了（跳过的第 1 组不亮）；换动作的休息，小人先换成下一个动作');

  // ---- 时间过去，练完：记录写成走到了最后（准备的 3 秒没算进去）；屏幕换成小结 ----
  now += 10 * 60 * 1000;
  timer();                                                         // 定时器到点：把欠的时间一次结清，一直走到练完
  console.assert(recs().length === 1 && recs()[0].finished === true && recs()[0].results.join(' ') === 'pf ff ff' && recs()[0].seconds === 210, '练完：还是那一条，走到了最后，补算走完的都是做满，用了 210 秒（做了 5 组各 30 秒，中间休息 4 次各 15 秒）: ' + JSON.stringify(recs()[0]));
  console.assert(page.data.showDone === true && page.data.doneCls === 'finish' && page.data.runCls === 'run hidden' && page.data.showRun === false && page.data.showReady === false, '换成练完的画面');
  console.assert(page.data.name === '练完了' && page.data.barTag === '训练小结' && page.data.planTag === '全身入门' && page.data.context === '全身入门' && page.data.bigText === '5 / 6 组' && page.data.timeText === '用时 03:30 · 约 19 千卡' && page.data.rows.map((r) => r.text).join() === '完成,查看记录' && page.data.rows[0].hasBand === true && page.data.pos === '1 / 2', '练完（照原型：做满几组 + 用时 + 完成 / 查看记录两行）: ' + [page.data.name, page.data.bigText, page.data.sumTime, page.data.sumFocus].join(' '));
  console.assert(page.data.spriteCls === 'sprite hidden' && page.data.timerText === '', '做完没有小人、没有倒计时');
  const stored = JSON.stringify(recs());
  tick(2);
  console.assert(JSON.stringify(recs()) === stored, '练完以后定时器再走也不改记录');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.back === 1 && recs().length === 1 && recs()[0].seconds === 210, '做完以后单击 = 返回；记录还是那一条');
  page.onUnload();
  console.assert(JSON.stringify(recs()) === stored, '页面卸载时不重复记');

  // ---- 准备倒计时里双击 = 取消开练：不留记录 ----
  now += 1000;
  const cancel = await open();
  e = key('Backspace'); cancel.onKeyUp(e);
  cancel.onUnload();
  console.assert(e.prevented && global.wx.back === 2 && recs().length === 1, '准备倒计时里双击：退出，等于没发生，不多出记录');

  // ---- 再开一页，一组都没结束就双击退出：不留记录 ----
  now += 1000;
  const again = await open();
  tick(3);                                                         // 数完 3 秒
  tick(10);
  const e2 = key('Backspace'); again.onKeyUp(e2);
  again.onUnload();
  console.assert(e2.prevented && global.wx.back === 3 && recs().length === 1, '一组都没结束就退出：等于没发生，不多出记录');

  // ---- 再开一页，做满第一组后在休息里退出：多一条未完成的记录，用时记到退出那一刻 ----
  now += 1000;
  const third = await open();
  tick(3); tick(30); tick(5);
  third.onKeyUp(key('Backspace'));
  console.assert(recs().length === 2 && recs()[1].results.join(' ') === 'fn nn nn' && recs()[1].finished === false && recs()[1].seconds === 35 && recs()[0].finished === true, '做满一组后退出：多一条未完成的记录，上一条不变: ' + JSON.stringify(recs()[1]));
  third.onUnload();
  console.assert(recs().length === 2 && recs()[1].seconds === 35, '退出后页面卸载，不重复记');

  // ---- 不经过双击、直接被系统收走（只触发卸载）：最后一次也存上 ----
  now += 1000;
  const fourth = await open();
  tick(3); tick(30); tick(20);                                     // 休息 15 秒走完，第 2 组做了 5 秒
  fourth.onUnload();
  console.assert(recs().length === 3 && recs()[2].results.join(' ') === 'fp nn nn' && recs()[2].seconds === 50, '被收走时正在做的那一组记成未做满，用时存到那一刻: ' + JSON.stringify(recs()[2]));

  // ---- 带着方案进来：臀桥有动画（图名 kf-hip-thrust，一轮 2.4 秒），测试动作没有 ----
  MOVES['test-bare-move'] = { name: '没有动画的测试动作', part: '腹', level: '入门', cue: '只给测试用', hasSprite: false };
  app.globalData.plan = { id: 't', name: '测试', part: '腿', level: '入门', blocks: [{ slug: 'hip-thrust', sets: 2, workSec: 30, restSec: 15 }, { slug: 'test-bare-move', sets: 1, workSec: 30, restSec: 0 }] };
  const anim = await open();
  tick(3);
  console.assert(anim.data.name === '臀桥' && anim.data.planTag === '测试' && anim.data.spriteCls === 'sprite sprite-m-2400' && anim.data.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '有动画的动作：小人在动，图按动作库里的图名取');
  console.assert(recs().length === 3, '刚开练，还没有哪一组结束：不多出记录');
  anim.onKeyUp(key('Enter'));
  console.assert(anim.data.barTag === '已暂停' && anim.data.spriteCls === 'sprite' && anim.data.spriteStyle === 'background-image:url(/assets/kf-hip-thrust.png)', '单击暂停，小人停住');
  anim.onKeyUp(key('Enter'));
  console.assert(anim.data.barTag === '训练' && anim.data.name === '臀桥' && anim.data.spriteCls === 'sprite sprite-m-2400', '单击继续，小人重新动');
  anim.onKeyUp(key('ArrowUp')); anim.onKeyUp(key('ArrowUp'));      // 跳过第 1 组、结束休息 → 第 2 组
  console.assert(anim.data.context === '第 2 / 2 组' && anim.data.showNext === true && anim.data.nextText === '接着练：没有动画的测试动作', '最后一个动作的最后一组：预告接着练下一个动作');
  anim.onKeyUp(key('ArrowUp'));                                    // 跳过第 2 组 → 换动作的休息
  console.assert(anim.data.barTag === '休息' && anim.data.name === '下一个：没有动画的测试动作' && anim.data.spriteCls === 'sprite hidden' && anim.data.spriteStyle === '', '换动作的休息：下一个动作没有动画，那一块留空: ' + anim.data.name);
  anim.onKeyUp(key('ArrowUp'));
  console.assert(anim.data.name === '没有动画的测试动作' && anim.data.spriteCls === 'sprite hidden' && anim.data.showNext === false, '开始没有动画的动作：照样留空；后面没有动作就不预告');
  console.assert(mem().signals.length === 4 && mem().signals[2].slug === 'hip-thrust' && mem().signals[3].slug === 'hip-thrust', '跳过的两组臀桥各扣一分（跳过休息不扣；前面开合跳那两笔还在）: ' + JSON.stringify(mem().signals));
  console.assert(recs().length === 4 && recs()[3].plan.id === 't' && recs()[3].plan.blocks[0].part === '腿' && recs()[3].results.join(' ') === 'pp p', '记的是这套方案当时的样子，部位按动作算');

  // ---- 单侧的动作：方案里左边、右边各一段。动作名带 · 左 / · 右，小人跟着换；换边的休息写「换边」 ----
  app.globalData.plan = { id: 'u', name: '测试', part: '拉伸', level: '放松', blocks: [{ slug: 'neck-side-stretch', side: 'l', sets: 1, workSec: 30, restSec: 15 }, { slug: 'neck-side-stretch', side: 'r', sets: 1, workSec: 30, restSec: 0 }] };
  const uni = await open();
  tick(3);
  console.assert(uni.data.name === '颈部侧向拉伸 · 左' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch.png)' && uni.data.spriteCls === 'sprite sprite-m-1600' && uni.data.showNext === true && uni.data.nextText === '接着练：换边，颈部侧向拉伸 · 右', '左边那一段: ' + uni.data.name);
  uni.onKeyUp(key('ArrowUp'));                     // 跳过左边这一组 → 换边的休息
  console.assert(uni.data.barTag === '休息' && uni.data.name === '换边：颈部侧向拉伸 · 右' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch-r.png)', '换边的休息：标题写「换边」，小人先换成右边的镜像图: ' + uni.data.name);
  uni.onKeyUp(key('ArrowUp'));                     // 结束休息 → 右边
  console.assert(uni.data.name === '颈部侧向拉伸 · 右' && uni.data.spriteStyle === 'background-image:url(/assets/kf-neck-side-stretch-r.png)', '右边那一段: ' + uni.data.name);
  uni.onKeyUp(key('ArrowUp'));                     // 跳过右边 = 最后一组，直接完成
  console.assert(uni.data.showDone === true && uni.data.name === '练完了' && uni.data.bigText === '0 / 2 组' && uni.data.timeText.indexOf('用时') === 0, '两边各一组，共 2 组；都是跳过的，没有做满的组: ' + uni.data.bigText);
  console.assert(recs().at(-1).plan.blocks.map((b) => b.side).join() === 'l,r' && recs().at(-1).results.join(' ') === 'p p', '训练记录里左边、右边各是一段，记着是哪一边');
  console.assert(mem().signals.length === 6 && mem().signals.slice(-2).every((g) => g.slug === 'neck-side-stretch' && g.delta === -1), '两边各跳了一组：各扣一分，记在同一个动作上');

  // 不带方案打开：走完新的默认课，检查热身、两轮、放松都计入记录。
  now += 1000;
  app.globalData.plan = null;
  global.wx.store.profile = { weight: 65, height: 155, age: 50, sex: 'female' };
  const fallback = await open();
  tick(3);
  console.assert(fallback.data.planTag === '全身有氧基础' && fallback.data.name === '原地踏步' && fallback.data.timerText === '00:30' && fallback.data.spriteCls === 'sprite sprite-m-1400', '出厂是全身有氧基础，从原地踏步开始');
  now += 900000;
  timer();
  const last = recs().at(-1);
  console.assert(fallback.data.bigText === '12 / 12 组' && last.finished && last.seconds === 525 && last.plan.id === 'course-aerobic-base' && last.kcal > 0 && last.profile.height === 155 && last.profile.age === 50 && last.profile.sex === 'female', '默认课实际走完 12 段、8:45，存入记录和热量');
  fallback.onUnload();

  // 本地倒数与画面同钟；跳过时作废尚未解码的「二」。
  const clips = [];
  global.AudioPlayer = class {
    constructor() { clips.push(this); }
    onCanplay(fn) { this.ready = fn; }
    onEnded(fn) { this.end = fn; }
    onError() {}
    play() { this.played = true; }
    stop() { this.stopped = true; }
    destroy() { this.destroyed = true; }
  };
  app.globalData.plan = { id: 'audio', name: '语音测试', blocks: [{ slug: 'plank', sets: 2, workSec: 6, restSec: 15 }] };
  const voice = await open();
  const only = (name) => clips.at(-1).src === `/assets/training-voice/${name}.ogg`;
  console.assert(voice.data.timerText === '3' && only('three'), '显示三时发出本地三');
  clips.at(-1).ready();
  console.assert(clips.at(-1).played, '当前数字解码后播放');
  tick(1);
  console.assert(voice.data.timerText === '2' && only('two'), '显示二时发出本地二');
  tick(1);
  console.assert(voice.data.timerText === '1' && only('one'), '显示一时发出本地一');
  tick(1);
  console.assert(voice.data.timerText === '00:06' && only('start'), '进入训练时播开始');
  tick(4);
  const late = clips.at(-1);
  console.assert(voice.data.timerText === '00:02' && only('two'), '工作段结束前同步发出二');
  voice.onKeyUp(key('ArrowUp'));
  late.ready();
  console.assert(late.stopped && late.destroyed && !late.played && voice.data.showRest, '跳过后迟到的旧数字不播放');
  voice.onUnload();
  delete global.AudioPlayer;

  // 语音层实际调用的页面效果，验证定时器延迟时的上下文、画面、已保存成绩与确认反馈。
  now += 1000;
  const original = app.globalData.plan = { id: 'adjust', name: '临时调整', blocks: [
    { slug: 'plank', sets: 2, workSec: 30, restSec: 15 },
    { slug: 'hip-thrust', sets: 3, workSec: 30, restSec: 15 },
  ] };
  const adjusting = await open();
  const before = adjusting.voiceContext();
  now += 33000;
  const after = adjusting.voiceContext();
  console.assert(before.session.phase === 'ready' && after.session.phase === 'rest' && before.sessionId === after.sessionId && after.phaseId > before.phaseId, '读取语音上下文时补算，前一份快照不随时间变化');
  console.assert(adjusting.sessionEffect({ action: 'extend-rest', seconds: 15 }).includes('30秒') && adjusting.data.timerText === '00:30', '延时休息同步画面');
  console.assert(adjusting.sessionEffect({ action: 'progress', field: 'seconds' }) === '休息还剩30秒。', '读当前阶段精确秒数');
  adjusting.sessionEffect({ action: 'adjust-sets', delta: -1 });
  console.assert(adjusting.data.segments.length === 4 && recs().at(-1).results.join() === 'fn,nn', '临时减组更新进度和存档');
  adjusting.sessionEffect({ action: 'replace-move', slug: 'push-up' });
  console.assert(adjusting.data.name === '下一个：俯卧撑' && recs().at(-1).plan.blocks.map(b=>b.slug).join() === 'plank,push-up,hip-thrust' && original.blocks.length === 2, '原动作存档保留，预告和新记录变更，来源不动');
  console.assert(adjusting.sessionEffect({ action: 'safety-pause' }).includes('就医') && adjusting.data.cueText.includes('就医') && adjusting.data.barTag === '已暂停', '疼痛暂停，页面与口令都提示就医');
  tick(31);
  console.assert(adjusting.data.timerText === '00:30' && adjusting.sessionEffect({ action: 'history' }) === false, '安全暂停后不自动继续，不能练到一半打开记录');
  adjusting.tapToggle(); tick(200);
  let opened;
  global.wx.navigateTo = ({ url }) => { opened = url; };
  adjusting.sessionEffect({ action: 'history' });
  console.assert(opened === '/pages/history/index' && recs().at(-1).finished && recs().at(-1).results.join() === 'f,f,ff', '完成后能打开记录，保存实际做满的组数');
  adjusting.onUnload();

  Date.now = real.now; global.setInterval = real.si; global.clearInterval = real.ci;
  console.done('train-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
