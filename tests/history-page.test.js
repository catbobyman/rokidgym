require('./tap.js');
// 训练记录页的页面测试：node tests/history-page.test.js
// 规则在 rules/history.test.js 里测；这里测的是页面本身接得对不对：按键、点按、再练一次跳跟练页。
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
  const open = async () => {
    const p = Object.assign({}, await loadPage('history'));
    p.data = { ...p.data };
    p.setData = (o) => Object.assign(p.data, o);
    p.onLoad(); p.onShow();
    return p;
  };
  const names = (p) => p.data.rows.map((r) => r.text).join(',');
  const metas = (p) => p.data.rows.map((r) => r.meta).join(',');
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const tap = (i) => ({ currentTarget: { dataset: { i: String(i) } } });

  // ---- 还没有记录 ----
  const page = await open();
  console.assert(page.data.name === '训练记录' && page.data.tag === 'Rokidgym' && page.data.rows.length === 0 && page.data.pos === '' && page.data.context === '完成训练后，记录出现在这里' && page.data.showHint === true, '还没有记录（说明照原型）: ' + page.data.context);
  let e = key('Backspace'); page.onKeyUp(e);
  console.assert(!e.prevented, '第一层双击不拦（返回首页）');

  // ---- 两条记录（用真的规则拼出来），新的在最上面 ----
  const { MOVES } = await import('../data/moves.js');
  const { makeRecord } = await import('../rules/record.js');
  const plan = (id, name) => ({ id, name, blocks: [{ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 }] });
  global.wx.store.records = [
    makeRecord(100, plan('p1', '周日胸肩'), MOVES, { results: ['fn'], seconds: 40, finished: false, any: true }),
    makeRecord(200, plan('p2', '全身入门'), MOVES, { results: ['ff'], seconds: 75, finished: true, any: true }),
  ];
  page.onShow();
  console.assert(names(page) === '全身入门,周日胸肩' && metas(page) === '01:15 · 2组,00:40 · 1组' && page.data.context === '共 2 条' && page.data.pos === '1 / 2' && page.data.rows.every((r) => r.icon === '\uE19A'), '新的在最上面，右边是「用时 · 做满几组」（照原型），每行一个时钟图标: ' + metas(page));
  console.assert(page.data.showHint === true && page.data.hint === '前后滑选中 · 单击确认', '列表显示操作提示（原型里默认的那句）');

  // ---- 进一条：最上面是再练一次，下面是当时的动作 ----
  e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.name === '全身入门' && page.data.tag === '训练记录' && page.data.context === '2 / 2 组 · 用时 01:15 · 约 4 千卡' && names(page) === '再练一次' && page.data.hasInfo === false && page.data.info.length === 0, '进一条记录（照原型只有一行，不列动作）: ' + page.data.context);
  console.assert(page.data.rows[0].main === true && page.data.rows[0].sel === true && page.data.rows[0].hasBand === true && page.data.rows[0].bandColor === '#40FF5E' && page.data.rows[0].icon === '\uE3D0' && page.data.showHint === true, '选中在再练一次上（亮绿底的主操作，播放图标），提示照样显示');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.navigated.join() === '/pages/train/index' && app.globalData.plan.id === 'p2' && app.globalData.plan.blocks[0].sets === 2, '单击再练一次：带着记录里的方案去跟练页');
  page.onShow();
  console.assert(page.data.name === '全身入门' && page.data.pos === '' && page.data.hasInfo === false, '回来还停在这条记录上；一条记录只有一个选项');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === '训练记录' && page.data.pos === '1 / 2', '双击回列表，选中还在全身入门上');

  // ---- 手机：点哪行进哪行 ----
  page.tapRow(tap(1));
  console.assert(page.data.name === '周日胸肩' && page.data.context === '1 / 2 组 · 用时 00:40 · 约 2 千卡', '点第二条进它的详情');
  console.assert(page.voiceContext().selectedAt === 100 && page.voiceContext().visiblePlan.id === 'p1', '选中记录的时间与方案就是详情中的那次');
  page.tapRow(tap(0));
  console.assert(global.wx.navigated.length === 2 && app.globalData.plan.id === 'p1', '点再练一次');

  // ---- 记录里的动作已经不在动作库：再练一次不跳页 ----
  const gone = await open();
  global.wx.store.records = [{ at: 300, seconds: 30, finished: true, plan: { id: 'p3', name: '老方案', blocks: [{ slug: 'gone-move', sets: 1, workSec: 30, restSec: 0 }] }, results: ['f'] }];
  gone.onShow();
  gone.onKeyUp(key('Enter'));
  console.assert(gone.data.name === '老方案' && global.wx.navigated.length === 2, '那套方案的动作都不在动作库里了：再练一次不跳页');

  const effect = (target, index) => page.voiceEffect({ type: 'screen', target, index });
  const before = global.wx.navigated.length;
  console.assert(effect('repeat') && global.wx.navigated.length === before && !page.voiceContext().visiblePlan, '记录失效不能换练别的记录');
  global.wx.store.records = [
    makeRecord(100, plan('p1', '周日胸肩'), MOVES, { results: ['fn'], seconds: 40, finished: false, any: true }),
    makeRecord(200, plan('p2', '全身入门'), MOVES, { results: ['ff'], seconds: 75, finished: true, any: true }),
  ];
  const { run } = require('../rules/commands.js');
  const review = run({ name: 'record_review', args: { selected: true } }, { ...page.voiceContext(), records: global.wx.store.records });
  console.assert(review.ok && review.data.planName === '周日胸肩', '复盘这条读取眼前记录，不默认复盘最近那次');
  effect('repeat', 1);
  console.assert(app.globalData.plan.id === 'p2', '明确序号时按记录列表从新到旧');
  effect('repeat');
  console.assert(app.globalData.plan.id === 'p1', '从详情页没有序号时重练所选项');
  app.globalData.plan = null;
  effect('begin');
  console.assert(app.globalData.plan.id === 'p1', '详情页开始眼前方案');
  effect('back');
  console.assert(page.voiceContext().selectedAt === undefined && !page.voiceContext().visiblePlan && effect('begin'), '列表没有可直接开始的选中详情');
  effect('repeat');
  console.assert(app.globalData.plan.id === 'p2' && global.wx.navigated.length === before + 4, '列表未指明时重练最近一次');

  console.done('history-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
