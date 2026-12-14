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
  console.assert(page.data.name === '系统方案' && page.data.context === '全身 · 3 套方案' && page.data.pos === '1 / 3' && page.data.hasTabs === true && page.data.tabs.map((t) => t.text).join() === '全身,上肢,胸部,背部,下肢,核心,拉伸' && page.data.rows.length === 3 && metas(page) === '08:45,17:40 · 器械,36:25 · 器械', '单击「系统方案」：顶上七个分类、在全身，下面只列这一类的三套: ' + metas(page));
  console.assert(page.data.next === false && page.data.prev === false && page.data.tabs[0].on === true && page.data.tabs.every((t) => !t.hot) && page.data.hint === '前后滑选方案 · 向后滑到分类 · 单击确认', '三套一屏放得下，不用翻页；焦点在第一套上，不在分类栏上；提示里的方向就是实际能到分类栏的方向（向后滑）');
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.pos === '2 / 3' && sel(page) === 'HIIT 间歇' && page.data.rows.filter((r) => r.sel).length === 1, '向前滑选中第二行');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.name === 'HIIT 间歇' && page.data.tag === '跟练 / 确认方案' && page.data.context === '6 个动作 · 18 组 · 17:40' && page.data.hint === '需准备：器械' && names(page) === '开始这套训练,返回换方案' && page.data.pos === '1 / 2' && page.data.info.map((r) => r.text).join() === '波比跳,跳箱,…还有 16 段' && page.data.hasInfo === true && page.data.showHint === true, '进确认方案：开始在最上面，返回换方案在它下面，每个动作在详情块里（放不下 5 个，先给两个，其余并成一行）: ' + page.data.info.map((r) => r.text).join());
  // 系统方案的确认页用动作图览：整套方案的动作示意图同屏看全，排到什么显示什么
  const cards = (p) => (p.data.moveCards || []).map((c) => c.name).join();
  console.assert(page.data.showOverview === true && cards(page) === '波比跳,跳箱,深蹲跳,原地高抬腿,战绳,跳绳' && page.data.moveRows.map((r) => r.cards.length).join() === '3,3' && page.data.moveCards.every((c) => c.src.startsWith('/assets/moves/')), '系统方案确认页：6 个动作的示意图 3×2 同屏: ' + cards(page));
  console.assert(page.data.overviewCls === 'root overview-root' && page.data.listCls === 'root hidden' && page.data.overviewRows.map((r) => r.text).join() === '开始这套训练,返回换方案' && page.data.hasMore === true && page.data.overviewRows.every((r) => r.w === 144) && page.data.moreStyle.w === 144, '确认页图览下面是定宽 144px 的 开始这套训练 / 返回换方案 / 明细');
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
  console.assert(e.prevented && page.data.name === '系统方案' && page.data.context === '全身 · 3 套方案' && page.data.pos === '2 / 3', '单击「返回换方案」：回系统方案，还是全身这一类、刚才那一套');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === '选择训练方案' && sel(page) === '系统方案', '双击回选择训练方案，选中还原');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === 'Rokidgym' && sel(page) === '开始跟练', '双击回第一层');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.name === 'Rokidgym' && global.wx.navigated.length === 1, '第一层双击不拦（交给系统退出智能体）');
  // 不认识的键也拦掉，不交给系统：眼镜上一次滑动会连带送来别的键，放行的话系统自己挪焦点，高亮就跳回去（12-01 全拦的版本在眼镜上正常）
  e = key('KeyZ'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.name === 'Rokidgym' && sel(page) === '开始跟练', '不认识的键也拦掉，选中不动');
  console.assert(page.data.showHint === true && page.data.hint === '前后滑选中 · 单击确认', '提示每次都显示（照原型；以前只显示头三次）');

  // 背部激活：普通明细不抢焦点，只选中末行「还有 8 段」。展开后翻页能看齐所有 10 段。
  const detail = await open();
  detail.tapRow(tap(0)); detail.tapRow(tap(1)); detail.tapTab(tap(3)); detail.tapRow(tap(0));
  console.assert(detail.data.info.at(-1).text === '…还有 8 段', '背部激活省略八段');
  detail.onKeyUp(key('ArrowUp')); detail.onKeyUp(key('ArrowUp'));
  console.assert(detail.data.moreHot && detail.data.info.at(-1).more && sel(detail) === '', '镜腿可选中展开入口，普通明细仍不可选');
  detail.onKeyUp(key('Enter'));
  const all = detail.data.info.map((r) => r.text);
  while (detail.data.next && all.length < 10) {
    detail.onKeyUp(key('ArrowUp'));
    all.push(...detail.data.info.map((r) => r.text));
  }
  console.assert(detail.data.context === '动作明细' && all.length === 10 && all.every((s) => !s.includes('还有')) && !detail.data.next, '展开后能读到所有十段，不折叠');
  detail.onKeyUp(key('Backspace'));
  console.assert(detail.data.name === '背部激活' && detail.data.info.at(-1).text === '…还有 8 段', '双击只回原方案');
  detail.tapMore();
  console.assert(detail.data.context === '动作明细' && detail.data.prev === false, '点按同样从明细第一页打开');
  detail.tapNext();
  console.assert(detail.data.prev, '点按可以翻页');
  detail.tapRow(tap(0));
  console.assert(detail.data.name === '背部激活' && detail.data.info.at(-1).text === '…还有 8 段', '点按返回原方案');

  // ---- 镜腿：焦点按画面顺序，不因刷新跳回；单击才确认 ----
  page.tapRow(tap(0)); page.tapRow(tap(1));
  page.onKeyUp(key('ArrowDown'));
  console.assert(page.data.tabs[6].hot && page.data.tabs[0].on && page.data.rows.every((r) => !r.sel), '第一套向后滑一步，到相邻的拉伸标签，不切分类');
  page.onShow();
  console.assert(page.data.tabs[6].hot && page.data.tabs[0].on, '重新显示页面仍保留焦点，不跳回全身');
  page.onKeyUp(key('ArrowUp'));
  console.assert(sel(page) === '全身有氧基础', '向前滑一步原路回第一套');
  page.onKeyUp(key('ArrowDown')); page.onKeyUp(key('Enter'));
  console.assert(names(page) === '练前动态热身,练后全身放松,久坐肩颈放松' && page.data.context === '拉伸 · 3 套方案' && page.data.pos === '1 / 3' && page.data.tabs[6].on, '单击才切到拉伸');

  // ---- 手机：点分类直接切过去；点一套进确认方案；双击回来还在这一类 ----
  page.tapTab(tap(4));
  console.assert(names(page) === '下肢激活,下肢力量,下肢强化' && page.data.context === '下肢 · 3 套方案' && page.data.pos === '1 / 3' && page.data.tabs[4].on === true, '点「下肢」：切到下肢这一类');
  page.tapRow(tap(1));
  console.assert(page.data.name === '下肢力量' && page.data.tag === '跟练 / 确认方案', '点一套进确认方案');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === '系统方案' && page.data.context === '下肢 · 3 套方案' && page.data.pos === '2 / 3', '双击回系统方案：还在下肢这一类、刚才那一套上');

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
  console.assert(page.data.showOverview === true && cards(page) === '俯卧撑' && page.data.moveCards[0].width === 442, '自拟方案详情页也用动作图览（单动作占满一行）');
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
  console.assert(other.data.showOverview === true && cards(other) === '俯卧撑', '自拟方案确认页同样是动作图览');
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

  // 序号相对于屏幕，不能当成全部方案的下标。确认页和展开明细都应开始同一套。
  const { run } = require('../rules/commands.js');
  const voiced = await open();
  const say = (target, args = {}) => {
    const ctx = voiced.voiceContext();
    const call = target ? {name:'open_screen',args:{target,...args}} : args;
    const res = run(call, ctx);
    return res.ok ? voiced.voiceEffect(res.effects[0]) : res.say;
  };
  say('presets'); say('select',{label:'核心'});
  console.assert(voiced.voiceContext().visibleLabels.join() === '核心激活,核心力量,核心强化', '语音拿到的是当前分类可见三个名字');
  console.assert(say('select',{index:4}) && voiced.data.name === '系统方案', '越界序号不会绕到第一套');
  say('select',{index:2});
  console.assert(voiced.voiceContext().visiblePlan.name === '核心力量' && voiced.voiceContext().confirmPlan, '语音选第二套定位到当前分类');
  voiced.tapMore();
  say(null,{name:'plan_start'});
  console.assert(global.wx.navigated.at(-1) === '/pages/train/index' && app.globalData.plan.name === '核心力量', '从动作明细可以直接语音开练');
  global.wx.store.myPlans = Array.from({ length: 7 }, (_, i) => ({ id: 'sel' + i, name: '重名方案', blocks: [{slug: 'plank', sets: 2, workSec: 30, restSec: 10}] }));
  say('home');
  voiced.tapRow(tap(1)); voiced.tapRow(tap(0)); voiced.tapNext();
  const expected = voiced.data.rows[1].id;
  console.assert(expected !== 'sel1' && voiced.voiceContext().visibleLabels.length === 4, '翻页后可见方案不含自己排');
  say('select',{index:2});
  console.assert(voiced.voiceContext().visiblePlan.id === expected && voiced.data.tag === '自拟方案', '打开重名自拟方案按可见序号准确定位');
  say(null,{name:'plan_start'});
  console.assert(app.globalData.plan.id === expected, '自拟详情直接语音开练');
  say('profile'); voiced.tapRow(tap(0)); voiced.tapRow(tap(0));
  global.wx.store.profile.height = 185;
  const weight = (weight) => voiced.voiceEffect({ type: 'profile', weight });
  console.assert(weight(29) && global.wx.store.profile.weight === 66 && voiced.adjust, '越界不改存储，也不取消手动编辑');
  console.assert(weight(68).includes('68') && !voiced.adjust && voiced.data.rows[0].meta === '68 公斤' && global.wx.store.profile.height === 185, '体重确认后刷新界面且不误改身高');
  const demo = { type: 'demo', op: 'view', right: true };
  console.assert(!!voiced.voiceEffect({ ...demo, slug: 'plank' }), '缺少右侧示范时明确说明');
  voiced.voiceEffect({ ...demo, slug: 'side-plank' });
  console.assert(global.wx.navigated.at(-1) === '/pages/library/index?demo=side-plank&right=1', '首页直接打开指定动作的右侧示范');
  global.wx.store.records = [{ at: 1, plan: global.wx.store.myPlans[1] }, { at: 2, plan: global.wx.store.myPlans[2] }];
  say('home'); say(null,{name:'record_repeat'});
  console.assert(app.globalData.plan.id === 'sel2', '首页默认重练最近一次');
  voiced.voiceEffect({type:'screen',target:'repeat',index:2});
  console.assert(app.globalData.plan.id === 'sel1', '首页可以点名重练第二条记录');

  console.done('home-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
