require('./tap.js');
// 首页页面测试：node tests/home-page.test.js
// rules/home.test.js 测的是菜单的规矩；这里测的是页面本身接得对不对：按键、点按、跳转、从跟练页回来停在哪一层。
// 页面放到假的 wx / getApp 上真跑。界面长什么样只能在模拟器里看。
const { loadPage } = require('./page.js');

global.wx = {
  store: {},
  getStorageSync: (k) => global.wx.store[k],
  setStorageSync: (k, v) => { global.wx.store[k] = v; },
  navigated: [],
  navigateTo: ({ url }) => { global.wx.navigated.push(url); },
};
const app = { globalData: { plan: null, draft: null } };
global.getApp = () => app;

(async () => {
  // 一个打开好的首页（和平台的顺序一样：先 onLoad 再 onShow）
  const open = async () => {
    const p = Object.assign({}, await loadPage('index'));
    p.data = { ...p.data };
    p.setData = (o) => Object.assign(p.data, o);
    p.onLoad(); p.onShow();
    return p;
  };
  const names = (p) => p.data.rows.map((r) => r.name).join(',');
  const durs = (p) => p.data.rows.map((r) => r.value).join(',');
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const tap = (i) => ({ currentTarget: { dataset: { i: String(i) } } });
  const page = await open();

  // ---- 打开首页：第一层 ----
  console.assert(page.data.title === 'Rokidgym', '打开时标题是Rokidgym');
  console.assert(names(page) === '预设方案,AI 排课', '第一层两行: ' + names(page));
  console.assert(page.data.pos === '1/2', '位置 1/2: ' + page.data.pos);
  console.assert(page.data.showHint === true, '第一次打开显示提示');

  // ---- 眼镜：单击进层，向前滑选行，最后一层单击开练 ----
  let e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.title === '预设方案' && names(page) === '系统方案,我的方案', '单击「预设方案」进第二层');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '系统方案' && names(page) === '全身,肩,胸,腹,腿' && page.data.pos === '1/5', '单击「系统方案」进第三层，全身在前: ' + names(page));
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.pos === '2/5' && page.data.rows[1].sel === true && page.data.rows[1].mark === '▶' && page.data.rows[1].off === false, '向前滑选中第二行');
  console.assert(page.data.rows.filter((r) => r.sel).length === 1 && page.data.rows.filter((r) => r.mark).length === 1, '恰好一行选中');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '肩 · 要哑铃' && names(page) === '入门,中等,进阶' && durs(page) === '5 分钟,8 分钟,9 分钟', '单击「肩」进第四层: ' + page.data.title + ' / ' + durs(page));
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.pos === '3/3', '滑到「进阶」');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.navigated.join() === '/pages/train/index', '单击开练 → 跳跟练页: ' + global.wx.navigated.join());
  console.assert(app.globalData.plan && app.globalData.plan.id === 'cell-肩-进阶' && app.globalData.plan.blocks.length === 3, '传给跟练页的是肩进阶');

  // ---- 从跟练页回来：还停在肩那一层；双击一层层回去，选中还原 ----
  page.onShow();
  console.assert(page.data.title === '肩 · 要哑铃' && page.data.pos === '3/3', '回到首页还停在「肩」那一层，选中还是进阶');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.title === '系统方案' && page.data.pos === '2/5', '双击回第三层，选中是肩: ' + page.data.pos);
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.title === '预设方案' && page.data.pos === '1/2', '双击回第二层，选中是系统方案');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.title === 'Rokidgym' && page.data.pos === '1/2', '双击回第一层');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.title === 'Rokidgym' && global.wx.navigated.length === 1, '第一层双击不拦（交给系统退出智能体）');
  console.assert(page.data.showHint === false, '操作过三次以后提示不再显示');

  // ---- 第一层点「AI 排课」去排课页；其余的点哪行进哪行 ----
  page.tapRow(tap(1));
  console.assert(page.data.title === 'Rokidgym' && global.wx.navigated.join() === '/pages/train/index,/pages/ai-plan/index', '点「AI 排课」→ 去排课页');
  page.onShow();                                                     // 从排课页回来
  console.assert(page.data.title === 'Rokidgym' && page.data.pos === '2/2' && page.data.rows[1].sel === true, '回来时首页还在第一层，选中在「AI 排课」');
  page.tapRow(tap(0));
  console.assert(page.data.title === '预设方案', '点「预设方案」进第二层');
  page.tapRow(tap(1));
  console.assert(page.data.title === '我的方案' && names(page) === '下一版提供', '还没有自己的方案 → 占位行: ' + names(page));
  page.tapRow(tap(0));
  console.assert(page.data.title === '我的方案' && global.wx.navigated.length === 2 && page.data.rows[0].sel === true, '占位行点了没反应');

  // ---- 有了自己排的方案：列出来，点了开练 ----
  global.wx.store.myPlans = [{ id: 'm1', name: '周日胸肩', blocks: [{ sets: 2, workSec: 30, restSec: 15 }] }];
  page.onShow();
  console.assert(names(page) === '周日胸肩' && durs(page) === '2 分钟', '我的方案列出存着的方案: ' + names(page) + ' / ' + durs(page));
  page.tapRow(tap(0));
  console.assert(app.globalData.plan.id === 'm1' && global.wx.navigated.length === 3, '点自己排的方案 → 开练');

  // ---- 另开一个首页：全身入门是出厂自带的那套；别的部位不带「要哑铃」 ----
  delete global.wx.store.myPlans;
  const whole = await open();
  whole.tapRow(tap(0)); whole.tapRow(tap(0)); whole.tapRow(tap(0));
  console.assert(whole.data.title === '全身' && names(whole) === '入门,中等,进阶' && durs(whole) === '5 分钟,8 分钟,9 分钟', '全身那一层: ' + whole.data.title + ' / ' + names(whole));
  whole.tapRow(tap(0));
  console.assert(app.globalData.plan.id === 'cell-全身-入门' && app.globalData.plan.blocks.map((b) => b.slug).join() === 'cardio-jumping-jacks,cardio-seal-jacks,cardio-lateral-shuffle', '全身入门 = 这一格的三个动作');
  for (const part of ['胸', '腹', '腿']) {
    const p = await open();
    p.tapRow(tap(0)); p.tapRow(tap(0));
    p.tapRow(tap(['全身', '肩', '胸', '腹', '腿'].indexOf(part)));
    console.assert(p.data.title === part && p.data.rows.length === 3 && p.data.rows.every((r) => r.value), part + ' 那一层不带「要哑铃」，三行都有时长');
  }

  console.done('home-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
