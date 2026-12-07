require('./tap.js');
// 动作库页面测试：node tests/library-page.test.js
// rules/library.test.js 测的是列表和详情的规矩（用假数据）；这里测两件事：
//   ① 页面本身接得对不对：按键、点按、进出、上一个 / 下一个、暂停、手机翻页（用真的动作数据）；
//   ② 真的数据和页面对不对得上：每个有动画的动作图都在、都是 32 帧单行 6400px，页面上有它那个周期的动画样式。
// 页面放到假的 wx / getApp 上真跑。界面长什么样只能在模拟器里看。
// 动作数据是 data/moves.js（2026-12-04 小陈定的新清单，110 个，全部有动画）。下面的算例都是按清单手推的。
const fs = require('fs'), path = require('path');
const { loadPage } = require('./page.js');
const root = path.join(__dirname, '..');

global.wx = {
  navigated: [],
  navigateTo: ({ url }) => { global.wx.navigated.push(url); },
  navigateBack: () => { global.wx.navigated.push('back'); },
};
global.getApp = () => ({ globalData: {} });

(async () => {
  const open = async () => {
    const p = Object.assign({}, await loadPage('library'));
    p.data = { ...p.data };
    p.setData = (o) => Object.assign(p.data, o);
    p.onLoad(); p.onShow();
    return p;
  };
  const names = (p) => p.data.rows.map((r) => r.name).join(',');
  const durs = (p) => p.data.rows.map((r) => r.value).join(',');
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const tap = (i) => ({ currentTarget: { dataset: { i: String(i) } } });
  const url = (s) => 'background-image:url(/assets/' + s + '.png)';

  // ---- 真的数据：110 个动作有动画，每个都有图，图都是 32 帧单行 6400×200（单侧的另有右边的镜像图）；assets 里没有用不到的图 ----
  const { MOVES } = await import('../data/moves.js');
  const done = Object.keys(MOVES).filter((k) => MOVES[k].hasSprite);
  console.assert(done.length === 110, '新清单 110 个动作里全部有动画（胸 13 + 背 8 + 肩臂 20 + 腿 18 + 腹 10 + 全身 15 + 拉伸 26）: ' + done.length);
  const pngSize = (file) => { const b = fs.readFileSync(file); return b.length < 24 ? null : [b.readUInt32BE(16), b.readUInt32BE(20)]; };   // PNG 的第 16–24 字节是宽高
  const used = new Set();
  let sided = 0;
  for (const slug of done) {
    const m = MOVES[slug];
    const files = [m.sprite].concat(m.spriteR ? [m.spriteR] : []);
    if (m.spriteR) sided++;
    for (const s of files) {
      used.add(s + '.png');
      const file = path.join(root, 'assets', s + '.png');
      console.assert(fs.existsSync(file), m.name + ' 的图在: assets/' + s + '.png');
      const size = fs.existsSync(file) ? pngSize(file) : null;
      console.assert(size && size[0] === 6400 && size[1] === 200, m.name + ' 的图是 32 帧单行 6400×200: ' + size);
    }
  }
  console.assert(sided === 13, '单侧的动作 13 个（拉伸 10 个 + 保加利亚分腿蹲 + 侧卧抬腿 + 侧平板），各有左右两张图: ' + sided);
  const stray = fs.readdirSync(path.join(root, 'assets')).filter((f) => /^(kf-|mixamo-)/.test(f) && !used.has(f));
  console.assert(stray.length === 0, 'assets 里没有动作库不用的动画图: ' + stray.join());

  // ---- 打开：类别那一层。只列有动画的类别，右栏是各有几行（单侧的左右算两行）。7 行比一屏多两行：手机上能往后翻 ----
  const page = await open();
  console.assert(page.data.title === '动作库' && names(page) === '胸,背,肩臂,腿,腹' && durs(page) === '13 个,8 个,20 个,20 个,11 个', '类别那一层（7 行，先看前 5 行）: ' + names(page) + ' / ' + durs(page));
  console.assert(page.data.pos === '1/7' && page.data.inDetail === false && page.data.showList === true, '位置 1/7，在列表里: ' + page.data.pos);
  console.assert(page.data.stageCls === 'stage hidden' && page.data.detailCls === 'detail hidden' && page.data.navCls === 'nav hidden', '列表里：小人、名字、操作行三块都是关着的（节点一直在，只是隐藏）');
  console.assert(page.data.prev === false && page.data.next === true, '类别有 7 行，比一屏多两行：后面的翻页按钮显示，前面的先不显示');

  // ---- 眼镜：单击进类别，再单击进动作；详情里向前滑下一个、向后滑上一个（到头绕回来），单击暂停，双击回上一层 ----
  let e = key('Enter'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.title === '胸' && names(page) === '坐姿推胸,坐姿夹胸,俯卧撑,上斜俯卧撑,跪姿俯卧撑' && durs(page) === '入门,入门,入门,入门,入门' && page.data.pos === '1/13' && page.data.next === true && page.data.prev === false, '单击「胸」（13 行，先看前 5 行；坐姿夹胸排在坐姿推胸后面，中等档多了上斜推胸、绳索夹胸）: ' + names(page) + ' / ' + durs(page));
  page.onKeyUp(key('Enter'));
  console.assert(page.data.inDetail === true && page.data.name === '坐姿推胸' && page.data.meta === '胸 · 入门', '再单击进「坐姿推胸」的详情: ' + page.data.name + ' / ' + page.data.meta);
  console.assert(page.data.spriteCls === 'sprite sprite-2400' && page.data.spriteStyle === url('kf-seated-chest-press'), '详情的动画: ' + page.data.spriteStyle);
  console.assert(page.data.toggleText === '暂停' && page.data.rows.length === 0 && page.data.pos === '' && page.data.showList === false, '详情里没有列表');
  console.assert(page.data.stageCls === 'stage' && page.data.detailCls === 'detail' && page.data.navCls === 'nav', '详情里：三块都开着');
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.name === '坐姿夹胸' && page.data.meta === '胸 · 入门' && page.data.spriteStyle === url('kf-machine-chest-fly'), '向前滑 = 下一个（重做过的坐姿夹胸）: ' + page.data.name + ' ' + page.data.spriteStyle);
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.name === '俯卧撑' && page.data.meta === '胸 · 入门' && page.data.spriteStyle === url('kf-push-up'), '再向前滑 = 俯卧撑: ' + page.data.name + ' ' + page.data.spriteStyle);
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.name === '上斜俯卧撑', '再向前滑: ' + page.data.name);
  page.onKeyUp(key('ArrowDown'));
  console.assert(page.data.name === '俯卧撑', '向后滑 = 上一个: ' + page.data.name);
  page.onKeyUp(key('ArrowDown'));
  console.assert(page.data.name === '坐姿夹胸', '再向后滑: ' + page.data.name);
  page.onKeyUp(key('ArrowDown'));
  console.assert(page.data.name === '坐姿推胸', '再向后滑回到第一个: ' + page.data.name);
  page.onKeyUp(key('ArrowDown'));
  console.assert(page.data.name === '双杠臂屈伸' && page.data.meta === '胸 · 进阶', '第一个再向后滑，绕到最后一个: ' + page.data.name);
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.name === '坐姿推胸', '最后一个再向前滑，绕回第一个: ' + page.data.name);
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.name === '坐姿夹胸', '向前滑到坐姿夹胸: ' + page.data.name);
  page.onKeyUp(key('ArrowUp'));
  console.assert(page.data.name === '俯卧撑', '再向前滑到俯卧撑: ' + page.data.name);
  page.onKeyUp(key('Enter'));
  console.assert(page.data.spriteCls === 'sprite' && page.data.toggleText === '继续', '单击暂停：小人停在第一帧');
  page.onKeyUp(key('Enter'));
  console.assert(page.data.spriteCls === 'sprite sprite-2400' && page.data.toggleText === '暂停', '再单击继续');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(e.prevented && page.data.inDetail === false && page.data.showList === true && page.data.title === '胸' && page.data.pos === '3/13' && page.data.rows[2].sel === true, '双击回到胸的列表，选中停在刚才看的那个（俯卧撑，第 3 行）: ' + page.data.pos);
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.title === '动作库' && page.data.pos === '1/7', '再双击回到类别');
  e = key('Backspace'); page.onKeyUp(e);
  console.assert(!e.prevented && page.data.title === '动作库', '第一层双击不拦（交给系统返回）');

  // ---- 手机：点哪行进哪行（第 6 行是全身）。全身 15 行：按档位及清单顺序排列 ----
  page.tapRow(tap(5));
  console.assert(page.data.title === '全身' && names(page) === '开合跳,海豹式开合跳,原地踏步,原地慢跑,原地出拳' && durs(page) === '入门,入门,入门,入门,入门' && page.data.next === true && page.data.prev === false, '全身那一层（15 行，先看前 5 行）: ' + names(page) + ' / ' + durs(page));
  page.tapRow(tap(0));
  console.assert(page.data.inDetail && page.data.name === '开合跳' && page.data.meta === '全身 · 入门' && page.data.spriteCls === 'sprite sprite-1400' && page.data.spriteStyle === url('kf-jumping-jack'), '开合跳的详情（有氧动作一轮 1.4 秒）: ' + page.data.spriteStyle);
  page.tapBack();
  page.tapPageNext();
  // 翻一屏 = 选中跳 5 行、落在窗口正中：从第 1 行到第 6 行（侧点步），窗口是第 4~8 行
  console.assert(page.data.pos === '6/15' && names(page) === '原地慢跑,原地出拳,侧点步,战绳,壶铃摆荡' && durs(page) === '入门,入门,入门,中等,中等' && page.data.next === true && page.data.prev === true, '全身往后翻一屏，选中在第 6 行（窗口正中）: ' + names(page));
  page.tapPageNext();                                                // 再翻一屏：15 行：选中第 11 行，窗口是第 9~13 行
  console.assert(page.data.pos === '11/15' && names(page) === '登山跑,原地高抬腿,后踢腿跑,跳绳,波比跳' && durs(page) === '中等,中等,中等,中等,进阶' && page.data.next === true && page.data.prev === true, '全身再翻一屏：选中在第 11 行，跳绳在下一行: ' + names(page));
  page.tapRow(tap(11));                                               // 跳绳：第 12 行
  console.assert(page.data.inDetail && page.data.name === '跳绳' && page.data.spriteCls === 'sprite sprite-800' && page.data.spriteStyle === url('kf-jump-rope'), '跳绳详情使用 0.8 秒一轮的动画');
  page.tapBack();
  page.tapPageNext();                                                // 再翻：到头停在第 15 行
  console.assert(page.data.pos === '15/15' && names(page) === '后踢腿跑,跳绳,波比跳,跳箱,深蹲跳' && page.data.next === false && page.data.prev === true, '全身翻到头: ' + names(page));
  page.tapBack();                                                    // 回类别，选中还在全身（第 6 行）
  console.assert(page.data.title === '动作库' && page.data.pos === '6/7' && names(page) === '肩臂,腿,腹,全身,拉伸', '点「返回」回到类别，选中还在全身上（第 6 行，窗口正中）: ' + page.data.pos + ' / ' + names(page));
  page.tapPageNext();                                                // 再往后翻：窗口已经停在最后 5 行，只是选中挪到最后一行「拉伸」
  console.assert(page.data.pos === '7/7' && names(page) === '肩臂,腿,腹,全身,拉伸' && page.data.rows[4].sel === true && page.data.next === false && page.data.prev === true, '类别往后翻一屏：停在最后一行「拉伸」: ' + names(page));

  // ---- 手机：一屏放不下时标题右边有 ‹ ›，点一下翻一屏（选中落在窗口正中间）；点窗口里的第几行 = 这一类里的第几行 ----
  page.tapRow(tap(6));
  console.assert(page.data.title === '拉伸' && names(page) === '踝关节环绕,膝关节环绕,俯身摆臂,弓步转体,弓步转体' && durs(page) === '热身,热身,热身,热身 · 左,热身 · 右' && page.data.next === true && page.data.prev === false, '拉伸那一层（36 行，先看前 5 行），单侧的左右各一行: ' + names(page) + ' / ' + durs(page));
  page.tapPageNext();
  console.assert(page.data.pos === '6/36' && names(page) === '弓步转体,弓步转体,猫牛式,弓步压腿,弓步压腿' && durs(page) === '热身 · 左,热身 · 右,热身,热身 · 左,热身 · 右' && page.data.prev === true && page.data.next === true, '点 ›：往后翻一屏，选中在第 6 行（窗口正中）: ' + names(page) + ' / ' + durs(page));
  page.tapPageNext();
  console.assert(page.data.pos === '11/36' && names(page) === '颈部前侧拉伸,颈部侧向拉伸,颈部侧向拉伸,手臂横拉,手臂横拉' && durs(page) === '放松,放松 · 左,放松 · 右,放松 · 左,放松 · 右', '再点 ›：选中在第 11 行，从热身翻到了放松: ' + names(page) + ' / ' + durs(page));
  page.tapPageNext(); page.tapPageNext();
  console.assert(page.data.pos === '21/36' && names(page) === '挺胸开肩,站姿大腿前侧拉伸,站姿大腿前侧拉伸,腘绳肌拉伸（腿后侧）,腘绳肌拉伸（腿后侧）' && durs(page) === '放松,放松 · 左,放松 · 右,放松 · 左,放松 · 右', '再翻两屏：选中在第 21 行: ' + names(page) + ' / ' + durs(page));
  page.tapPageNext(); page.tapPageNext(); page.tapPageNext();  // 21 → 26 → 31 → 36：到头停住，最后一屏的 5 行都在
  console.assert(page.data.pos === '36/36' && names(page) === '站姿体侧屈,站姿体前屈,双手过头合十,俯身展臂,转头转体' && durs(page) === '久坐 · 右,久坐,久坐,久坐,久坐' && page.data.next === false, '一直点 ›：翻到头（最后一屏的 5 行都在），后面的按钮收起: ' + names(page) + ' / ' + durs(page));
  page.tapPagePrev();
  console.assert(page.data.pos === '31/36' && names(page) === '下犬式,腰部拉伸,站姿体侧屈,站姿体侧屈,站姿体前屈' && durs(page) === '放松,放松,久坐 · 左,久坐 · 右,久坐' && page.data.next === true, '点 ‹：往前翻一屏: ' + names(page) + ' / ' + durs(page));
  page.tapPagePrev(); page.tapPagePrev(); page.tapPagePrev(); page.tapPagePrev();  // 31 → 26 → 21 → 16 → 11
  console.assert(page.data.pos === '11/36' && names(page) === '颈部前侧拉伸,颈部侧向拉伸,颈部侧向拉伸,手臂横拉,手臂横拉', '再点四次 ‹：回到第 11 行: ' + names(page));

  // ---- 手机：详情里点「下一个」「上一个」「暂停」「返回」，点小人也暂停；单侧的左右是两张图 ----
  page.tapRow(tap(10));                                               // 屏幕上的第 3 行 = 这一类里的第 11 行
  console.assert(page.data.inDetail && page.data.name === '颈部侧向拉伸' && page.data.meta === '拉伸 · 放松 · 右边' && page.data.spriteStyle === url('kf-neck-side-stretch-r'), '点右边那一行（按它在列表里的序号点，不是屏幕上的第几行）: ' + page.data.meta);
  console.assert(page.data.prev === false && page.data.next === false, '详情里没有翻页按钮');
  page.tapPrev();
  console.assert(page.data.meta === '拉伸 · 放松 · 左边' && page.data.spriteStyle === url('kf-neck-side-stretch'), '点「上一个」= 左边');
  page.tapNext();
  console.assert(page.data.meta === '拉伸 · 放松 · 右边', '点「下一个」= 右边（镜像图）');
  page.tapToggle();
  console.assert(page.data.spriteCls === 'sprite' && page.data.toggleText === '继续', '点「暂停」');
  page.tapSprite();
  console.assert(page.data.spriteCls === 'sprite sprite-1600' && page.data.toggleText === '暂停', '点小人 = 继续');
  page.tapBack();
  console.assert(page.data.inDetail === false && page.data.title === '拉伸' && page.data.pos === '11/36' && page.data.prev === true, '点「返回」回到拉伸的列表，选中在右边那一行，翻页按钮回来: ' + page.data.pos);

  // ---- 肩臂 20 行：同类别里档位低的排在前面、同一档按清单的顺序（绳索弯举、绳索下压是入门，排在腕弯举的前后）；翻到头再点停在原地 ----
  page.tapBack();
  page.tapRow(tap(2));
  console.assert(page.data.title === '肩臂' && names(page) === '哑铃推肩,推肩机,哑铃侧平举,哑铃前平举,绳索弯举' && durs(page) === '入门,入门,入门,入门,入门' && page.data.next === true && page.data.prev === false, '肩臂那一层（20 行，先看前 5 行）: ' + names(page) + ' / ' + durs(page));
  page.tapPageNext();
  console.assert(page.data.pos === '6/20' && names(page) === '哑铃前平举,绳索弯举,哑铃弯举,腕弯举,绳索下压' && durs(page) === '入门,入门,入门,入门,入门' && page.data.next === true, '点 ›（新出的绳索弯举、绳索下压也是入门）: ' + names(page) + ' / ' + durs(page));
  page.tapPageNext(); page.tapPageNext();
  console.assert(page.data.pos === '16/20' && names(page) === '锤式弯举,牧师凳弯举,杠铃弯举,过头臂屈伸,绳索后踢' && durs(page) === '中等,中等,中等,中等,中等' && page.data.next === true && page.data.prev === true, '再翻两屏：选中在第 16 行，还没到头: ' + names(page));
  page.tapPageNext();
  console.assert(page.data.pos === '20/20' && names(page) === '杠铃弯举,过头臂屈伸,绳索后踢,杠铃推举,仰卧臂屈伸' && durs(page) === '中等,中等,中等,进阶,进阶' && page.data.next === false && page.data.prev === true, '再翻一屏：到头停在第 20 行，后面的按钮收起: ' + names(page));
  page.tapPageNext();
  console.assert(page.data.pos === '20/20', '到头再点 ›，停在原地');
  page.tapRow(tap(18));                                               // 杠铃推举：列表里的第 19 行
  console.assert(page.data.inDetail && page.data.name === '杠铃推举' && page.data.meta === '肩臂 · 进阶' && page.data.spriteCls === 'sprite sprite-2400' && page.data.spriteStyle === url('kf-barbell-overhead-press'), '从翻过的列表进详情: ' + page.data.name + ' / ' + page.data.spriteStyle);
  page.tapBack();
  console.assert(page.data.showList === true && page.data.title === '肩臂' && page.data.pos === '19/20' && page.data.prev === true, '点「返回」：回到肩臂的列表，选中还在杠铃推举上: ' + page.data.pos);

  // ---- 腿 20 行：单侧的两个（侧卧抬腿、保加利亚分腿蹲）左右各一行（两张图）----
  page.tapBack();
  page.tapRow(tap(3));
  console.assert(page.data.title === '腿' && names(page) === '高脚杯深蹲,腿举,腿屈伸,腿弯举,臀桥' && durs(page) === '入门,入门,入门,入门,入门' && page.data.next === true && page.data.prev === false, '腿那一层（20 行，先看前 5 行）: ' + names(page) + ' / ' + durs(page));
  page.tapPageNext();
  console.assert(page.data.pos === '6/20' && names(page) === '腿弯举,臀桥,站姿提踵,坐姿髋外展,上踏台阶' && durs(page) === '入门,入门,入门,入门,入门', '点 ›（坐姿髋外展和上踏台阶都在入门里）: ' + names(page) + ' / ' + durs(page));
  page.tapRow(tap(10));                                               // 侧卧抬腿（左边）：列表里的第 11 行
  console.assert(page.data.name === '侧卧抬腿' && page.data.meta === '腿 · 入门 · 左边' && page.data.spriteCls === 'sprite sprite-2400' && page.data.spriteStyle === url('kf-side-lying-leg-raise'), '新出的侧卧抬腿（单侧）左边: ' + page.data.spriteStyle);
  page.tapNext();
  console.assert(page.data.meta === '腿 · 入门 · 右边' && page.data.spriteStyle === url('kf-side-lying-leg-raise-r'), '点「下一个」= 右边（镜像图）: ' + page.data.spriteStyle);
  page.tapBack();
  console.assert(page.data.title === '腿' && page.data.pos === '12/20', '点「返回」回到腿的列表，选中在侧卧抬腿右边那一行: ' + page.data.pos);
  page.tapPageNext(); page.tapPageNext();
  console.assert(page.data.pos === '20/20' && names(page) === '罗马尼亚硬拉,杠铃深蹲,硬拉,保加利亚分腿蹲,保加利亚分腿蹲' && durs(page) === '中等,进阶,进阶,进阶 · 左,进阶 · 右' && page.data.next === false, '腿翻到头: ' + names(page) + ' / ' + durs(page));
  page.tapRow(tap(18));
  console.assert(page.data.name === '保加利亚分腿蹲' && page.data.meta === '腿 · 进阶 · 左边' && page.data.spriteStyle === url('kf-bulgarian-split-squat'), '保加利亚分腿蹲左边');
  page.tapNext();
  console.assert(page.data.meta === '腿 · 进阶 · 右边' && page.data.spriteStyle === url('kf-bulgarian-split-squat-r'), '点「下一个」= 右边（镜像图）: ' + page.data.spriteStyle);

  // ---- 页面上的动画样式：数据里出现过的每个周期都要有，而且都是 32 帧、走满 6400px ----
  const ink = fs.readFileSync(path.join(root, 'pages', 'library', 'index.ink'), 'utf8');
  for (const c of new Set(done.map((k) => MOVES[k].cycleMs))) {
    const rule = (ink.match(new RegExp('\\.sprite-' + c + ' \\{[^}]*\\}')) || [''])[0];
    console.assert(/width: 200px; height: 200px;/.test(rule) && rule.includes('animation: play-' + c + ' ' + c + 'ms steps(32) infinite'), '周期 ' + c + ' 的动画样式: ' + rule);
    console.assert(ink.includes('@keyframes play-' + c + ' { from { background-position: 0 0; } to { background-position: -6400px 0; } }'), '周期 ' + c + ' 的动画走满 32 帧');
  }
  console.assert(!/ink:if="\{\{[!=>]/.test(ink), '模板里的 ink:if 只写开关，不取反、不比较');
  // 小人和它外面那一块不能等进了详情才创建（ink:if）：节点是新建的、同一次更新里又要换图片和样式，眼镜上会黑屏（小陈 2026-12-04 在 Rokid 上遇到）.
  // 跟练页的写法是节点一直放着、用样式开关，从来没黑过。这里照它：这两行上不能有 ink:if
  const tpl = ink.slice(ink.indexOf('<page>'), ink.indexOf('</page>'));
  const stageAt = tpl.indexOf('class="{{stageCls}}"'), spriteAt = tpl.indexOf('class="{{spriteCls}}"');
  console.assert(stageAt > 0 && spriteAt > stageAt && !/ink:if/.test(tpl.slice(stageAt, tpl.indexOf('</view>', spriteAt))), '小人所在的节点一直放着，不靠 ink:if 创建: ' + tpl.slice(stageAt, stageAt + 60));
  console.assert(/ink:if="\{\{prev\}\}" bindtap="tapPagePrev"/.test(ink) && /ink:if="\{\{next\}\}" bindtap="tapPageNext"/.test(ink), '标题右边的 ‹ › 是列表的翻页按钮（和首页一样）');

  console.done('library-page.test.js');
})().catch((err) => { console.error(err); process.exit(1); });
