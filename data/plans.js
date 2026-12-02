// 部位和难度的名单。内置方案不在这里手写：由 rules/builtin-plans.js 按规则从动作库派生。
// 全身排在第一个：智能体出厂自带、第一次打开就练的那套是「全身入门」。
// 方案 block: { slug, sets, workSec, restSec }
export const PARTS = ['全身', '肩', '胸', '腹', '腿'];
export const LEVELS = ['入门', '中等', '进阶'];
