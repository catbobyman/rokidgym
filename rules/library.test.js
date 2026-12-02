require('../tests/tap.js');
// 动作库规则自检：node rules/library.test.js
// 按条件筛动作。AI 排课和动作库页都靠它：给部位、难度、有没有哑铃、要不要排除跳跃、不做的动作，返回符合条件的动作。
const { findMoves } = require('./library.js');
const { MOVES } = require('../data/moves.js');

// 假的动作库，四个动作把各种情况都占全
const fake = {
  a: { name: 'A', part: '胸', level: '入门', dumbbell: false, jump: false },
  b: { name: 'B', part: '胸', level: '中等', dumbbell: true, jump: false },
  c: { name: 'C', part: '腿', level: '入门', dumbbell: false, jump: true },
  d: { name: 'D', part: '全身', level: '进阶', dumbbell: true, jump: true },
};
const ids = (cond) => findMoves(cond, fake).join(',');

console.assert(ids({}) === 'a,b,c,d', '不给条件就是全部，顺序和动作库一致: ' + ids({}));
console.assert(ids({ parts: ['胸'] }) === 'a,b', '按部位筛');
console.assert(ids({ parts: ['胸', '腿'] }) === 'a,b,c', '部位可以给多个');
console.assert(ids({ levels: ['入门'] }) === 'a,c', '按难度筛');
console.assert(ids({ parts: ['胸'], levels: ['中等'] }) === 'b', '部位加难度');
console.assert(ids({ dumbbell: true }) === 'b,d', 'dumbbell: true 只要要哑铃的');
console.assert(ids({ dumbbell: false }) === 'a,c', 'dumbbell: false 只要不要哑铃的——false 是一个条件，不能当成「不限」');
console.assert(ids({ noJump: true }) === 'a,b', 'noJump 排除带跳跃的');
console.assert(ids({ noJump: true, dumbbell: false }) === 'a', '排除跳跃加不要哑铃');
console.assert(ids({ exclude: ['b', 'zzz'] }) === 'a,c,d', '排除不做的动作；排除一个不存在的也不报错');
console.assert(ids({ parts: ['背'] }) === '', '没有这个部位就一个都没有');
console.assert(ids({ parts: [] }) === '', '部位给了空列表就是空');

// ---- 真实的动作库：标签齐全，数量对得上 ----
const all = Object.keys(MOVES);
console.assert(all.length === 45, '一共 45 个动作: ' + all.length);
console.assert(all.every((k) => typeof MOVES[k].dumbbell === 'boolean' && typeof MOVES[k].jump === 'boolean'), '每个动作都有「要哑铃」「带跳跃」两个标签，而且都是 true 或 false');
const dumbbell = findMoves({ dumbbell: true });
console.assert(dumbbell.length === 5, '要哑铃的 5 个: ' + dumbbell.join(','));
for (const k of ['dumbbell-front-raise', 'dumbbell-lateral-raise', 'dumbbell-seated-overhead-press', 'dumbbell-bayesian-lateral-raise', 'laying-lateral-raise']) {
  console.assert(dumbbell.indexOf(k) >= 0, '要哑铃: ' + k + ' ' + MOVES[k].name);
}
const jump = findMoves({});
const jumps = all.filter((k) => MOVES[k].jump);
console.assert(jumps.length === 9, '带跳跃的 9 个: ' + jumps.map((k) => MOVES[k].name).join('、'));
for (const k of ['jump-squats', 'cardio-jumping-jacks', 'cardio-seal-jacks', 'cardio-skater', 'cardio-sprint-in-place', 'cardio-quick-feet', 'burpee', 'cardio-in-and-outs', 'cardio-long-jump']) {
  console.assert(MOVES[k].jump === true, '带跳跃: ' + MOVES[k].name);
}
console.assert(findMoves({ parts: ['胸'], levels: ['中等'] }).length === 3, '胸的中等动作 3 个');
console.assert(findMoves({ parts: ['胸'], levels: ['中等'], noJump: true, dumbbell: false }).length === 3, '胸的中等动作不要哑铃、不带跳跃，一个不少');
console.assert(findMoves({ levels: ['入门'], noJump: true, dumbbell: false }).length === 12, '入门里不要哑铃、不带跳跃的 12 个（入门 15 个，减 1 个要哑铃的，再减 2 个跳跃的）: ' + findMoves({ levels: ['入门'], noJump: true, dumbbell: false }).length);

console.done('library.test.js');
