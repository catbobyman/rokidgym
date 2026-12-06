require('../tests/tap.js');
// AI 排课页的规则自检：node rules/ai-plan.test.js
// 这一页一页三层：条件层（时长 / 部位 / 难度 / 器械，下面一个「排课」按钮）→ 值层（选一个值就回去）→ 结果层（按当前条件现算，下面一个「开练」按钮）。
// 部位 7 类（2026-12-04 小陈定）；「哑铃」改成「器械」（哑铃 / 杠铃 / 健身房器械）；难度的选项跟着部位走：拉伸是三个场景（热身 / 放松 / 久坐）。
// 排课器怎么算在 planner.test.js；这里测的是每一层显示什么、选了值之后怎样、点「排课」之后怎样。
const { aiLevel, createAiMenu } = require('./ai-plan.js');
const { defaults, emptyMemory } = require('./memory.js');
const { menuView } = require('./menu.js');

const NOW = 1800000000000;
const DEFAULT_COND = defaults(emptyMemory(), [], NOW);          // 没有记忆时的默认，和冷启动一样

const names = (lv) => lv.rows.map((r) => r.name).join(',');
const values = (lv) => lv.rows.map((r) => r.value).join(',');
const cond = (extra) => Object.assign({}, DEFAULT_COND, extra);

// ---- 条件层：四行条件，最后是「排课」按钮（2026-12-02 小陈定：排课单独拎出来，不混在列表里）----
const top = aiLevel([], DEFAULT_COND);
console.assert(top.title === 'AI 排课' && names(top) === '时长,部位,难度,器械,排课', '条件层：四行条件加一个排课按钮: ' + names(top));
console.assert(values(top) === '15 分钟,全身,入门,没有,', '右栏是当前的值；第一次打开是冷启动的默认值: ' + values(top));
console.assert(top.rows[4].button === true && top.rows[4].next.join() === 'make', '「排课」是按钮，通向结果层');
console.assert(top.rows.slice(0, 4).every((r) => !r.button) && top.rows.slice(0, 4).map((r) => r.next.join()).join() === 'minutes,part,level,gear', '四行条件不是按钮，各通向自己的值层');
console.assert(values(aiLevel([], cond({ minutes: 20, part: '胸', level: '中等', gear: true }))) === '20 分钟,胸,中等,有,', '改了条件，右栏跟着变');
const stretchTop = aiLevel([], cond({ part: '拉伸', level: '放松' }));
console.assert(names(stretchTop) === '时长,部位,场景,器械,排课' && values(stretchTop) === '15 分钟,拉伸,放松,没有,', '选了拉伸：难度那一行叫「场景」，值是场景');

// ---- 值层：没有按钮 ----
const mins = aiLevel(['minutes'], DEFAULT_COND);
console.assert(mins.title === '时长' && mins.rows.length === 12 && mins.rows[0].name === '5 分钟' && mins.rows[11].name === '60 分钟', '时长：5 到 60 分钟共 12 个: ' + names(mins));
console.assert(mins.rows[2].pick.minutes === 15 && !mins.rows.some((r) => r.button), '每一行带着它能定下的值；值层没有按钮');
console.assert(names(aiLevel(['part'], DEFAULT_COND)) === '全身,胸,背,肩臂,腿,腹,拉伸', '部位：7 类');
console.assert(names(aiLevel(['level'], DEFAULT_COND)) === '入门,中等,进阶' && aiLevel(['level'], DEFAULT_COND).title === '难度', '别的部位的难度：入门、中等、进阶');
console.assert(names(aiLevel(['level'], cond({ part: '拉伸', level: '放松' }))) === '热身,放松,久坐' && aiLevel(['level'], cond({ part: '拉伸', level: '放松' })).title === '场景', '拉伸的「难度」是三个场景');
const gear = aiLevel(['gear'], DEFAULT_COND);
console.assert(names(gear) === '没有,有' && gear.rows[1].pick.gear === true && gear.title === '器械', '器械：没有 / 有（哑铃、杠铃、健身房器械都算）');

// ---- 结果层：按当前条件现算。动作行只给人看，点了没反应；最后是「开练」按钮 ----
const res = aiLevel(['make'], DEFAULT_COND);
console.assert(res.title === '全身 · 入门 · 15 分钟' && names(res) === '臀桥,俯卧撑,小燕飞,平板支撑,开练' && values(res) === '5 组,5 组,5 组,5 组,', '冷启动的结果: ' + res.title + ' / ' + names(res));
console.assert(res.note === '' && res.result === true && top.result === undefined && mins.result === undefined, '结果层带着 result 标志，条件层和值层没有；没有放宽就没有说明');
console.assert(res.rows.slice(0, 4).every((r) => !r.go && !r.next && !r.button), '动作行只给人看：点了没反应');
console.assert(res.rows[4].button === true && res.rows[4].go === 'train' && res.rows[4].plan === res.plan && res.plan.id === 'ai-全身-入门-15', '「开练」按钮带着这套方案通向跟练页');
const chest = aiLevel(['make'], cond({ minutes: 20, part: '胸', level: '中等' }));
console.assert(chest.title === '胸 · 中等 · 20 分钟' && chest.rows.length === 6 && chest.note === '加入了胸入门动作；加入了背入门动作' && chest.rows[0].name === '俯卧撑' && chest.rows[0].value === '5 组', '放宽了就显示说明: ' + chest.note);
const none = aiLevel(['make'], DEFAULT_COND, {});                 // 假的空动作库
console.assert(none.rows.length === 1 && none.rows[0].name === '没有符合条件的动作' && !none.rows[0].go && !none.rows.some((r) => r.button) && none.note === '没有符合条件的动作' && none.result === true && !none.plan, '一个动作都排不出来时如实说，没有开练按钮');
const noGearAdv = aiLevel(['make'], cond({ minutes: 20, part: '胸', level: '进阶' }));
console.assert(noGearAdv.rows[0].name === '没有符合条件的动作' && noGearAdv.result === true, '没器械又要进阶的胸：这一格全是杠铃和器械动作，如实说没有');
const long = aiLevel(['make'], cond({ minutes: 60, part: '全身', level: '入门', gear: true }));
console.assert(long.rows.length === 17 && long.note === '', '60 分钟全身入门、有器械：16 个动作加一个按钮，正好排满: ' + long.rows.length);
const w = menuView(long, 6, false);
console.assert(w.rows.length === 4 && w.rows.filter((r) => r.sel).length === 1 && w.pos === '7/17' && w.button.sel === false && w.next === true && w.prev === true, '结果层超过一屏：列表一屏 4 行（按钮占一行），选中的在里面，能翻页: ' + w.pos);
const wb = menuView(long, 16, false);
console.assert(wb.rows.length === 4 && wb.rows[0].name === '腿屈伸' && wb.button.sel === true && wb.pos === '17/17', '滑到「开练」上：按钮亮，窗口停在它上面那 4 行');
const shortNote = aiLevel(['make'], cond({ minutes: 60, part: '肩臂', level: '中等' }));
console.assert(shortNote.note.indexOf('动作不够，只排到 21 分钟') >= 0, '排不满时说明真实时长: ' + shortNote.note);

// ---- 单侧的动作：排出来左边、右边各一行，名字后面写明左右，各带自己的组数；每一行的标识都不一样 ----
const relax = aiLevel(['make'], cond({ minutes: 10, part: '拉伸', level: '放松' }));
console.assert(relax.title === '拉伸 · 放松 · 10 分钟' && names(relax).split(',').slice(0, 5).join() === '颈部前侧拉伸,颈部侧向拉伸 · 左,颈部侧向拉伸 · 右,手臂横拉 · 左,手臂横拉 · 右' && relax.rows.slice(0, 5).map((r) => r.value).join() === '1 组,1 组,1 组,1 组,1 组', '拉伸的结果层：单侧的动作左边一行、右边一行: ' + names(relax));
console.assert(new Set(relax.rows.map((r) => r.id)).size === relax.rows.length && relax.plan.blocks.length === 15 && relax.rows[1].id === 'neck-side-stretch:l' && relax.rows[2].id === 'neck-side-stretch:r', '行的标识带左右，不重复（左边 neck-side-stretch:l、右边 neck-side-stretch:r）: ' + relax.rows.slice(0, 3).map((r) => r.id).join());
const legsAdv = aiLevel(['make'], cond({ minutes: 20, part: '腿', level: '进阶', gear: true }));
console.assert(names(legsAdv) === '杠铃深蹲,硬拉,保加利亚分腿蹲 · 左,保加利亚分腿蹲 · 右,相扑深蹲,开练' && values(legsAdv) === '5 组,5 组,3 组,2 组,5 组,', '保加利亚分腿蹲 5 组：左边 3 组一行、右边 2 组一行: ' + names(legsAdv) + ' / ' + values(legsAdv));

// ---- 走一遍：一进来选中在第一行「时长」，不默认停在「排课」上；改时长和部位 → 排课 → 选中在第一个动作 → 滑到「开练」→ 开练；双击回去，条件还在 ----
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
menu.move(2);                                                        // 滑到「排课」按钮
console.assert(menu.sel() === 4 && menu.enter() === 'down' && menu.level().title === '胸 · 中等 · 20 分钟', '选中「排课」按钮单击：进结果层');
console.assert(menu.sel() === 0 && menu.row().name === '俯卧撑', '结果层一进来选中在第一个动作上，不默认停在「开练」上');
console.assert(menu.enter() === null, '动作行单击没反应');
menu.move(-1);
console.assert(menu.sel() === 5 && menu.row().name === '开练', '第一行向后滑一次，绕到最后的「开练」按钮');
const go = menu.enter();
console.assert(go && go.go === 'train' && go.plan.id === 'ai-胸-中等-20' && go.plan.blocks[0].slug === 'push-up', '选中「开练」单击 = 带着这套方案去跟练页');
console.assert(menu.back() === true && menu.level().title === 'AI 排课' && menu.sel() === 4 && menu.cond().part === '胸', '双击回到条件层，选中在「排课」，条件都还在');
menu.move(1); menu.enter(); menu.select(11); menu.back();            // 从按钮向前滑绕到时长，滑到 60，双击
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
console.assert(sm.level().title === '肩臂 · 入门 · 19 分钟' && sm.row().name === '俯卧撑', '换完部位排课，按对上的条件算（没器械只凑得出 19 分钟，标题写真实时长）: ' + sm.level().title);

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
console.assert(names(lm.level()) === '站姿提踵,俯卧撑,小燕飞,平板支撑,开练', '好感度也传进来：跳过的动作被换掉: ' + names(lm.level()));

console.done('ai-plan.test.js');
