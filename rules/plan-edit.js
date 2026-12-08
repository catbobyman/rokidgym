// 手动排课：草稿、菜单、数值边界和保存。不碰平台。
import { MOVES } from '../data/moves.js';
import { blocksOf, LEVEL_RULE } from './builtin-plans.js';
import { createMenu, menuAction } from './menu.js';
const FIELDS = ['sets', 'workSec', 'restSec'];
const STEP = { sets: 1, workSec: 5, restSec: 5 };
const MIN = { sets: 1, workSec: 10, restSec: 0 };
const MAX = { sets: 10, workSec: 120, restSec: 90 };

const LABEL = { sets: '组数', workSec: '单组时长', restSec: '组间休息' };
const unit = (field) => field === 'sets' ? '组' : '秒';
const blockName = (b) => MOVES[b.slug].name + (b.side === 'l' ? ' · 左' : b.side === 'r' ? ' · 右' : '');

export function stepValue(field, value, direction) {
  return Math.min(MAX[field], Math.max(MIN[field], value + direction * STEP[field]));
}

export const editValue = (field, value) => `${value} ${unit(field)}`;
export const fieldLabel = (field) => LABEL[field];

export function draftKey(code, path, editing) {
  if (code === 'Backspace') return editing ? 'cancel' : 'back';
  const action = menuAction(code, path);
  if (!editing) return action;
  return action === 'next' ? 'more' : action === 'prev' ? 'less' : action;
}

export function manualDraft(plan, saved = []) {
  if (plan) return { ...plan, blocks: plan.blocks.map((b) => ({ ...b })) };
  let n = 1;
  while (saved.some((p) => p.id === `manual-${n}` || p.name === `个人方案 ${n}`)) n++;
  return { id: `manual-${n}`, name: `个人方案 ${n}`, blocks: [] };
}

export function toggleDraftMove(draft, slug) {
  if (draft.blocks.some((b) => b.slug === slug)) draft.blocks = draft.blocks.filter((b) => b.slug !== slug);
  else {
    const { sets, workSec, restSec } = LEVEL_RULE['入门'];
    draft.blocks.push(...blocksOf(slug, sets, workSec, restSec));
  }
}

export function draftDuration({ blocks }) {
  const seconds = blocks.reduce((sum, b, i) => sum + b.sets * (b.workSec + b.restSec) - (i === blocks.length - 1 ? b.restSec : 0), 0);
  return seconds >= 60 ? `${Math.floor(seconds / 60)} 分${seconds % 60 ? ` ${seconds % 60} 秒` : ''}` : `${seconds} 秒`;
}

export function draftSummary(draft) {
  const sets = draft.blocks.reduce((sum, b) => sum + b.sets, 0);
  return `${sets} 组 · ${draftDuration(draft)}`;
}

export function draftMenu(draft, saved) {
  return createMenu((path) => {
    if (path[0] === 'remove') return { title: '删除此方案？', rows: [
      { id: 'cancel', name: '取消', go: 'back' }, { id: 'remove', name: '确认删除', go: 'save' },
    ] };
    if (path.length) {
      const index = Number(path[0].slice(5));
      const b = draft.blocks[index];
      return { title: blockName(b), rows: FIELDS.map((field) => ({
        id: field, name: LABEL[field], value: editValue(field, b[field]), pick: { index, field },
      })) };
    }
    return { title: draft.name, rows: [
      ...draft.blocks.map((b, i) => ({ id: `move-${i}`, name: blockName(b), value: `${b.sets}组 ${b.workSec}秒 / ${b.restSec}休`, next: [`move-${i}`] })),
      { id: 'add', name: '添加动作', go: 'library' },
      ...(draft.blocks.length ? [{ id: 'train', name: '开练', go: 'train' }, { id: 'save', name: '保存', go: 'save' }]
        : saved ? [{ id: 'remove', name: '删除方案', next: ['remove'] }] : []),
    ] };
  });
}

// 一套方案练下来大约几分钟：按组数和时长算，四舍五入到整分钟，至少 1 分钟
export function planMinutes(plan) {
  const sec = plan.blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
  return Math.max(1, Math.round(sec / 60));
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
  const others = plans.filter(p => p.id !== draft.id);
  return draft.blocks.length ? others.concat([draft]) : others;
}
