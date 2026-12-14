// 动作库的规则：按条件筛动作（排课器用），加动作库页面每一层显示什么（浏览、选动作、动作详情）。不碰界面和平台。
// 字、图标、右栏、提示都照 HTML 原型；每一行多高、留白多少在 menu.js 的 screenView 里算。
import { MOVES } from '../data/moves.js';
import { createMenu, screenView } from './menu.js';
import { dirOf } from './input.js';

// cond 的每一项都可以不传：
//   parts    部位列表，比如 ['胸', '肩臂']
//   levels   档位列表，比如 ['入门']；拉伸给的是场景，比如 ['放松']
//   gear     true 只要要器械的（哑铃 / 杠铃 / 健身房器械都算）；false 只要徒手的；不传不限
//   noJump   true 排除带跳跃的
//   exclude  不做的动作标识列表
// 返回动作标识列表，顺序和动作库一致。
export function findMoves(cond, moves = MOVES) {
  const { parts, levels, gear, noJump, exclude } = cond || {};
  const skip = new Set(exclude || []);
  return Object.keys(moves).filter((slug) => {
    const m = moves[slug];
    if (skip.has(slug)) return false;
    if (parts && parts.indexOf(m.part) < 0) return false;
    if (levels && levels.indexOf(m.level) < 0) return false;
    if (gear !== undefined && !!m.gear !== gear) return false;            // false 是一个条件，不能当成「不限」
    if (noJump && m.jump) return false;
    return true;
  });
}

// ---- 动作库 ----
// 只放已经有动画的动作（hasSprite）。level 是难度；拉伸不分难度，是场景（热身 / 放松 / 久坐）。
// 单侧的动作另有一张右边的镜像图（spriteR），浏览时左边、右边各占一行。
export const CATEGORY = ['胸', '背', '肩臂', '腿', '腹', '全身', '拉伸'];      // 类别的顺序（小陈 2026-12-04 定的 7 类，有氧并进全身）
const TAG = ['入门', '中等', '进阶', '热身', '放松', '久坐'];                   // 同一类里按这个顺序排
const order = (seq, v) => { const i = seq.indexOf(v); return i < 0 ? seq.length : i; };
const row = (m, side) => Object.assign({}, m, { id: m.slug + (side ? ':' + side : ''), side, sided: !!m.spriteR, tag: m.level,
  sprite: side ? m.spriteR : m.sprite });

// 浏览顺序：先按类别，再按档位（数据里的字段叫 level），同档按动作库里的顺序；单侧的右边紧跟在左边后面
export function catalog(moves = MOVES) {
  return Object.keys(moves).map((slug, i) => Object.assign({ slug, i }, moves[slug])).filter((m) => m.hasSprite)
    .sort((a, b) => order(CATEGORY, a.part) - order(CATEGORY, b.part) || order(TAG, a.level) - order(TAG, b.level) || a.i - b.i)
    .reduce((all, m) => all.concat([row(m, null)].concat(m.spriteR ? [row(m, 'r')] : [])), []);
}
const levelText = (m) => m.level + (m.gear ? ' · 器械' : '');

// 指定侧时不能悄悄改放另一侧，也不把外部传来的标识直接拿去拼页面地址。
export function demoError(slug, right) {
  const move = typeof slug === 'string' && Object.prototype.hasOwnProperty.call(MOVES, slug) && MOVES[slug];
  if (!move || !move.hasSprite) return '没找到这个动作示范。';
  if (right && !move.spriteR) return '这个动作没有单独的右侧示范。';
  return '';
}

// 动作详情：小人加要领，下面是操作。picking = 从排课页的「选动作」进来，第一行是 加入方案 / 移出方案；
// 右侧示范：单侧的动作可以换成另一边的镜像图。
// 这一屏上下留白 10、块之间隔 8、小人 110 高，是原型窄屏时的数（原型在 480 × 352 下用的是 190 的小人，这一屏放不下）。
export const DETAIL = { pad: 20, gap: 8, art: 110, hint: '双击返回动作列表' };
export function moveDetail(id, list, picking, chosen, right) {
  const m = list.filter((x) => x.id === id)[0];
  const showRight = right || m.side === 'r';                      // 看右边：要么点的是右边那一行，要么点了「看右侧示范」
  const other = m.sided ? list.filter((x) => x.id === (showRight ? m.slug + ':r' : m.slug))[0] : m;
  return {
    tag: picking ? '自己排 / 动作详情' : `动作库 / ${m.part}`,
    title: m.name, context: levelText(m), cue: m.cue,
    spriteCls: 'sprite sprite-s-' + other.cycleMs, spriteStyle: 'background-image:url(/assets/' + other.sprite + '.png)',
    bodyH: DETAIL.art + DETAIL.gap + 20,                           // 小人 + 一个间隔 + 一行要领
    rows: [
      ...(picking ? [{ id: 'toggle', icon: chosen ? 'x' : 'check', name: chosen ? '移出方案' : '加入方案', value: chosen ? '已选' : '未选', main: true, go: 'toggle' }] : []),
      { id: 'back', icon: 'arrow-left', name: '返回动作列表', go: 'back' },
      ...(m.sided ? [{ id: 'side', icon: 'skip-forward', name: showRight ? '看左侧示范' : '看右侧示范', go: 'side' }] : []),
    ],
  };
}

// ---- 选动作（排课页的「选动作」进来的那一页）----
// 一个平铺的列表，顶部并列「名称 / 视图」两种看法，下面一行按类别筛选，不用先进入分类（2026-12-08 小陈定的）。样子照 HTML 原型。
// 状态 p：mode 看法（name 名称列表，一屏 5 行 / grid 视图图墙，一屏 3 × 2 张）、part 筛选的类别、focus 选中的是第几个动作、
//        zone 焦点在动作上（moves）还是在顶部导航上（nav，第 nav 项）。
export const PICKER_PARTS = ['全部'].concat(CATEGORY);
const PICK_LIMIT = { name: 5, grid: 6 };
const TOP = ['name', 'grid'].concat(PICKER_PARTS);
const PREV = TOP.length, NEXT = PREV + 1, DONE = NEXT + 1;
export const pickerNavigation = () => TOP.concat(['prev', 'next', 'done']);
const NAV_LABEL = { name: '名称', grid: '视图', done: '完成' };
const pageStart = (p) => Math.floor(p.focus / PICK_LIMIT[p.mode]) * PICK_LIMIT[p.mode];
export const createPickerState = () => ({ mode: 'name', part: '全部', focus: 0, zone: 'moves', nav: 0 });
// 这一项筛选下的动作。单侧的动作只选一次（进草稿时再拆成左右两段）
export const pickerMoves = (p, list) => list.filter((m) => !m.side && (p.part === '全部' || m.part === p.part));

// 语音点名的动作可能在另一分类。返回列表时要看得见刚才看的动作。
export function focusMove(p, list, slug) {
  const move = list.find((m) => m.id === slug);
  if (!move || move.side) return false;
  if (p.part !== '全部') p.part = move.part;
  p.focus = pickerMoves(p, list).findIndex((m) => m.id === slug);
  p.zone = 'moves';
  return true;
}

// 按键决策（页面和测试用同一份）。改的是状态 p，返回 'moved' = 焦点动了 | { move } = 要看第几个动作的详情 | 'done' = 选完了 | 'back' = 离开这一页 | null = 不认识的键。
// 顺序跟屏幕一致：两种看法 → 类别 → 当前页的动作（逐行从左到右）→ 可用的翻页键 → 完成。
export function pickerKey(p, count, code) {
  if (code === 'Backspace') return 'back';
  const first = pageStart(p), end = Math.min(count, first + PICK_LIMIT[p.mode]);
  if (code === 'Enter') {
    if (p.zone === 'moves') return p.focus < count ? { move: p.focus } : null;
    if (p.nav === DONE) return 'done';
    if (p.nav === PREV || p.nav === NEXT) pickerPage(p, count, p.nav === PREV ? -1 : 1);
    else {
      if (p.nav < 2) p.mode = TOP[p.nav];
      else { p.part = TOP[p.nav]; p.focus = 0; }
      p.zone = 'moves';
    }
    return 'moved';
  }
  const d = dirOf(code);
  if (!d) return null;
  const order = TOP.map((_, i) => i);
  for (let i = first; i < end; i++) order.push(-1 - i);
  if (first > 0) order.push(PREV);
  if (end < count) order.push(NEXT);
  order.push(DONE);
  const at = order.indexOf(p.zone === 'nav' ? p.nav : -1 - p.focus);
  const next = order[Math.max(0, Math.min(at + d, order.length - 1))];
  if (next < 0) { p.zone = 'moves'; p.focus = -1 - next; }
  else { p.zone = 'nav'; p.nav = next; }
  return 'moved';
}

// 「上一页 / 下一页」翻一屏，到头就停
export function pickerPage(p, count, d) {
  const n = PICK_LIMIT[p.mode], last = Math.floor((count - 1) / n) * n;
  p.focus = Math.max(0, Math.min(last, (Math.floor(p.focus / n) + d) * n));
  p.zone = 'moves';
}

// 选动作这一页的尺寸（原型在 480 × 352 上量的）：上下留白 10、块之间隔 6、小标签 26 高；页面里小标签外面留着 2 像素给焦点的亮框，
// 所以三行小标签各算 30 高、间隔只剩 2。图墙一张卡 144 × 102、一屏两行。名称列表的行和别的列表是同一种行。
const FRAMES = 16;                                                          // 进包雪碧图都是 16 帧单行
export const PICKER = { fixed: 112, cardH: 102, thumb: 72 };      // fixed = 除了中间那一块以外的总高度（上下留白、三行小标签、间隔）
const CHIP = { text: '#8FC397', bg: '#0A150C', edge: '#26452B', onText: '#40FF5E', onBg: '#152D18', onEdge: '#4F9459', ring: '#40FF5E', none: '#000000' };
// 一个小标签（两种看法、各个类别、翻页、完成）：on 是现在的看法 / 筛选（亮字、加粗、墨绿底），hot 是焦点在它上面（外面一圈亮框），
// dim 是灰掉不能点（翻页到头了），off 是以上都不是。颜色都给页面放在内联样式里。
export const chip = (text, i, on, hot, dim) => {
  on = !!on && !dim;                                               // 灰掉的（翻页到头了）不算「现在的」
  return { text, i, on, hot: !!hot, dim: !!dim, off: !on && !hot && !dim,
    color: on ? CHIP.onText : CHIP.text, bg: on ? CHIP.onBg : CHIP.bg, edge: on ? CHIP.onEdge : CHIP.edge,
    fw: on ? 'bold' : 'normal', ring: hot ? CHIP.ring : CHIP.none, opacity: dim ? 0.35 : 1 };
};

// 这一页要显示什么（「动作库」和排课页的「选动作」都是这一页，小陈 2026-12-09 定的：顶部一列名称、一列视图）。
// picking = 从排课页进来、手里有草稿：行上已选的打勾、右栏写「已选」、底栏写已选几个；只是看动作库时这些都没有。
// 列表的行和别的列表是同一种行；图墙的卡片固定 6 个位置（c1 到 c6），这一屏没有那么多就藏起来（cls 给 'card hidden'）。
// 缩略图是雪碧图的第一帧，连整张图一起缩小显示，不用缩放。
export function pickerView(p, list, draft, picking) {
  const moves = pickerMoves(p, list), n = PICK_LIMIT[p.mode], first = pageStart(p);
  const picked = !!(picking && draft);
  const selected = new Set(picked ? draft.blocks.map((b) => b.slug) : []);
  const hotAt = (i) => p.zone === 'nav' && p.nav === i;
  const page = moves.slice(first, first + n);
  const rows = p.mode === 'grid' ? [] : screenView({ rows: page.map((m) => ({ id: m.id, icon: picked && selected.has(m.slug) ? 'check' : 'barbell', name: m.name, value: (picked && selected.has(m.slug) ? '已选 · ' : '') + levelText(m) })) },
    p.zone === 'moves' ? p.focus - first : -1, true).rows;
  const cards = Array.from({ length: 6 }, (v, j) => {
    const i = first + j, m = moves[i];
    if (!m) return { cls: 'card hidden', sel: false, chosen: false, name: '', thumb: '', i: 0, edge: '#294F2E', bg: '#081609', color: '#ABDAB1' };
    const on = p.zone === 'moves' && i === p.focus;
    return { cls: on ? 'card sel' : 'card', sel: on, chosen: selected.has(m.slug), name: m.name, i,
      edge: on ? '#40FF5E' : '#294F2E', bg: on ? '#122718' : '#081609', color: on ? '#40FF5E' : '#ABDAB1',
      thumb: 'background-image:url(/assets/' + m.sprite + '.png); background-size: ' + (PICKER.thumb * FRAMES) + 'px ' + PICKER.thumb + 'px; background-position: 0 0' };
  });
  // 中间那一块（列表或图墙）上下的留白：一屏扣掉两头的固定部分，剩下的一半放上面
  const bodyH = p.mode === 'grid' ? PICKER.cardH * 2 + 4 : rows.reduce((h, r) => h + r.h + r.mt, 0);
  const free = Math.max(0, 352 - PICKER.fixed - bodyH);
  return {
    grid: p.mode === 'grid', list: p.mode !== 'grid',
    tabs: ['name', 'grid'].map((k, i) => chip(NAV_LABEL[k], i, p.mode === k, hotAt(i))),
    filters: PICKER_PARTS.map((part, i) => chip(part, 2 + i, p.part === part, hotAt(2 + i))),
    pagePrev: chip('上一页', PREV, false, hotAt(PREV), first === 0), pageNext: chip('下一页', NEXT, false, hotAt(NEXT), first + n >= moves.length),
    done: chip('完成', DONE, false, hotAt(DONE)),
    rows, c1: cards[0], c2: cards[1], c3: cards[2], c4: cards[3], c5: cards[4], c6: cards[5],
    bodyT: Math.floor(free / 2), bodyB: free - Math.floor(free / 2),
    count: picked ? `${p.part} ${moves.length} 个 · 已选 ${selected.size} 个` : `${p.part} ${moves.length} 个`,
  };
}
