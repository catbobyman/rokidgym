// AI 排课页的规则：一页三层。不碰界面和平台。
//   条件层：时长 / 部位 / 难度 / 器械 四行，右栏是当前的值；列表下面单独一个「排课」按钮
//   值层：从条件层的某一行进来，单击一个值 = 选它并回到条件层
//   结果层：从「排课」进来，排课器按当前条件现算；动作行只给人看，列表下面单独一个「开练」按钮
// 打开时的默认条件由页面从偏好记忆里取了传进来（没有记忆时就是冷启动那套）；结果层的方案还会按好感度排，见下面 likes。
// 一进到条件层或结果层，选中在第一行；「排课」「开练」是选择的最后一站，滑到最后才到，到头会绕回。
// 「器械」= 哑铃、杠铃、健身房器械都算（原来只问哑铃；动作库换成 7 类的新清单后器械动作多了，2026-12-04 改）。
// 难度的选项跟着部位走：拉伸不分难度，是三个场景（热身 / 放松 / 久坐），那一行就叫「场景」；换了部位以后档位对不上，就回到这个部位的第一档。
// 菜单的机制在 menu.js，怎么排在 planner.js。
import { createMenu } from './menu.js';
import { makeGuidedPlan, MINUTES } from './planner.js';
import { PARTS, levelsOf } from '../data/plans.js';
import { MOVES } from '../data/moves.js';
import { planRows, planSummary } from './plan-edit.js';

// 条件层的四行：标识、图标、名字、能选的值。options(part) 按当前选的部位现算（只有难度跟部位有关）
const FIELDS = [
  { id: 'minutes', icon: 'clock', name: '时长', options: () => MINUTES.map((m) => ({ value: m, label: `${m} 分钟` })) },
  { id: 'part', icon: 'list-bullets', name: '部位', options: () => PARTS.map((p) => ({ value: p, label: p })) },
  { id: 'level', icon: 'timer', name: (part) => (part === '拉伸' ? '场景' : '难度'), options: (part) => levelsOf(part).map((l) => ({ value: l, label: l })) },
  { id: 'gear', icon: 'barbell', name: '器械', options: () => [{ value: false, label: '没有' }, { value: true, label: '有' }] },
];
const RESULT = 'make';                                     // 「排课」这一行的标识，也是结果层
const titleOf = (f, cond) => (typeof f.name === 'string' ? f.name : f.name(cond.part));   // 名字固定的一行是字符串，跟着部位变的写成函数

// 某一层显示什么。path：[] 条件层；['minutes'] 这类是值层；['make'] 是结果层。likes 是每个动作的好感度，排课时同等条件下分高的优先；
// kept = 这套结果已经加入过自拟方案（那一行改写「已加入自拟方案」）。
// 条件层和值层供手动选条件，语音排课直接进入可编辑草稿。
// 主操作在最上面（开始跟练），下面是 加入自拟方案 / 先不练，再下面是每个动作一行（只给人看）。
export function aiLevel(path, cond, moves, likes, kept, memory) {
  const [a] = path;
  if (a === undefined) {
    const rows = FIELDS.map((f) => ({ id: f.id, icon: f.icon, name: titleOf(f, cond), value: f.options(cond.part).filter((o) => o.value === cond[f.id])[0].label, next: [f.id] }));
    return { tag: 'AI 排课', title: 'AI 排课', hint: '前后滑选条件 · 单击改它 · 「排课」排出方案', rows: rows.concat([{ id: RESULT, icon: 'microphone', name: '排课', main: true, next: [RESULT] }]) };   // 「排课」是最后一行的主操作
  }
  const f = FIELDS.filter((x) => x.id === a)[0];
  if (f) return { tag: 'AI 排课', title: titleOf(f, cond), hint: '单击选这个值', rows: f.options(cond.part).map((o) => ({ id: String(o.value), icon: f.icon, name: o.label, pick: { [f.id]: o.value } })) };
  const plan = makeGuidedPlan(cond, moves, likes, memory);
  const note = plan.notes.join('；');
  if (!plan.blocks.length) return { tag: 'AI 排课 / 结果', title: '没有符合条件的动作', context: note, result: true, note, rows: [{ id: 'back', icon: 'arrow-left', name: '返回改条件', go: 'back' }] };   // 没有能练的，就没有开始跟练
  return {
    tag: 'AI 排课 / 结果',
    title: plan.name,                                                   // 部位加时长（全身15分钟这种），留存时就用它当个人方案的名字
    context: `${planSummary(plan)} · ${plan.needsGear ? '要器械' : '徒手'}`,
    result: true,
    note,
    hint: plan.shortage || '可说改总时间、组数、每组时长或休息 · 双击改条件',
    plan,
    info: planRows(plan),                                               // 普通动作行只读，放不下时可展开明细
    expandInfo: true,
    rows: [
      // 开始跟练带着这套方案通向跟练页；加入自拟方案 = 把它存成一套个人方案（页面做）；先不练 = 回条件层
      { id: 'start', icon: 'play', name: '开始跟练', main: true, go: 'train', plan },
      { id: 'keep', icon: kept ? 'check' : 'folders', name: kept ? '已加入自拟方案' : '加入自拟方案', go: 'keep', plan },                              // 这一行也带着方案：页面存的就是它
      { id: 'later', icon: 'x', name: '先不练', go: 'back' },
    ],
  };
}

// 档位要跟部位对得上：拉伸按场景分，别的按难度；对不上（比如从「胸 · 中等」换到拉伸）就回到这个部位的第一档
const fitting = (cond) => Object.assign({}, cond, { level: levelsOf(cond.part).indexOf(cond.level) >= 0 ? cond.level : levelsOf(cond.part)[0] });

// 这一页的菜单。
//   initial  打开时的默认条件（页面从偏好记忆里取）；在值层选了值，条件跟着变，并调用 onPick(pick) 告诉页面，记不记由页面和规则定
//   likes    每个动作的好感度，页面从偏好记忆里取
export function createAiMenu(opts) {
  const o = opts || {};
  const s = { cond: fitting(o.initial || {}), likes: o.likes || {} };
  // “下次别排这个动作”只影响下次排课，不能改变已显示、待开练的结果。
  let memory;
  const level = path => {
    if (path[0] !== RESULT) memory = undefined;
    else if (memory === undefined) memory = o.getMemory?.() || null;
    return aiLevel(path, s.cond, o.moves, s.likes, !!(o.kept && o.kept()), memory);
  };
  return Object.assign(createMenu(level, (pick) => {
    s.cond = fitting(Object.assign({}, s.cond, pick));
    if (o.onPick) o.onPick(pick);
  }), { cond: () => s.cond });
}
