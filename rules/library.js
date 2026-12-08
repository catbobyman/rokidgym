// 动作库的规则：按条件筛动作，加动作库页面每一层显示什么。不碰界面和平台。AI 排课和动作库页都用它。
import { MOVES } from '../data/moves.js';
import { createMenu, menuAction } from './menu.js';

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

// ---- 动作库页面 ----
// 两层列表（类别 → 动作），进了动作是详情：动画加名字。菜单的机制在 menu.js，这里只定每一层显示什么、详情显示什么。
// 只放已经有动画的动作（hasSprite）。level 是难度；拉伸不分难度，是场景（热身 / 放松 / 久坐）。
// 单侧的动作另有一张右边的镜像图（spriteR），列表里左边、右边各占一行。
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

// path 是一路选中的行的标识：[] 是类别那一层，['腿'] 是腿的动作，['腿', 's1'] 是进了动作（详情由页面显示，不是列表）
export function libraryLevel(path, list) {
  const [part] = path;
  if (part === undefined) {
    const count = (p) => list.filter((m) => m.part === p).length;
    return { title: '动作库', rows: CATEGORY.filter((p) => count(p) > 0).map((p) => ({ id: p, name: p, value: `${count(p)} 个`, next: [p] })) };
  }
  if (path.length === 1) {
    const side = (m) => (m.sided ? (m.side ? ' · 右' : ' · 左') : '');
    return { title: part, rows: list.filter((m) => m.part === part).map((m) => ({ id: m.id, name: m.name, value: m.tag + side(m), next: [part, m.id] })) };
  }
  return { title: '', rows: [] };
}

// 详情：名字、「类别 · 档位」（单侧的再写左边 / 右边）、动画。still = 暂停：不给动画的样式名，小人停在第一帧（道理同跟练页）
export function libraryDetail(id, list, still) {
  const m = list.filter((x) => x.id === id)[0];
  const side = m.sided ? ` · ${m.side ? '右' : '左'}边` : '';
  return { name: m.name, meta: `${m.part} · ${m.tag}${side}`, toggleText: still ? '继续' : '暂停',
    spriteCls: still ? 'sprite' : 'sprite sprite-' + m.cycleMs, spriteStyle: 'background-image:url(/assets/' + m.sprite + '.png)' };
}

export const createLibraryMenu = (list) => createMenu((path) => libraryLevel(path, list));

// 挑动作时，单侧动作只选一次；进草稿时再拆成左右两段。
export function createMovePicker(list, draft) {
  const moves = list.filter((m) => !m.side);
  return createMenu((path) => {
    const selected = new Set(draft.blocks.map((b) => b.slug));
    const { title, rows } = libraryLevel(path, moves);
    return { title: `${path.length ? title : '选动作'} · 已选 ${selected.size} 个`, rows: path.length ? rows.map((r) => ({
      id: r.id, name: r.name, value: selected.has(r.id) ? '已选' : '未选', pick: { slug: r.id },
    })) : rows };
  });
}

export function libraryKey(code, path, picking) {
  return picking && code === 'Backspace' ? 'back' : menuAction(code, path);
}
