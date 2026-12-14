require('../tests/tap.js');
// 动作图览视图模型测试：node rules/plan-overview.test.js
// 验证不同方案产出各自对应的动作示意图总览：4 动作用 2×2、长课到 4×4、单侧合一但不改原方案、缺图仍显示名称、按钮定宽与焦点配色准确。
(async () => {
  const { MOVES } = await import('../data/moves.js');
  const { makePlan } = await import('./planner.js');
  const { planOverview, overviewActions, voiceOverviewKey } = await import('./plan-overview.js');
  const cardsOf = (v) => v.moveRows.flatMap((r) => r.cards);
  const rowWidth = (r) => r.cards.reduce((w, c) => w + c.width + c.gap, 0);
  const boardHeight = (v) => v.moveRows.reduce((h, r) => h + r.cards[0].height + r.gap, 0);

  // 1) 4 动作短课：2×2，名称与顺序跟方案一致，卡片总宽高不超出 442×244
  const shortPlan = makePlan({ minutes: 15, part: '全身', level: '入门', gear: false });
  const shortView = planOverview(shortPlan);
  console.assert(shortView.showOverview === true && shortView.overviewName === '全身15分钟', '短课图览带方案名');
  console.assert(shortView.moveRows.map((r) => r.cards.length).join() === '2,2', '4 个动作用 2×2');
  console.assert(cardsOf(shortView).map((c) => c.name).join() === '臀桥,俯卧撑,小燕飞,平板支撑', '名称与顺序跟排出的方案一致');
  console.assert(cardsOf(shortView).every((c) => c.src === `/assets/moves/${MOVES[c.id].sprite}.png`), '每张卡指向对应动作的静态示意图');
  console.assert(shortView.moveRows.every((r) => rowWidth(r) <= 442 && r.cards[0].gap === 0), '每行卡片含间距不超 442px，首张无左边距');
  console.assert(boardHeight(shortView) <= 244, '2×2 总高度不超 244px: ' + boardHeight(shortView));

  // 2) 16 动作长课：4×4，全部 16 个动作同屏不丢不截断，且与短课内容不同
  const longPlan = makePlan({ minutes: 60, part: '全身', level: '入门', gear: true });
  const longView = planOverview(longPlan);
  const longUnique = [...new Set(longPlan.blocks.map((b) => b.slug))];
  console.assert(longUnique.length === 16, '60 分钟全身入门有器械排出 16 个不同动作: ' + longUnique.length);
  console.assert(longView.moveRows.map((r) => r.cards.length).join() === '4,4,4,4', '16 个动作用 4×4');
  console.assert(cardsOf(longView).map((c) => c.id).join() === longUnique.join(), '长课顺序与方案首次出现顺序一致');
  console.assert(cardsOf(longView).map((c) => c.id).join() !== cardsOf(shortView).map((c) => c.id).join(), '不同方案渲染各自排出的动作');
  console.assert(longView.moveRows.every((r) => rowWidth(r) <= 442) && boardHeight(longView) <= 244, '4×4 宽高均在 442×244 内');
  console.assert(longView.moveCards.length === 16 && longView.moveCards.every((c) => c.x >= 0 && c.y >= 0 && c.x + c.width <= 442 && c.y + c.height <= 244), '4×4 平铺卡片坐标均落在 442×244 内');
  console.assert(longView.overviewSummary.includes('要器械'), '有器械方案概要标明要器械');

  // 3) 单侧动作合成一张卡，原方案的左右段、组数和时长保留；最长的 10 字名不溢出卡片宽度
  const stretch = makePlan({ minutes: 60, part: '拉伸', level: '放松', gear: false });
  const blocksBefore = JSON.stringify(stretch.blocks);
  const stretchView = planOverview(stretch);
  const stretchCards = cardsOf(stretchView);
  const uniqueStretch = [...new Set(stretch.blocks.map((b) => b.slug))];
  console.assert(stretch.blocks.length > uniqueStretch.length, '拉伸放松方案包含单侧左右多段');
  console.assert(stretchCards.length === uniqueStretch.length, '单侧左右合成一张卡: ' + stretchCards.length + '/' + uniqueStretch.length);
  console.assert(JSON.stringify(stretch.blocks) === blocksBefore, '生成图览不修改原方案的左右段、组数和时长');
  const longest = stretchCards.find((c) => c.id === 'hamstring-stretch');
  console.assert(longest && longest.name === '腘绳肌拉伸（腿后侧）' && longest.font * longest.name.length <= longest.width - 4, '最长动作名完整显示且字号不超出卡片宽: ' + JSON.stringify(longest));

  // 4) 1 个动作不浪费半屏；缺图动作回退为空图地址但保留完整名称
  const custom = { name: '自定义测试', blocks: [{ slug: 'unknown-move', name: '未知拉伸动作', sets: 2, workSec: 30, restSec: 15 }] };
  const customView = planOverview(custom);
  console.assert(cardsOf(customView).length === 1 && cardsOf(customView)[0].width === 442, '单动作占满一行宽度');
  console.assert(cardsOf(customView)[0].src === '' && cardsOf(customView)[0].name === '未知拉伸动作', '缺图动作仍显示完整名称且不给无效图片地址');

  // 5) 底部操作按钮：定宽 px、未选中普通项用规范暗底 #0D2110，不误显示焦点底色 #112514
  const actions = overviewActions([
    { i: 0, id: 'start', text: '开始跟练', main: true, sel: false, color: '#40FF5E' },
    { i: 1, id: 'keep', text: '加入自拟方案', main: false, sel: true, color: '#40FF5E' },
    { i: 2, id: 'later', text: '先不练', main: false, sel: false, color: '#8FC397' },
  ], 1);
  console.assert(actions.every((a) => a.w === 107), '4 按钮定宽 107px（4×107 + 12 ≤ 442）');
  console.assert(actions[0].bg === '#0E2811' && actions[1].bg === '#112514' && actions[1].border === '#40FF5E', '主操作未选中墨绿底，选中普通项亮绿框+焦点底');
  console.assert(actions[2].bg === '#0D2110' && actions[2].border === '#244B2A', '未选中普通项用规范按钮底色 #0D2110');

  // 6) 语音图览按键决策在规则层可单测
  console.assert(voiceOverviewKey('next', 0).sel === 1 && voiceOverviewKey('enter', 1).kind === 'edit' && voiceOverviewKey('back', 0).kind === 'exit', '语音图览按键决策正确');

  console.done('plan-overview.test.js');
})().catch((e) => { console.error(e); process.exit(1); });
