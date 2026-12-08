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
  console.assert(names(page) === '预设方案,动作库,AI 排课,自己排', '第一层四行: ' + names(page));
  console.assert(page.data.pos === '1/4', '位置 1/4: ' + page.data.pos);
  console.assert(page.data.showHint === true, '第一次打开显示提示');

  // ---- 眼镜：单击进层，向前滑选行，最后一层单击开练 ----
  let e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.title === '预设方案' && names(page) === '系统方案,我的方案', '单击「预设方案」进第二层');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '系统方案' && names(page) === '全身,胸,背,肩臂,腿' && page.data.pos === '1/7', '单击「系统方案」进第三层，全身在前（7 行，一屏先显示 5 行）: ' + names(page));
  console.assert(page.data.next === true && page.data.prev === false, '7 行放不下一屏：选中第一行时右上角只出现「往后翻」');
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.pos === '2/7' && page.data.rows[1].sel === true && page.data.rows[1].mark === '▶' && page.data.rows[1].off === false, '向前滑选中第二行');
  console.assert(page.data.rows.filter((r) => r.sel).length === 1 && page.data.rows.filter((r) => r.mark).length === 1, '恰好一行选中');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '胸 · 要器械' && names(page) === '入门,中等,进阶' && durs(page) === '9 分钟,13 分钟,3 分钟', '单击「胸」进第四层（进阶只剩双杠臂屈伸）: ' + page.data.title + ' / ' + durs(page));
  console.assert(page.data.next === false && page.data.prev === false, '3 行放得下，没有翻页');
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.pos === '3/3', '滑到「进阶」');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.navigated.join() === '/pages/train/index', '单击开练 → 跳跟练页: ' + global.wx.navigated.join());
  console.assert(app.globalData.plan && app.globalData.plan.id === 'cell-胸-进阶' && app.globalData.plan.blocks.length === 1, '传给跟练页的是胸进阶（双杠臂屈伸）');

  // ---- 从跟练页回来：还停在胸那一层；双击一层层回去，选中还原 ----
  page.onShow();
  console.assert(page.data.title === '胸 · 要器械' && page.data.pos === '3/3', '回到首页还停在「胸」那一层，选中还是进阶');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.title === '系统方案' && page.data.pos === '2/7', '双击回第三层，选中是胸: ' + page.data.pos);

  // ---- 手机：右上角的 › ‹ 翻一屏，够得着第 6、7 行 ----
  page.tapPrev();                                                     // 现在选中第 2 行（胸）
  console.assert(page.data.pos === '1/7' && page.data.prev === false && page.data.next === true && page.data.rows[0].sel === true, '点 ‹ 往前翻一屏：回到第 1 行（全身），这时没有「往前翻」');
  page.tapNext();
  console.assert(page.data.pos === '6/7' && names(page) === '背,肩臂,腿,腹,拉伸' && page.data.rows[3].sel === true && page.data.rows[3].name === '腹', '点 › 往后翻一屏：选中跳 5 行到第 6 行（腹），窗口跟着挪: ' + names(page));
  page.tapNext();
  console.assert(page.data.pos === '7/7' && page.data.next === false && page.data.prev === true && page.data.rows[4].sel === true && page.data.rows[4].name === '拉伸', '再翻：到最后一行（拉伸）就停，只剩「往前翻」');
  page.tapPrev();
  console.assert(page.data.pos === '2/7' && page.data.rows[1].sel === true && page.data.rows[1].name === '胸', '点 ‹ 往前翻一屏：回到第 2 行（胸）');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.title === '预设方案' && page.data.pos === '1/2', '双击回第二层，选中是系统方案');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.title === 'Rokidgym' && page.data.pos === '1/4', '双击回第一层');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.title === 'Rokidgym' && global.wx.navigated.length === 1, '第一层双击不拦（交给系统退出智能体）');
  console.assert(page.data.showHint === false, '操作过三次以后提示不再显示');

  // ---- 第一层点「AI 排课」去排课页；其余的点哪行进哪行 ----
  page.tapRow(tap(2));
  console.assert(page.data.title === 'Rokidgym' && global.wx.navigated.join() === '/pages/train/index,/pages/ai-plan/index', '点「AI 排课」→ 去排课页');
  page.onShow();                                                     // 从排课页回来
  console.assert(page.data.title === 'Rokidgym' && page.data.pos === '3/4' && page.data.rows[2].sel === true, '回来时首页还在第一层，选中在「AI 排课」');
  page.tapRow(tap(1));
  console.assert(page.data.title === 'Rokidgym' && global.wx.navigated.join() === '/pages/train/index,/pages/ai-plan/index,/pages/library/index', '点「动作库」→ 去动作库页');
  page.onShow();
  page.tapRow(tap(0));
  console.assert(page.data.title === '预设方案', '点「预设方案」进第二层');
  page.tapRow(tap(1));
  console.assert(page.data.title === '我的方案' && names(page) === '自己排', '没有个人方案也能自己排: ' + names(page));
  page.tapRow(tap(0));
  console.assert(global.wx.navigated[3] === '/pages/plan/index' && app.globalData.draft.blocks.length === 0, '空列表也能新建草稿');

  // ---- 有了自己排的方案：列出来，点了开练 ----
  global.wx.store.myPlans = [{ id: 'm1', name: '周日胸肩', blocks: [{ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 }] }];
  page.onShow();
  console.assert(names(page) === '周日胸肩,自己排' && durs(page) === '1 分 15 秒,', '我的方案列出存着的方案: ' + names(page) + ' / ' + durs(page));
  page.tapRow(tap(0));
  console.assert(names(page) === '开练,编辑', '个人方案可开练或编辑');
  page.tapRow(tap(0));
  console.assert(app.globalData.plan.id === 'm1' && global.wx.navigated.length === 5, '点开练启动已存方案');

  // ---- 另开一个首页：全身入门是出厂自带的那套；拉伸那一层全是徒手，标题不带「要器械」 ----
  delete global.wx.store.myPlans;
  const whole = await open();
  whole.tapRow(tap(0)); whole.tapRow(tap(0)); whole.tapRow(tap(0));
  console.assert(whole.data.title === '全身 · 要器械' && names(whole) === '入门,中等,进阶' && durs(whole) === '5 分钟,13 分钟,9 分钟', '全身那一层（中等、进阶里有要器械的，所以标题提醒）: ' + whole.data.title + ' / ' + durs(whole));
  whole.tapRow(tap(0));
  console.assert(app.globalData.plan.id === 'cell-全身-入门' && app.globalData.plan.blocks.map((b) => b.slug).join() === 'jumping-jack,cardio-seal-jacks,march-in-place', '全身入门 = 这一类里入门的 3 个动作');
  const st = await open();
  st.tapRow(tap(0)); st.tapRow(tap(0));
  st.tapRow(tap(6));                                                  // 拉伸是第 7 行（眼镜上滑到，手机上翻一屏再点）
  console.assert(st.data.title === '拉伸' && names(st) === '热身,放松,久坐' && durs(st) === '3 分钟,15 分钟,2 分钟', '拉伸那一层：三个场景，全是徒手（放松里单侧的动作左边一组、右边一组，所以是 15 分钟）: ' + st.data.title + ' / ' + durs(st));
  st.tapRow(tap(1));
  const relax = app.globalData.plan.blocks;
  console.assert(app.globalData.plan.id === 'cell-拉伸-放松' && new Set(relax.map((b) => b.slug)).size === 15 && relax.length === 22 && relax.every((b) => b.sets === 1), '拉伸放松 = 15 个动作各一组；其中 7 个单侧的拆成左右两段，一共 22 段: ' + relax.length);

  console.done('home-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
