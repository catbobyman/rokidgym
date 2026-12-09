// 部位和难度的名单。内置方案不在这里手写：由 rules/builtin-plans.js 按规则从动作库派生。
// 全身排在第一个：智能体出厂自带、第一次打开就练的那套是「全身入门」。
// 部位 7 类（小陈 2026-12-04 定）：有氧并进全身，肩和臂合成肩臂。
// 拉伸不分难度，三档是三个场景：跑前热身 / 运动后放松 / 久坐伸展。
// 方案 block: { slug, sets, workSec, restSec }
export const PARTS = ['全身', '胸', '背', '肩臂', '腿', '腹', '拉伸'];
export const LEVELS = ['入门', '中等', '进阶'];
export const SCENES = ['热身', '放松', '久坐'];

// 一个部位分哪几档：拉伸按场景，别的按难度
export const levelsOf = (part) => (part === '拉伸' ? SCENES : LEVELS);
