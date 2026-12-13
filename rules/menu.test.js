require('../tests/tap.js');
// 通用菜单机制的测试：node rules/menu.test.js
// 所有列表页共用这一套：走到哪一层、选中第几行、单击进哪、双击回哪、一屏只显示几行、要显示的字段。
// 这里用一个假的三层菜单试机制本身；每一层具体显示什么，各页自己的测试管。
const { createMenu, menuAction, screenView, moveSel } = require('./menu.js');

// 假菜单：第一层三行（进长列表 / 去别的页 / 占位），第二层「长列表」有 12 行，超过一屏
const tree = (path) => {
  const [a] = path;
  if (a === undefined) return { title: '根', rows: [{ id: 'list', name: '长列表', next: ['list'] }, { id: 'page', name: '去别的页', go: 'train', plan: { id: 'p1' } }, { id: 'todo', name: '占位' }] };
  if (a === 'list') return { title: '十二行', rows: Array.from({ length: 12 }, (v, i) => ({ id: 'r' + i, name: '第' + (i + 1) + '行' })) };
  return { title: '?', rows: [] };
};
const texts = (v) => v.rows.map((r) => r.text).join();

// ---- 一屏最多显示 5 行，选中的那行始终在里面。位置指示写的是全部行数 ----
const menu = createMenu(tree);
menu.enter();                                                        // 进长列表
let v = screenView(menu.level(), menu.sel(), false);
console.assert(texts(v) === '第1行,第2行,第3行,第4行,第5行' && v.name === '十二行', '12 行的层一屏只显示 5 行，从第一行开始；大标题是这一层的 title: ' + texts(v));
console.assert(v.pos === '1 / 12' && v.tag === '' && v.context === '' && v.hasContext === false && v.nameSize === 23 && v.nameH === 27, '位置指示写的是选中第几行 / 共几行；没写顶栏和说明就是空的: ' + v.pos);
console.assert(v.gapT + v.gapB + v.gapF === 48 && v.blockGap === 10, '三个留白把一屏补满：352 − 上下留白 28 − 顶栏 23 − 标题 27 − 列表 176 − 底栏 20 − 三个间隔 30 = 48: ' + [v.gapT, v.gapB, v.gapF]);
const firstShown = { 0: 1, 2: 1, 3: 2, 6: 5, 11: 8 };                // 选中第几行（从 0 数）→ 一屏第一行是第几行
for (const i of [0, 2, 3, 6, 11]) {
  menu.select(i);
  v = screenView(menu.level(), menu.sel(), false);
  console.assert(v.rows.length === 5 && v.rows[0].text === '第' + firstShown[i] + '行' && v.rows[4].text === '第' + (firstShown[i] + 4) + '行', `选中第 ${i + 1} 行时显示第 ${firstShown[i]} 到 ${firstShown[i] + 4} 行: ` + texts(v));
  const on = v.rows[i - firstShown[i] + 1];                       // 选中的那一行在屏幕上的第几行
  console.assert(v.rows.filter((r) => r.sel).length === 1 && v.rows.filter((r) => r.bar).length === 1 && on.sel === true && on.bar === true && on.hasBand === true && on.bandBody === true && on.bandColor === '#112514' && on.color === '#40FF5E' && on.h === 32 && v.pos === `${i + 1} / 12`, `选中第 ${i + 1} 行：恰好一行选中、带左竖条和墨绿底、字变亮，位置指示对得上`);
  console.assert(v.rows.every((r) => r.off === !r.sel && r.main === false && r.body === true && r.meta === '' && r.hasMeta === false && r.icon === '' && r.h === 32 && r.fs === 16 && r.is === 18), '未选中开关和选中开关正好相反；普通行 body，没有右栏给空串；没写图标名就不显示图标；行高 32、字 16 号、图标 18 号');
}
menu.back();                                                         // 回第一层
v = screenView(menu.level(), menu.sel(), false);
console.assert(v.rows.length === 3 && texts(v) === '长列表,去别的页,占位' && v.name === '根' && v.prev === false && v.next === false && v.pos === '1 / 3', '不超过 5 行的层全部显示，不用翻页');

// ---- 行带着自己在整张列表里的序号；列表比一屏长时告诉页面可以翻页 ----
// （手机点按要用：一屏只显示 5 行时，屏幕上的第几行不等于列表里的第几行；手机没有滑动，靠「‹ ›」翻页）
menu.enter();
menu.select(6);
v = screenView(menu.level(), menu.sel(), false);
console.assert(v.rows[0].i === 4 && v.rows[2].i === 6 && v.rows[2].sel === true && v.rows[2].id === 'r6', '每行带着它在整张列表里的序号 i 和标识');
console.assert(v.prev === true && v.next === true, '列表比一屏长：前后翻页按钮都显示');
console.assert(screenView(menu.level(), 11, false).next === false && screenView(menu.level(), 11, false).prev === true, '到最后一行：后面的按钮收起');
console.assert(screenView(menu.level(), 0, false).prev === false && screenView(menu.level(), 0, false).next === true, '在第一行：前面的按钮收起');

// ---- 手机翻一屏：选中跳 5 行，到头就停 ----
menu.select(0); menu.page(1);
console.assert(menu.sel() === 5, '往后翻一屏：从第 1 行到第 6 行');
menu.page(1);
console.assert(menu.sel() === 10, '再翻：到第 11 行');
menu.page(1);
console.assert(menu.sel() === 11, '再翻：停在最后一行');
menu.page(-1);
console.assert(menu.sel() === 6, '往前翻一屏：回到第 7 行');
menu.page(-1); menu.page(-1); menu.page(-1);
console.assert(menu.sel() === 0, '一直往前翻：停在第一行');
menu.back();                                                         // 回第一层

// ---- 行可以通向别的页面：enter() 返回这一行（go 说去哪，plan 是带着的方案）；占位行返回 null；进入下一层返回 'down' ----
console.assert(menu.enter() === 'down' && menu.level().title === '十二行', '有 next 的行：进入下一层，返回 down');
menu.back();
menu.select(1);
console.assert(menu.row().id === 'page', 'row() 是当前选中的那一行');
const go = menu.enter();
console.assert(go && go.go === 'train' && go.plan && go.plan.id === 'p1' && menu.path().length === 0, '有 go 的行：返回去哪一页、带着哪套方案，层级不变');
menu.select(2);
console.assert(menu.enter() === null && menu.path().length === 0, '既没有 next 也没有 go 的行：占位，没反应');

// ---- 值层：行上带 pick 的，单击 = 把这个值交给页面并回到上一层（选中还原），返回 'picked' ----
const picked = [];
const pm = createMenu((path) => (path.length ? { title: '值', rows: [{ id: 'a', name: '甲', pick: { x: 1 } }, { id: 'b', name: '乙', pick: { x: 2 } }] } : { title: '根', rows: [{ id: 'x', name: '设置', next: ['x'] }] }), (v) => picked.push(v));
pm.enter();                                                         // 进值层
pm.select(1);
console.assert(pm.enter() === 'picked' && picked.length === 1 && picked[0].x === 2 && pm.path().length === 0 && pm.sel() === 0 && pm.level().title === '根', '选了一个值：值交出去了，人回到了上一层，选中还在原来那一行');
pm.enter();                                                         // 再进值层
pm.select(0);
console.assert(pm.back() === true && picked.length === 1 && pm.path().length === 0 && pm.level().title === '根', '值层里双击 = 不选，直接回');
const bare = createMenu((path) => ({ title: '值', rows: [{ id: 'a', name: '甲', pick: { x: 1 } }] })).enter();
console.assert(bare.pick && bare.pick.x === 1 && bare.id === 'a' && bare.go === undefined, '页面没说要怎么处理值时，点它把这一行交给页面自己处理（排课页「正在调数值」的那一行）');
// 主操作行（main）和别的行一样进下一层、一样能去别的页面
const mm = createMenu((path) => (path.length ? { title: '结果', rows: [{ id: 'start', name: '开始跟练', main: true, go: 'train', plan: { id: 'p2' } }, { id: 'back', name: '返回', go: 'back' }] } : { title: '根', rows: [{ id: 'go', name: '开始跟练', main: true, next: ['make'] }] }));
console.assert(mm.enter() === 'down' && mm.sel() === 0 && mm.row().main === true && mm.enter().plan.id === 'p2', '主操作行在第一行：一进去就选中它，单击带着方案交给页面');
mm.move(-1);
console.assert(mm.enter().go === 'back', '「返回」行：go 是 back，页面据此回上一层');

// ---- 按键：单击进入，前后滑移动，双击回上一层；第一层的双击不处理 ----
console.assert(menuAction('Enter', []) === 'enter' && menuAction('Enter', ['list']) === 'enter', '单击 = 进入');
console.assert(menuAction('ArrowUp', []) === 'next' && menuAction('ArrowRight', []) === 'next', '向前滑 = 下一行');
console.assert(menuAction('ArrowDown', ['list']) === 'prev' && menuAction('ArrowLeft', ['list']) === 'prev', '向后滑 = 上一行');
console.assert(menuAction('Backspace', ['list']) === 'back', '第二层以后双击 = 回上一层');
console.assert(menuAction('Backspace', []) === null, '第一层双击不处理');
console.assert(menuAction('Whatever', []) === null, '不认识的键不处理');

// ---- 选中怎么移：向前滑下一行，向后滑上一行，到头绕回 ----
console.assert(moveSel(0, 1, 5) === 1 && moveSel(3, 1, 5) === 4, '向前滑 = 下一行');
console.assert(moveSel(3, -1, 5) === 2 && moveSel(0, -1, 5) === 4, '向后滑 = 上一行，第一行再向后绕到最后一行');
console.assert(moveSel(4, 1, 5) === 0, '最后一行再向前绕到第一行');
console.assert(moveSel(0, 1, 0) === 0 && moveSel(7, 1, 3) === 2, '没有行时停在 0；选中越界时先绕回范围内再移');

// ---- 要显示的字段：顶栏、说明、提示；层上可以写 window 改一屏几行、big 用更大的标题 ----
const seven = { tag: '动作库', title: '七个类别', context: '7 个动作类别', hint: '前后滑选择类别', window: 7, rows: Array.from({ length: 7 }, (v, i) => ({ id: 'c' + i, name: '类别' + (i + 1), value: (i + 1) + ' 个' })) };
let sv = screenView(seven, 2, true);
console.assert(sv.tag === '动作库' && sv.name === '七个类别' && sv.nameSize === 23 && sv.hasContext === true && sv.context === '7 个动作类别' && sv.showHint === true && sv.hint === '前后滑选择类别', '顶栏、标题、说明和提示');
console.assert(sv.pos === '3 / 7' && sv.rows.length === 7 && sv.rows[2].sel === true && sv.rows[2].bar === true && sv.rows[2].i === 2 && sv.rows[2].text === '类别3' && sv.rows[2].meta === '3 个' && sv.rows[2].mw === 92 && sv.rows[2].tw === 303, '层上写了 window: 7：七行一屏都显示，每行带它在整层里的序号、右栏 92 宽');
console.assert(sv.gapT === 0 && sv.gapB === 0 && sv.gapF === 0, '七行 32 高放不下一屏：三个留白都是 0');
const tight = screenView(Object.assign({}, seven, { rowH: 25 }), 2, true);
console.assert(tight.rows.every((r) => r.h === 25 && r.fs === 14 && r.is === 16) && tight.gapT + tight.gapB + tight.gapF === 1, '层上写了 rowH: 25：行矮一点、字也小一号（14 号、图标 16 号），七行正好放下一屏');
console.assert(sv.prev === false && sv.next === false, '放得下就不用翻页');
sv = screenView(tree(['list']), 11, false);
console.assert(sv.pos === '12 / 12' && sv.rows.every((r) => r.h === 32) && sv.rows.length === 5 && sv.rows[0].text === '第8行' && sv.rows[4].sel === true && sv.prev === true && sv.next === false && sv.hint === '前后滑选中 · 单击确认', '没写 window：一屏 5 行，选中最后一行时窗口挪到最后 5 行；没写提示用原型里默认的那句');
sv = screenView({ title: '首页', big: true, rows: [{ id: 'go', name: '开始跟练', main: true, next: ['list'] }, { id: 'b', name: '别的' }] }, 1, false);
console.assert(sv.nameSize === 35 && sv.nameH === 41 && sv.rows[0].main === true && sv.rows[0].body === false && sv.rows[0].off === true && sv.rows[1].main === false && sv.rows[1].body === true && sv.showHint === false && sv.pos === '2 / 2', 'big 用更大的标题（35 号）；主操作行 main，普通行 body');
// 主操作和首页的「开始跟练」长什么样（开关和颜色都算好给页面）：主操作没选中是墨绿底亮字、选中是亮绿底深字；首页那一条透明底、选中才出左竖条
const mains = screenView({ title: '确认', rows: [{ id: 'go', icon: 'play', name: '开始这套训练', main: true }, { id: 'back', icon: 'arrow-left', name: '返回换方案' }] }, 0, true).rows;
console.assert(mains[0].hasBand === true && mains[0].bandMain === true && mains[0].bandColor === '#40FF5E' && mains[0].color === '#002008' && mains[0].bar === false && mains[0].fs === 16 && mains[0].lh === 18 && mains[0].icon === '\uE3D0', '主操作被选中：亮绿底、深字、没有左竖条；字号和别的选项一样是 16（只靠底色和加粗区分）；图标是字体里的播放');
console.assert(mains[1].hasBand === false && mains[1].bandColor === '#112514' && mains[1].color === '#8FC397' && mains[1].bar === false && mains[1].icon === '\uE058', '没选中的普通行：没有底、没有竖条、灰字；图标是左箭头');
const un = screenView({ title: '确认', rows: [{ id: 'go', icon: 'play', name: '开始这套训练', main: true }, { id: 'b', icon: 'x', name: '取消' }] }, 1, true).rows;
console.assert(un[0].hasBand === true && un[0].bandColor === '#0E2811' && un[0].color === '#40FF5E' && un[1].hasBand === true && un[1].bar === true, '主操作没选中：墨绿底亮字；选中的普通行才有底和竖条');
const homeRows = screenView({ home: true, big: true, rows: [{ id: 'go', icon: 'play', name: '开始跟练', main: true }, { id: 'a', icon: 'folders', name: '方案与动作' }] }, 1, true).rows;
console.assert(homeRows[0].h === 48 && homeRows[0].fs === 16 && homeRows[0].is === 18 && homeRows[0].hasBand === false && homeRows[0].bar === false && homeRows[0].mt === 0 && homeRows[1].mt === 6 && homeRows[1].h === 32 && homeRows[1].bar === true && homeRows[1].icon === '\uE260', '首页：开始跟练 48 高（比别的行高）、字号和别的行一样 16 号、透明底，没选中就没有竖条；它下面隔 6；别的行选中出竖条；图标是文件夹');
// 右栏太长会折成两行，行跟着变高（自拟方案列表里的「3 个动作 · 6 组 · 04:15」）；层上写了 metaW 可以放宽
console.assert(screenView({ title: '自拟方案', rows: [{ id: 'a', icon: 'list-bullets', name: '方案一', value: '3 个动作 · 6 组 · 04:15' }] }, 0, true).rows[0].h === 44, '右栏放不下一行：这一行 44 高');
console.assert(screenView({ title: '编辑', metaW: 150, rows: [{ id: 'a', icon: 'pencil-simple', name: '坐姿推胸', value: '2组 · 30秒 · 休15秒' }] }, 0, true).rows[0].h === 32, '层上写了 metaW: 150：这一行放得下，32 高');
console.assert(screenView({ title: '只有一行', rows: [{ id: 'a', name: '甲' }] }, 0, false).pos === '' && screenView({ title: '空的', rows: [] }, 0, false).rows.length === 0, '只有一行时不显示位置指示；没有行也不出错');
// 正在调的那一行（hot）
sv = screenView({ title: '调动作', rows: [{ id: 'a', name: '组数', value: '‹ 5 组 ›', hot: true }, { id: 'b', name: '时长' }] }, 0, false);
console.assert(sv.rows[0].hotOn === true && sv.rows[0].selPlain === false && sv.rows[0].hot === false && sv.rows[0].plain === false, '正在调的那一行被选中：hotOn');
sv = screenView({ title: '调动作', rows: [{ id: 'a', name: '组数', value: '‹ 5 组 ›', hot: true }, { id: 'b', name: '时长' }] }, 1, false);
console.assert(sv.rows[0].hot === true && sv.rows[0].plain === false && sv.rows[0].off === true && sv.rows[1].hot === false && sv.rows[1].selPlain === true, '正在调的那一行没被选中：hot（也全亮）；选中的普通行 selPlain');
// 直接走到某一层（比如 AI 排课的结果加入自拟方案以后，回首页直接打开自拟方案那一层）
const mo = createMenu(tree);
mo.open(['list']);
console.assert(mo.path().join() === 'list' && mo.sel() === 0 && mo.level().title === '十二行' && mo.back() === true && mo.path().length === 0, '可以直接走到某一层，选中从第一行开始；双击还能回去');

// ---- 详情块：只给人看的行，不占 rows、不能选中；一屏放不下时并成最后一行「…还有 N 段」（确认方案下面的每个动作） ----
const withInfo = { title: '确认', rows: [{ id: 'go', name: '开始这套训练', main: true }, { id: 'back', name: '返回换方案' }], info: Array.from({ length: 22 }, (v, i) => ({ name: '动作' + (i + 1), value: (i + 1) + '组' })) };
let iv = screenView(withInfo, 0, true);
console.assert(iv.pos === '1 / 2' && iv.rows.length === 2 && iv.hasInfo === true && iv.info.length === 4 && iv.info.map((r) => r.text).join() === '动作1,动作2,动作3,…还有 19 段' && iv.info[3].meta === '' && iv.info[0].meta === '1组' && iv.info[0].i === 0, '一屏放得下几行就放几行（这一层放得下 4 行）：先给 3 行，最后一行写还有几段');
iv = screenView(Object.assign({}, withInfo, { info: withInfo.info.slice(0, 5) }), 0, false);
console.assert(iv.info.length === 4 && iv.info.map((r) => r.text).join() === '动作1,动作2,动作3,…还有 2 段', '比一屏放得下的多：也是先给 3 行，其余并成一行');
iv = screenView(Object.assign({}, withInfo, { info: withInfo.info.slice(0, 4) }), 0, false);
console.assert(iv.info.map((r) => r.text).join() === '动作1,动作2,动作3,动作4', '正好放得下就全显示');
iv = screenView(Object.assign({}, withInfo, { infoMax: 3 }), 0, false);
console.assert(iv.info.map((r) => r.text).join() === '动作1,动作2,…还有 20 段', '层上可以写 infoMax');
console.assert(screenView(tree([]), 0, false).info.length === 0, '没有详情块的层 info 是空的');
// ---- 首屏的语音按钮排在第一行前面：第一行向后滑到它；向前滑的循环和没有按钮时一样（最后一行向前滑直接绕回第一行） ----
const withVoice = createMenu(() => ({ ...tree(['list']), voiceMode: true }));
withVoice.select(11);
withVoice.move(1);
console.assert(!withVoice.draw().voiceModeHot && withVoice.draw().rows[0].sel, '最后一行向前滑直接绕回第一行，不在语音按钮上多停一步');
withVoice.move(-1);
const voiceView = withVoice.draw();
console.assert(voiceView.voiceModeHot && voiceView.rows.every((r) => !r.sel) && !voiceView.prev, '第一行向后滑到语音按钮：没有行被选中，显示第一屏');
console.assert(withVoice.enter().go === 'voice', '单击语音焦点只触发语音，不进入方案');
withVoice.move(1);
console.assert(withVoice.draw().rows[0].sel, '语音按钮向前滑回第一行');
withVoice.move(-1); withVoice.move(-1);
console.assert(withVoice.draw().rows.at(-1).sel, '语音按钮向后滑绕到最后一行（和原来第一行向后滑一样）');
console.done('menu.test.js');
