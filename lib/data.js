// 动作库与预设方案（第一版硬编码，无后端）。
// 每个动作: slug 对应 /assets/{slug}.png 雪碧图（16 帧单行，200×200）；hasSprite=false 时跟练卡只显示文字。

export const MOVES = {
  'cardio-jumping-jacks': { name: '开合跳', part: '全身', level: '入门', cue: '落地轻，手臂过头', frames: 16, cellW: 200, cycleMs: 1200, hasSprite: true },
  'bodyweight-squat': { name: '徒手深蹲', part: '腿', level: '入门', cue: '膝盖与脚尖同向，起身夹臀', frames: 16, cellW: 200, cycleMs: 2200, hasSprite: true },
  'incline-push-up': { name: '上斜俯卧撑', part: '胸', level: '入门', cue: '身体一条直线，肘约45度', frames: 16, cellW: 200, cycleMs: 2000, hasSprite: true },
  'forward-arm-circle': { name: '手臂画圈', part: '肩', level: '入门', cue: '肩放松不耸，小圈向前', frames: 16, cellW: 200, cycleMs: 1000, hasSprite: true },
  'crunches': { name: '卷腹', part: '腹', level: '入门', cue: '下背贴地，卷起肩胛', frames: 0, cellW: 0, cycleMs: 0, hasSprite: false },
  'cardio-sprint-in-place': { name: '原地高抬腿', part: '全身', level: '中等', cue: '膝盖冲髋高，前脚掌落地', frames: 16, cellW: 200, cycleMs: 700, hasSprite: true },
  'forward-lunges': { name: '前箭步蹲', part: '腿', level: '中等', cue: '躯干竖直，后膝轻触地', frames: 16, cellW: 200, cycleMs: 2600, hasSprite: true },
  'bodyweight-knee-push-ups': { name: '跪姿俯卧撑', part: '胸', level: '中等', cue: '核心收紧，肘贴身', frames: 16, cellW: 200, cycleMs: 2200, hasSprite: true },
  'forearm-plank': { name: '平板支撑', part: '腹', level: '中等', cue: '夹臀收腹，不塌腰', frames: 0, cellW: 0, cycleMs: 0, hasSprite: false },
  'jump-squats': { name: '深蹲跳', part: '腿', level: '进阶', cue: '落地缓冲，膝盖跟脚尖', frames: 16, cellW: 200, cycleMs: 1800, hasSprite: true },
};

// 预设方案。block: { slug, sets, workSec, restSec }  计次动作按 workSec 节奏口令走（第一版统一用计时制）
export const PLANS = [
  {
    id: 'full-beginner', name: '全身入门 · 10 分钟', level: '入门', mins: 10, desc: '站姿为主，零跳跃，适合第一次戴眼镜练',
    blocks: [
      { slug: 'cardio-jumping-jacks', sets: 2, workSec: 30, restSec: 15 },
      { slug: 'bodyweight-squat', sets: 2, workSec: 30, restSec: 15 },
      { slug: 'incline-push-up', sets: 2, workSec: 20, restSec: 15 },
      { slug: 'cardio-sprint-in-place', sets: 2, workSec: 20, restSec: 20 },
      { slug: 'crunches', sets: 2, workSec: 30, restSec: 15 },
    ],
  },
  {
    id: 'core-mid', name: '核心中等 · 8 分钟', level: '中等', mins: 8, desc: '腹部的卷腹、平板加两个全身动作',
    blocks: [
      { slug: 'crunches', sets: 3, workSec: 30, restSec: 15 },
      { slug: 'forearm-plank', sets: 3, workSec: 30, restSec: 20 },
      { slug: 'bodyweight-knee-push-ups', sets: 2, workSec: 20, restSec: 15 },
      { slug: 'forward-lunges', sets: 2, workSec: 30, restSec: 15 },
    ],
  },
];
