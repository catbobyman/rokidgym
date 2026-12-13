require('../tests/tap.js');
// 动作库规则自检：node rules/library.test.js
// 三件事：① 按条件筛动作（AI 排课和系统方案都靠它）：给部位、档位、有没有器械、要不要排除跳跃、不做的动作，返回符合条件的动作。
//        ② 动作库页面：类别 → 这一类里的动作 → 动作详情，各显示什么。
//        ③ 选动作（排课页进来）：名称 / 视图两种看法、按类别筛选、焦点在动作和顶部导航之间走、详情里加入或移出方案。
const { findMoves, catalog, demoError, focusMove, DETAIL, moveDetail, CATEGORY, createPickerState, pickerMoves, pickerNavigation, pickerKey, pickerPage, pickerView } = require('./library.js');
const { MOVES } = require('../data/moves.js');
const { PARTS, LEVELS, SCENES } = require('../data/plans.js');

// ---- ① 按条件筛动作。假的动作库，四个动作把各种情况都占全 ----
// gear：要什么器械（dumbbell / barbell / machine），null = 徒手
const fake = {
  a: { name: 'A', part: '胸', level: '入门', gear: null, jump: false },
  b: { name: 'B', part: '胸', level: '中等', gear: 'dumbbell', jump: false },
  c: { name: 'C', part: '腿', level: '入门', gear: null, jump: true },
  d: { name: 'D', part: '全身', level: '进阶', gear: 'machine', jump: true },
};
const ids = (cond) => findMoves(cond, fake).join(',');

console.assert(ids({}) === 'a,b,c,d', '不给条件就是全部，顺序和动作库一致: ' + ids({}));
console.assert(ids({ parts: ['胸'] }) === 'a,b', '按部位筛');
console.assert(ids({ parts: ['胸', '腿'] }) === 'a,b,c', '部位可以给多个');
console.assert(ids({ levels: ['入门'] }) === 'a,c', '按档位筛');
console.assert(ids({ parts: ['胸'], levels: ['中等'] }) === 'b', '部位加档位');
console.assert(ids({ gear: true }) === 'b,d', 'gear: true 只要要器械的（哑铃和健身房器械都算）');
console.assert(ids({ gear: false }) === 'a,c', 'gear: false 只要徒手的——false 是一个条件，不能当成「不限」');
console.assert(ids({ noJump: true }) === 'a,b', 'noJump 排除带跳跃的');
console.assert(ids({ noJump: true, gear: false }) === 'a', '排除跳跃加只要徒手的');
console.assert(ids({ exclude: ['b', 'zzz'] }) === 'a,c,d', '排除不做的动作；排除一个不存在的也不报错');
console.assert(ids({ parts: ['背'] }) === '', '没有这个部位就一个都没有');
console.assert(ids({ parts: [] }) === '', '部位给了空列表就是空');

// ---- 真实的动作库：102 个，字段齐全，标签对得上 ----
const all = Object.keys(MOVES);
const GEARS = ['dumbbell', 'barbell', 'machine'];
console.assert(all.length === 102, '一共 102 个动作: ' + all.length);
const approvedCycles = {
  'walking-jack': 2400, 'knee-march': 2200, 'squat-tiptoe': 2480, 'arm-circles': 1280,
  'bare-lateral-raise': 2240, 'hip-circle': 2080, 'prone-w': 2240, 'bent-side-plank': 1600,
};
console.assert(all.filter((slug) => MOVES[slug].presetOnly).sort().join() === Object.keys(approvedCycles).sort().join(), '只有确认的 8 个新动作标为系统方案专用（不进 AI 排课）');
const realList = catalog();
console.assert(new Set(realList.map((m) => m.id)).size === realList.length, '动作库中的动作标识不重复，单侧示范也各有标识');
const realPickerMoves = pickerMoves(createPickerState(), realList);
console.assert(Object.entries(approvedCycles).every(([slug, cycle]) => {
  const items = realPickerMoves.filter((m) => m.slug === slug);
  return items.length === 1 && items[0].cycleMs === cycle;
}), '新增动作仍能在手动排课选择，每个动作只出现一次，动画周期与确认试片一致');
console.assert(['skull-crusher', 'jog-in-place', 'shadow-boxing', 'side-step-touch'].every((slug) => !MOVES[slug]), '移除的动作不在动作库里');
console.assert(MOVES['overhead-triceps-extension'].name === '哑铃过头臂屈伸' && MOVES['overhead-triceps-extension'].gear === 'dumbbell' && MOVES['overhead-triceps-extension'].sprite === 'kf-overhead-triceps-extension', '哑铃过头臂屈伸保留原来的动作标识和图名');
console.assert(MOVES['barbell-overhead-press'].name === '站姿哑铃推举' && MOVES['barbell-overhead-press'].gear === 'dumbbell' && MOVES['barbell-overhead-press'].sprite === 'kf-barbell-overhead-press', '站姿哑铃推举保留原来的动作标识和图名');
console.assert(all.every((k) => {
  const m = MOVES[k];
  return typeof m.name === 'string' && m.name && PARTS.indexOf(m.part) >= 0 && (LEVELS.concat(SCENES)).indexOf(m.level) >= 0
    && typeof m.cue === 'string' && m.cue && (m.gear === null || GEARS.indexOf(m.gear) >= 0) && typeof m.jump === 'boolean' && typeof m.hasSprite === 'boolean'
    && (!m.hasSprite || (typeof m.sprite === 'string' && m.cycleMs > 0));
}), '每个动作都有名字、部位、档位、发力要点，器械标签只能是徒手 / 哑铃 / 杠铃 / 健身房器械，带跳跃是 true 或 false，有动画的有图名和周期');
console.assert(all.every((k) => (MOVES[k].part === '拉伸') === (SCENES.indexOf(MOVES[k].level) >= 0)), '只有拉伸按场景分档，别的部位都是难度');
const countGear = (g) => all.filter((k) => MOVES[k].gear === g).length;
console.assert(countGear(null) === 58 && countGear('dumbbell') === 13 && countGear('barbell') === 5 && countGear('machine') === 26, '徒手 58、哑铃 13、杠铃 5、健身房器械 26');
console.assert(findMoves({ gear: true }).length === 44, '要器械的 44 个');
const jumps = findMoves({ noJump: false }).filter((k) => MOVES[k].jump);
console.assert(jumps.join() === 'jumping-jack,burpee,box-jump,cardio-seal-jacks,high-knees,jump-rope,jump-squats', '带跳跃的 7 个: ' + jumps.join());
console.assert(findMoves({ parts: ['胸'], levels: ['中等'] }).length === 5, '胸的中等动作 5 个');
console.assert(findMoves({ parts: ['胸'], levels: ['中等'], noJump: true, gear: false }).length === 0, '胸的中等动作里没有徒手的');
console.assert(findMoves({ parts: ['全身'], levels: ['入门'], noJump: true, gear: false }).join() === 'march-in-place,walking-jack,knee-march', '动作库筛选含原地踏步和两个新动作，仍按清单顺序');
console.assert(findMoves({ parts: ['拉伸'], levels: ['放松'] }).length === 15 && findMoves({ parts: ['拉伸'], levels: ['放松'], gear: false }).length === 15, '拉伸放松 15 个，全是徒手');

// ---- ② 动作库就是「名称 / 视图」双视图（小陈 2026-12-09 定的）；从排课页「选动作」进来多一份草稿 ----
const fakeMoves = {                                  // 顺序故意打乱：选动作里按清单顺序平铺
  s1: { name: '甲', part: '腿', level: '入门', cue: '甲的要点', gear: 'machine', hasSprite: true, sprite: 'kf-a', cycleMs: 2400 },
  s2: { name: '乙', part: '拉伸', level: '放松', cue: '乙的要点', gear: null, hasSprite: true, sprite: 'kf-b', spriteR: 'kf-b-r', cycleMs: 1600 },
  s3: { name: '丙', part: '胸', level: '中等', cue: '丙的要点', gear: null, hasSprite: true, sprite: 'kf-c', cycleMs: 2400 },
  s4: { name: '丁', part: '腿', level: '进阶', cue: '丁的要点', gear: null, hasSprite: true, sprite: 'kf-d', cycleMs: 2267 },
  s6: { name: '己', part: '腿', level: '入门', cue: '己的要点', gear: null, hasSprite: true, sprite: 'kf-f', cycleMs: 2400 },
  s5: { name: '戊', part: '腹', level: '入门', cue: '', gear: null, hasSprite: false },
};
const list = catalog(fakeMoves);
console.assert(list.map((m) => m.id).join() === 's3,s1,s6,s4,s2,s2:r', '浏览顺序没变：按类别、按档位，单侧的右边跟在左边后面，没动画的不算: ' + list.map((m) => m.id).join());

// ---- ③ 选动作 ----
console.assert(pickerNavigation().join() === 'name,grid,全部,胸,背,肩臂,腿,腹,全身,拉伸,prev,next,done', '导航：两种看法、各个类别、翻页、完成');
const p = createPickerState();
console.assert(p.mode === 'name' && p.part === '全部' && p.focus === 0 && p.zone === 'moves', '一开始：名称看法、全部、焦点在第一个动作上');
console.assert(pickerMoves(p, list).map((m) => m.id).join() === 's3,s1,s6,s4,s2', '「全部」= 每个动作一次（单侧的右边不单列）');
let r = pickerKey(p, 5, 'Enter');
console.assert(r.move === 0 && p.focus === 0, '单击 = 看选中那个动作的详情: ' + JSON.stringify(r));
console.assert(pickerKey(p, 5, 'ArrowUp') === 'moved' && p.focus === 1 && pickerKey(p, 5, 'ArrowDown') === 'moved' && p.focus === 0, '前后滑移动选中');
console.assert(pickerKey(p, 5, 'ArrowDown') === 'moved' && p.zone === 'nav' && pickerNavigation()[p.nav] === '拉伸', '第一个动作往回滑：紧接上一排的最后一个分类');
console.assert(pickerKey(p, 5, 'ArrowUp') === 'moved' && p.zone === 'moves' && p.focus === 0, '反向滑回到第一个动作');
p.zone = 'nav'; p.nav = 1;
console.assert(pickerKey(p, 5, 'Enter') === 'moved' && p.mode === 'grid' && p.zone === 'moves', '单击「视图」：换成图墙，焦点回到动作上');
p.zone = 'moves'; p.focus = 4;
console.assert(pickerKey(p, 5, 'ArrowUp') === 'moved' && p.zone === 'nav' && p.nav === pickerNavigation().length - 1, '最后一个动作再向前滑：焦点直接去「完成」');
console.assert(pickerKey(p, 5, 'Backspace') === 'back' && pickerKey(p, 5, 'KeyX') === null, '双击 = 离开；别的键不认识');
p.zone = 'nav'; p.nav = 2 + 1 + CATEGORY.indexOf('腿');          // 导航：名称、视图、全部，然后才是各个类别
console.assert(pickerKey(p, 5, 'Enter') === 'moved' && p.part === '腿' && p.focus === 0 && p.zone === 'moves' && pickerMoves(p, list).map((m) => m.id).join() === 's1,s6,s4', '单击类别「腿」：只看腿的动作，焦点回到第一个');
p.zone = 'nav'; p.nav = 2;
console.assert(pickerKey(p, 3, 'Enter') === 'moved' && p.part === '全部', '再单击「全部」：不筛了');
// 翻一屏（手机）：名称一屏 5 个、图墙一屏 6 个，到头就停
const pp = createPickerState();
const realCount = realPickerMoves.length;
pickerPage(pp, realCount, 1);
console.assert(pp.focus === 5 && pp.zone === 'moves', '名称看法往后翻一屏：到第 6 个');
for (let i = 0; i < 30; i++) pickerPage(pp, realCount, 1);
console.assert(pp.focus === 100, '一直往后翻：停在最后一屏（第 101 个）');
pickerPage(pp, realCount, -1); pickerPage(pp, realCount, -1);
console.assert(pp.focus === 90, '往前翻两屏');
pp.mode = 'grid'; pp.focus = 0;
pickerPage(pp, realCount, 1);
console.assert(pp.focus === 6, '图墙往后翻一屏：跳 6 个');
pickerPage(pp, realCount, -1);
console.assert(pp.focus === 0, '图墙往前翻：到头停在第一个');

// 要显示什么
const draft = { blocks: [{ slug: 's1', sets: 2, workSec: 30, restSec: 15 }] };
const v = pickerView(createPickerState(), list, draft, true);
console.assert(v.list === true && v.grid === false && v.rows.map((x) => x.h).join() === '32,44,32,32,32', '名称看法：行和别的列表是同一种行；右栏太长的那一行（已选 · 入门 · 器械）折成两行、44 高');
console.assert(v.tabs.map((t) => t.text + (t.on ? '●' : '')).join() === '名称●,视图' && v.filters.map((t) => t.text + (t.on ? '●' : '')).join() === '全部●,胸,背,肩臂,腿,腹,全身,拉伸', '两种看法和类别筛选；现在的看法、筛选亮着');
console.assert(v.tabs.every((t) => t.hot === false && t.off === !t.on) && v.done.hot === false && v.done.off === true && v.filters.every((t) => t.hot === false), '焦点在动作上：导航里没有亮框的');
console.assert(v.rows.map((x) => x.icon === '\uE182' ? '勾' : x.icon === '\uE0B6' ? '杠铃' : x.icon).join() === '杠铃,勾,杠铃,杠铃,杠铃', '列表行的图标：已选进方案的打勾，没选的是杠铃（照原型）');
console.assert(v.tabs[0].color === '#40FF5E' && v.tabs[0].bg === '#152D18' && v.tabs[0].edge === '#4F9459' && v.tabs[0].fw === 'bold' && v.tabs[1].color === '#8FC397' && v.tabs[1].bg === '#0A150C' && v.tabs[1].edge === '#26452B' && v.tabs[1].fw === 'normal' && v.tabs[1].ring === '#000000', '小标签：现在的看法是亮字、加粗、墨绿底、亮一点的边；不是的是灰字、更暗的底；没有焦点就不出亮框');
const hv = pickerView(Object.assign(createPickerState(), { zone: 'nav', nav: 0 }), list, draft, true);
console.assert(hv.tabs[0].hot === true && hv.tabs[0].on === true && hv.tabs[0].ring === '#40FF5E' && hv.tabs[0].off === false && hv.rows.every((x) => x.sel === false), '焦点去到导航上：那一个小标签外面出现亮框，它同时还是现在的看法；列表里没有选中的行');
console.assert(v.rows.map((x) => x.text + '/' + x.meta + (x.sel ? '/▶' : '')).join() === '丙/中等/▶,甲/已选 · 入门 · 器械,己/入门,丁/进阶,乙/放松', '列表行：名字，右栏是档位（在方案里的写「已选」）: ' + v.rows.map((x) => x.meta).join());
console.assert(v.count === '全部 5 个 · 已选 1 个' && v.pagePrev.dim === true && v.pagePrev.opacity === 0.35 && v.pageNext.dim === true && v.pagePrev.text === '上一页' && v.done.text === '完成', '底部：数量、已选几个；5 个正好一屏，上一页 / 下一页都灰掉');
const pv = pickerView(Object.assign(createPickerState(), { part: '腿', focus: 2 }), list, { blocks: [] });   // 腿只有 3 个：一屏就放得下
console.assert(pv.pagePrev.dim === true && pv.pageNext.dim === true && pv.rows.length === 3, '一屏放得下：两页都灰掉');
console.assert(v.c1.name === '丙' && v.c1.cls === 'card sel' && v.c1.sel === true && v.c1.chosen === false && v.c2.name === '甲' && v.c2.chosen === true && v.c2.cls === 'card' && v.c2.edge === '#294F2E' && v.c2.bg === '#081609' && v.c2.color === '#ABDAB1' && v.c6.cls === 'card hidden' && v.c1.thumb === 'background-image:url(/assets/kf-c.png); background-size: 2304px 72px; background-position: 0 0' && v.c1.edge === '#40FF5E' && v.c1.bg === '#122718' && v.c1.color === '#40FF5E', '图墙的卡片：这一屏的动作，已选的带标记，没有动作的位置藏起来；缩略图是雪碧图的第一帧整张缩小到 72 高');
const g = createPickerState();
g.mode = 'grid'; g.zone = 'nav'; g.nav = 1;
const gv = pickerView(g, list, draft, true);
console.assert(gv.grid === true && gv.list === false && gv.tabs[1].on === true && gv.tabs[1].hot === true && gv.tabs[0].off === true, '视图看法：「视图」既是现在的看法、焦点又在它上面');
console.assert(gv.c1.sel === false && gv.done.hot === false && pickerView(Object.assign(createPickerState(), { mode: 'grid' }), list, draft, true).c1.sel === true, '焦点回到动作上时第一张卡片选中');
console.assert(pickerView(Object.assign(createPickerState(), { part: '腿' }), list, draft, true).count === '腿 3 个 · 已选 1 个' && pickerView(Object.assign(createPickerState(), { part: '腿' }), list, draft, true).c4.cls === 'card hidden', '筛了类别以后数量跟着变');

console.assert(demoError('side-plank', true) === '' && demoError('plank', true) && demoError('unknown', false), '明确要求右侧示范时不能退化成普通示范');
const focus = { ...createPickerState(), part: '胸', zone: 'nav' };
const moves = catalog();
console.assert(focusMove(focus, moves, 'side-plank') && focus.part === '腹' && focus.zone === 'moves' &&
  pickerMoves(focus, moves)[focus.focus].slug === 'side-plank', '点名当前分类外的动作也能恢复对应焦点');
const before = JSON.stringify(focus);
console.assert(!focusMove(focus, moves, 'side-plank:r') && !focusMove(focus, moves, 'unknown') && JSON.stringify(focus) === before, '镜像和不存在的动作不能作为独立选项');

console.done('library.test.js');
