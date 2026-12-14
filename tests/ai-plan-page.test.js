require('./tap.js');
// AI 排课页的页面测试：node tests/ai-plan-page.test.js
// rules/ai-plan.test.js 测的是每一层显示什么；这里测页面本身接得对不对：按键、点按、翻页、去跟练页、加入自拟方案、双击回上一层。
// 页面放到假的 wx / getApp 上真跑。界面长什么样只能在模拟器里看。
// 下面的算例按当前动作库手推；排课条件里的「器械」包括哑铃、杠铃和健身房器械。
const { loadPage } = require('./page.js');
const { run } = require('../rules/commands.js');
const { instructions, toolSpecs } = require('../rules/tools.js');

global.wx = {
  store: {},
  getStorageSync: (k) => global.wx.store[k],
  setStorageSync: (k, v) => { global.wx.store[k] = v; },
  navigated: [],
  backs: 0,
  navigateTo: ({ url }) => { global.wx.navigated.push(url); },
  navigateBack: () => { global.wx.backs++; },
};
const app = { globalData: { plan: null, draft: null } };
global.getApp = () => app;

(async () => {
  // 一个打开好的排课页（和平台的顺序一样：先 onLoad 再 onShow）
  const open = async () => {
    const p = Object.assign({}, await loadPage('ai-plan'));
    p.data = { ...p.data };
    p.setData = (o) => Object.assign(p.data, o);
    p.onLoad(); p.onShow();
    return p;
  };
  const names = (p) => p.data.rows.map((r) => r.text).join(',');
  const values = (p) => p.data.rows.map((r) => r.meta).join(',');
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const tap = (i) => ({ currentTarget: { dataset: { i: String(i) } } });

  // ---- 不改条件的路：进来选中在第一行，向后滑一次绕到「排课」，单击；选中就在「开始跟练」上，单击去跟练页 ----
  const quick = await open();
  console.assert(quick.data.tag === 'AI 排课' && quick.data.name === 'AI 排课' && names(quick) === '时长,部位,难度,器械,排课' && values(quick) === '15 分钟,全身,入门,没有,', '条件层：四行条件加主操作「排课」，默认是冷启动的值: ' + values(quick));
  console.assert(quick.data.pos === '1 / 5' && quick.data.rows[0].sel === true && quick.data.rows[4].main === true && quick.data.rows[4].off === true, '一进来选中在第一行「时长」，不默认停在「排课」上；「排课」没选中也是主操作');
  console.assert(quick.data.result === undefined && quick.data.showHint === true && quick.data.hint === '前后滑选条件 · 单击改它 · 「排课」排出方案' && quick.data.prev === false && quick.data.next === false, '条件层：有操作提示，5 行放得下不用翻页');
  quick.onKeyUp(key('ArrowDown'));                                   // 第一行向后滑一次：绕到最后的「排课」
  console.assert(quick.data.pos === '5 / 5' && quick.data.rows[4].sel === true && quick.data.rows[4].bar === false && quick.data.rows[4].hasBand === true && quick.data.rows[4].bandColor === '#40FF5E' && quick.data.rows[4].icon === '\uE326', '向后滑一次到「排课」（选中的主操作：亮绿底、没有左竖条，麦克风图标）');
console.assert(quick.data.rows.map((r) => r.icon).join('') === '\uE19A\uE2F2\uE492\uE0B6\uE326', '条件层四行加排课：时钟 / 列表 / 计时 / 杠铃 / 麦克风（照原型）');
  quick.onKeyUp(key('Enter'));
  console.assert(quick.data.tag === 'AI 排课 / 结果' && quick.data.name === '全身15分钟' && quick.data.context === '4 个动作 · 20 组 · 14:45 · 徒手' && names(quick) === '开始跟练,加入自拟方案,先不练' && quick.data.rows[0].sel === true && quick.data.rows[0].main === true && quick.data.pos === '1 / 3', '单击「排课」：冷启动那套，主操作「开始跟练」在最上面、一进去就选中它: ' + names(quick));
  console.assert(quick.data.showHint === true && quick.data.hint === '前后滑选中 · 单击确认' && quick.data.next === false && quick.data.prev === false && quick.data.info.map((r) => r.text).join() === '臀桥,…还有 3 段' && quick.data.hasInfo === true, '结果层：只有三行，不用翻页；动作在详情块里（放不下 4 个，先给一行）；提示照原型每次都显示');
  const drawn = (p) => (p.data.moveRows || []).flatMap((row) => row.cards);
  console.assert(quick.data.showOverview && quick.data.moveRows?.map((row) => row.cards.length).join() === '2,2' && drawn(quick).map((card) => card.name).join() === '臀桥,俯卧撑,小燕飞,平板支撑', '15 分钟结果首屏显示 2×2 动作示意图');
  console.assert(drawn(quick).length === 4 && drawn(quick).every((card) => card.src?.startsWith('/assets/moves/')), '每个动作有独立动作示意图');
  quick.onKeyUp(key('Enter'));
  console.assert(global.wx.navigated.join() === '/pages/train/index' && app.globalData.plan.id === 'ai-全身-入门-15', '单击「开始跟练」去跟练页');

  // ---- 眼镜：改时长、部位、难度、器械，滑到「排课」；结果层的动作行点了没反应；滑回「开始跟练」单击才开练 ----
  const page = await open();
  let e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.name === '时长' && page.data.tag === 'AI 排课' && page.data.pos === '1 / 12' && names(page) === '5 分钟,10 分钟,15 分钟,20 分钟,25 分钟', '单击「时长」进值层：一屏 5 个值: ' + names(page));
  console.assert(page.data.next === true && page.data.prev === false, '时长比一屏长：后面的翻页按钮显示，前面的先不显示');
  for (let i = 0; i < 5; i++) page.onKeyUp(key('ArrowUp'));          // 到第 6 行：30 分钟
  console.assert(page.data.pos === '6 / 12' && names(page) === '20 分钟,25 分钟,30 分钟,35 分钟,40 分钟' && page.data.rows[2].sel === true && page.data.rows[2].i === 5, '滑到一屏之外：窗口跟着选中走，每行带着它在列表里的序号: ' + names(page));
  page.onKeyUp(key('Enter'));
  console.assert(page.data.name === 'AI 排课' && page.data.pos === '1 / 5' && values(page) === '30 分钟,全身,入门,没有,', '选了 30 分钟：回到条件层，选中还在「时长」: ' + values(page));

  // ---- 手机：点「部位」进值层（7 类，一屏先显示 5 个），点「胸」----
  page.tapRow(tap(1));
  console.assert(page.data.name === '部位' && names(page) === '全身,胸,背,肩臂,腿' && page.data.pos === '1 / 7' && page.data.next === true, '点「部位」进值层: ' + names(page));
  page.tapRow(tap(1));
  console.assert(page.data.name === 'AI 排课' && page.data.pos === '2 / 5' && values(page) === '30 分钟,胸,入门,没有,', '点了胸：回到条件层，选中在「部位」: ' + values(page));

  // ---- 眼镜：往后依次改难度、器械，滑到「排课」单击 ----
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));           // 难度
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));           // 选「中等」
  console.assert(values(page) === '30 分钟,胸,中等,没有,' && page.data.pos === '3 / 5', '难度改成中等');
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));           // 器械
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));           // 选「有」
  console.assert(values(page) === '30 分钟,胸,中等,有,' && page.data.pos === '4 / 5', '器械改成有');
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.pos === '5 / 5' && page.data.rows[4].sel === true, '滑到「排课」');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.name === '胸30分钟' && page.data.context === '8 个动作 · 36 组 · 29:40 · 要器械' && page.data.rows[0].sel === true && page.data.pos === '1 / 3', '单击「排课」进结果层，选中在「开始跟练」上: ' + page.data.context);
  console.assert(names(page) === '开始跟练,加入自拟方案,先不练' && page.data.info.map((r) => r.text).join() === '上斜推胸,…还有 7 段' && page.data.rows.map((r) => r.icon).join('') === '\uE3D0\uE260\uE4F6', '结果层：有器械，胸的中等 5 个 + 借胸入门的 3 个；三行操作下面放不下 8 个动作，先给一行；三行是播放 / 文件夹 / 叉（照原型）: ' + page.data.info.map((r) => r.text).join());
  console.assert(page.menu.level().note === '加入了胸入门动作', '放宽了什么记在规则层的 note 里（原型里结果层不显示这一行说明）: ' + page.menu.level().note);

  // ---- 眼镜：普通动作不可选，滑到末尾的「…还有 7 段」再单击才展开 ----
  const resultTitle = page.data.name;
  for (let i = 0; i < 3; i++) page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.moreHot === true && page.data.rows.every((r) => !r.sel) && page.data.info.filter((r) => r.more).length === 1, '越过「先不练」只高亮展开入口');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.context === '动作明细' && names(page) === '返回方案' && page.data.next === true, '单击展开明细，不开始跟练');
  const segments = page.data.info.map((r) => r.text);
  page.onKeyUp(key('ArrowUp'));
  segments.push(...page.data.info.map((r) => r.text));
  console.assert(segments.length === 8 && segments[0] === '上斜推胸' && page.data.next === false, '两屏能看完八段，含摘要已显示的第一段');
  let canceledOnKey = false;
  page.cancelVoice = () => { canceledOnKey = true; };
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.name === resultTitle && page.data.moreHot === true && canceledOnKey, '双击取消语音、关闭明细，回原结果和展开入口');

  // ---- 「先不练」回条件层；再排一次，选中就在「开始跟练」上，单击去跟练页 ----
  page.onKeyUp(key('ArrowDown'));                                    // 展开入口往回到「先不练」
  e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && global.wx.navigated.length === 1 && page.data.name === 'AI 排课' && page.data.pos === '5 / 5', '点「先不练」：回到条件层，选中在「排课」上，不去跟练页');
  page.onKeyUp(key('Enter'));                                          // 再排一次
  console.assert(page.data.name === '胸30分钟' && page.data.rows[0].sel === true && page.data.rows[0].hasBand === true && page.data.rows[0].bandColor === '#40FF5E' && page.data.info.length === 2, '回到结果层，选中还在「开始跟练」上（亮绿底）');
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.navigated.join() === '/pages/train/index,/pages/train/index' && app.globalData.plan.id === 'ai-胸-中等-30' && app.globalData.plan.blocks[0].slug === 'machine-incline-press', '选中「开始跟练」单击 → 带着刚排的这套去跟练页');

  // ---- 从跟练页回来：还在结果层；双击回条件层，条件和选中都在；条件层的双击不拦 ----
  page.onShow();
  console.assert(page.data.name === '胸30分钟' && page.data.rows[0].sel === true, '回来还停在结果层');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.name === 'AI 排课' && page.data.pos === '5 / 5' && page.data.rows[4].sel === true && values(page) === '30 分钟,胸,中等,有,', '双击回到条件层，选中在「排课」，条件都在: ' + values(page));
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.name === 'AI 排课' && global.wx.backs === 0, '条件层的双击不拦（交给系统返回首页）');

  // ---- 手机：‹ › 翻页；点窗口里的第几行 = 列表里的第几行；点「排课」才排课 ----
  delete global.wx.store.memory;                                      // 前一段手选的难度和器械已经记进记忆，这一段从干净的开始
  const phone = await open();
  phone.tapRow(tap(1)); phone.tapRow(tap(1));                         // 部位 → 胸
  phone.tapRow(tap(0));                                                // 时长
  phone.tapNext();
  console.assert(phone.data.name === '时长' && phone.data.pos === '6 / 12' && names(phone) === '20 分钟,25 分钟,30 分钟,35 分钟,40 分钟', '点 ›：往后翻一屏: ' + names(phone));
  phone.tapNext(); phone.tapNext();
  console.assert(phone.data.pos === '12 / 12' && names(phone) === '40 分钟,45 分钟,50 分钟,55 分钟,60 分钟' && phone.data.next === false, '翻到头：后面的按钮收起');
  phone.tapPrev();
  console.assert(phone.data.pos === '7 / 12' && phone.data.prev === true, '点 ‹：往前翻一屏');
  phone.tapRow(tap(5));                                                // 30 分钟：列表里的第 6 行，屏幕上只是第 2 行
  console.assert(phone.data.name === 'AI 排课' && values(phone) === '30 分钟,胸,入门,没有,', '点的是列表里的那一行，不是屏幕上的第几行: ' + values(phone));
  phone.tapRow(tap(4));                                                // 排课
  console.assert(phone.data.name === '胸18分30秒' && phone.data.rows[0].sel === true && phone.data.pos === '1 / 3' && names(phone) === '开始跟练,加入自拟方案,先不练' && phone.data.info.map((r) => r.text).join() === '俯卧撑,…还有 4 段' && phone.data.rows.map((r) => r.icon).join('') === '\uE3D0\uE260\uE4F6', '点了「排课」：进结果层（没器械：俯卧撑 4 个 + 借来的小燕飞，5 个动作；详情块先给一行）: ' + phone.data.info.map((r) => r.text).join());
  console.assert(phone.data.context.indexOf('18:30') >= 0 && phone.data.hint === '动作不够，只排到 18 分 30 秒', '排不满时标题、底栏和概要同时显示实际时长: ' + phone.data.context);

  // ---- 手机：直接点开明细、用 ‹ › 翻页、点「返回方案」；手动操作取消语音 ----
  let canceled = 0;
  phone.cancelVoice = () => { canceled++; };
  phone.tapMore();
  console.assert(phone.data.context === '动作明细' && names(phone) === '返回方案' && phone.data.prev === false, '直接点「…还有 N 段」打开明细第一页');
  console.assert(!phone.data.prev && !phone.data.next && phone.data.info[0].text === '俯卧撑' && phone.data.hint === '双击返回', '一屏能看完的明细不提示翻页');
  page.tapRow(tap(4));                                                // 前面已退回条件层，重新打开八段方案
  page.tapMore();
  let canceledOnPage = 0;
  page.cancelVoice = () => { canceledOnPage++; };
  page.tapNext();
  console.assert(page.data.prev === true && page.data.next === false && canceledOnPage === 1, '手机能翻到最后一页，并取消语音');
  page.tapPrev();
  console.assert(page.data.prev === false && page.data.info[0].text === '上斜推胸' && canceledOnPage === 2, '翻回第一页也取消语音');
  page.tapRow(tap(0));
  phone.tapRow(tap(0));
  console.assert(phone.data.name === '胸18分30秒' && phone.data.rows[0].sel === true && phone.data.hasMore && canceled === 2, '返回原方案和焦点；点按明细时取消语音');

  // ---- 加入自拟方案：存成一套个人方案，回首页（并让首页直接打开自拟方案那一层）；那一行变成已加入。先不练：回条件层 ----
  const navBefore = global.wx.backs;
  phone.tapRow(tap(1));                                                // 加入自拟方案
  console.assert(global.wx.backs === navBefore + 1 && JSON.stringify(app.globalData.openPath) === '["plans","personal"]', '加入以后离开这一页，并告诉首页直接打开自拟方案那一层');
  console.assert(global.wx.store.myPlans && global.wx.store.myPlans.length === 1 && global.wx.store.myPlans[0].id === 'manual-1' && global.wx.store.myPlans[0].name === '胸18分30秒' && global.wx.store.myPlans[0].blocks.length === 5, '加入自拟方案：存成一套个人方案（标识用下一个空着的，名字沿用排课器给的）');
  console.assert(phone.data.rows[1].text === '已加入自拟方案', '那一行改写成已加入');
  phone.tapRow(tap(1));                                                // 已加入自拟方案：再点 = 回首页看
  console.assert(global.wx.backs === navBefore + 2 && global.wx.store.myPlans.length === 1, '再点「已加入自拟方案」：只回首页，不重复存');
  phone.tapRow(tap(2));                                                // 先不练
  console.assert(phone.data.name === 'AI 排课' && phone.data.pos === '5 / 5', '点「先不练」：回条件层，选中还在「排课」');
  phone.tapRow(tap(4)); phone.tapRow(tap(2));
  console.assert(phone.data.name === 'AI 排课', '再排一次，先不练还是回条件层');

  // ---- 手机：部位有 7 类，翻一屏才看得到「拉伸」；点了拉伸，难度那一行变成「场景」----
  const seven = await open();
  seven.tapRow(tap(1));                                               // 部位
  seven.tapNext();
  console.assert(seven.data.name === '部位' && seven.data.pos === '6 / 7' && names(seven) === '背,肩臂,腿,腹,拉伸' && seven.data.next === true, '部位值层往后翻一屏：选中到第 6 行，第 7 行「拉伸」也进了窗口: ' + names(seven));
  seven.tapNext();
  console.assert(seven.data.pos === '7 / 7' && seven.data.next === false && seven.data.rows[4].sel === true && seven.data.rows[4].text === '拉伸', '再翻：停在最后一行「拉伸」');
  seven.tapRow(tap(6));                                                // 拉伸
  console.assert(values(seven) === '15 分钟,拉伸,热身,没有,' && names(seven) === '时长,部位,场景,器械,排课', '点了拉伸：档位自动回到「热身」，那一行叫「场景」: ' + values(seven));
  seven.tapRow(tap(4));                                                // 排课
  console.assert(seven.data.name === '拉伸2分20秒' && seven.data.pos === '1 / 3' && names(seven) === '开始跟练,加入自拟方案,先不练' && seven.data.info.map((r) => r.text).join() === '踝关节环绕,…还有 4 段', '拉伸排出来：热身 4 个动作 5 段（弓步压腿左右各一段）；详情块先给一行: ' + seven.data.info.map((r) => r.text).join());
  console.assert(seven.data.showOverview && drawn(seven).length === 4 && seven.menu.level().plan.blocks.length === 5 && drawn(seven).map((c) => c.name).join() !== drawn(quick).map((c) => c.name).join(), '拉伸单侧合成 4 张卡且保留原 5 段，内容跟着排出的方案走');
  console.assert(global.wx.navigated.length === 2, '点了「排课」只是出方案，还没去跟练页');

  // ---- 长课 60 分钟全身入门有器械：16 个动作 4×4 全在首屏，点明细仍能展开、返回回图览 ----
  const longPage = await open();
  longPage.tapRow(tap(0)); longPage.tapNext(); longPage.tapNext(); longPage.tapRow(tap(11)); // 时长 → 60 分钟
  longPage.tapRow(tap(3)); longPage.tapRow(tap(1));                                          // 器械 → 有
  longPage.tapRow(tap(4));                                                                   // 排课
  console.assert(longPage.data.showOverview && longPage.data.moveRows.map((r) => r.cards.length).join() === '4,4,4,4', '60 分钟长课首屏显示 4×4 动作示意图');
  console.assert(drawn(longPage).length === 16 && drawn(longPage).every((c) => c.src.startsWith('/assets/moves/')), '16 个动作全有独立动作示意图');
  console.assert(longPage.data.overviewRows[0].bg === '#40FF5E' && longPage.data.overviewRows[1].bg === '#0D2110', '底部操作栏仅选中项高亮，未选中普通项用规范暗底');
  longPage.tapMore();
  console.assert(longPage.data.showOverview === false && longPage.data.context === '动作明细', '打开明细切回明细页');
  longPage.tapRow(tap(0));
  console.assert(longPage.data.showOverview === true && drawn(longPage).length === 16, '关闭明细回到 4×4 图览');

  // ---- 5 分钟极短课（1–2 个动作）也能打开「明细」查看每段参数 ----
  const tiny = await open();
  tiny.tapRow(tap(0)); tiny.tapRow(tap(0)); tiny.tapRow(tap(4));
  console.assert(tiny.data.showOverview === true && tiny.data.hasMore === true, '1–2 段短课在图览下也保留「明细」入口');

  // ---- 偏好记忆：打开时的默认值从记忆里来；手选的难度、器械记回去；跳过的动作被换掉 ----
  // 练过三次胸（20、20、15 分钟的方案），每次都是第一组就跳过，一组都没做满
  global.wx.store.records = [20, 20, 15].map((minutes) => ({ at: minutes, seconds: 5, finished: false,
    plan: { id: 'x', name: 'x', blocks: [{ slug: 's', name: 's', part: '胸', sets: minutes, workSec: 60, restSec: 0 }] }, results: ['p' + 'n'.repeat(minutes - 1)] }));
  global.wx.store.memory = {
    signals: [{ at: 1, slug: 'bodyweight-squat', delta: -1 }],                                          // 训练中跳过过徒手深蹲
    level: '中等', gear: true, exclude: { jump: false, lunge: false, slugs: [] },
  };
  const remembered = await open();
  console.assert(values(remembered) === '20 分钟,全身,中等,有,', '默认值：常用时长 20 从训练记录里数，等级中等、有器械来自记忆；一组都没做满过，部位还是全身: ' + values(remembered));
  remembered.tapRow(tap(2));                                        // 难度
  remembered.tapRow(tap(0));                                        // 入门
  console.assert(global.wx.store.memory.level === '入门' && values(remembered) === '20 分钟,全身,入门,有,', '手选了难度：记进记忆，条件也变了');
  remembered.tapRow(tap(3));                                        // 器械
  remembered.tapRow(tap(0));                                        // 没有
  console.assert(global.wx.store.memory.gear === false && values(remembered) === '20 分钟,全身,入门,没有,', '手选了器械：记进记忆');
  remembered.tapRow(tap(1));                                        // 部位
  remembered.tapRow(tap(1));                                        // 胸
  console.assert(values(remembered) === '20 分钟,胸,入门,没有,' && global.wx.store.memory.sessions === undefined && global.wx.store.records.length === 3, '手选了部位：条件变了，但不往记忆里记，也不动训练记录（部位有自己的算法）');
  remembered.tapRow(tap(1)); remembered.tapRow(tap(0));             // 部位改回全身
  remembered.tapRow(tap(4));                                        // 排课
  console.assert(remembered.data.name === '全身20分钟' && names(remembered) === '开始跟练,加入自拟方案,先不练' && remembered.data.info.map((r) => r.text).join() === '臀桥,…还有 5 段', '跳过过的徒手深蹲没被排进来（腿这一组轮到的是臀桥、站姿提踵…；6 个动作，详情块先给一行）');
  console.assert(remembered.menu.level().rows.every((r) => r.name !== '徒手深蹲'), '排出来的里没有徒手深蹲');
  console.assert(global.wx.store.memory.signals.length === 1 && global.wx.store.records.length === 3 && global.wx.store.records[0].results[0].length === 20, '排课本身不改记忆，也不改训练记录');

  const speech = await open();
  const begin = () => speech.voiceEffect({type:'screen',target:'begin'});
  console.assert(!speech.voiceContext().visiblePlan && !!begin(), '条件页没有可直接开练的方案');
  global.wx.store.memory.exclude.slugs = ['hip-thrust'];
  speech.tapRow(tap(4));
  const ready = speech.voiceContext().visiblePlan;
  console.assert(ready.blocks.length && !ready.blocks.some(b => b.slug === 'hip-thrust') && speech.data.name === ready.name, '排课前读取最新排除条件，语音上下文与可见结果一致');
  const first = ready.blocks[0].slug;
  global.wx.store.memory = { ...global.wx.store.memory, exclude: { slugs: [first] } };
  speech.tapMore();
  app.globalData.draft = { id: 'unrelated', blocks: [] };
  begin();
  console.assert(global.wx.navigated.at(-1) === '/pages/train/index' && JSON.stringify(app.globalData.plan) === JSON.stringify(ready), '结果页展开明细时也能语音开始本套，不用旧草稿');
  speech.onKeyUp(key('Backspace')); speech.onKeyUp(key('Backspace'));
  speech.tapRow(tap(4));
  console.assert(!speech.voiceContext().visiblePlan.blocks.some(b => b.slug === first), '结果页当时说的长期排除只影响下一次排课');

  // 先手动选条件，再说“就这样排”。未提到的值沿用当前页面，不回退到默认或旧记忆。
  global.wx.store = {};
  const mixed = await open();
  mixed.tapRow(tap(0)); mixed.tapRow(tap(5)); // 30 分钟
  mixed.tapRow(tap(1)); mixed.tapRow(tap(3)); // 肩臂
  const picked = mixed.voiceContext();
  const byVoice = (ctx, args) => run({ name: 'plan_make', args }, ctx).effects.find(e => e.type === 'setDraft').draft;
  const untouched = byVoice(picked, {});
  console.assert(untouched.part === '肩臂' && untouched.constraints.minutes === 30, '口头确认沿用手选部位与目标时长');
  const changed = byVoice({ ...picked, memory: { level: '进阶', gear: true } }, { minutes: 10 });
  console.assert(changed.part === '肩臂' && changed.constraints.minutes === 10 && changed.level === '入门' && !changed.constraints.gear, '口头新值优先，手选优先于旧偏好');
  console.assert(instructions(picked) === instructions({ page: 'ai-plan' }) && JSON.stringify(toolSpecs(picked)) === JSON.stringify(toolSpecs({ page: 'ai-plan' })), '本地条件不发给模型');
  picked.planConditions.part = '胸';
  console.assert(mixed.menu.cond().part === '肩臂', '语音拿到条件副本');
  mixed.tapRow(tap(4));
  const viewed = mixed.voiceContext();
  viewed.planConditions.minutes = 10;
  console.assert(byVoice(viewed, {}).constraints.minutes === 30, '显示结果时以可见方案的原目标为准');

  console.done('ai-plan-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
