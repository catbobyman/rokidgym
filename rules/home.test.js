require('../tests/tap.js');
// 首页规则自检：node rules/home.test.js
// 首页是一个菜单，每一层都是「顶栏一行 + 大标题 + 几行」（2026-12-08 照 HTML 原型改版，小陈一页页定过的）：
//   今天练什么 → 开始跟练 → 自拟方案 / 系统方案 / AI 排课 → 选一套 → 确认方案 → 开始这套训练（去跟练页）
//   今天练什么 → 方案与动作 → 自拟方案（打开一套：开始跟练 / 编辑方案；或「自己排」去排课页）/ 系统方案 / AI 排课 / 动作库
//   今天练什么 → 训练记录（去训练记录页）
// 确认方案那一层：主操作在最上面，下面是返回换方案，再往下是每个动作（只给人看）。
// 这里测的是：每一层显示什么、每一行通向哪。菜单机制本身在 menu.test.js。
const { menuLevel, createHomeMenu, profileWithWeight, visiblePlanRows } = require('./home.js');
const { screenView } = require('./menu.js');

const names = (lv) => lv.rows.map((r) => r.name).join(',');
const none = [];                                                      // 还没有自己的方案

// ---- 每一层显示什么。path 是一路选中的行的 id ----
const root = menuLevel([], none);
console.assert(root.title === 'Rokidgym' && root.tag === '训练 / 今天' && root.context === undefined && names(root) === '开始跟练,方案与动作,个人资料', '第一层：大标题就是产品名，没有说明那行（2026-12-09 小陈定的），第三行是个人资料（训练记录收在里面）: ' + names(root));
console.assert(root.big === true && root.rows[0].main === true && root.rows[0].next.join() === 'start', '「开始跟练」是主操作（字更大、不选中也不变暗），进「选择训练方案」');
console.assert(root.rows[1].next.join() === 'plans' && root.rows[1].main === undefined, '「方案与动作」进下一层');
console.assert(root.rows[2].next.join() === 'profile' && root.rows[2].go === undefined, '第三行「个人资料」进下一层（训练记录收在里面）');

const choose = menuLevel(['start'], none);
console.assert(choose.title === '选择训练方案' && names(choose) === '自拟方案,系统方案,AI 排课', '开始跟练 → 选择训练方案，三类: ' + names(choose));
console.assert(choose.rows[2].go === 'ai-plan' && choose.rows[0].next.join() === 'start,personal' && choose.rows[1].next.join() === 'start,presets', 'AI 排课去排课页；另两类进下一层');

const plans = menuLevel(['plans'], none);
console.assert(plans.title === '方案与动作' && names(plans) === '自拟方案,系统方案,AI 排课,动作库' && plans.rows[0].value === '0 套', '方案与动作：四行，自拟方案右边写有几套: ' + names(plans));
// 个人资料（首页第三行）：体重（单击开始调）+ 训练记录（去记录页）；存过多少显示多少
const prof = menuLevel(['profile'], none, undefined, { weight: 72, height: 178, age: 33, sex: 'female' });
console.assert(prof.title === '个人资料' && prof.tag === '训练 / 资料' && prof.rows.map((r) => r.name).join() === '个人信息,训练记录' && prof.rows[0].next.join() === 'profile,info' && prof.rows[0].value === undefined && prof.rows[1].go === 'history' && prof.hint === '单击进入 · 双击返回', '个人资料只有两行：个人信息（四项在内层）+ 训练记录');
const info = menuLevel(['profile', 'info'], none, undefined, { weight: 72, height: 178, age: 33, sex: 'female' });
console.assert(info.title === '个人信息' && info.fields === true && info.adjusting === false && info.rows.map((r) => r.name).join() === '体重,身高,性别,年龄' && info.rows[0].value === '72 公斤' && info.rows[1].value === '178 厘米' && info.rows[2].value === '女' && info.rows[3].value === '33 岁' && info.hint === '单击一项调数值 · 双击返回', '个人信息：体重 / 身高 / 性别 / 年龄');
const info0 = menuLevel(['profile', 'info'], none, undefined, null);
console.assert(info0.rows[0].value === '65 公斤' && info0.rows[1].value === '170 厘米' && info0.rows[2].value === '男' && info0.rows[3].value === '30 岁', '没设过：按 65 公斤 / 170 厘米 / 男 / 30 岁显示');
const adj = menuLevel(['profile', 'info'], none, undefined, { weight: 72 }, { field: 'weight', value: 74 });
console.assert(adj.adjusting === true && adj.rows[0].value === '‹ 74 公斤 ›' && adj.rows[0].hot === true && adj.hint === '前后滑加减 · 单击确认 · 双击取消', '正在调体重：右栏写「‹ 74 公斤 ›」，这一行全亮，提示换成加减');
const adjSex = menuLevel(['profile', 'info'], none, undefined, {}, { field: 'sex', value: 'male' });
console.assert(adjSex.rows[2].value === '‹ 男 / 女 ›' && adjSex.rows[2].hot === true, '正在调性别：右栏写「‹ 男 / 女 ›」');
console.assert(plans.rows[3].go === 'library' && plans.rows[2].go === 'ai-plan', '动作库、AI 排课通向各自的页面');

// 系统方案：顶上一排分类标签，下面只列当前这一类（小陈 2026-12-10：要顶部分类导航，不是 21 套排成一整列）
const TABS = '全身,上肢,胸部,背部,下肢,核心,拉伸';
for (const base of [['start'], ['plans']]) {
  const sys = menuLevel(base.concat(['presets']), none);
  console.assert(sys.title === '系统方案' && sys.tabs.map((t) => t.text).join() === TABS && sys.context === '全身 · 3 套方案', '系统方案：顶上七个分类，默认在全身: ' + sys.tabs.map((t) => t.text).join() + ' / ' + sys.context);
  console.assert(names(sys) === '全身有氧基础,HIIT 间歇,全身力量循环' && sys.rows[0].value === '08:45' && sys.rows[0].next.join() === base.concat(['presets', 'course-aerobic-base']).join(), '下面只列这一类的三套，右边是练下来的时长；单击进确认方案: ' + names(sys));
  console.assert(sys.rows[1].value === '17:40 · 器械' && sys.rows[0].value.indexOf('器械') < 0, '要器械的方案在时长后面注明: ' + sys.rows[1].value);
  console.assert(sys.tabs[0].on === true && sys.tabs[0].color === '#40FF5E' && sys.tabs[0].fw === 'bold' && sys.tabs[1].off === true && sys.tabs[1].color === '#8FC397' && sys.tabs.every((t) => !t.hot && t.ring === '#000000'), '当前分类亮字加粗，别的灰字；焦点不在标签上就没有亮框');
  const onTab = menuLevel(base.concat(['presets']), none, undefined, null, null, { zone: 'tabs', tab: 5, nav: 6 });
  console.assert(names(onTab) === '核心激活,核心力量,核心强化' && onTab.context === '核心 · 3 套方案' && onTab.hint === '前后滑选分类 · 单击确认' && onTab.tabs[5].on === true && onTab.tabs[6].hot === true && onTab.tabs[6].ring === '#40FF5E', '焦点在分类栏上：亮框跟着走，列表还是当前这一类（核心）: ' + names(onTab));
}

// 确认方案：开始这套训练在最上面，返回换方案在它下面，再往下是每个动作
const confirm = menuLevel(['start', 'presets', 'course-aerobic-base'], none);
console.assert(confirm.title === '全身有氧基础' && confirm.tag === '跟练 / 确认方案' && confirm.context === '6 个动作 · 12 组 · 08:45', '确认方案：方案名加「几个动作 · 几组 · 多久」: ' + confirm.context);
console.assert(confirm.rows[0].name === '开始这套训练' && confirm.rows[0].main === true && confirm.rows[0].go === 'train' && confirm.rows[0].plan.id === 'course-aerobic-base', '第一行：开始这套训练，带着方案去跟练页');
console.assert(confirm.rows[1].name === '返回换方案' && confirm.rows[1].go === 'back', '第二行：返回换方案');
console.assert(names(confirm) === '开始这套训练,返回换方案' && confirm.rows.length === 2, '只有两行是选项');
console.assert(confirm.info.slice(0,3).map((r) => r.name).join() === '原地踏步,走步开合,踏步抬膝' && confirm.info[0].value === '1组 · 30秒 / 休 15秒' && confirm.info[0].next === undefined && confirm.info[0].go === undefined, '下面是每个动作的详情块，只给人看、不能选中');

// ---- 自拟方案 ----
const pickEmpty = menuLevel(['start', 'personal'], none);
console.assert(pickEmpty.title === '自拟方案' && pickEmpty.tag === '跟练 / 选方案' && pickEmpty.rows.length === 0, '从开始跟练进来、还没有自拟方案：列表是空的，不放建方案的入口（照原型）');
const mineEmpty = menuLevel(['plans', 'personal'], none);
console.assert(mineEmpty.title === '自拟方案' && names(mineEmpty) === '自己排' && mineEmpty.rows[0].go === 'plan' && mineEmpty.rows[0].value === '新建方案', '从方案与动作进来：自己排在最后');

const mine = [{ id: 'm1', name: '周日胸肩', blocks: [
  { slug: 'push-up', sets: 2, workSec: 30, restSec: 15 },
  { slug: 'neck-side-stretch', side: 'l', sets: 1, workSec: 20, restSec: 10 }, { slug: 'neck-side-stretch', side: 'r', sets: 1, workSec: 20, restSec: 0 }] }];
const summary = '2 个动作 · 4 组 · 02:20';                              // 2 × 45 秒 + 30 秒 + 20 秒 = 140 秒；动作按不同的算（左右算一个），组数左右都算
console.assert(menuLevel(['plans'], mine).rows[0].value === '1 套', '方案与动作那一层：自拟方案右边写「1 套」');
console.assert(names(menuLevel(['start', 'personal'], mine)) === '周日胸肩' && menuLevel(['start', 'personal'], mine).rows[0].value === summary, '从开始跟练进来：每套一行，右边是概要');
console.assert(names(menuLevel(['plans', 'personal'], mine)) === '周日胸肩,自己排', '从方案与动作进来：已有方案在前，自己在后');
const detail = menuLevel(['plans', 'personal', 'm1'], mine);
console.assert(detail.title === '周日胸肩' && detail.context === summary && detail.hint === '双击返回自拟方案', '一套自拟方案的详情: ' + detail.context);
console.assert(detail.rows[0].name === '开始跟练' && detail.rows[0].main === true && detail.rows[0].next.join() === 'plans,personal,m1,run', '开始跟练：再进确认方案');
console.assert(detail.rows[1].name === '编辑方案' && detail.rows[1].go === 'plan' && detail.rows[1].plan === mine[0], '编辑方案：带着这套去排课页');
console.assert(names(detail) === '开始跟练,编辑方案' && detail.info.map((r) => r.name).join() === '俯卧撑,颈部侧向拉伸 · 左,颈部侧向拉伸 · 右' && detail.info[1].value === '1组 · 20秒 / 休 10秒', '下面是每个动作的详情块，单侧的左右各一行');
const again = menuLevel(['plans', 'personal', 'm1', 'run'], mine);
console.assert(again.rows[0].go === 'train' && again.rows[0].plan === mine[0] && again.title === '周日胸肩' && names(again) === '开始这套训练,返回换方案' && again.info.length === 3, '确认方案：开始这套训练带着这套去跟练页');
console.assert(menuLevel(['plans', 'personal', 'm9', 'run'], mine).title === '自拟方案', '那套方案已经删了：回到上一层');

// ---- 走一遍：单击一层层进去，确认方案单击开练；双击一层层回去，选中还原 ----
const menu = createHomeMenu(() => mine);
console.assert(menu.path().length === 0 && menu.sel() === 0, '一开始在第一层，选中「开始跟练」');
console.assert(menu.enter() === 'down' && menu.level().title === '选择训练方案' && menu.sel() === 0, '单击「开始跟练」进选择训练方案');
menu.move(1);
console.assert(menu.enter() === 'down' && menu.level().title === '系统方案', '单击「系统方案」');
menu.move(-1); menu.enter(); menu.select(2);      // 第一套向后滑到拉伸，单击切过去，选中最后一套
console.assert(menu.enter() === 'down' && menu.level().tag === '跟练 / 确认方案' && menu.sel() === 0, '选一套 → 确认方案，一进来选中就在「开始这套训练」上');
const res = menu.enter();
console.assert(res && res.go === 'train' && res.plan.id === 'course-desk-release' && menu.path().length === 3, '选一套 → 确认方案（开始这套训练就在选中上）→ 单击带着这套去跟练页: ' + (res && res.plan && res.plan.id));
console.assert(menu.back() === true && menu.level().title === '系统方案' && menu.level().context === '拉伸 · 3 套方案' && menu.sel() === 2, '双击回到系统方案，还在拉伸这一类、选中还是那一套');
console.assert(menu.back() === true && menu.back() === true && menu.path().length === 0 && menu.sel() === 0 && menu.level().title === 'Rokidgym', '一路双击回第一层，选中还原成「开始跟练」');
console.assert(menu.back() === false, '第一层没有上一层');
// 「返回换方案」：回到上一层，选中还停在刚才那套上
const menu2 = createHomeMenu(() => mine);
menu2.enter(); menu2.enter(); menu2.enter();                           // 开始跟练 → 自拟方案 → 周日胸肩
console.assert(menu2.level().title === '周日胸肩' && menu2.sel() === 0 && menu2.row().name === '开始这套训练', '从开始跟练选了一套：确认方案，选中就在开始上');
menu2.move(1);
console.assert(menu2.row().name === '返回换方案' && menu2.row().go === 'back', '第二行是返回换方案');
menu2.back();
console.assert(menu2.level().title === '自拟方案' && menu2.sel() === 0, '「返回换方案」是页面调 back：回到自拟方案');
// 方案与动作：打开一套 → 开始跟练 → 确认 → 开练；编辑方案去排课页
const menu3 = createHomeMenu(() => mine);
menu3.select(1); menu3.enter(); menu3.enter();                         // 方案与动作 → 自拟方案
console.assert(menu3.level().title === '自拟方案' && names(menu3.level()) === '周日胸肩,自己排', '方案与动作 → 自拟方案');
menu3.enter();                                                       // 打开这套
menu3.select(1);
const edit = menu3.enter();
console.assert(menu3.path().length === 3 && edit && edit.go === 'plan' && edit.plan === mine[0], '打开一套 → 编辑方案：带着这套去排课页');
menu3.select(0); menu3.enter();
console.assert(menu3.level().tag === '跟练 / 确认方案' && menu3.row().go === 'train' && menu3.row().plan === mine[0], '开始跟练 → 确认方案');
// 直接走到某一层
const menu4 = createHomeMenu(() => mine);
menu4.open(['plans', 'personal']);
console.assert(menu4.path().join() === 'plans,personal' && menu4.sel() === 0, '可以直接走到自拟方案那一层');

// ---- 要显示什么（模板里不做比较，只看开关）----
const view = screenView(root, 0, true);
console.assert(view.tag === '训练 / 今天' && view.name === 'Rokidgym' && view.nameSize === 35 && view.hasContext === false && view.context === '', '顶栏、大标题（第一层 35 号，就是产品名）、没有说明那行');
console.assert(view.pos === '1 / 3' && view.rows[0].sel === true && view.rows[0].main === true && view.rows[0].body === false && view.rows[0].bar === true && view.rows[0].hasBand === false, '选中的「开始跟练」带左竖条、透明底（照原型）；主操作行 main');
console.assert(view.rows.map((r) => r.icon).join() === '\uE3D0,\uE260,\uE3B4' && view.rows.map((r) => r.text).join() === '开始跟练,方案与动作,个人资料', '图标：播放 / 文件夹 / 铅笔（个人资料）');
console.assert(view.rows[1].off === true && view.rows[1].body === true && view.rows[1].main === false && view.rows[1].bar === false && view.rows[1].hasBand === false, '其余行未选中：没有竖条也没有底');
console.assert(view.showHint === true && view.hint === '前后滑选中 · 单击确认' && view.prev === false && view.next === false, '提示原样带过去；3 行不用翻页');
const sysView = screenView(menuLevel(['plans', 'presets'], none), 1, false);
console.assert(sysView.pos === '2 / 3' && sysView.rows.length === 3 && sysView.rows[1].sel === true && sysView.rows[1].text === 'HIIT 间歇' && sysView.prev === false && sysView.next === false && sysView.nameSize === 23 && sysView.rows[1].icon === '\uE0B6', '系统方案一屏三行，不用翻页；每行是杠铃图标: ' + sysView.rows.map((r) => r.text).join());
console.assert(sysView.hasTabs === true && sysView.tabs.length === 7 && sysView.blockGap === 10 && sysView.gapT > 2 && sysView.gapB > 2 && sysView.gapF > 2, '分类标签行带给页面；加了这一行以后三个留白仍然都在，一屏放得下: ' + [sysView.gapT, sysView.gapB, sysView.gapF].join());
const noTabs = screenView(menuLevel(['start'], none), 0, false);
console.assert(noTabs.hasTabs === false && noTabs.tabs.length === 0, '别的层没有分类标签');
const cv = screenView(confirm, 0, false);
console.assert(cv.pos === '1 / 2' && cv.rows.length === 2 && cv.info.map((r) => r.text + '/' + r.meta).join() === '原地踏步/1组 · 30秒 / 休 15秒,走步开合/1组 · 30秒 / 休 15秒,…还有 10 段/', '确认方案：位置指示只算两个选项；每个动作在详情块里');
console.assert(screenView(menuLevel(['start'], none), 2, false).hint === '前后滑选中 · 单击确认', '位置指示 = 选中第几行 / 共几行');
const longPlan = menuLevel(['plans', 'presets', 'course-cool-down'], none);
const lv = screenView(longPlan, 0, false);
console.assert(longPlan.info.length === 13 && lv.info.length === 3 && lv.info.slice(0, 2).every((r, i) => r.text === longPlan.info[i].name) && lv.info[2].text === '…还有 11 段' && lv.info[2].meta === '', '放不下的动作并成最后一行「…还有 N 段」（确认方案这一屏：两个选项加 3 行详情）: ' + lv.info.map((r) => r.text).join());
// 每一层的图标、提示都照 HTML 原型
const iconsOf = (level, sel = 0) => screenView(level, sel, true).rows.map((r) => r.text + '=' + r.icon).join(' ');
console.assert(iconsOf(menuLevel(['start'], none)) === '自拟方案=\uE260 系统方案=\uE0B6 AI 排课=\uE326', '选择训练方案：文件夹 / 杠铃 / 麦克风');
console.assert(iconsOf(menuLevel(['plans'], none)) === '自拟方案=\uE2F2 系统方案=\uE0B6 AI 排课=\uE326 动作库=\uE260', '方案与动作：列表 / 杠铃 / 麦克风 / 文件夹');
const personalRows = screenView(menuLevel(['plans', 'personal'], mine), 0, true).rows, last = personalRows[personalRows.length - 1];
console.assert(personalRows[0].text === '周日胸肩' && personalRows[0].icon === '\uE2F2' && personalRows[personalRows.length - 2].icon === '\uE2F2' && last.text === '自己排' && last.icon === '\uE3B4' && last.meta === '新建方案', '自拟方案（从方案与动作进来）：每套方案是列表图标，最后一行「自己排 · 新建方案」是铅笔图标: ' + iconsOf(menuLevel(['plans', 'personal'], mine)));
console.assert(iconsOf(confirm) === '开始这套训练=\uE3D0 返回换方案=\uE058' && screenView(menuLevel(['plans', 'personal', mine[0].id], mine), 0, true).rows.map((r) => r.icon).join() === '\uE3D0,\uE3B4', '确认方案：播放 / 左箭头；方案详情：播放 / 铅笔');

// ---- 分类栏和方案列表按屏幕顺序；滑动绝不确认 ----
const tm = createHomeMenu(() => none);
tm.enter(); tm.move(1); tm.enter();
tm.move(-1);
console.assert(tm.zone() === 'tabs' && tm.level().tabs[6].hot && tm.level().tabs[0].on, '第一套往回滑，焦点到相邻的拉伸标签，未确认');
tm.move(1);
console.assert(tm.zone() === 'rows' && tm.sel() === 0, '反向滑原路回第一套');
tm.move(1); tm.move(1); tm.move(1);
console.assert(tm.zone() === 'rows' && tm.sel() === 2, '列表末尾再滑不跳回分类');
tm.move(-1); tm.move(-1); tm.move(-1);
for (let k = 0; k < 8; k++) tm.move(-1);
console.assert(tm.level().tabs[0].hot, '过第一个标签不会绕回');
for (let k = 0; k < 4; k++) tm.move(1);
console.assert(tm.level().tabs[4].hot && tm.level().tabs[0].on && names(tm.level()).startsWith('全身有氧基础'), '滑到下肢，内容不变');
tm.enter(); tm.move(1);
console.assert(names(tm.level()) === '下肢激活,下肢力量,下肢强化' && tm.sel() === 1 && tm.zone() === 'rows', '单击才切到下肢，可继续选第二套');
tm.enter(); tm.back();
console.assert(tm.level().context === '下肢 · 3 套方案' && tm.sel() === 1, '返回仍在刚才的分类和方案上');
tm.pickTab(2);
console.assert(names(tm.level()) === '胸部激活,胸部力量,胸部强化' && tm.sel() === 0, '点按直接确认分类');

// ---- 翻一屏（手机点右上角的 ‹ ›）：选中跳 5 行，到头就停 ----
const many = Array.from({ length: 7 }, (_, i) => ({ id: `m${i}`, name: `方案${i + 1}`, blocks: [{ slug: 'push-up', sets: 2, workSec: 30, restSec: 15 }] }));
const mp = createHomeMenu(() => many);
mp.enter(); mp.enter();                                               // 开始跟练 → 自拟方案（七套，比一屏长）
console.assert(visiblePlanRows(mp).map(r => r.i).join() === '0,1,2,3,4', '第一页只收本屏可见的方案');
mp.page(1);
console.assert(visiblePlanRows(mp).map(r => r.i).join() === '2,3,4,5,6', '翻页后用镜腿和手机相同的开窗规则');
console.assert(mp.sel() === 5 && mp.level().title === '自拟方案', '往后翻一屏：从第 1 行跳到第 6 行');
mp.page(1);
console.assert(mp.sel() === 6, '一直往后翻：停在最后一行');
mp.page(-1);
console.assert(mp.sel() === 1, '往前翻一屏：往回跳 5 行');

mp.open(['plans', 'personal']);
mp.page(1);
console.assert(visiblePlanRows(mp).map(r => r.i).join() === '3,4,5,6', '末尾自己排按钮不算方案');
mp.open(['plans', 'personal', many[0].id]);
console.assert(mp.level().plan === many[0] && !visiblePlanRows(mp).length, '自拟详情只有眼前这一套可开练');
console.assert(profileWithWeight({ height: 180 }, 68).height === 180 && profileWithWeight(null, 68).weight === 68, '语音调整体重保留其它字段');
for (const invalid of [29, 201, 68.5, '68', null, Infinity]) {
  console.assert(profileWithWeight(null, invalid) === null, '体重越界或类型错误拒绝写入');
}

console.done('home.test.js');
