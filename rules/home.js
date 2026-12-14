// 首页的规则：一个菜单，每一层都是「顶栏一行 + 大标题 + 几行」。每一层的字、图标、右栏、提示都照 HTML 原型。
//   今天练什么 → 开始跟练 → 自拟方案 / 系统方案 / AI 排课 → 选一套 → 确认方案 → 开始这套训练（去跟练页）
//     系统方案：顶上一排分类标签（全身 / 上肢 / 胸部 / 背部 / 下肢 / 核心 / 拉伸），下面只列当前这一类
//   今天练什么 → 方案与动作 → 自拟方案（打开一套：开始跟练 / 编辑方案；或「自己排」去排课页）/ 系统方案 / AI 排课 / 动作库
//   今天练什么 → 训练记录（去训练记录页）
// 自拟方案有两个来路（照 HTML 原型，小陈 2026-12-08 又强调「完全按原型」）：从「开始跟练」进来只列已有的方案，没有别的入口；
// 从「方案与动作」进来最后一行是「自己排」（新建方案）。
// 确认方案那一层：主操作在最上面（进这一层选中就在它上面，单击就能开练），下面是返回换方案；这套方案的每个动作是详情块（info），
// 只给人看、不能选中（小陈 2026-12-08：字要小，是详情，别抢选项的注意力；原型里详情在选项上面，他定的是放在下面）。
// 菜单的机制（走到哪层、选中怎么移、按键、每行多高多宽）在 menu.js，这里只定每一层显示什么。不碰界面和平台。
import { mmss, planRows, planSeconds, planSummary } from './plan-edit.js';
import { normalizeProfile, FIELDS, LIMITS } from './energy.js';
import { builtInPlans } from './builtin-plans.js';
import { createMenu } from './menu.js';
import { chip } from './library.js';

// 第一层：大标题就是产品名（小陈 2026-12-09：不要「今天练什么」和下面那行说明，只展示 Rokidgym）。
// 第三行是个人资料（小陈 2026-12-09 晚定的：训练记录收进个人资料里，不再单独占首页一行）。
const HOME = { home: true, big: true, tag: '训练 / 今天', title: 'Rokidgym', rows: [
  { id: 'start', icon: 'play', name: '开始跟练', main: true, next: ['start'] },
  { id: 'plans', icon: 'folders', name: '方案与动作', next: ['plans'] },
  { id: 'profile', icon: 'pencil-simple', name: '个人资料', next: ['profile'] },
] };

// 系统方案顶上是一排分类标签，下面只列当前这一类（小陈 2026-12-10：要分类导航，不是 21 套排成一整列）。
// 标签的顺序和字在这里定：前一个是方案上的部位，后一个是标签上的字。
const PRESET_TABS = [['全身', '全身'], ['肩臂', '上肢'], ['胸', '胸部'], ['背', '背部'], ['腿', '下肢'], ['腹', '核心'], ['拉伸', '拉伸']];

// path 是一路选中的行的 id：[] 是第一层，['start', 'presets', 'course-aerobic-base'] 是「全身有氧基础」的确认方案那一层。
// 返回 { tag, title, context, hint, rows, info }。一行是两种之一：next 进下一层；go 去别的页面（带方案的方案行去跟练页 train，
// 「返回换方案」的 go 是 back = 回上一层）。path 对不上的（比如那套方案已经删了）回到它上面那一层。
// adjust：个人资料里正在调的那一项 { field, value }（null = 没在调）。调的时候那一行右栏写「‹ 66 公斤 ›」，提示也跟着换
// view：菜单的状态，系统方案用来看焦点在行上还是在分类标签上（zone）、在第几个分类（tab）、亮框在第几个标签（nav）
export function menuLevel(path, mine = [], presets = builtInPlans(), profile = null, adjust = null, view = { zone: 'rows', tab: 0, nav: 0 }) {
  const prof = normalizeProfile(profile);
  const label = { weight: '体重', height: '身高', age: '年龄', sex: '性别' };
  const unit = { weight: '公斤', height: '厘米', age: '岁', sex: '' };
  const show = (field) => (field === 'sex' ? (prof.sex === 'female' ? '女' : '男') : `${prof[field]} ${unit[field]}`);
  const [a, b, c, d] = path;
  const folder = (id, icon, name, base, value) => ({ id, icon, name, next: base.concat([id]), value });
  const goPage = (id, icon, name, page) => ({ id, icon, name, go: page });
  const mineList = (picking) => {
    const rows = mine.map((p) => folder(p.id, 'list-bullets', p.name, [a, 'personal'], planSummary(p)));
    if (!picking) rows.push({ ...goPage('manual', 'pencil-simple', '自己排', 'plan'), value: '新建方案' });
    return { tag: picking ? '跟练 / 选方案' : '训练 / 方案', title: '自拟方案', hint: '单击打开 · 双击返回', rows };
  };
  // 系统方案：顶上一排分类标签，下面只列当前这一类。标签的样子和动作库的小标签一样：当前分类亮字加粗，焦点在它上面时外面一圈亮框
  const presetsList = () => {
    const tabs = PRESET_TABS.filter(([part]) => presets.some((p) => p.part === part));
    if (!tabs.length) return { tag: 'Rokidgym', title: '系统方案', context: '暂无方案', rows: [] };
    const at = Math.max(0, Math.min(view.tab || 0, tabs.length - 1));
    const shown = presets.filter((p) => p.part === tabs[at][0]);
    return { tag: 'Rokidgym', title: '系统方案', context: `${tabs[at][1]} · ${shown.length} 套方案`,
      hint: view.zone === 'tabs' ? '前后滑选分类 · 单击确认' : '前后滑选方案 · 向后滑到分类 · 单击确认',
      tabs: tabs.map(([part, text], i) => chip(text, i, i === at, view.zone === 'tabs' && view.nav === i)),
      rows: shown.map((p) => folder(p.id, 'barbell', p.name, [a, 'presets'], mmss(planSeconds(p)) + (p.needsGear ? ' · 器械' : ''))) };
  };
  // 确认方案：开始这套训练在最上面，返回换方案在它下面；每个动作是下面的详情块
  const confirm = (plan) => ({ plan, tag: '跟练 / 确认方案', title: plan.name, context: planSummary(plan), ...(plan.equipment ? { hint: `需准备：${plan.equipment}` } : {}), rows: [
    { id: 'begin', icon: 'play', name: '开始这套训练', main: true, go: 'train', plan }, { id: 'back', icon: 'arrow-left', name: '返回换方案', go: 'back' } ], info: planRows(plan), expandInfo: true });
  const preset = presets.filter((p) => p.id === c)[0];
  const plan = mine.filter((p) => p.id === c)[0];

  // 先看深的层，再看第一、二层（否则 ['start', 'presets'] 会被「start 那一层」接住）
  if (b === 'presets') return c === undefined || !preset ? presetsList() : confirm(preset);
  if (b === 'personal') {
    if (c === undefined || !plan) return mineList(a === 'start');
    if (a === 'start' || d === 'run') return confirm(plan);            // 从「开始跟练」选了一套，或者从方案详情点了「开始跟练」：先确认
    return { plan, tag: '自拟方案', title: plan.name, context: planSummary(plan), hint: '双击返回自拟方案', rows: [
      { ...folder('run', 'play', '开始跟练', [a, 'personal', c]), main: true }, { id: 'edit', icon: 'pencil-simple', name: '编辑方案', go: 'plan', plan } ], info: planRows(plan), expandInfo: true };
  }
  if (a === undefined) return HOME;
  if (a === 'start') return { tag: '跟练 / 选方案', title: '选择训练方案', rows: [
    folder('personal', 'folders', '自拟方案', ['start']), folder('presets', 'barbell', '系统方案', ['start']), goPage('ai', 'microphone', 'AI 排课', 'ai-plan') ] };
  if (a === 'profile' && b === 'info') return { tag: '训练 / 资料', title: '个人信息',   // 四项收在这一层里（小陈 2026-12-09：个人资料那页别列四五条）
    hint: adjust === null ? '单击一项调数值 · 双击返回' : '前后滑加减 · 单击确认 · 双击取消', fields: true, adjusting: adjust !== null, rows: [
      ...FIELDS.map((f) => ({ id: f, icon: 'pencil-simple', name: label[f], hot: !!adjust && adjust.field === f,
        value: adjust && adjust.field === f ? (f === 'sex' ? '‹ 男 / 女 ›' : `‹ ${adjust.value} ${unit[f]} ›`) : show(f) })) ] };
  if (a === 'profile') return { tag: '训练 / 资料', title: '个人资料', hint: '单击进入 · 双击返回', rows: [
    { id: 'info', icon: 'pencil-simple', name: '个人信息', next: ['profile', 'info'] },
    { id: 'history', icon: 'clock', name: '训练记录', go: 'history' } ] };   // 个人资料只有两行：个人信息（四项在内层）+ 训练记录
  if (a === 'plans') return { tag: '训练 / 方案', title: '方案与动作', rows: [
    folder('personal', 'list-bullets', '自拟方案', ['plans'], `${mine.length} 套`), folder('presets', 'barbell', '系统方案', ['plans']),
    goPage('ai', 'microphone', 'AI 排课', 'ai-plan'), goPage('library', 'folders', '动作库', 'library') ] };
  return HOME;
}

// 首页的菜单。自己排的方案每次问一遍（存完新的回来能看到）
export const createHomeMenu = (getMine, getPresets, getProfile, getAdjust, voiceMode = false, suspended = () => false) => createMenu((path, view) => {
  const level = menuLevel(path, getMine(), getPresets && getPresets(), getProfile && getProfile(), getAdjust ? getAdjust() : null, view);
  if (path.length) return level;
  const resume = { id:'resume', icon:'play', name:'回到跟练', value:'已暂停', go:'train' };
  return { ...level, voiceMode, rows:suspended() ? level.rows.concat(resume) : level.rows };
});

const spokenName = (name) => String(name).toLowerCase().replace(/\s/g, '');

// 按序号选方案只看当前窗口。保留整表下标，重名或翻页时仍能准确定位。
export function visiblePlanRows(menu) {
  const path = menu.path();
  if (path.length !== 2 || !['personal', 'presets'].includes(path[1])) return [];
  const rows = menu.level().rows;
  return menu.draw().rows.filter((r) => rows[r.i].next);
}

// 口述资料与镜腿调节共用边界。识别出错或越界时不应把夹到边界的数写入。
export function profileWithWeight(profile, weight) {
  const [low, high] = LIMITS.weight;
  if (!Number.isInteger(weight) || weight < low || weight > high) return null;
  return { ...normalizeProfile(profile), weight };
}

export function voiceChoices(path, mine, presets = builtInPlans()) {
  const section = path[1], base = path[0] === 'plans' ? 'plans' : 'start';
  const cats = PRESET_TABS.filter(([part]) => presets.some((p) => p.part === part));
  const choices = [];
  if (section !== 'personal') cats.forEach(([part, text], tab) => {
    if (section === 'presets') choices.push({ names: [text, part], path: [base, 'presets'], tab });
    presets.filter((p) => p.part === part).forEach((p) => choices.push({ names: [p.name], path: [base, 'presets', p.id], tab }));
  });
  if (section !== 'presets') mine.forEach((p) => choices.push({ names: [p.name], path: ['start', 'personal', p.id] }));
  return choices;
}

export function voiceChoice(label, choices) {
  const key = spokenName(label);
  return choices.filter((choice) => choice.names.some((name) => spokenName(name) === key));
}
