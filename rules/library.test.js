require('../tests/tap.js');
// 动作库规则自检：node rules/library.test.js
// 两件事：① 按条件筛动作（AI 排课和系统方案都靠它）：给部位、档位、有没有器械、要不要排除跳跃、不做的动作，返回符合条件的动作。
//        ② 动作库页面每一层显示什么（类别 → 动作 → 详情）。
const { findMoves, catalog, libraryLevel, libraryDetail, createLibraryMenu, CATEGORY } = require('./library.js');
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

// ---- 真实的动作库：106 个，字段齐全，标签对得上 ----
const all = Object.keys(MOVES);
const GEARS = ['dumbbell', 'barbell', 'machine'];
console.assert(all.length === 106, '一共 106 个动作: ' + all.length);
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
console.assert(countGear(null) === 55 && countGear('dumbbell') === 15 && countGear('barbell') === 7 && countGear('machine') === 29, '徒手 55、哑铃 15、杠铃 7、健身房器械 29');
console.assert(findMoves({ gear: true }).length === 51, '要器械的 51 个');
const jumps = findMoves({ noJump: false }).filter((k) => MOVES[k].jump);
console.assert(jumps.join() === 'jumping-jack,burpee,box-jump,cardio-seal-jacks,high-knees,jump-rope,jump-squats', '带跳跃的 7 个: ' + jumps.join());
console.assert(findMoves({ parts: ['胸'], levels: ['中等'] }).length === 5, '胸的中等动作 5 个');
console.assert(findMoves({ parts: ['胸'], levels: ['中等'], noJump: true, gear: false }).length === 0, '胸的中等动作里没有徒手的');
console.assert(findMoves({ parts: ['全身'], levels: ['入门'], noJump: true, gear: false }).join() === 'march-in-place', '全身入门里徒手又不带跳跃的只有原地踏步');
console.assert(findMoves({ parts: ['拉伸'], levels: ['放松'] }).length === 15 && findMoves({ parts: ['拉伸'], levels: ['放松'], gear: false }).length === 15, '拉伸放松 15 个，全是徒手');

// ---- ② 动作库页面：两层列表（类别 → 动作），进了动作是详情。list 是 catalog(moves) 排好序的动作；单侧的动作左边、右边各一行 ----
console.assert(CATEGORY.join() === '胸,背,肩臂,腿,腹,全身,拉伸', '动作库页面按这个顺序排类别（有动画的类别才出现）');
const fakeMoves = {                                  // 顺序故意打乱：类别要按 胸 → 腿 → 拉伸 排，腿里入门排在进阶前面
  s1: { name: '甲', part: '腿', level: '入门', hasSprite: true, sprite: 'kf-a', cycleMs: 2400 },
  s2: { name: '乙', part: '拉伸', level: '放松', hasSprite: true, sprite: 'kf-b', spriteR: 'kf-b-r', cycleMs: 1600 },
  s3: { name: '丙', part: '胸', level: '中等', hasSprite: true, sprite: 'kf-c', cycleMs: 2400 },
  s4: { name: '丁', part: '腿', level: '进阶', hasSprite: true, sprite: 'kf-d', cycleMs: 2267 },
  s6: { name: '己', part: '腿', level: '入门', hasSprite: true, sprite: 'kf-f', cycleMs: 2400 },   // 在清单里排在进阶后面：列表里仍要排进入门
  s5: { name: '戊', part: '腹', level: '入门', hasSprite: false },          // 还没有动画的不进动作库页面
};
const list = catalog(fakeMoves);
console.assert(list.map((m) => m.id).join() === 's3,s1,s6,s4,s2,s2:r', '浏览顺序：按类别、按档位（同档才按清单里的顺序），单侧的右边跟在左边后面，没动画的不算: ' + list.map((m) => m.id).join());
const rootLv = libraryLevel([], list);
console.assert(rootLv.title === '动作库' && rootLv.rows.map((r) => r.name).join() === '胸,腿,拉伸' && rootLv.rows.map((r) => r.value).join() === '1 个,3 个,2 个', '第一层：有动作的类别，右栏是各有几行: ' + rootLv.rows.map((r) => r.name + r.value).join());
console.assert(rootLv.rows.every((r) => r.next.length === 1 && r.next[0] === r.name && !r.go && !r.pick), '类别行进下一层，不去别的页面');
const legLv = libraryLevel(['腿'], list);
console.assert(legLv.title === '腿' && legLv.rows.map((r) => r.name + '/' + r.value).join() === '甲/入门,己/入门,丁/进阶', '第二层：这一类的动作，右栏是档位: ' + legLv.rows.map((r) => r.name + '/' + r.value).join());
console.assert(legLv.rows[2].next.join() === '腿,s4', '动作行的下一层 = 类别 + 它自己的标识');
const stLv = libraryLevel(['拉伸'], list);
console.assert(stLv.rows.map((r) => r.id + '/' + r.value).join() === 's2/放松 · 左,s2:r/放松 · 右', '单侧的动作两行，右栏写明左右: ' + stLv.rows.map((r) => r.id + '/' + r.value).join());
console.assert(libraryLevel(['腿', 's1'], list).rows.length === 0, '第三层不是列表（详情由页面显示）');

const d1 = libraryDetail('s1', list, false);
console.assert(d1.name === '甲' && d1.meta === '腿 · 入门', '详情：名字和「类别 · 档位」: ' + d1.meta);
console.assert(d1.spriteCls === 'sprite sprite-2400' && d1.spriteStyle === 'background-image:url(/assets/kf-a.png)', '详情：动画的样式名按周期，图按动作');
console.assert(libraryDetail('s1', list, true).spriteCls === 'sprite', '暂停：不给动画的样式名，小人停在第一帧');
const d2 = libraryDetail('s2:r', list, false);
console.assert(d2.meta === '拉伸 · 放松 · 右边' && d2.spriteStyle === 'background-image:url(/assets/kf-b-r.png)' && d2.spriteCls === 'sprite sprite-1600', '单侧的右边：镜像图，档位后面写右边: ' + d2.meta);
console.assert(libraryDetail('s2', list, false).meta === '拉伸 · 放松 · 左边', '单侧的左边：档位后面写左边');
console.assert(libraryDetail('s1', list, false).toggleText === '暂停' && libraryDetail('s1', list, true).toggleText === '继续', '暂停那个按钮上的字跟着状态走');

const lm = createLibraryMenu(list);
console.assert(lm.enter() === 'down' && lm.level().title === '胸', '单击第一个类别（胸）进去');
lm.enter();
console.assert(lm.path().join() === '胸,s3' && lm.level().rows.length === 0, '再单击 = 进了动作（丙）的详情');
console.assert(lm.back() === true && lm.level().title === '胸' && lm.sel() === 0 && lm.back() === true && lm.level().title === '动作库' && lm.back() === false, '双击一层层回去，第一层再双击没有上一层');

console.done('library.test.js');
