require('./tap.js');
// AI 排课页的页面测试：node tests/ai-plan-page.test.js
// rules/ai-plan.test.js 测的是每一层显示什么；这里测页面本身接得对不对：按键、点按、列表下面的按钮、翻页、去跟练页、双击回上一层。
// 页面放到假的 wx / getApp 上真跑。界面长什么样只能在模拟器里看。
// 下面的算例按当前动作库手推；排课条件里的「器械」包括哑铃、杠铃和健身房器械。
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
  // 一个打开好的排课页（和平台的顺序一样：先 onLoad 再 onShow）
  const open = async () => {
    const p = Object.assign({}, await loadPage('ai-plan'));
    p.data = { ...p.data };
    p.setData = (o) => Object.assign(p.data, o);
    p.onLoad(); p.onShow();
    return p;
  };
  const names = (p) => p.data.rows.map((r) => r.name).join(',');
  const values = (p) => p.data.rows.map((r) => r.value).join(',');
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const tap = (i) => ({ currentTarget: { dataset: { i: String(i) } } });
  const COLD = '臀桥,俯卧撑,小燕飞,平板支撑';                          // 冷启动那套（全身入门 15 分钟、没器械）的四个动作

  // ---- 不改条件的路：进来选中在第一行，滑到「排课」单击，再滑到「开练」单击 ----
  const quick = await open();
  console.assert(quick.data.title === 'AI 排课' && names(quick) === '时长,部位,难度,器械' && values(quick) === '15 分钟,全身,入门,没有', '条件层：四行条件，默认是冷启动的值: ' + values(quick));
  console.assert(quick.data.pos === '1/5' && quick.data.rows[0].sel === true && quick.data.btnName === '排课' && quick.data.btnSel === false && quick.data.btnOff === true, '一进来选中在第一行「时长」，不默认停在「排课」按钮上（按钮算最后一行）');
  console.assert(quick.data.result === false && quick.data.showHint === true && quick.data.note === '' && quick.data.prev === false && quick.data.next === false, '条件层：有提示，没有说明，不用翻页');
  quick.onKeyUp(key('ArrowDown'));                                   // 第一行向后滑一次：绕到最后的「排课」
  console.assert(quick.data.pos === '5/5' && quick.data.btnSel === true && quick.data.btnOff === false, '向后滑一次到「排课」按钮，按钮亮');
  quick.onKeyUp(key('Enter'));
  console.assert(quick.data.title === '全身 · 入门 · 15 分钟' && quick.data.btnName === '开练' && quick.data.btnSel === false && quick.data.btnOff === true && quick.data.rows[0].sel === true && quick.data.pos === '1/5' && names(quick) === COLD && values(quick) === '5 组,5 组,5 组,5 组', '单击「排课」：冷启动那套，选中在第一个动作上，不默认停在「开练」上: ' + names(quick));
  console.assert(quick.data.result === true && quick.data.note === '' && quick.data.showHint === false, '结果层：没有放宽就没有说明，也不放提示');
  for (let i = 0; i < 4; i++) quick.onKeyUp(key('ArrowUp'));         // 四个动作行滑过去，到「开练」
  console.assert(quick.data.pos === '5/5' && quick.data.btnSel === true && names(quick) === COLD, '向前滑四次到「开练」按钮：四个动作都还在屏里');
  quick.onKeyUp(key('Enter'));
  console.assert(global.wx.navigated.join() === '/pages/train/index' && app.globalData.plan.id === 'ai-全身-入门-15', '单击「开练」去跟练页');

  // ---- 眼镜：改时长、部位、难度、器械，滑到「排课」；动作行点了没反应；滑到「开练」才开练 ----
  const page = await open();
  let e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.title === '时长' && page.data.pos === '1/12' && names(page) === '5 分钟,10 分钟,15 分钟,20 分钟,25 分钟' && page.data.btnName === '', '单击「时长」进值层：一屏 5 个值，值层没有按钮: ' + names(page));
  console.assert(page.data.next === true && page.data.prev === false, '时长比一屏长：后面的翻页按钮显示，前面的先不显示');
  for (let i = 0; i < 5; i++) page.onKeyUp(key('ArrowUp'));          // 到第 6 行：30 分钟
  console.assert(page.data.pos === '6/12' && names(page) === '20 分钟,25 分钟,30 分钟,35 分钟,40 分钟' && page.data.rows[2].sel === true && page.data.rows[2].i === 5, '滑到一屏之外：窗口跟着选中走，每行带着它在列表里的序号: ' + names(page));
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === 'AI 排课' && page.data.pos === '1/5' && values(page) === '30 分钟,全身,入门,没有' && page.data.btnName === '排课' && page.data.btnOff === true, '选了 30 分钟：回到条件层，选中还在「时长」: ' + values(page));

  // ---- 手机：点「部位」进值层（7 类，一屏先显示 5 个），点「胸」----
  page.tapRow(tap(1));
  console.assert(page.data.title === '部位' && names(page) === '全身,胸,背,肩臂,腿' && page.data.pos === '1/7' && page.data.next === true, '点「部位」进值层: ' + names(page));
  page.tapRow(tap(1));
  console.assert(page.data.title === 'AI 排课' && page.data.pos === '2/5' && values(page) === '30 分钟,胸,入门,没有', '点了胸：回到条件层，选中在「部位」: ' + values(page));

  // ---- 眼镜：往后依次改难度、器械，滑到「排课」按钮单击 ----
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));           // 难度
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));           // 选「中等」
  console.assert(values(page) === '30 分钟,胸,中等,没有' && page.data.pos === '3/5', '难度改成中等');
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));           // 器械
  page.onKeyUp(key('ArrowUp')); page.onKeyUp(key('Enter'));           // 选「有」
  console.assert(values(page) === '30 分钟,胸,中等,有' && page.data.pos === '4/5', '器械改成有');
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.pos === '5/5' && page.data.btnSel === true, '滑到「排课」按钮');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.title === '胸 · 中等 · 30 分钟' && page.data.result === true && page.data.btnName === '开练' && page.data.btnSel === false && page.data.btnOff === true && page.data.rows[0].sel === true && page.data.showHint === false, '单击「排课」进结果层，选中在第一个动作上: ' + page.data.title);
  console.assert(page.data.pos === '1/9' && names(page) === '上斜推胸,绳索夹胸,杠铃卧推,哑铃卧推' && values(page) === '5 组,5 组,5 组,5 组', '结果层：有器械，胸的中等 5 个 + 借胸入门的 3 个，动作行一屏 4 行（按钮占一行）: ' + names(page));
  console.assert(page.data.note === '加入了胸入门动作', '放宽了就显示说明: ' + page.data.note);

  // ---- 动作行点了没反应；滑到「开练」按钮才开练 ----
  e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && global.wx.navigated.length === 1 && page.data.title === '胸 · 中等 · 30 分钟' && page.data.pos === '1/9', '动作行单击没反应，不去跟练页');
  page.onKeyUp(key('ArrowDown'));                                    // 第一行向后滑一次：绕到最后的「开练」
  console.assert(page.data.pos === '9/9' && page.data.btnSel === true && names(page) === '哑铃飞鸟,坐姿推胸,坐姿夹胸,俯卧撑', '向后滑一次绕到「开练」按钮：窗口停在它上面那 4 行: ' + names(page));
  page.onKeyUp(key('ArrowUp'));                                      // 再向前滑：绕回第一个动作
  console.assert(page.data.pos === '1/9' && page.data.btnSel === false && page.data.btnOff === true && names(page) === '上斜推胸,绳索夹胸,杠铃卧推,哑铃卧推', '再向前滑绕回第一个动作，按钮不亮，窗口回到开头');
  page.onKeyUp(key('ArrowDown'));                                    // 回到「开练」
  page.onKeyUp(key('Enter'));
  console.assert(global.wx.navigated.join() === '/pages/train/index,/pages/train/index' && app.globalData.plan.id === 'ai-胸-中等-30' && app.globalData.plan.blocks[0].slug === 'machine-incline-press', '选中「开练」单击 → 带着刚排的这套去跟练页');

  // ---- 从跟练页回来：还在结果层；双击回条件层，条件和选中都在；条件层的双击不拦 ----
  page.onShow();
  console.assert(page.data.title === '胸 · 中等 · 30 分钟' && page.data.btnSel === true, '回来还停在结果层，选中还在「开练」上');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.title === 'AI 排课' && page.data.pos === '5/5' && page.data.btnName === '排课' && page.data.btnSel === true && values(page) === '30 分钟,胸,中等,有', '双击回到条件层，选中在「排课」，条件都在: ' + values(page));
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.title === 'AI 排课' && global.wx.navigated.length === 2, '条件层的双击不拦（交给系统返回首页）');

  // ---- 手机：‹ › 翻页；点窗口里的第几行 = 列表里的第几行；点按钮才排课 ----
  delete global.wx.store.memory;                                      // 前一段手选的难度和器械已经记进记忆，这一段从干净的开始
  const phone = await open();
  phone.tapRow(tap(1)); phone.tapRow(tap(1));                         // 部位 → 胸
  phone.tapRow(tap(0));                                                // 时长
  phone.tapNext();
  console.assert(phone.data.title === '时长' && phone.data.pos === '6/12' && names(phone) === '20 分钟,25 分钟,30 分钟,35 分钟,40 分钟', '点 ›：往后翻一屏: ' + names(phone));
  phone.tapNext(); phone.tapNext();
  console.assert(phone.data.pos === '12/12' && names(phone) === '40 分钟,45 分钟,50 分钟,55 分钟,60 分钟' && phone.data.next === false, '翻到头：后面的按钮收起');
  phone.tapPrev();
  console.assert(phone.data.pos === '7/12' && phone.data.prev === true, '点 ‹：往前翻一屏');
  phone.tapRow(tap(5));                                                // 30 分钟：列表里的第 6 行，屏幕上只是第 2 行
  console.assert(phone.data.title === 'AI 排课' && values(phone) === '30 分钟,胸,入门,没有' && phone.data.btnName === '排课', '点的是列表里的那一行，不是屏幕上的第几行: ' + values(phone));
  phone.tapButton();
  console.assert(phone.data.title === '胸 · 入门 · 19 分钟' && phone.data.btnName === '开练' && phone.data.btnSel === false && phone.data.btnOff === true && phone.data.rows[0].sel === true && phone.data.rows.length === 4 && phone.data.pos === '1/6' && names(phone) === '俯卧撑,上斜俯卧撑,跪姿俯卧撑,墙壁俯卧撑', '点了「排课」按钮：进结果层，选中在第一个动作上，一屏 4 行（没器械：俯卧撑 4 个 + 借来的小燕飞，只排到 19 分钟）: ' + phone.data.title);

  // ---- 手机：结果层的动作行点了不开练，只是选中它；点「开练」按钮才开练 ----
  const before = global.wx.navigated.length;
  phone.tapRow(tap(2));
  console.assert(global.wx.navigated.length === before && phone.data.rows[2].sel === true && phone.data.btnSel === false && phone.data.title === '胸 · 入门 · 19 分钟', '动作行点了不开练，只是选中它');
  phone.tapPrev();
  console.assert(phone.data.pos === '1/6', '点 ‹：往前翻一屏，停在第一行');
  phone.tapNext(); phone.tapNext();
  console.assert(phone.data.pos === '6/6' && phone.data.btnSel === true, '一直点 ›：到最后的「开练」按钮');
  phone.tapButton();
  console.assert(global.wx.navigated.join() === '/pages/train/index,/pages/train/index,/pages/train/index' && app.globalData.plan.id === 'ai-胸-入门-30', '点「开练」按钮：带着方案去跟练页');

  // ---- 手机：部位有 7 类，翻一屏才看得到「拉伸」；点了拉伸，难度那一行变成「场景」----
  const seven = await open();
  seven.tapRow(tap(1));                                               // 部位
  seven.tapNext();
  console.assert(seven.data.title === '部位' && seven.data.pos === '6/7' && names(seven) === '背,肩臂,腿,腹,拉伸' && seven.data.next === true, '部位值层往后翻一屏：选中到第 6 行，第 7 行「拉伸」也进了窗口: ' + names(seven));
  seven.tapNext();
  console.assert(seven.data.pos === '7/7' && seven.data.next === false && seven.data.rows[4].sel === true && seven.data.rows[4].name === '拉伸', '再翻：停在最后一行「拉伸」');
  seven.tapRow(tap(6));                                                // 拉伸
  console.assert(values(seven) === '15 分钟,拉伸,热身,没有' && names(seven) === '时长,部位,场景,器械', '点了拉伸：档位自动回到「热身」，那一行叫「场景」: ' + values(seven));
  seven.tapButton();
  console.assert(seven.data.title === '拉伸 · 热身 · 3 分钟' && seven.data.rows.length === 4 && values(seven) === '1 组,1 组,1 组,1 组', '拉伸排出来：热身 5 段各一组（4 个动作，弓步压腿左右各一段；带了开练按钮一屏只放 4 行，先看前 4 行；热身一共只有 3 分钟，标题如实写）: ' + seven.data.title);
  console.assert(global.wx.navigated.length === 3, '点了「排课」只是出方案，还没去跟练页（前面已经去过三次）');

  // ---- 偏好记忆：打开时的默认值从记忆里来；手选的难度、器械记回去；跳过的动作被换掉 ----
  // 练过三次胸（20、20、15 分钟的方案），每次都是第一组就跳过，一组都没做满
  global.wx.store.records = [20, 20, 15].map((minutes) => ({ at: minutes, seconds: 5, finished: false,
    plan: { id: 'x', name: 'x', blocks: [{ slug: 's', name: 's', part: '胸', sets: minutes, workSec: 60, restSec: 0 }] }, results: ['p' + 'n'.repeat(minutes - 1)] }));
  global.wx.store.memory = {
    signals: [{ at: 1, slug: 'bodyweight-squat', delta: -1 }],                                          // 训练中跳过过徒手深蹲
    level: '中等', gear: true, exclude: { jump: false, lunge: false, slugs: [] },
  };
  const remembered = await open();
  console.assert(values(remembered) === '20 分钟,全身,中等,有', '默认值：常用时长 20 从训练记录里数，等级中等、有器械来自记忆；一组都没做满过，部位还是全身: ' + values(remembered));
  remembered.tapRow(tap(2));                                        // 难度
  remembered.tapRow(tap(0));                                        // 入门
  console.assert(global.wx.store.memory.level === '入门' && values(remembered) === '20 分钟,全身,入门,有', '手选了难度：记进记忆，条件也变了');
  remembered.tapRow(tap(3));                                        // 器械
  remembered.tapRow(tap(0));                                        // 没有
  console.assert(global.wx.store.memory.gear === false && values(remembered) === '20 分钟,全身,入门,没有', '手选了器械：记进记忆');
  remembered.tapRow(tap(1));                                        // 部位
  remembered.tapRow(tap(1));                                        // 胸
  console.assert(values(remembered) === '20 分钟,胸,入门,没有' && global.wx.store.memory.sessions === undefined && global.wx.store.records.length === 3, '手选了部位：条件变了，但不往记忆里记，也不动训练记录（部位有自己的算法）');
  remembered.tapRow(tap(1)); remembered.tapRow(tap(0));             // 部位改回全身
  remembered.tapButton();                                           // 排课
  console.assert(remembered.data.title === '全身 · 入门 · 20 分钟' && names(remembered) === '臀桥,俯卧撑,小燕飞,平板支撑', '跳过过的徒手深蹲没被排进来（腿这一组轮到的是臀桥、站姿提踵…）: ' + names(remembered));
  console.assert(remembered.data.plan === undefined || remembered.data.rows.every((r) => r.id !== 'bodyweight-squat'), '排出来的里没有徒手深蹲');
  console.assert(global.wx.store.memory.signals.length === 1 && global.wx.store.records.length === 3 && global.wx.store.records[0].results[0].length === 20, '排课本身不改记忆，也不改训练记录');

  console.done('ai-plan-page.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
