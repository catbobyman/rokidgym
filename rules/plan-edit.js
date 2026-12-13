// 手动排课：草稿、每一层显示什么、数值边界和保存。不碰平台。
import { MOVES } from '../data/moves.js';
import { blocksOf, LEVEL_RULE } from './builtin-plans.js';
import { createMenu, menuAction } from './menu.js';
const FIELDS = ['sets', 'workSec', 'restSec'];
const STEP = { minutes: 1, sets: 1, workSec: 5, restSec: 5 };
const MIN = { minutes: 5, sets: 1, workSec: 10, restSec: 0 };
const MAX = { minutes: 60, sets: 10, workSec: 120, restSec: 90 };

const LABEL = { sets: '组数', workSec: '单组时长', restSec: '组间休息' };
const unit = (field) => field === 'minutes' ? '分钟' : field === 'sets' ? '组' : '秒';
// 一段的名字：动作库里的名字加左右；动作已经不在动作库的（训练记录里可能留着）用记录里存的名字
const blockName = (b) => (MOVES[b.slug] ? MOVES[b.slug].name : b.name || b.slug) + (b.side === 'l' ? ' · 左' : b.side === 'r' ? ' · 右' : '');

export function stepValue(field, value, direction) {
  return Math.min(MAX[field], Math.max(MIN[field], value + direction * STEP[field]));
}
export const validValue = (field, value) => FIELDS.includes(field) && Number.isInteger(value) && value >= MIN[field] && value <= MAX[field];

export const editValue = (field, value) => `${value} ${unit(field)}`;
export const fieldLabel = (field) => LABEL[field];

// 按键决策。正在调数值时：前后滑是加减，双击是取消；其余时候和别的列表页一样（menu.js 的 menuAction）
export function draftKey(code, path, editing) {
  if (code === 'Backspace') return editing ? 'cancel' : 'back';
  const action = menuAction(code, path);
  if (!editing) return action;
  return action === 'next' ? 'more' : action === 'prev' ? 'less' : action;
}

// 一到九十九的中文数字：方案一、方案十二
export function chineseNumber(n) {
  const digits = '零一二三四五六七八九';
  if (n < 10) return digits[n];
  if (n < 20) return '十' + (n % 10 ? digits[n % 10] : '');
  return chineseNumber(Math.floor(n / 10)) + '十' + (n % 10 ? digits[n % 10] : '');
}

// 新草稿默认叫「方案一」「方案二」……（2026-12-08 小陈定的），跳过已经用过的名字和标识
export function manualDraft(plan, saved = []) {
  if (plan) return { ...plan, blocks: plan.blocks.map((b) => ({ ...b })),
    ...(plan.constraints ? { constraints: { ...plan.constraints, exclude: (plan.constraints.exclude || []).slice() } } : {}) };
  let n = 1;
  while (saved.some((p) => p.id === `manual-${n}` || p.name === `方案${chineseNumber(n)}`)) n++;
  return { id: `manual-${n}`, name: `方案${chineseNumber(n)}`, blocks: [] };
}

export function toggleDraftMove(draft, slug) {
  if (draft.blocks.some((b) => b.slug === slug)) draft.blocks = draft.blocks.filter((b) => b.slug !== slug);
  else {
    const pace = { ...LEVEL_RULE['入门'], ...draft.constraints };
    draft.blocks.push(...blocksOf(slug, pace.sets, pace.workSec, pace.restSec));
  }
  refreshDraft(draft);
}

// 整套节奏的三个档（小陈在 HTML 原型里定的）：名字、每个动作几组、单组做几秒、组间休几秒
export const RHYTHMS = [['轻量', 2, 20, 10], ['标准', 2, 30, 15], ['进阶', 3, 40, 20]];

// 把一档节奏用到整套草稿上：每个动作都改成这档的组数、时长、休息。单侧的动作左右两段平分组数（和排进方案时一样），时长不变多
export function applyRhythm(draft, rhythm) {
  const [, sets, workSec, restSec] = rhythm;
  if (draft.constraints) Object.assign(draft.constraints, { sets, workSec, restSec, rounds:1 });
  const slugs = [];
  draft.blocks.forEach((b) => { if (slugs.indexOf(b.slug) < 0) slugs.push(b.slug); });
  draft.blocks = slugs.reduce((all, slug) => all.concat(blocksOf(slug, sets, workSec, restSec)), []);
  refreshDraft(draft);
}

// 一套方案练下来多少秒：每段「组数 ×（单组时长 + 休息）」，最后一段不算休息
export const planSeconds = (plan) => plan.blocks.reduce((sum, b, i) => sum + b.sets * (b.workSec + b.restSec) - (i === plan.blocks.length - 1 ? b.restSec : 0), 0);
export const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
// 方案名下面那一行：「3 个动作 · 6 组 · 04:15」。动作数按不同的动作算（单侧的左右算一个），组数左右都算
export const planSummary = (plan) => `${new Set(plan.blocks.map((b) => b.slug)).size} 个动作 · ${plan.blocks.reduce((a, b) => a + b.sets, 0)} 组 · ${mmss(planSeconds(plan))}`;
// 方案里的每一段一行，只给人看（没有 next 也没有 go，点了没反应）：「弓步压腿 · 左 | 1组 · 20秒 / 休 10秒」
export const planRows = (plan) => plan.blocks.map((b, i) => ({ id: `info-${i}`, name: blockName(b), value: `${b.sets}组 · ${b.workSec}秒 / 休 ${b.restSec}秒` }));

// 排课页（编辑方案）每一层显示什么。path 是一路选中的行的 id。
//   []                    编辑方案：每个动作一行（单击调它的数值），下面是 选动作 / 整套节奏 / 保存方案（有动作时）或 删除方案（存过的空方案）
//   ['move-0']            调这个动作的数值：组数 / 单组时长 / 组间休息。adjusting 是正在调的那一项 { index, field, value }
//   ['rhythm']            整套节奏：三个档
//   ['rhythm', 'apply-标准']  应用这档节奏？（应用到草稿 / 取消）
//   ['remove']            删除这套方案？（取消 / 确认删除）
// 一行：next 进下一层；pick 是数值行（页面开始调或确认）；go 是交给页面去做的事（library 去选动作、apply、save、remove、back）
// 字、图标、右栏、提示都照 HTML 原型；编辑方案那一层行高 33、主操作 34、右栏不设宽度上限，也是原型里的数。
const EDIT = { rowH: 33, mainH: 34, metaW: 150 };
export function draftLevel(path, draft, saved, adjusting) {
  const [a, b] = path;
  const index = Number(String(a || '').slice(5));
  const ai = !!draft.constraints && draft.blocks.length > 0;
  const over = overBudget(draft);
  const context = ai ? planSummary(draft) + ' · ' + draft.level + (draft.needsGear ? ' · 要器械' : ' · 徒手') : planSummary(draft);
  const adjust = '可改总时间、组数、每组时长和休息 · 点动作调整';
  const c = draft.constraints || {};
  const limits = [c.noJump && '不跳', c.noLunge && '无弓步', c.rounds > 1 && c.rounds + '轮'].filter(Boolean).join(' · ');
  const edit = () => ({ ...EDIT, window:ai && adjusting ? 4 : 5, tag: ai ? 'AI 排课 / 预览' + (limits ? ' · ' + limits : '') : '自己排', title: draft.name, context,
    hint: ai ? (over ? '超出目标 · 可按实际时间开练，或减少组数、缩短休息' : draft.shortage || adjust) : '单击动作改数值 · 双击返回，不自动保存',
    rows: [
    ...(ai ? [
      { id:'start', icon:'play', name:over ? '按实际时间开始' : draft.askDuration ? '跳过提问，按默认开练' : '开始这套训练', value:mmss(planSeconds(draft)), main:true, go:'start' },
      { id:'minutes', icon:'clock', name:draft.askDuration ? '今天想练多久？' : '调整总时间', value:adjusting?.field === 'minutes' ? '‹ ' + editValue('minutes',adjusting.value) + ' ›' : editValue('minutes',draft.constraints.minutes), pick:{field:'minutes'}, hot:!!adjusting },
    ] : []),
    ...draft.blocks.map((x, i) => ({ id: `move-${i}`, icon: 'pencil-simple', name: blockName(x), value: `${x.sets}组 · ${x.workSec}秒 · 休${x.restSec}秒`, next: [`move-${i}`] })),
    { id: 'add', icon: 'barbell', name: '选动作', value: `${new Set(draft.blocks.map((x) => x.slug)).size} 个已选`, go: 'library' },
    { id: 'rhythm', icon: 'timer', name: '整套节奏', next: ['rhythm'] },
    // 方案存过又把动作删光了，这里换成「删除方案」
    ...(draft.blocks.length ? [{ id: 'save', icon: 'check', name: '保存方案', main: !ai, go: 'save' }] : saved ? [{ id: 'remove', icon: 'x', name: '删除方案', next: ['remove'] }] : []),
  ] });
  if (a === undefined) return edit();
  // 先看深的层，再看浅的（不然 ['rhythm', 'apply-标准'] 会被「整套节奏那一层」接住）
  const rhythm = RHYTHMS.filter((r) => r[0] === String(b || '').slice(6))[0];
  if (String(b || '').slice(0, 6) === 'apply-' && rhythm) return { tag: 'Rokidgym', title: `应用${rhythm[0]}节奏？`, context: '改本套的组数、训练和休息', rows: [
    { id: 'do', icon: 'check', name: '应用到草稿', main: true, go: 'apply', rhythm }, { id: 'cancel', icon: 'x', name: '取消', go: 'back' } ] };
  if (a === 'rhythm') return { tag: '自己排', title: '整套节奏', context: '应用前会确认是否覆盖', rows: RHYTHMS.map(([name, sets, workSec]) => ({ id: name, icon: 'timer', name, value: `${sets}组 / ${workSec}秒`, next: ['rhythm', 'apply-' + name] })) };
  if (a === 'remove') return { tag: '自己排', title: '删除这套方案？', rows: [{ id: 'no', icon: 'x', name: '取消', go: 'back' }, { id: 'yes', icon: 'check', name: '删除', go: 'remove' }] };
  const block = draft.blocks[index];
  if (a.slice(0, 5) !== 'move-' || !block) return edit();
  return { tag: '自己排 / 调动作', title: blockName(block), hint: adjusting ? '前后滑加减 · 单击确认 · 双击取消' : '单击数字开始调整 · 双击回方案', rows: FIELDS.map((field) => {
    const on = !!adjusting && adjusting.field === field;
    return { id: field, icon: 'pencil-simple', name: LABEL[field], value: on ? `‹ ${adjusting.value} ${unit(field)} ›` : editValue(field, block[field]), pick: { index, field }, hot: on };
  }) };
}

export const createDraftMenu = (getLevel) => createMenu(getLevel);

// 统计和屏幕使用同一时长，最后一组后的休息不计入。
export const planMinutes = plan => Math.max(1, Math.round(planSeconds(plan) / 60));
export function durationText(plan) {
  const sec = planSeconds(plan);
  if (!sec || sec < 60) return `${sec} 秒`;
  return sec % 60 ? `${Math.floor(sec / 60)} 分 ${sec % 60} 秒` : `${sec / 60} 分钟`;
}

// 手动和语音都对副本编辑。用户自取的名字不跟时长改，自动生成的名称则跟随实际内容。
export function overBudget(plan) {
  const minutes = plan.constraints?.minutes;
  return minutes && planSeconds(plan) > minutes * 60
    ? '含休息共' + durationText(plan) + '，超过' + minutes + '分钟，可按实际时间开始或减少组数、缩短休息。' : '';
}

// 已手改的动作、顺序和节奏保持不变。仅在改总时间时，轮流增减没有指定组数的动作。
export function resizeDraft(source, minutes) {
  const draft = manualDraft(source);
  draft.constraints.minutes = minutes;
  let gap = minutes * 60 - planSeconds(draft);
  const direction = gap < 0 ? -1 : 1;
  if (!draft.constraints.sets && !(draft.constraints.rounds > 1)) {
    for (let pass = 0; pass < 9 && gap * direction > 0; pass++) {
      let changed = false;
      for (const b of draft.blocks) {
        if (b.fixedSets || b.side || MOVES[b.slug]?.part === '拉伸' || !validValue('sets', b.sets + direction)) continue;
        const cost = b.workSec + b.restSec;
        if (direction > 0 && cost > gap) continue;
        b.sets += direction;
        gap -= direction * cost;
        changed = true;
        if (gap * direction <= 0) break;
      }
      if (!changed) break;
    }
  }
  refreshDraft(draft);
  if (gap > 60) draft.shortage = '保留已改条件，只排到 ' + durationText(draft);
  return draft;
}

export function refreshDraft(draft) {
  delete draft.askDuration;
  if (draft.constraints) draft.customized = true;
  draft.minutes = draft.blocks.length ? planMinutes(draft) : 0;
  draft.needsGear = draft.blocks.some(b => MOVES[b.slug]?.gear);
  if (draft.autoName) draft.name = draft.part + durationText(draft).replace(/ /g, '');
  if (draft.notes) draft.notes = [];
  delete draft.shortage;
}

// 读个人方案时跳过已经不在动作库的动作；不再有动作的方案不列出。
export function playablePlans(plans) {
  return plans.map((plan) => ({
    ...plan,
    blocks: plan.blocks.filter((block) => Object.prototype.hasOwnProperty.call(MOVES, block.slug)),
  })).filter((plan) => plan.blocks.length > 0);
}

// 保存到已存列表：有动作则覆盖/新增，空则删除。返回新列表。
export function persist(plans, draft) {
  if (draft.askDuration) { draft = manualDraft(draft); delete draft.askDuration; }
  const others = plans.filter(p => p.id !== draft.id);
  return draft.blocks.length ? others.concat([draft]) : others;
}
