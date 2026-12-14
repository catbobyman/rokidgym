require('./tap.js');
// 动作库页面测试：node tests/library-page.test.js
// rules/library.test.js 测的是各层的规矩（用假数据）；这里测两件事：
//   ① 页面本身接得对不对：浏览（类别 → 动作 → 详情、换另一边的示范）、选动作（名称 / 视图、筛选、焦点去导航、详情里加入或移出方案），按键和手机点按都走到；
//   ② 真的数据和页面对不对得上：每个有动画的动作图都在、都是 32 帧单行 6400px，页面上有它那个周期的动画样式。
// 页面放到假的 wx / getApp 上真跑。界面长什么样只能在模拟器里看。
// 动作数据是 data/moves.js（102 个，全部有动画）。下面的算例都是按清单手推的。
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { loadPage } = require('./page.js');
const root = path.join(__dirname, '..');

const app = { globalData: { draft: null } };
global.wx = {
  navigated: [],
  store: {},
  getStorageSync: (k) => global.wx.store[k],
  navigateTo: ({ url }) => { global.wx.navigated.push(url); },
  navigateBack: () => { global.wx.navigated.push('back'); },
};
global.getApp = () => app;

(async () => {
  const open = async (query) => {
    const p = Object.assign({}, await loadPage('library'));
    p.data = { ...p.data };
    p.setData = (o) => Object.assign(p.data, o);
    p.onLoad(query); p.onShow();
    return p;
  };
  const texts = (p) => p.data.rows.map((r) => r.text).join(',');
  const metas = (p) => p.data.rows.map((r) => r.meta).join(',');
  const sel = (p) => p.data.rows.filter((r) => r.sel).map((r) => r.text).join();
  const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
  const tap = (i) => ({ currentTarget: { dataset: { i: String(i) } } });
  const url = (s) => 'background-image:url(/assets/' + s + '.png)';
  // 一直向前滑，直到选中的那一行叫 name（最多 30 次）
  const reach = (p, name) => { for (let i = 0; i < 30 && sel(p) !== name; i++) p.onKeyUp(key('ArrowUp')); assert.ok(sel(p) === name, `没找到「${name}」: ` + sel(p)); };

  // ---- ② 真的数据：102 个动作共有 118 张图；进包的是 tools/shrink_images.js 压出来的 16 帧单行 2560×160 索引色 PNG（单侧的另有右边的镜像图）；assets 里没有用不到的图 ----
  const { MOVES } = await import('../data/moves.js');
  const done = Object.keys(MOVES).filter((k) => MOVES[k].hasSprite);
  console.assert(done.length === 102, '102 个动作全部有动画: ' + done.length);
  const pngSize = (file) => { const b = fs.readFileSync(file); return b.length < 26 ? null : [b.readUInt32BE(16), b.readUInt32BE(20), b[25]]; };   // PNG 的第 16–24 字节是宽高，第 25 字节是颜色类型（3 = 索引色）
  const used = new Set();
  let sided = 0, sheetBytes = 0;
  for (const slug of done) {
    const m = MOVES[slug];
    const files = [m.sprite].concat(m.spriteR ? [m.spriteR] : []);
    if (m.spriteR) sided++;
    for (const s of files) {
      used.add(s + '.png');
      const file = path.join(root, 'assets', s + '.png');
      console.assert(fs.existsSync(file), m.name + ' 的图在: assets/' + s + '.png');
      const size = fs.existsSync(file) ? pngSize(file) : null;
      console.assert(size && size[0] === 2560 && size[1] === 160 && size[2] === 3, m.name + ' 的图是 16 帧单行 2560×160 的索引色 PNG（AIX 包上限 2 MiB）: ' + size);
      if (fs.existsSync(file)) sheetBytes += fs.statSync(file).size;
    }
  }
  console.assert(sided === 16 && used.size === 118, '单侧的动作 16 个，各有左右两张图；整库共有 118 张图: ' + used.size);
  console.assert(sheetBytes < 1.4 * 1024 * 1024, '118 张雪碧图合计不超过 1.4 MiB（留给代码和示意图）: ' + (sheetBytes / 1024).toFixed(0) + ' KB');
  const stray = fs.readdirSync(path.join(root, 'assets')).filter((f) => /^(kf-|mixamo-)/.test(f) && !used.has(f));
  console.assert(stray.length === 0, 'assets 里没有动作库不用的动画图: ' + stray.join());

  // ---- ① 动作库就是「名称 / 视图」双视图（2026-12-09 小陈定的）：顶部两种看法、一行类别筛选、中间列表或图墙 ----
  const page = await open();
  console.assert(page.data.pickerCls === 'picker' && page.data.detailCls === 'detail hidden' && page.data.plistCls === 'plist' && page.data.gridCls === 'grid hidden', '一进来就是双视图的名称列表（详情是藏着的）');
  console.assert(page.data.title === '动作库' && page.data.count === '全部 102 个', '标题是动作库；只是看的时候底部只写数量（不写已选几个）');
  console.assert(texts(page) === '坐姿推胸,坐姿夹胸,俯卧撑,上斜俯卧撑,跪姿俯卧撑' && sel(page) === '坐姿推胸' && metas(page).indexOf('入门 · 器械,入门 · 器械,入门') === 0, '列表前 5 个，焦点在第一个上: ' + texts(page) + ' / ' + metas(page));
  console.assert(page.data.tabs.map((t) => t.text + (t.on ? '●' : '')).join() === '名称●,视图' && page.data.filters.map((t) => t.text + (t.on ? '●' : '')).join() === '全部●,胸,背,肩臂,腿,腹,全身,拉伸' && page.data.filters.every((t) => t.hot === false), '顶部：名称 / 视图两种看法，下面一行类别，焦点在动作上时导航不亮框');
  // 不认识的键也拦掉，不交给系统（眼镜上放行会让系统挪焦点）：选中不动
  const odd = key('KeyZ'); page.onKeyUp(odd);
  console.assert(odd.prevented && sel(page) === '坐姿推胸', '不认识的键也拦掉，选中不动');
  // 单击进详情：只是看的时候只有「返回动作列表」（没有加入方案）
  page.onKeyUp(key('Enter'));
  console.assert(page.data.detailCls === 'detail' && page.data.pickerCls === 'picker hidden' && texts(page) === '返回动作列表', '进详情：只有返回动作列表（没有加入方案）');
  console.assert(page.data.name === '坐姿推胸' && page.data.context === '入门 · 器械' && page.data.spriteCls === 'sprite sprite-s-2400', '详情：名字、档位、小人在动（110 高的缩小版）');
  page.onKeyUp(key('Backspace'));
  console.assert(page.data.detailCls === 'detail hidden' && sel(page) === '坐姿推胸', '双击回列表，选中还在坐姿推胸上');
  // 切成视图：3 × 2 的图墙；点卡片进详情
  page.tapChip({ currentTarget: { dataset: { i: '1' } } });            // 顶部第 2 项 = 视图
  console.assert(page.data.gridCls === 'grid' && page.data.plistCls === 'plist hidden' && page.data.c1.name === '坐姿推胸' && page.data.c1.sel === true && page.data.c6.name === '墙壁俯卧撑', '切成视图：3 × 2 的图墙');
  page.tapCard({ currentTarget: { dataset: { n: '2' } } });
  console.assert(page.data.name === '坐姿夹胸' && page.data.detailCls === 'detail', '点第二张卡片进坐姿夹胸的详情');
  page.onKeyUp(key('Backspace'));
  page.tapChip({ currentTarget: { dataset: { i: '0' } } });            // 名称
  console.assert(page.data.plistCls === 'plist' && page.data.gridCls === 'grid hidden', '切回名称');
  // 筛类别：点「腿」（名称、视图、全部、胸、背、肩臂、腿）
  page.tapChip({ currentTarget: { dataset: { i: String(2 + 4) } } });
  console.assert(page.data.count === '腿 18 个' && page.data.filters[4].on === true && page.data.c1.name === '高脚杯深蹲', '点「腿」：只剩腿的 18 个动作');
  // 单侧的动作：详情里能换另一边（只是看的时候也可以）
  page.tapChip({ currentTarget: { dataset: { i: String(2 + 7) } } });  // 拉伸
  page.tapRow(tap(3));
  console.assert(page.data.name === '弓步压腿' && texts(page) === '返回动作列表,看右侧示范', '单侧的动作：详情里多一行看右侧示范');
  page.onKeyUp(key('Backspace'));
  page.tapDone();
  console.assert(global.wx.navigated.join() === 'back', '点「完成」= 离开这一页');
  global.wx.navigated = [];                                          // 下面选动作那一段用自己的计数

  // ---- 选动作（从排课页进来，地址带 pick=1，带着一份空草稿）----
  app.globalData.draft = { id: 'manual-1', name: '方案一', blocks: [] };
  const pick = await open({ pick: '1' });
  const draft = app.globalData.draft;
  console.assert(pick.data.pickerCls === 'picker' && pick.data.detailCls === 'detail hidden' && pick.data.plistCls === 'plist' && pick.data.gridCls === 'grid hidden' && pick.data.title === '选动作', '一进来是选动作的名称列表');
    console.assert(pick.data.tabs.map((t) => t.text + (t.on ? '●' : '') + (t.hot ? '▶' : '')).join() === '名称●,视图' && pick.data.filters.map((t) => t.text + (t.on ? '●' : '')).join() === '全部●,胸,背,肩臂,腿,腹,全身,拉伸', '顶部：两种看法和类别筛选');
  console.assert(texts(pick) === '坐姿推胸,坐姿夹胸,俯卧撑,上斜俯卧撑,跪姿俯卧撑' && sel(pick) === '坐姿推胸' && metas(pick).indexOf('入门 · 器械,入门 · 器械,入门') === 0, '列表前 5 个，焦点在第一个上');
  console.assert(pick.data.count === '全部 102 个 · 已选 0 个' && pick.data.pagePrev.dim === true && pick.data.pageNext.dim === false && pick.data.done.dim === false && pick.data.done.off === true && pick.data.rows.every((r) => r.h === 32 || r.h === 44), '底部：数量、已选几个、翻页按钮（到头的那一页灰掉）');
  // 单击进详情，加入方案
  e = key('Enter'); pick.onKeyUp(e);
  console.assert(e.prevented && pick.data.detailCls === 'detail' && pick.data.pickerCls === 'picker hidden' && pick.data.hint === '双击返回动作列表', '单击进详情');
  console.assert(pick.data.name === '坐姿推胸' && pick.data.context === '入门 · 器械' && texts(pick) === '加入方案,返回动作列表' && metas(pick) === '未选,' && pick.data.rows[0].main === true && pick.data.rows[0].icon === '\uE182' && draft.blocks.length === 0, '详情：加入方案（主操作，勾的图标）、返回动作列表');
  pick.onKeyUp(key('Enter'));
  console.assert(draft.blocks.length === 1 && draft.blocks[0].slug === 'machine-chest-press' && texts(pick) === '移出方案,返回动作列表' && metas(pick) === '已选,', '单击加入方案：草稿多了这个动作，那一行变成移出方案');
  e = key('Backspace'); pick.onKeyUp(e);
  console.assert(e.prevented && pick.data.detailCls === 'detail hidden' && pick.data.pickerCls === 'picker' && metas(pick).indexOf('已选 · 入门 · 器械') === 0 && pick.data.count === '全部 102 个 · 已选 1 个', '双击回列表：这一行写着已选，顶栏清掉');
  // 镜腿按画面顺序走；反向原路返回，灰掉的翻页键跳过。
  const focus = () => [...pick.data.tabs, ...pick.data.filters, pick.data.pagePrev, pick.data.pageNext, pick.data.done].find((t) => t.hot)?.text || sel(pick) || Array.from({ length: 6 }, (_, i) => pick.data[`c${i + 1}`]).find((c) => c.sel)?.name;
  const slide = (code, expected) => { for (const name of expected) { pick.onKeyUp(key(code)); assert.equal(focus(), name); } };
  slide('ArrowDown', ['拉伸', '全身', '腹', '腿', '肩臂', '背', '胸', '全部', '视图']);
  pick.onKeyUp(key('Enter'));
  assert.equal(focus(), '坐姿推胸');
  assert.equal(pick.data.gridCls, 'grid');
  assert.equal(pick.data.c1.chosen, true);
  assert.equal(pick.data.c1.thumb, url('kf-seated-chest-press') + '; background-size: 1152px 72px; background-position: 0 0');
  slide('ArrowUp', ['坐姿夹胸', '俯卧撑', '上斜俯卧撑', '跪姿俯卧撑', '墙壁俯卧撑', '下一页', '完成']);
  slide('ArrowDown', ['下一页', '墙壁俯卧撑']);
  slide('ArrowUp', ['下一页']);
  pick.onKeyUp(key('Enter'));
  assert.equal(focus(), '上斜推胸');
  assert.equal(pick.data.c1.i, 6);
  slide('ArrowDown', ['拉伸', '全身', '腹', '腿']);
  pick.onKeyUp(key('Enter'));
  assert.equal(pick.data.count, '腿 18 个 · 已选 1 个');
  assert.equal(focus(), '高脚杯深蹲');
  // 手机：点卡片进详情、点「完成」回排课页
  pick.tapCard({ currentTarget: { dataset: { n: '2' } } });
  console.assert(pick.data.name === '腿举' && texts(pick) === '加入方案,返回动作列表', '点第二张卡片进腿举的详情');
  pick.onKeyUp(key('Enter'));
  console.assert(draft.blocks.map((b) => b.slug).join() === 'machine-chest-press,leg-press', '加入第二个');
  pick.onKeyUp(key('Backspace'));
  pick.tapPickerPrev();
  console.assert(pick.data.pagePrev.dim === true && pick.data.c1.name === '高脚杯深蹲', '点「上一页」：回到第一屏');
  pick.tapChip({ currentTarget: { dataset: { i: 7 } } });   // 导航第 7 项 = 腹
  console.assert(pick.data.count === '腹 11 个 · 已选 2 个' && pick.data.c1.cls === 'card sel' && pick.data.c1.sel === true && pick.data.filters[5].on === true, '点类别「腹」直接筛，焦点回到第一张卡片');
  pick.tapPickerNext();
  console.assert(pick.data.pageNext.dim === true && pick.data.c5.name === '健腹轮' && pick.data.c6.cls === 'card hidden', '腹的末屏不足 6 个动作，藏起空卡片，下一页灰掉');
  pick.tapPickerPrev();
  pick.tapChip({ currentTarget: { dataset: { i: 1 } } });   // 视图
  console.assert(pick.data.grid === true && pick.data.gridCls === 'grid', '已经是图墙，再点「视图」还是图墙');
  pick.tapChip({ currentTarget: { dataset: { i: 0 } } });
  console.assert(pick.data.list === true && pick.data.gridCls === 'grid hidden', '点「名称」换回列表');
  // 单侧的动作：详情里能换边；加入方案时拆成左右两段
  pick.tapChip({ currentTarget: { dataset: { i: 9 } } });   // 拉伸
  console.assert(pick.data.count === '拉伸 23 个 · 已选 2 个' && texts(pick) === '踝关节环绕,膝关节环绕,猫牛式,弓步压腿,髋部环绕', '筛拉伸，新增的髋部环绕在热身末尾');
  pick.tapRow(tap(3));
  console.assert(pick.data.name === '弓步压腿' && texts(pick) === '加入方案,返回动作列表,看右侧示范', '单侧的动作：详情里多一行看右侧示范（名字后面不带左右，照原型）');
  pick.tapRow(tap(2));
  console.assert(pick.data.spriteCls === 'sprite sprite-s-1600' && pick.data.spriteStyle === url('kf-lunge-stretch-r'), '换成右边的镜像图（小人换成镜像、动画不变）');
  pick.tapRow(tap(0));
  console.assert(draft.blocks.slice(2).map((b) => b.slug + ':' + b.side + ':' + b.sets).join() === 'lunge-stretch:l:1,lunge-stretch:r:1', '加入单侧的动作：草稿里拆成左边、右边各一段');
  pick.tapDone();
  console.assert(global.wx.navigated.join() === 'back', '点「完成」= 回排课页');
  // 双击也是离开（详情里双击只是回列表）
  pick.onKeyUp(key('Backspace'));
  console.assert(global.wx.navigated.join() === 'back' && pick.data.detailCls === 'detail hidden', '详情里双击 = 回列表，不离开');
  pick.onKeyUp(key('Backspace'));
  console.assert(global.wx.navigated.join() === 'back,back', '选动作里双击 = 选完了 = 离开这一页');

  // 系统方案新增的动作依然可以手动选；单侧动作在列表不重复，详情里切换示范。
  const hips = await open({ pick: '1' });
  hips.tapChip({ currentTarget: { dataset: { i: 9 } } });
  hips.tapRow(tap(4));
  console.assert(hips.data.name === '髋部环绕' && hips.data.spriteCls === 'sprite sprite-s-2080' && hips.data.spriteStyle === url('kf-hip-circle'), '手动选动作可以打开髋部环绕的左侧示范');
  hips.tapRow(tap(2));
  console.assert(hips.data.spriteCls === 'sprite sprite-s-2080' && hips.data.spriteStyle === url('kf-hip-circle-r'), '切到右侧示范，周期不变');
  hips.tapRow(tap(0));
  console.assert(draft.blocks.slice(-2).map((b) => `${b.slug}:${b.side}:${b.sets}`).join() === 'hip-circle:l:1,hip-circle:r:1', '髋部环绕可手动加入方案，左右各一组');

  // ---- 页面上的动画样式：数据里出现过的每个周期都要有，而且都是 16 帧、走满 3200px ----
  const ink = fs.readFileSync(path.join(root, 'pages', 'library', 'index.ink'), 'utf8');
  for (const c of new Set(done.map((k) => MOVES[k].cycleMs))) {
    const rule = (ink.match(new RegExp('\\.sprite-' + c + ' \\{[^}]*\\}')) || [''])[0];
    console.assert(/width: 200px; height: 200px;/.test(rule) && rule.includes('animation: play-' + c + ' ' + c + 'ms steps(16) infinite'), '周期 ' + c + ' 的动画样式: ' + rule);
    console.assert(ink.includes('@keyframes play-' + c + ' { from { background-position: 0 0; } to { background-position: -3200px 0; } }'), '周期 ' + c + ' 的动画走满 16 帧');
  }
  // 雪碧图里的帧数变了，各页手写的 background-size（整张图缩到「帧数 × 元素宽」）和动画终点要跟着变
  const train = fs.readFileSync(path.join(root, 'pages', 'train', 'index.ink'), 'utf8');
  console.assert(/\.sprite \{ width: 190px; height: 190px; background-size: 3040px 190px;/.test(train) && train.includes('@keyframes play-m-2400 { from { background-position: 0 0; } to { background-position: -3040px 0; } }'), '跟练页：190 的小人按 16 帧缩放整张图（3040 = 190 × 16）');
  console.assert(/\.sprite \{ width: 110px; height: 110px; background-size: 1760px 110px;/.test(ink) && ink.includes('@keyframes play-s-2400 { from { background-position: 0 0; } to { background-position: -1760px 0; } }'), '动作库：110 的小人按 16 帧缩放整张图（1760 = 110 × 16）');
  console.assert(!/ink:if="\{\{[!=>]/.test(ink), '模板里的 ink:if 只写开关，不取反、不比较');
  // 小人和图墙的缩略图不能等进了那个画面才创建（ink:if）：节点是新建的、同一次更新里又要换图片和样式，眼镜上会黑屏（小陈 2026-12-04 在 Rokid 上遇到）.
  // 跟练页的写法是节点一直放着、用样式开关，从来没黑过。这里照它：从小人往上一层层的开关上不能有 ink:if，缩略图也一样
  const tpl = ink.slice(ink.indexOf('<page>'), ink.indexOf('</page>'));
  const tagOf = (marker) => { const at = tpl.indexOf(marker); return tpl.slice(tpl.lastIndexOf('<', at), tpl.indexOf('>', at)); };
  for (const [node, box] of [['class="{{spriteCls}}"', 'class="{{detailCls}}"'], ['class="thumb"', 'class="{{gridCls}}"']]) {
    console.assert(!/ink:if/.test(tagOf(node)) && !/ink:if/.test(tagOf(box)) && !/ink:if/.test(tagOf('class="{{c1.cls}}"')) && !/ink:if/.test(tagOf('class="grow"')), node + '、放它的卡片、它外面那一层都不靠 ink:if 创建');
  }
  console.assert((tpl.match(/class="thumb"/g) || []).length === 6, '图墙固定 6 个位置放缩略图');
  
  const preview = await open({ demo: 'side-plank', right: '1' });
  assert.equal(preview.data.spriteStyle, url('kf-side-plank-r'));
  assert.equal(preview.voiceContext().currentMove, '侧平板');
  assert.equal(preview.voiceContext().recordOnly, false);
  assert.ok(preview.voiceEffect({ type:'demo', op:'add', slug:'side-plank' }), '只看动作时不能改草稿');
  preview.tapRow(tap(1));
  assert.equal(preview.data.spriteStyle, url('kf-side-plank'), '语音打开右侧后仍可手动切回左侧');
  preview.voiceEffect({ type:'screen', target:'back' });
  assert.equal(sel(preview), '侧平板', '从点名的示范回列表时保持选中');
  assert.ok(preview.voiceEffect({ type:'demo', op:'view', slug:'plank', right:true }) && !preview.inDetail(), '无对应示范不跳转');
  app.globalData.draft = { id: 'manual-2', name: '方案二', blocks: [], constraints: { noJump: true } };
  const chooser = await open({ pick: '1' });
  const demo = (slug, op) => chooser.voiceEffect({type:'demo', slug, op});
  assert.equal(chooser.voiceContext().recordOnly, true);
  assert.equal(chooser.voiceEffect({type:'goto',page:'plan'}), false, '选动作时不允许切换到其它草稿');
  assert.ok(demo('side-plank', 'add').includes('已加入'));
  assert.ok(demo('side-plank', 'add').includes('已有'));
  assert.deepEqual(chooser.draft.blocks.map(b => b.side), ['l','r'], '重复语音加入保持左右两侧各一段');
  assert.equal(chooser.data.rows[0].text, '移出方案');
  assert.ok(demo('side-plank', 'remove').includes('已移出'));
  assert.ok(demo('side-plank', 'remove').includes('没有'));
  assert.equal(chooser.draft.blocks.length, 0);
  assert.ok(demo('jumping-jack', 'add').includes('限制'), '语音加入不能破坏排课约束');
  global.wx.store.memory = { exclude: { slugs: ['plank'] } };
  demo('plank', 'view'); chooser.tapRow(tap(0));
  assert.ok(chooser.data.hint.includes('限制') && chooser.draft.blocks.length === 0, '手动加入也检查排除条件并说明原因');
  global.wx.store.memory = null;
  chooser.tapRow(tap(0));
  assert.equal(chooser.draft.blocks[0].slug, 'plank', '动作允许后手动加入成功');

  console.done('library-page.test.js');
})().catch((err) => { console.error(err); process.exit(1); });
