// AI 排课页的规则：一页三层。不碰界面和平台。
//   条件层：时长 / 部位 / 难度 / 哑铃 四行，右栏是当前的值；列表下面单独一个「排课」按钮
//   值层：从条件层的某一行进来，单击一个值 = 选它并回到条件层
//   结果层：从「排课」进来，排课器按当前条件现算；动作行只给人看，列表下面单独一个「开练」按钮
// 打开时的默认条件由页面从偏好记忆里取了传进来（没有记忆时就是冷启动那套）；结果层的方案还会按好感度排，见下面 likes。
// 一进到条件层或结果层，选中在第一行；「排课」「开练」是选择的最后一站，滑到最后才到，到头会绕回。
// 菜单的机制在 menu.js，怎么排在 planner.js。
import { createMenu } from './menu.js';
import { makePlan, MINUTES } from './planner.js';
import { PARTS, LEVELS } from '../data/plans.js';
import { MOVES } from '../data/moves.js';

// 条件层的四行：标识、名字、能选的值
const FIELDS = [
  { id: 'minutes', name: '时长', options: MINUTES.map((m) => ({ value: m, label: `${m} 分钟` })) },
  { id: 'part', name: '部位', options: PARTS.map((p) => ({ value: p, label: p })) },
  { id: 'level', name: '难度', options: LEVELS.map((l) => ({ value: l, label: l })) },
  { id: 'dumbbell', name: '哑铃', options: [{ value: false, label: '没有' }, { value: true, label: '有' }] },
];
const RESULT = 'make';                                     // 「排课」这一行的标识，也是结果层

// 某一层显示什么。path：[] 条件层；['minutes'] 这类是值层；['make'] 是结果层。likes 是每个动作的好感度，排课时同等条件下分高的优先
export function aiLevel(path, cond, moves, likes) {
  const [a] = path;
  if (a === undefined) {
    const rows = FIELDS.map((f) => ({ id: f.id, name: f.name, value: f.options.filter((o) => o.value === cond[f.id])[0].label, next: [f.id] }));
    return { title: 'AI 排课', rows: rows.concat([{ id: RESULT, name: '排课', button: true, next: [RESULT] }]) };   // 「排课」是按钮：页面把它单独放在列表下面
  }
  const f = FIELDS.filter((x) => x.id === a)[0];
  if (f) return { title: f.name, rows: f.options.map((o) => ({ id: String(o.value), name: o.label, pick: { [f.id]: o.value } })) };
  const plan = makePlan(cond, moves, likes);
  const note = plan.notes.join('；');
  if (!plan.blocks.length) return { title: 'AI 排课', result: true, note, rows: [{ id: 'none', name: '没有符合条件的动作' }] };   // 没有能练的，就没有开练按钮
  return {
    title: `${plan.part} · ${plan.level} · ${plan.minutes} 分钟`,
    result: true,                                      // 页面据此换底部那一行
    note,
    plan,
    // 动作行只给人看：没有 next 也没有 go，点了没反应。「开练」是最后一行上的按钮，带着这套方案通向跟练页
    rows: plan.blocks.map((b) => ({ id: b.slug, name: MOVES[b.slug].name, value: `${b.sets} 组` })).concat([{ id: 'start', name: '开练', button: true, go: 'train', plan }]),
  };
}

// 这一页的菜单。
//   initial  打开时的默认条件（页面从偏好记忆里取）；在值层选了值，条件跟着变，并调用 onPick(pick) 告诉页面，记不记由页面和规则定
//   likes    每个动作的好感度，页面从偏好记忆里取
export function createAiMenu(opts) {
  const o = opts || {};
  const s = { cond: Object.assign({}, o.initial), likes: o.likes || {} };
  return Object.assign(createMenu((path) => aiLevel(path, s.cond, o.moves, s.likes), (pick) => {
    s.cond = Object.assign({}, s.cond, pick);
    if (o.onPick) o.onPick(pick);
  }), { cond: () => s.cond });
}
