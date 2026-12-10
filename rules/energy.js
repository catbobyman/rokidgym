// 热量估算：按「每个动作的 MET × 每个人自己的静息代谢 × 时间」算训练中的消耗。规则层，不碰界面和平台。
// 口径（2026-12-09 查资料后定的，小陈批了）：消耗 = MET × RMR ÷ 24 × 小时。
//   RMR（静息代谢，千卡/天）用 Mifflin-St Jeor 公式：
//     男：10×体重(kg) + 6.25×身高(cm) − 5×年龄 + 5
//     女：10×体重(kg) + 6.25×身高(cm) − 5×年龄 − 161
//   这样性别、身高、年龄都进公式（同样 65 公斤，男女 RMR 差 166 千卡/天 ≈ 6.9 千卡/小时；身高每 10 厘米差 62.5 千卡/天 ≈ 2.6 千卡/小时）。
//   以前直接按「MET × 体重 × 小时」（1 MET = 1 千卡/公斤/小时 = 3.5 ml 氧/公斤/分钟，等价 ACSM 的 MET×3.5×公斤÷200）——
//   那是拿平均成年人当基准、只按体重缩放，性别身高进不来；换成 RMR 以后数值差几个百分点，但个体差异小多了。
// MET 数值取 2024 成人运动能耗汇编（Compendium of Physical Activities）：
//   拉伸（轻）2.3（02101）；轻徒手腹肌 / 平板 2.8（02024）；徒手抗阻（深蹲 / 弓步 / 俯卧撑）3.0（02056）；
//   哑铃 / 器械 / 杠铃多动作 8–15 次 3.5（02054）；深蹲、硬拉 5.0（02052）；器械划船 5.0（02071）；
//   带跳的动作、大强度自重循环（波比、开合跳、高抬腿、登山跑、战绳）7.5（02020）；壶铃摆荡 9.8（02058）；跳绳 11.0（02065）；
//   组间站着休息 1.5（07041）。
// 器械重量不单独建模（2026-12-09 小陈问过）：抗阻一次的消耗主要看总量（组数 × 次数 × 行程）、组间休息和用到的肌肉群；
//   绝对重量加大会多一点（做功多一点、运动后过量耗氧高一点），但不按重量成比例涨，组数次数固定、只换重量时差别约一成上下，
//   比这套估算本身的误差（±20%–30%，Byrne 2005）还小；汇编本身也是按强度档分的，不按公斤。
// 说清楚的近似：① 结果写「约」，MET 换算平均会把静息高估 20%–30%（Byrne 2005）；② 没做满（提前结束）的组按半组时长算；
//   ③ 总用时里减掉工作秒数，剩下的都当组间休息算；④ 不加运动后过量耗氧（文献里抗阻训练一般是运动本身的 5%–15%）。
export const DEFAULT_PROFILE = { weight: 65, height: 170, age: 30, sex: 'male' };   // 还没填个人资料时按这个算（开发测试用）
export const LIMITS = { weight: [30, 200], height: [120, 230], age: [14, 90] };     // 能填的范围
export const FIELDS = ['weight', 'height', 'sex', 'age'];  // 个人资料里影响热量的四项（界面上按这个顺序排）
export const REST_MET = 1.5;                               // 组间站着休息
const STANCE = { 拉伸: 2.3, 腹: 2.8 };                     // 按部位给默认：拉伸、腹肌
const BODYWEIGHT = 3.0;                                    // 徒手抗阻（深蹲、弓步、俯卧撑……）
const GEAR = 3.5;                                          // 哑铃 / 器械 / 杠铃多动作 8–15 次
const HIGH = 7.5;                                          // 带跳的、大强度自重循环、战绳
// 单独点出来的动作（名字对得上动作库里的 name）：深蹲硬拉这一类、划船机、壶铃摆荡、跳绳
const OVERRIDE = { 杠铃深蹲: 5.0, 硬拉: 5.0, 划船机: 5.0, 壶铃摆荡: 9.8, 跳绳: 11.0 };

// 一个动作的 MET。m 是动作库里的那个对象：{ name, part, gear, jump }
export function moveMet(m) {
  if (!m) return BODYWEIGHT;
  if (Object.prototype.hasOwnProperty.call(OVERRIDE, m.name)) return OVERRIDE[m.name];
  if (m.part === '拉伸') return STANCE.拉伸;
  if (m.jump) return HIGH;
  if (m.part === '腹' && !m.gear) return STANCE.腹;
  if (m.part === '全身') return ['原地踏步', '踏步抬膝', '走步开合'].includes(m.name) ? BODYWEIGHT : HIGH;   // 全身里不跳的那几个（登山跑、战绳）也算大强度
  if (m.gear) return GEAR;
  return BODYWEIGHT;
}

// 一个数收拾到范围内并取整；不合法就给缺省值
const clamp = (v, min, max, fallback) => {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Math.round(Number(v));
  if (!isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

// 体重、身高、年龄、性别收拾成能用的：越界夹住、乱写用缺省
export function normalizeProfile(p) {
  const o = p || {};
  return {
    weight: clamp(o.weight, LIMITS.weight[0], LIMITS.weight[1], DEFAULT_PROFILE.weight),
    height: clamp(o.height, LIMITS.height[0], LIMITS.height[1], DEFAULT_PROFILE.height),
    age: clamp(o.age, LIMITS.age[0], LIMITS.age[1], DEFAULT_PROFILE.age),
    sex: o.sex === 'female' ? 'female' : 'male',
  };
}
// 只要体重时（老用法）：当成只填了体重的个人资料
export const normalizeWeight = (w) => normalizeProfile({ weight: w }).weight;

// 静息代谢（千卡/天）：Mifflin-St Jeor
export function rmr(p) {
  const { weight, height, age, sex } = normalizeProfile(p);
  return 10 * weight + 6.25 * height - 5 * age + (sex === 'female' ? -161 : 5);
}
// 一个 MET 一小时的消耗（千卡）：MET × RMR ÷ 24
export const kcalPerHour = (met, p) => met * rmr(p) / 24;

// 个人资料里某一项加减一档（体重 1 公斤 / 身高 1 厘米 / 年龄 1 岁；性别就是男 / 女切换）。返回新的那一项的值
export function stepProfile(field, value, d) {
  if (field === 'sex') return value === 'female' ? 'male' : 'female';
  const range = LIMITS[field] || LIMITS.weight;
  return clamp((Number(value) || 0) + d, range[0], range[1], range[0]);
}

// 一次训练的消耗。plan 是这次练的那套（blocks 里每段有 slug / sets / workSec / restSec），results 是每一段每组的结果（f 做满、p 没做满、n 没做）；
// seconds 是整次训练的实际用时（秒）；moves 是动作库（取 MET 用）；profile 是个人资料（也可以是体重数字，老调用方式）。
// 返回 { kcal, workSec, restSec }，kcal 取整。工作秒数 = 做满的组 × 单组时长 + 没做满的组 × 半组时长；剩下的用时都算组间休息。
export function energyOf(plan, results, seconds, moves, profile) {
  const p = typeof profile === 'number' ? { weight: profile } : profile;
  const perHour = (met) => kcalPerHour(met, p);
  let workSec = 0, kcal = 0;
  (plan.blocks || []).forEach((b, i) => {
    const r = String((results && results[i]) || '');
    const full = (r.match(/f/g) || []).length, part = (r.match(/p/g) || []).length;
    const sec = full * b.workSec + part * b.workSec / 2;
    workSec += sec;
    kcal += perHour(moveMet(moves && moves[b.slug])) * sec / 3600;
  });
  const total = Math.max(0, Number(seconds) || 0);
  const restSec = Math.max(0, total - workSec);
  kcal += perHour(REST_MET) * restSec / 3600;
  return { kcal: Math.round(kcal), workSec: Math.round(workSec), restSec: Math.round(restSec) };
}
