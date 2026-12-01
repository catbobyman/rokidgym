// 预设方案（硬编码）。动作数据见 lib/moves.js。
// block: { slug, sets, workSec, restSec }
export const PLANS = [
  {
    id: 'full-beginner', name: '全身入门 · 10 分钟', level: '入门', mins: 10,
    desc: '站姿为主，零跳跃，适合第一次戴眼镜练',
    blocks: [
      { slug: 'cardio-jumping-jacks', sets: 2, workSec: 30, restSec: 15 },
      { slug: 'bodyweight-squat', sets: 2, workSec: 30, restSec: 15 },
      { slug: 'incline-push-up', sets: 2, workSec: 20, restSec: 15 },
      { slug: 'cardio-sprint-in-place', sets: 2, workSec: 20, restSec: 20 },
      { slug: 'crunches', sets: 2, workSec: 30, restSec: 15 },
    ],
  },
  {
    id: 'core-mid', name: '核心中等 · 8 分钟', level: '中等', mins: 8,
    desc: '卷腹、平板加两个全身动作',
    blocks: [
      { slug: 'crunches', sets: 3, workSec: 30, restSec: 15 },
      { slug: 'forearm-plank', sets: 3, workSec: 30, restSec: 20 },
      { slug: 'bodyweight-knee-push-ups', sets: 2, workSec: 20, restSec: 15 },
      { slug: 'forward-lunges', sets: 2, workSec: 30, restSec: 15 },
    ],
  },
];

export const PARTS = ['肩', '胸', '腹', '腿', '全身'];
export const LEVELS = ['入门', '中等', '进阶'];
