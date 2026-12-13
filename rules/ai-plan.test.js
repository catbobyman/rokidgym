require('../tests/tap.js');
// AI 排课页的规则自检：node rules/ai-plan.test.js
// 这一页一页三层：条件层（时长 / 部位 / 难度 / 器械，最下面一行是主操作「排课」）→ 值层（选一个值就回去）→ 结果层（按当前条件现算）。
// 结果层照 HTML 原型（2026-12-08 小陈定）：最上面是主操作「开始跟练」，下面是「加入自拟方案」「先不练」，再往下是每个动作一行（只给人看）。
// 部位 7 类（2026-12-04 小陈定）；「哑铃」改成「器械」（哑铃 / 杠铃 / 健身房器械）；难度的选项跟着部位走：拉伸是三个场景（热身 / 放松 / 久坐）。
// 排课器怎么算在 planner.test.js；这里测的是每一层显示什么、选了值之后怎样、点「排课」之后怎样。
const { aiLevel, createAiMenu } = require('./ai-plan.js');
const { defaults, emptyMemory } = require('./memory.js');
const { screenView } = require('./menu.js');

const NOW = 1800000000000;
const DEFAULT_COND = defaults(emptyMemory(), [], NOW);          // 没有记忆时的默认，和冷启动一样

const names = (lv) => lv.rows.map((r) => r.name).join(',');
const values = (lv) => lv.rows.map((r) => r.value).join(',');
const cond = (extra) => Object.assign({}, DEFAULT_COND, extra);

// ---- 条件层：四行条件，最后是主操作「排课」（2026-12-02 小陈定：排课单独拎出来；一进来选中不停在它上面）----
const top = aiLevel([], DEFAULT_COND);
console.assert(top.tag === 'AI 排课' && top.title === 'AI 排课' && names(top) === '时长,部位,难度,器械,排课', '条件层：四行条件加一个排课: ' + names(top));
console.assert(values(top) === '15 分钟,全身,入门,没有,', '右栏是当前的值；第一次打开是冷启动的默认值: ' + values(top));
console.assert(top.rows[4].main === true && top.rows[4].next.join() === 'make' && top.rows[4].button === undefined, '「排课」是主操作（字更大、不选中也亮），通向结果层');
console.assert(top.rows.slice(0, 4).every((r) => !r.main) && top.rows.slice(0, 4).map((r) => r.next.join()).join() === 'minutes,part,level,gear', '四行条件是普通行，各通向自己的值层');
console.assert(top.hint === '前后滑选条件 · 单击改它 · 「排课」排出方案' && top.result === undefined, '条件层有操作提示，不是结果层');
const v0 = screenView(top, 0, false);
console.assert(v0.rows[0].sel === true && v0.rows[4].main === true && v0.rows[4].off === true && v0.pos === '1 / 5' && v0.prev === false && v0.next === false, '一进来选中在第一行「时长」；「排课」没选中也是主操作；5 行放得下不用翻');
console.assert(values(aiLevel([], cond({ minutes: 20, part: '胸', level: '中等', gear: true }))) === '20 分钟,胸,中等,有,', '改了条件，右栏跟着变');
const stretchTop = aiLevel([], cond({ part: '拉伸', level: '放松' }));
console.assert(names(stretchTop) === '时长,部位,场景,器械,排课' && values(stretchTop) === '15 分钟,拉伸,放松,没有,', '选了拉伸：难度那一行叫「场景」，值是场景');

// ---- 值层：普通行，没有主操作 ----
const mins = aiLevel(['minutes'], DEFAULT_COND);
console.assert(mins.tag === 'AI 排课' && mins.title === '时长' && mins.hint === '单击选这个值' && mins.rows.length === 12 && mins.rows[0].name === '5 分钟' && mins.rows[11].name === '60 分钟', '时长：5 到 60 分钟共 12 个: ' + names(mins));
console.assert(mins.rows[2].pick.minutes === 15 && !mins.rows.some((r) => r.main || r.button), '每一行带着它能定下的值；值层没有主操作');
console.assert(names(aiLevel(['part'], DEFAULT_COND)) === '全身,胸,背,肩臂,腿,腹,拉伸', '部位：7 类');
console.assert(names(aiLevel(['level'], DEFAULT_COND)) === '入门,中等,进阶' && aiLevel(['level'], DEFAULT_COND).title === '难度', '别的部位的难度：入门、中等、进阶');
console.assert(names(aiLevel(['level'], cond({ part: '拉伸', level: '放松' }))) === '热身,放松,久坐' && aiLevel(['level'], cond({ part: '拉伸', level: '放松' })).title === '场景', '拉伸的「难度」是三个场景');
const gear = aiLevel(['gear'], DEFAULT_COND);
console.assert(names(gear) === '没有,有' && gear.rows[1].pick.gear === true && gear.title === '器械', '器械：没有 / 有（哑铃、杠铃、健身房器械都算）');

// ---- 结果层：按当前条件现算。主操作「开始跟练」在最上面，然后 加入自拟方案 / 先不练，再往下每个动作一行 ----
const res = aiLevel(['make'], DEFAULT_COND);
console.assert(res.tag === 'AI 排课 / 结果' && res.title === '全身15分钟' && names(res) === '开始跟练,加入自拟方案,先不练', '冷启动的结果: ' + res.title + ' / ' + names(res));
console.assert(res.context === '4 个动作 · 20 组 · 14:45 · 徒手', '标题下是概要，再写明徒手还是要器械: ' + res.context);
console.assert(res.rows[0].main === true && res.rows[0].go === 'train' && res.rows[0].plan === res.plan && res.plan.id === 'ai-全身-入门-15', '「开始跟练」是主操作，带着这套方案通向跟练页');
console.assert(res.rows[1].name === '加入自拟方案' && res.rows[1].go === 'keep' && res.rows[1].plan === res.plan && res.rows[2].name === '先不练' && res.rows[2].go === 'back', '下面是 加入自拟方案（带着这套方案）、先不练');
console.assert(res.info.map((r) => r.name).join() === '臀桥,俯卧撑,小燕飞,平板支撑' && res.info[0].value === '5组 · 30秒 / 休 15秒' && res.rows.length === 3, '再往下每个动作是详情块（只给人看、不能选中；一屏放几行由 screenView 算）');
console.assert(res.rows.map((r) => r.icon).join() === 'play,folders,x', '结果层三行的图标照原型：播放 / 文件夹 / 叉');
console.assert(res.note === '' && res.hint === undefined && res.result === true && top.result === undefined && mins.result === undefined, '结果层带着 result 标志，条件层和值层没有；提示用原型里默认的那句');
console.assert(aiLevel(['make'], DEFAULT_COND, undefined, undefined, true).rows.map((r) => r.icon).join() === 'play,check,x' && top.rows.map((r) => r.icon).join() === 'clock,list-bullets,timer,barbell,microphone' && mins.rows.every((r) => r.icon === 'clock'), '加入过以后那一行的图标换成勾；条件层四行是 时钟 / 列表 / 计时 / 杠铃，排课是麦克风；值层每一行用它那一项的图标');
console.assert(aiLevel(['make'], DEFAULT_COND, undefined, undefined, true).rows[1].name === '已加入自拟方案', '加入过以后那一行改写成「已加入自拟方案」');
const vr = screenView(res, 0, false);
console.assert(vr.pos === '1 / 3' && vr.rows.length === 3 && vr.rows[0].main === true && vr.rows[0].sel === true && vr.next === false && vr.prev === false, '结果层只有三行是选项：开始跟练、加入自拟方案、先不练');
console.assert(vr.info.map((r) => r.text).join() === '臀桥,…还有 3 段' && vr.info[0].meta === '5组 · 30秒 / 休 15秒' && vr.rows[0].hasBand === true && vr.rows[0].bandColor === '#40FF5E', '每个动作在详情块里；三行操作下面只放得下两行详情，先给一行，其余并成「…还有 N 段」');
const chest = aiLevel(['make'], cond({ minutes: 20, part: '胸', level: '中等' }));
console.assert(chest.title === '胸20分钟' && chest.rows.length === 3 && chest.info.length === 5 && chest.note === '加入了胸入门动作；加入了背入门动作' && chest.hint === undefined && chest.info[0].name === '俯卧撑' && chest.info[0].value === '5组 · 30秒 / 休 20秒', '放宽了什么记在 note 里（原型里结果层没有显示这行说明的地方，先不显示）: ' + chest.note);
const none = aiLevel(['make'], DEFAULT_COND, {});                 // 假的空动作库
console.assert(none.title === '没有符合条件的动作' && none.context === '没有符合条件的动作' && names(none) === '返回改条件' && none.rows[0].go === 'back' && !none.plan && none.result === true, '一个动作都排不出来时如实说，只有返回改条件，没有开始跟练');
const noGearAdv = aiLevel(['make'], cond({ minutes: 20, part: '胸', level: '进阶' }));
console.assert(noGearAdv.title === '没有符合条件的动作' && noGearAdv.result === true, '没器械又要进阶的胸：这一格全是杠铃和器械动作，如实说没有');
const long = aiLevel(['make'], cond({ minutes: 60, part: '全身', level: '入门', gear: true }));
console.assert(long.rows.length === 3 && long.info.length === 16 && long.note === '' && long.context === '16 个动作 · 80 组 · 59:45 · 要器械', '60 分钟全身入门、有器械：16 个动作加三行操作: ' + long.context);
const w = screenView(long, 0, false);
console.assert(w.pos === '1 / 3' && w.prev === false && w.next === false && w.info.length === 2 && w.info[1].text === '…还有 15 段', '结果层再长也只有三个选项，不用翻页；动作放不下的并成一行: ' + w.info.map((r) => r.text).join());
const wl = screenView(long, 2, false);
console.assert(wl.pos === '3 / 3' && wl.rows[2].sel === true && wl.rows[2].text === '先不练', '选中最后一行「先不练」');
const shortNote = aiLevel(['make'], cond({ minutes: 60, part: '肩臂', level: '中等' }));
console.assert(shortNote.note.indexOf('动作不够，只排到 20 分 30 秒') >= 0, '排不满时说明真实时长（记在 note 里）: ' + shortNote.note);

// ---- 单侧的动作：排出来左边、右边各一行，名字后面写明左右，各带自己的组数；每一行的标识都不一样 ----
const relax = aiLevel(['make'], cond({ minutes: 10, part: '拉伸', level: '放松' }));
console.assert(relax.title === '拉伸10分钟' && relax.context === '9 个动作 · 15 组 · 09:50 · 徒手' && relax.info.slice(0, 5).map((r) => r.name).join() === '颈部前侧拉伸,颈部侧向拉伸 · 左,颈部侧向拉伸 · 右,手臂横拉 · 左,手臂横拉 · 右' && relax.info.slice(0, 5).map((r) => r.value).join() === '1组 · 30秒 / 休 10秒,1组 · 30秒 / 休 10秒,1组 · 30秒 / 休 10秒,1组 · 30秒 / 休 10秒,1组 · 30秒 / 休 10秒', '拉伸的结果层：单侧的动作左边一行、右边一行: ' + names(relax));
console.assert(relax.info.length === 15 && relax.plan.blocks.length === 15 && relax.info[1].name === '颈部侧向拉伸 · 左' && relax.info[2].name === '颈部侧向拉伸 · 右', '单侧的动作在详情块里左边一行、右边一行');
const legsAdv = aiLevel(['make'], cond({ minutes: 20, part: '腿', level: '进阶', gear: true }));
console.assert(names(legsAdv) === '开始跟练,加入自拟方案,先不练' && legsAdv.info.map((r) => r.name + '|' + r.value).join() === '杠铃深蹲|5组 · 40秒 / 休 20秒,硬拉|5组 · 40秒 / 休 20秒,保加利亚分腿蹲 · 左|3组 · 40秒 / 休 20秒,保加利亚分腿蹲 · 右|2组 · 40秒 / 休 20秒,相扑深蹲|5组 · 40秒 / 休 20秒', '保加利亚分腿蹲 5 组：左边 3 组一行、右边 2 组一行');

// ---- 走一遍：一进来选中在第一行「时长」，不默认停在「排课」上；改时长和部位 → 排课 → 选中在「开始跟练」→ 单击开练；双击回去，条件还在 ----
const menu = createAiMenu({ initial: DEFAULT_COND });
console.assert(JSON.stringify(menu.cond()) === JSON.stringify(DEFAULT_COND) && menu.level().title === 'AI 排课' && menu.sel() === 0, '一开始是默认条件，选中在第一行「时长」，不默认停在「排课」上');
console.assert(menu.enter() === 'down' && menu.level().title === '时长', '单击「时长」进值层');
menu.select(3);                                                      // 20 分钟
console.assert(menu.enter() === 'picked' && menu.cond().minutes === 20 && menu.path().length === 0 && menu.sel() === 0 && menu.level().rows[0].value === '20 分钟', '选了 20 分钟：回到条件层，选中还在「时长」，右栏变了');
menu.select(1);
menu.enter(); menu.select(1); menu.enter();                          // 部位 → 胸（全身、胸）
console.assert(menu.cond().part === '胸' && menu.path().length === 0 && menu.sel() === 1, '选了胸');
menu.move(1); menu.enter(); menu.select(1); menu.enter();            // 难度 → 中等
console.assert(menu.cond().level === '中等' && menu.sel() === 2, '选了中等');
console.assert(menu.cond().minutes === 20 && menu.cond().part === '胸' && menu.cond().gear === false, '改一项不动其它项');
menu.move(2);                                                        // 滑到「排课」
console.assert(menu.sel() === 4 && menu.enter() === 'down' && menu.level().title === '胸20分钟', '选中「排课」单击：进结果层');
console.assert(menu.sel() === 0 && menu.row().name === '开始跟练', '结果层一进来选中就在「开始跟练」上（主操作在最上面）');
const go = menu.enter();
console.assert(go && go.go === 'train' && go.plan.id === 'ai-胸-中等-20' && go.plan.blocks[0].slug === 'push-up', '单击「开始跟练」= 带着这套方案去跟练页');
menu.select(1);
const keep = menu.enter();
console.assert(keep && keep.go === 'keep' && keep.plan.id === go.plan.id && keep.plan.blocks.length === go.plan.blocks.length, '「加入自拟方案」把这套方案交给页面去存（每次问都重算一遍，比内容不比对象）');
console.assert(menu.path().join() === 'make', '页面还没让它走，它还在结果层');
menu.back();
console.assert(menu.level().title === 'AI 排课' && menu.sel() === 4 && menu.cond().part === '胸', '双击回到条件层，选中在「排课」，条件都还在');
menu.move(1); menu.enter(); menu.select(11); menu.back();            // 从排课向前滑绕到时长，滑到 60，双击
console.assert(menu.path().length === 0 && menu.cond().minutes === 20 && menu.sel() === 0, '值层里双击 = 不选，时长还是 20');

// ---- 换部位时难度要跟着对上：拉伸只有三个场景，别的部位只有入门 / 中等 / 进阶 ----
const sm = createAiMenu({ initial: cond({ minutes: 20, part: '胸', level: '中等' }) });
sm.select(1); sm.enter(); sm.select(6); sm.enter();                  // 部位 → 拉伸
console.assert(sm.cond().part === '拉伸' && sm.cond().level === '热身' && values(sm.level()) === '20 分钟,拉伸,热身,没有,' && names(sm.level()) === '时长,部位,场景,器械,排课', '从胸换到拉伸：对不上的「中等」回到拉伸的第一档「热身」，那一行改叫场景');
sm.select(2); sm.enter(); sm.select(1); sm.enter();                  // 场景 → 放松
console.assert(sm.cond().level === '放松', '在拉伸里选场景');
sm.select(1); sm.enter(); sm.select(3); sm.enter();                  // 部位 → 肩臂
console.assert(sm.cond().part === '肩臂' && sm.cond().level === '入门' && names(sm.level()) === '时长,部位,难度,器械,排课', '从拉伸换到肩臂：「放松」对不上，回到「入门」，那一行又叫回难度');
sm.select(4); sm.enter();                                            // 「排课」
console.assert(sm.level().title === '肩臂18分30秒' && sm.level().hint === '动作不够，只排到 18 分 30 秒' && sm.level().context === '5 个动作 · 25 组 · 18:30 · 徒手' && sm.row().name === '开始跟练', '换完部位排课，按对上的条件算（不足时标题、提醒和概要均显示实算时长）: ' + sm.level().context);

// ---- 默认条件是页面传进来的（页面从偏好记忆里取）；在值层选了什么，要告诉页面去记 ----
const picks = [];
const pm = createAiMenu({ initial: { minutes: 20, part: '腿', level: '进阶', gear: true }, onPick: (p) => picks.push(p) });
console.assert(values(pm.level()) === '20 分钟,腿,进阶,有,', '打开时的默认条件是传进来的: ' + values(pm.level()));
pm.select(2); pm.enter(); pm.select(1); pm.enter();            // 难度 → 中等
console.assert(picks.length === 1 && picks[0].level === '中等' && values(pm.level()) === '20 分钟,腿,中等,有,', '选了难度：条件变了，并告诉页面');
pm.select(3); pm.enter(); pm.select(0); pm.enter();            // 器械 → 没有
console.assert(picks.length === 2 && picks[1].gear === false && values(pm.level()) === '20 分钟,腿,中等,没有,', '选了器械：告诉页面');
pm.select(0); pm.enter(); pm.select(1); pm.enter();            // 时长 → 10 分钟
console.assert(picks.length === 3 && picks[2].minutes === 10 && pm.cond().minutes === 10, '选了时长也告诉页面（记不记由规则定）');
const lm = createAiMenu({ initial: DEFAULT_COND, likes: { 'hip-thrust': -1 } });
lm.select(4); lm.enter();                                           // 「排课」
console.assert(names(lm.level()) === '开始跟练,加入自拟方案,先不练' && lm.level().info.map((r) => r.name).join() === '站姿提踵,俯卧撑,小燕飞,平板支撑', '好感度也传进来：跳过的动作被换掉');
let flag = false;
const km = createAiMenu({ initial: DEFAULT_COND, kept: () => flag });
km.select(4); km.enter();
console.assert(km.row().name === '开始跟练' && km.level().rows[1].name === '加入自拟方案' && (flag = true) && km.level().rows[1].name === '已加入自拟方案', '页面说这套已经加入过：那一行改写成已加入');

console.done('ai-plan.test.js');
