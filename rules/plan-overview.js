import { MOVES } from '../data/moves.js';
import { COLOR, moveSel } from './menu.js';
import { planSummary } from './plan-edit.js';

const BTN_BG = '#0D2110', BTN_BORDER = '#244B2A';
const BAR_WIDTH = 442, BAR_GAP = 4;

// 语音排课结果图览的底部操作（排课页用）
export const VOICE_OVERVIEW_ROWS = [
  { id: 'start', text: '开始跟练', main: true },
  { id: 'edit', text: '编辑方案' },
  { id: 'save', text: '保存方案' },
];

// 横排按钮写死像素宽度，配合 justify-content: space-between（aix preview 不支持 flex: 1 撑开）
export const overviewButtonWidth = (count) => Math.floor((BAR_WIDTH - Math.max(0, count - 1) * BAR_GAP) / Math.max(1, count));

export function overviewActionStyle(main, sel, w) {
  return {
    w,
    bg: main ? (sel ? COLOR.signal : COLOR.main) : (sel ? COLOR.focus : BTN_BG),
    border: sel ? COLOR.signal : BTN_BORDER,
    color: sel ? (main ? COLOR.dark : COLOR.signal) : (main ? COLOR.signal : COLOR.dim),
  };
}

export function overviewActions(rows, extraCount = 0) {
  const w = overviewButtonWidth(rows.length + extraCount);
  return rows.map((row) => ({
    i: row.i,
    id: row.id,
    text: row.text,
    ...overviewActionStyle(!!row.main, !!row.sel, w),
  }));
}

export function voiceOverviewState(plan, sel) {
  const rows = VOICE_OVERVIEW_ROWS.map((r, i) => ({ ...r, i, sel: i === sel }));
  return {
    ...planOverview(plan),
    tag: 'AI 排课 / 结果',
    pos: `${sel + 1} / ${rows.length}`,
    overviewRows: overviewActions(rows),
  };
}

// 语音图览的按键决策：进 rules，不在页面里分叉
export function voiceOverviewKey(act, sel) {
  if (act === 'enter') return { kind: VOICE_OVERVIEW_ROWS[sel]?.id || null, sel };
  if (act === 'back') return { kind: 'exit', sel };
  return { kind: 'move', sel: moveSel(sel, act === 'next' ? 1 : -1, VOICE_OVERVIEW_ROWS.length) };
}

// 480×352：扣掉留白、顶栏、标题和操作栏，动作图览占 442×244px。
export function planOverview(plan) {
  const slugs = [...new Set(plan.blocks.map((b) => b.slug))];
  const cols = slugs.length <= 1 ? 1 : slugs.length <= 4 ? 2 : slugs.length <= 9 ? 3 : 4;
  const gap = 4, count = Math.ceil(slugs.length / cols);
  const height = Math.floor((244 - (count - 1) * gap) / count);
  const width = Math.floor((BAR_WIDTH - (cols - 1) * gap) / cols);
  const rows = [];
  const cards = [];
  for (let i = 0; i < slugs.length; i += cols) {
    const rowIndex = Math.floor(i / cols);
    const rowCards = slugs.slice(i, i + cols).map((slug, j) => {
      const move = MOVES[slug];
      const name = move?.name || plan.blocks.find((b) => b.slug === slug)?.name || slug;
      const baseFont = cols <= 2 ? 15 : 12;
      const font = Math.min(baseFont, Math.max(9, Math.floor((width - 6) / Math.max(1, name.length))));
      return {
        id: slug,
        name,
        font,
        num: String(i + j + 1).padStart(2, '0'),
        src: move?.hasSprite && move.sprite ? `/assets/moves/${move.sprite}.png` : '',
        x: j * (width + gap),
        y: rowIndex * (height + gap),
        width,
        height,
        figureW: width - 4,
        figureH: height - 19,
        gap: j === 0 ? 0 : gap,
      };
    });
    rows.push({ id: i, cards: rowCards, gap: i === 0 ? 0 : gap });
    cards.push(...rowCards);
  }
  const needsGear = plan.needsGear !== undefined ? plan.needsGear : plan.blocks.some((b) => !!MOVES[b.slug]?.gear);
  return {
    showOverview: true,
    overviewName: plan.name,
    overviewSummary: `${planSummary(plan)} · ${needsGear ? '要器械' : '徒手'}`,
    moveRows: rows,
    moveCards: cards,
  };
}
