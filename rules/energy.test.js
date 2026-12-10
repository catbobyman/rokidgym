require('../tests/tap.js');
// 热量估算的规则自检：node rules/energy.test.js
// 口径见 rules/energy.js 开头：MET 取 2024 成人运动能耗汇编，消耗 = MET × 体重 × 小时，组间休息 1.5 MET。
const { moveMet, energyOf, normalizeWeight, normalizeProfile, rmr, stepProfile, DEFAULT_PROFILE, REST_MET } = require('./energy.js');
const { MOVES } = require('../data/moves.js');

// ---- MET 取值：几个代表性动作 ----
console.assert(moveMet(MOVES['jumping-jack']) === 7.5, '开合跳（带跳、大强度自重）7.5: ' + moveMet(MOVES['jumping-jack']));
console.assert(moveMet(MOVES['jump-rope']) === 11.0, '跳绳单独点出来 11.0: ' + moveMet(MOVES['jump-rope']));
console.assert(moveMet(MOVES['push-up']) === 3.0, '俯卧撑（徒手抗阻）3.0: ' + moveMet(MOVES['push-up']));
console.assert(moveMet(MOVES['plank']) === 2.8, '平板支撑（轻徒手腹肌）2.8: ' + moveMet(MOVES['plank']));
console.assert(moveMet(MOVES['machine-chest-press']) === 3.5, '坐姿推胸（器械多动作）3.5: ' + moveMet(MOVES['machine-chest-press']));
console.assert(moveMet(MOVES['barbell-squat']) === 5.0 && moveMet(MOVES['deadlift']) === 5.0, '杠铃深蹲、硬拉 5.0');
console.assert(moveMet(MOVES['kettlebell-swing']) === 9.8, '壶铃摆荡 9.8: ' + moveMet(MOVES['kettlebell-swing']));
console.assert(moveMet(MOVES['neck-side-stretch']) === 2.3, '拉伸 2.3: ' + moveMet(MOVES['neck-side-stretch']));
console.assert(moveMet(MOVES['battle-ropes']) === 7.5, '战绳（全身、大强度）7.5: ' + moveMet(MOVES['battle-ropes']));
console.assert(moveMet(MOVES['march-in-place']) === 3.0, '原地踏步按徒手抗阻那一档 3.0: ' + moveMet(MOVES['march-in-place']));
console.assert(moveMet(undefined) === 3.0, '没有这个动作时按最小的那档算，不出错');

// ---- 个人资料：四个字段各自的范围；没填的用缺省（体重 65 / 身高 170 / 年龄 30 / 男）----
const dp = normalizeProfile(undefined);
console.assert(dp.weight === 65 && dp.height === 170 && dp.age === 30 && dp.sex === 'male', '什么都没填：按 65 公斤 / 170 厘米 / 30 岁 / 男: ' + JSON.stringify(dp));
console.assert(normalizeProfile({ weight: 'abc', height: 999, age: 5, sex: 'x' }).weight === 65 && normalizeProfile({ height: 999 }).height === 230 && normalizeProfile({ age: 5 }).age === 14 && normalizeProfile({ sex: 'x' }).sex === 'male', '乱写的用缺省，超范围的夹住（身高 230、年龄 14）');
console.assert(normalizeProfile({ weight: 65.4, height: 170.5, age: 30.6 }).weight === 65 && normalizeProfile({ height: 170.5 }).height === 171 && normalizeProfile({ age: 30.6 }).age === 31, '四舍五入');
console.assert(normalizeWeight(0) === 30 && normalizeWeight(65.4) === 65 && normalizeWeight(500) === 200 && normalizeWeight(20) === 30, '只给体重时（老用法）：0 夹到 30、500 夹到 200、20 夹到 30');

// ---- 静息代谢（Mifflin-St Jeor）：性别、身高、年龄都进公式 ----
console.assert(rmr({ weight: 65, height: 170, age: 30, sex: 'male' }) === 1567.5, '男 65 公斤 / 170 厘米 / 30 岁：1567.5 千卡/天: ' + rmr({ weight: 65, height: 170, age: 30, sex: 'male' }));
console.assert(rmr({ weight: 65, height: 170, age: 30, sex: 'female' }) === 1401.5, '女同体重身高年龄：1401.5（比男的少 166）: ' + rmr({ weight: 65, height: 170, age: 30, sex: 'female' }));
console.assert(rmr({ weight: 65, height: 180, age: 30, sex: 'male' }) - rmr({ weight: 65, height: 170, age: 30, sex: 'male' }) === 62.5, '身高多 10 厘米：RMR 多 62.5 千卡/天');
console.assert(rmr({ weight: 65, height: 170, age: 40, sex: 'male' }) === rmr({ weight: 65, height: 170, age: 30, sex: 'male' }) - 50, '年龄大 10 岁：RMR 少 50 千卡/天');

// ---- 调数值：体重 / 身高 / 年龄各加一档，性别男 / 女切换 ----
console.assert(stepProfile('weight', 65, 1) === 66 && stepProfile('weight', 200, 1) === 200 && stepProfile('height', 170, -1) === 169 && stepProfile('age', 30, 1) === 31, '体重、身高、年龄各加减一档，到头就停');
console.assert(stepProfile('sex', 'male', 1) === 'female' && stepProfile('sex', 'female', -1) === 'male', '性别：加减都只是男 / 女切换');

// ---- 一次训练：2 组 30 秒 + 2 组 20 秒，都是做满；休息 15 / 10 秒 ----
// 方案：开合跳 2 组 × 30 秒（7.5 MET）+ 平板支撑 2 组 × 20 秒（2.8 MET），共 35 秒工作、休息 15 + 10 + 10 = 35 秒？按实际用时算
const plan = { name: '测试', blocks: [
  { slug: 'jumping-jack', sets: 2, workSec: 30, restSec: 15 },
  { slug: 'plank', sets: 2, workSec: 20, restSec: 10 },
] };
// 全做满：工作 2×30 + 2×20 = 100 秒；整次用时 100 + 45（三次休息）= 145 秒 → 休息 45 秒
let e = energyOf(plan, ['ff', 'ff'], 145, MOVES, 65);
console.assert(e.workSec === 100 && e.restSec === 45, '工作 100 秒、休息 45 秒: ' + JSON.stringify(e));
// 手算：开合跳 7.5 × 65 × 60/3600 = 8.125；平板 2.8 × 65 × 40/3600 = 2.0222；休息 1.5 × 65 × 45/3600 = 1.21875 → 11.37 → 11
console.assert(e.kcal === 11, '全做满、65 公斤：约 11 千卡（7.5×65×60/3600 + 2.8×65×40/3600 + 1.5×65×45/3600）: ' + e.kcal);

// 跳过的组不算工作消耗；没做满的按半组算
e = energyOf(plan, ['fs', 'fp'], 80, MOVES, 65);
console.assert(e.workSec === 60 && e.restSec === 20, '做满 2 组（30 + 20）、跳过 1 组、没做满的 1 组按半组（10 秒）算 → 工作 60 秒、休息 20 秒: ' + JSON.stringify(e));

// 体重越大消耗越多，且成正比
const light = energyOf(plan, ['ff', 'ff'], 145, MOVES, 50).kcal, heavy = energyOf(plan, ['ff', 'ff'], 145, MOVES, 100).kcal;
console.assert(heavy > light && heavy / light > 1.3 && heavy / light < 1.45, '100 公斤比 50 公斤多 35% 上下（RMR 里体重占 10×公斤，身高年龄不变；两边的千卡都取整了，留点余量）: ' + light + ' / ' + heavy);
// 性别也进结果：同体重身高年龄，女的热量少
console.assert(energyOf(plan, ['ff', 'ff'], 145, MOVES, { weight: 65, height: 170, age: 30, sex: 'female' }).kcal < energyOf(plan, ['ff', 'ff'], 145, MOVES, { weight: 65, height: 170, age: 30, sex: 'male' }).kcal, '同体重同年龄，女的热量比男的少');

// 没有结果、用时为零：不炸，给 0
console.assert(energyOf({ blocks: [] }, [], 0, MOVES, 65).kcal === 0, '空方案 0 千卡');
console.assert(energyOf(plan, [], 0, MOVES, 65).kcal === 0, '一组都没做、用时 0：0 千卡');

// 休息的 MET 用的是 1.5（汇编 07041 站着）
console.assert(REST_MET === 1.5, '组间休息 1.5 MET');

console.done('energy.test.js');
