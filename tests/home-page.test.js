require('./tap.js');
// 首页页面测试：node tests/home-page.test.js
// rules/home.test.js 测的是菜单的规矩；这里测的是页面本身接得对不对：按键、点按、跳转（带方案去跟练页、带方案去排课页）、从别的页回来停在哪一层。
// 页面放到假的 wx / getApp 上真跑。界面长什么样只能在模拟器里看。
const { loadPage } = require('./page.js');
const { setOpenPath } = require('../platform/appstate.js');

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
  const names = (p) => p.data.rows.map((r) => r.text).join(',');
  const metas = (p) => p.data.rows.map((r) => r.meta).join(',');
  const sel = (p) => p.data.rows.filter((r) => r.sel).map((r) => r.text).join();
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const tap = (i) => ({ currentTarget: { dataset: { i: String(i) } } });
  const page = await open();

  // ---- 打开首页：Rokidgym（第一层的大标题就是产品名）----
  console.assert(page.data.tag === '训练 / 今天' && page.data.name === 'Rokidgym' && page.data.nameSize === 35 && page.data.nameH === 41 && page.data.hasContext === false, '打开：大标题是产品名（35 号），没有说明那行');
  console.assert(names(page) === '开始跟练,方案与动作,个人资料' && page.data.pos === '1 / 3' && page.data.rows[0].main === true && page.data.rows[0].sel === true && page.data.rows[0].bar === true && page.data.rows[0].hasBand === false, '三行，「开始跟练」是主操作、一进来就选中它（左竖条、透明底）: ' + names(page));
  console.assert(page.data.rows.map((r) => r.icon).join('') === '\uE3D0\uE260\uE3B4' && page.data.gapT > 0 && page.data.gapB > 0 && page.data.gapF > 0, '图标（播放 / 文件夹 / 铅笔），三个留白把一屏补满');
  console.assert(page.data.showHint === true && page.data.hint === '前后滑选中 · 单击确认', '第一次打开显示提示');

  // ---- 眼镜：开始跟练 → 选择训练方案 → 系统方案 → 选一套 → 确认方案 → 开始这套训练 ----
  let e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.name === '选择训练方案' && page.data.tag === '跟练 / 选方案' && names(page) === '自拟方案,系统方案,AI 排课', '单击「开始跟练」进选择训练方案');
  page.onKeyUp(key('ArrowUp'));
  page.onKeyUp(key('Enter'));
  console.assert(page.data.name === '系统方案' && page.data.context === '21 套训练方案' && page.data.pos === '1 / 21' && page.data.rows.length === 5 && metas(page).indexOf('08:45,17:40 · 器械') === 0, '单击「系统方案」：21 套，一屏先显示 5 行，右边是时长: ' + metas(page));
  console.assert(page.data.next === true && page.data.prev === false, '21 行放不下一屏：选中第一行时右上角只出现「往后翻」');
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.pos === '2 / 21' && sel(page) === 'HIIT 间歇' && page.data.rows.filter((r) => r.sel).length === 1, '向前滑选中第二行');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.name === 'HIIT 间歇' && page.data.tag === '跟练 / 确认方案' && page.data.context === '6 个动作 · 18 组 · 17:40' && page.data.hint === '需准备：器械' && names(page) === '开始这套训练,返回换方案' && page.data.pos === '1 / 2' && page.data.info.map((r) => r.text).join() === '波比跳,跳箱,…还有 16 段' && page.data.hasInfo === true && page.data.showHint === true, '进确认方案：开始在最上面，返回换方案在它下面，每个动作在详情块里（放不下 5 个，先给两个，其余并成一行）: ' + page.data.info.map((r) => r.text).join());
  console.assert(page.data.rows[0].hasBand === true && page.data.rows[0].bandColor === '#40FF5E' && page.data.rows[0].color === '#002008' && page.data.rows[0].icon === '\uE3D0' && page.data.rows[1].icon === '\uE058', '确认方案：选中的开始是亮绿底深字，返回换方案是左箭头');
  console.assert(page.data.rows[0].main === true && page.data.rows[0].sel === true && page.data.rows[1].body === true, '一进来选中就在「开始这套训练」上');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.navigated.join() === '/pages/train/index', '单击开始这套训练 → 跳跟练页: ' + global.wx.navigated.join());
  console.assert(app.globalData.plan && app.globalData.plan.id === 'course-hiit' && app.globalData.plan.blocks.length === 18, '传给跟练页的是全身力量循环');

  // ---- 从跟练页回来：还停在确认方案；「返回换方案」回系统方案，双击一路回去 ----
  page.onShow();
  console.assert(page.data.name === 'HIIT 间歇' && sel(page) === '开始这套训练', '回到首页还停在确认方案，选中还是开始');
  page.onKeyUp(key('ArrowUp'));
  console.assert(sel(page) === '返回换方案', '向前滑到返回换方案');
  e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.name === '系统方案' && page.data.pos === '2 / 21', '单击「返回换方案」：回系统方案，选中还是全身力量循环');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === '选择训练方案' && sel(page) === '系统方案', '双击回选择训练方案，选中还原');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === 'Rokidgym' && sel(page) === '开始跟练', '双击回第一层');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.name === 'Rokidgym' && global.wx.navigated.length === 1, '第一层双击不拦（交给系统退出智能体）');
  console.assert(page.data.showHint === true && page.data.hint === '前后滑选中 · 单击确认', '提示每次都显示（照原型；以前只显示头三次）');

  // ---- 手机：系统方案里右上角的 › ‹ 翻一屏 ----
  page.tapRow(tap(0));                                                // 开始跟练
  page.tapRow(tap(1));                                                // 系统方案（进这一层后选中从第一行开始）
  page.tapNext();
  console.assert(page.data.pos === '6 / 21' && page.data.prev === true && page.data.next === true && sel(page) === '上肢负重强化', '点 › 往后翻一屏：选中跳 5 行到第 6 行（上肢负重强化）: ' + sel(page));
  page.tapNext(); page.tapNext(); page.tapNext();
  console.assert(page.data.pos === '21 / 21' && page.data.next === false && sel(page) === '久坐肩颈放松', '一直翻：到最后一行就停');
  page.tapPrev();
  console.assert(page.data.pos === '16 / 21' && sel(page) === '核心激活', '点 ‹ 往前翻一屏: ' + sel(page));

  // ---- 方案与动作：自拟方案 / 系统方案 / AI 排课 / 动作库。还没有自拟方案时只有「自己排」 ----
  page.onKeyUp(key('Backspace')); page.onKeyUp(key('Backspace'));     // 回第一层
  page.tapRow(tap(1));
  console.assert(page.data.name === '方案与动作' && page.data.tag === '训练 / 方案' && names(page) === '自拟方案,系统方案,AI 排课,动作库' && metas(page) === '0 套,,,', '方案与动作四行，自拟方案右边写 0 套: ' + names(page) + ' / ' + metas(page));
  page.onKeyUp(key('Backspace'));                                     // 回第一层
  // 个人资料（首页第三行）：只有个人信息 + 训练记录两行；个人信息里再调四项
  page.tapRow(tap(2));
  console.assert(page.data.name === '个人资料' && names(page) === '个人信息,训练记录' && page.data.hint === '单击进入 · 双击返回', '进个人资料：个人信息 + 训练记录两行');
  page.tapRow(tap(0));
  console.assert(page.data.name === '个人信息' && names(page) === '体重,身高,性别,年龄' && metas(page) === '65 公斤,170 厘米,男,30 岁' && page.data.hint === '单击一项调数值 · 双击返回', '个人信息：体重 65 公斤 / 身高 170 / 男 / 30 岁');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.rows[0].meta === '‹ 65 公斤 ›' && page.data.hint === '前后滑加减 · 单击确认 · 双击取消' && global.wx.store.profile === undefined, '单击体重开始调：还没存');
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.rows[0].meta === '‹ 67 公斤 ›', '向前滑两格：67 公斤');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.rows[0].meta === '65 公斤' && global.wx.store.profile === undefined, '双击取消：还是 65 公斤，没存');
  page.onKeyUp(key('Enter')); page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));
  console.assert(page.data.rows[0].meta === '66 公斤' && global.wx.store.profile.weight === 66, '再调一次、单击确认：存成 66 公斤');
  page.onKeyUp(key('Backspace'));                                     // 回个人资料
  page.onKeyUp(key('Backspace'));                                     // 回第一层
  page.tapRow(tap(1));                                                // 重新进方案与动作
  page.tapRow(tap(0));
  console.assert(page.data.name === '自拟方案' && names(page) === '自己排' && metas(page) === '新建方案', '还没有自拟方案: ' + names(page));
  page.tapRow(tap(0));
  console.assert(global.wx.navigated[1] === '/pages/plan/index' && app.globalData.draft && app.globalData.draft.blocks.length === 0, '点自己排 → 带着空草稿去排课页');
  page.onShow();                                                      // 从排课页回来（没保存）
  console.assert(page.data.name === '自拟方案' && sel(page) === '自己排', '回来还停在自拟方案');

  // ---- 有了自己排的方案：列出来，打开后可以开始跟练或编辑方案 ----
  global.wx.store.myPlans = [{ id: 'm1', name: '周日胸肩', blocks: [{ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 }] }];
  page.onShow();
  console.assert(names(page) === '周日胸肩,自己排' && metas(page) === '1 个动作 · 2 组 · 01:15,新建方案', '自拟方案列出存着的方案: ' + names(page) + ' / ' + metas(page));
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === '方案与动作' && metas(page).indexOf('1 套') === 0, '方案与动作：自拟方案右边写 1 套');
  page.tapRow(tap(0));
  page.tapRow(tap(0));
  console.assert(page.data.name === '周日胸肩' && page.data.tag === '自拟方案' && names(page) === '开始跟练,编辑方案' && page.data.info.map((r) => r.text).join() === '俯卧撑' && page.data.pos === '1 / 2', '打开一套: ' + names(page));
  page.tapRow(tap(1));
  console.assert(global.wx.navigated[2] === '/pages/plan/index' && app.globalData.draft.id === 'm1' && app.globalData.draft.name === '周日胸肩', '点编辑方案 → 带着这套去排课页');
  page.onShow();
  page.tapRow(tap(0));
  console.assert(page.data.name === '周日胸肩' && page.data.tag === '跟练 / 确认方案' && names(page) === '开始这套训练,返回换方案' && page.data.info.map((r) => r.text).join() === '俯卧撑', '点开始跟练 → 先确认');
  page.tapRow(tap(0));
  console.assert(global.wx.navigated[3] === '/pages/train/index' && app.globalData.plan.id === 'm1', '点开始这套训练 → 跳跟练页');
  page.onShow();
  page.tapRow(tap(1));
  console.assert(page.data.tag === '自拟方案' && sel(page) === '开始跟练', '点返回换方案：回到这套的详情');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === '自拟方案' && sel(page) === '周日胸肩', '双击回自拟方案');

  // ---- 从「开始跟练」进自拟方案：选一套直接确认；训练记录那一行去训练记录页 ----
  const other = await open();
  other.tapRow(tap(0)); other.tapRow(tap(0));
  console.assert(other.data.name === '自拟方案' && other.data.tag === '跟练 / 选方案' && names(other) === '周日胸肩' && metas(other) === '1 个动作 · 2 组 · 01:15', '开始跟练 → 自拟方案：每套一行: ' + metas(other));
  other.tapRow(tap(0));
  console.assert(other.data.tag === '跟练 / 确认方案' && names(other) === '开始这套训练,返回换方案' && other.data.info.map((r) => r.text).join() === '俯卧撑', '选一套 → 确认方案；动作在下面的详情块里');
  other.onKeyUp(key('ArrowDown'));                                    // 第一行向后滑，绕到「返回换方案」
  console.assert(sel(other) === '返回换方案' && other.data.pos === '2 / 2', '确认方案只有两个选项，滑不到动作上');
  const hist = await open();
  hist.tapRow(tap(2));                                                // 个人资料
  hist.tapRow(tap(1));                                                // 训练记录
  console.assert(global.wx.navigated[4] === '/pages/history/index', '个人资料 → 训练记录 → 去训练记录页');

  // ---- 没有自拟方案时从「开始跟练」进来：直接去排一套 ----
  delete global.wx.store.myPlans;
  const fresh = await open();
  fresh.tapRow(tap(0)); fresh.tapRow(tap(0));
  console.assert(fresh.data.name === '自拟方案' && fresh.data.tag === '跟练 / 选方案' && names(fresh) === '' && fresh.data.pos === '', '从开始跟练进来、没有自拟方案：列表是空的，没有建方案的入口（照原型）');
  const navCount = global.wx.navigated.length;
  const e3 = key('Enter'); fresh.onKeyUp(e3);
  fresh.tapRow(tap(0));
  console.assert(e3.prevented && global.wx.navigated.length === navCount && fresh.data.name === '自拟方案', '空的列表：单击拦下了但没反应，也不跳页');

  // ---- AI 排课的结果「加入自拟方案」以后：别的页面让首页直接打开自拟方案那一层，只打开一次 ----
  const jump = await open();
  jump.onKeyUp(key('Enter'));                                       // 先走到别处（选择训练方案）
  setOpenPath(['plans', 'personal']);
  jump.onShow();
  console.assert(jump.data.tag === '训练 / 方案' && jump.data.name === '自拟方案' && names(jump) === '自己排' && sel(jump) === '自己排', '首页显示时直接打开自拟方案（这时还没有自拟方案，只有自己排）: ' + jump.data.name);
  jump.onKeyUp(key('Backspace'));
  jump.onShow();
  console.assert(jump.data.name === '方案与动作', '只打开一次：双击回到方案与动作，之后再显示不会又跳回自拟方案');

  console.done('home-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
