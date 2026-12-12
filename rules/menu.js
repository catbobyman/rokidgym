// 通用菜单机制：所有列表页共用（首页、训练记录、排课页、动作库、AI 排课）。不碰界面和平台。
// 一个菜单是若干层，path 是一路选中的行的 id：[] 是第一层，['start', 'presets'] 是「开始跟练 → 系统方案」那一层。
// 一层是 { tag 顶栏, title 大标题, context 说明, hint 提示, rows, info 详情块, window（一屏几行，不写是 5），
//       tabs 顶部的分类标签（系统方案用；一行 = text 字、i 序号，其余是颜色和开关，样子和动作库的小标签一样）}。
// 外观上还能写：big（首页的大标题）、home（首页：第一行主操作是透明底的「开始跟练」）、rowH / mainH（行高）、metaW（右栏多宽）、
// bodyH / belowH（标题和列表之间、列表和底栏之间另有内容时它的高度，比如示范小人、手机的加减按钮）。
// 一行是 { id, icon 图标名, name, value 右栏, main 主操作 } 加上三种去处里的至多一种：
//   next   进下一层的 path（整条路径，不是接在后面的那一段）
//   pick   值层里的值，单击 = 把这个值交给页面（onPick）并回到上一层；页面没给 onPick 时把这一行交给页面自己处理
//   go     交给页面去做的事：去别的页面（可以带着一套方案 plan）、回上一层（back）、存、应用……
// 都没有 = 点了没反应的行（占位，或者只给人看的行）。
// 镜腿：前后滑移动选中，单击进入，双击回上一层（选中还原成进来时那一行）。第一层的双击不处理，交给系统。
// 带分类标签的层按屏幕顺序移动焦点（顶部标签 → 方案行）；不绕回，单击标签才切分类。
import { dirOf } from './input.js';
import { iconOf } from '../data/icons.js';

const WINDOW = 5;                      // 一屏最多显示几行

// 这一层的列表一屏显示几行（层上写了 window 就按它来，比如一屏放 7 个类别的动作库）
export const windowSize = (level) => level.window || WINDOW;

// 按键决策。返回 'enter'（进入选中的那一项）| 'back'（回上一层）| 'next' | 'prev' | null。
// 第一层的 'back' 是 null：页面不拦双击，交给系统（在首页双击 = 退出智能体，在别的页 = 返回上一页）
export function menuAction(code, path) {
  if (code === 'Enter') return 'enter';
  if (code === 'Backspace') return path.length ? 'back' : null;
  const d = dirOf(code);
  return d ? (d > 0 ? 'next' : 'prev') : null;
}

// 选中怎么移：向前滑下一行，向后滑上一行，到头绕回另一头
export function moveSel(sel, d, n) {
  return n ? (sel + d + n) % n : 0;
}

// 菜单的当前状态：走到哪一层、选中第几行。页面只持有它、调它的方法。
// levelOf(path, view) 给出某一层显示什么；view 就是菜单自己的状态，带分类标签的层要知道焦点在行上还是在标签上、亮框在第几个。
// onPick(value) 是在值层里选了一个值之后页面要做的事
export function createMenu(levelOf, onPick) {
  // tab：带分类标签的层现在在第几个分类；zone：焦点在行上（rows）还是在分类标签上（tabs）；nav：焦点在标签上时亮框在第几个
  const m = { path: [], sel: 0, tab: 0, zone: 'rows', nav: 0, infoPage: null };
  const level = () => levelOf(m.path, m);
  const tabs = () => level().tabs || [];                 // 这一层有分类标签时，滑到头再滑焦点才去标签上
  const toRows = () => { m.zone = 'rows'; m.infoPage = null; };
  const summary = (current = level()) => screenView(current, m.zone === 'rows' ? m.sel : -1, true, m.zone === 'voice' ? m.sel : undefined);
  const draw = () => {
    if (m.infoPage === null) {
      const current = level(), view = summary(current), moreHot = m.zone === 'more', voiceModeHot = m.zone === 'voice';
      return { ...view, moreHot, hasVoiceMode: !!current.voiceMode, voiceModeHot,
        hint: moreHot ? '单击查看动作明细' : voiceModeHot ? '单击切换语音模式' : view.hint };
    }
    const current = level();
    const view = screenView({ ...current, context: '动作明细', expandInfo: false, infoPage: m.infoPage,
      rows: [{ id: 'close-info', name: '返回方案', icon: 'arrow-left' }] }, 0, true);
    return { ...view, hasVoiceMode: !!current.voiceMode, voiceModeHot: false, hint: view.prev || view.next ? '前后滑翻页 · 双击返回' : '双击返回' };
  };
  const more = () => { if (m.infoPage === null && summary().hasMore) m.infoPage = 0; };
  const infoStep = (d) => { if (draw()[d > 0 ? 'next' : 'prev']) m.infoPage += d; };
  return {
    level,
    draw,
    more,
    path: () => m.path,
    sel: () => m.sel,
    zone: () => m.zone,
    tab: () => m.tab,
    row: () => level().rows[m.sel],
    select(i) { if (m.infoPage !== null) return; toRows(); m.sel = moveSel(0, i, level().rows.length); },                  // 越界就绕回范围内
    // 带分类标签时按屏幕顺序走：标签从左到右，再到方案列表。滑动不改变已确认的分类。
    move(d) {
      if (m.infoPage !== null) { infoStep(d); return; }
      const current = level(), n = current.rows.length, tabCount = (current.tabs || []).length;
      if (m.zone === 'voice') {
        if (n > 0 && (d < 0 || !tabCount)) {
          m.sel = d < 0 ? n - 1 : 0;
          m.zone = d < 0 && summary().hasMore ? 'more' : 'rows';
        }
        return;
      }
      if (current.voiceMode && (n === 0 || (d > 0 && m.zone === 'rows' && m.sel === n - 1 && !summary().hasMore))) {
        m.zone = 'voice';
        return;
      }
      if (tabCount) {
        const at = m.zone === 'tabs' ? m.nav : tabCount + m.sel;
        const next = Math.max(0, Math.min(tabCount + n - 1, at + d));
        if (next < tabCount) { m.zone = 'tabs'; m.nav = next; }
        else { toRows(); m.sel = next - tabCount; }
        return;
      }
      if (current.expandInfo && summary().hasMore) {
        if (m.zone === 'more') {
          if (current.voiceMode && d > 0) m.zone = 'voice';
          else { toRows(); m.sel = d > 0 ? 0 : n - 1; }
          return;
        }
        if ((d > 0 && m.sel === n - 1) || (d < 0 && m.sel === 0)) { m.zone = 'more'; return; }
      }
      m.sel = moveSel(m.sel, d, n);
    },
    // 手机翻一屏：选中跳过一屏的行数，到头就停。展开明细时两种输入都翻明细页。
    page(d) {
      if (m.infoPage !== null) { infoStep(d); return; }
      const n = level().rows.length; toRows(); m.sel = moveSel(0, Math.min(n - 1, Math.max(0, m.sel + d * windowSize(level()))), n);
    },
    // 进入选中的那一行。返回 'down'（进了一层）、'picked'（在值层选了一个值，已经回到上一层）、'tab'（在分类标签上单击：切了分类）、
    // 这一行本身（有 pick 而 onPick 没给，或者有 go：go 说去做什么，plan / rhythm 等是带给页面的东西）、null（这一行点了没反应）
    enter() {
      if (m.infoPage !== null) { m.infoPage = null; return; }
      if (m.zone === 'voice') return { go: 'voice' };
      if (m.zone === 'more') { more(); return; }
      if (m.zone === 'tabs') { m.tab = m.nav; toRows(); m.sel = 0; return 'tab'; }      // 焦点在分类标签上：单击 = 切到亮框所在的分类，选中从第一行开始
      const row = level().rows[m.sel];
      if (row && row.next) { m.path = row.next.slice(); m.sel = 0; toRows(); return 'down'; }              // 进了下一层：选中从第一行开始
      if (row && row.pick) {
        if (!onPick) return { ...row };
        onPick(row.pick);
        this.back();
        return 'picked';
      }
      return row && row.go ? { ...row, plan: row.plan || null } : null;
    },
    // 手机点顶部的分类标签：直接切到那一个分类，选中从第一行开始
    pickTab(i) { if (!tabs().length) return; m.tab = moveSel(0, i, tabs().length); toRows(); m.sel = 0; },
    // 直接走到某一层（比如 AI 排课的结果加入自拟方案以后，回首页直接打开自拟方案那一层），选中从第一行开始
    open(path) { m.path = path.slice(); m.sel = 0; toRows(); },
    // 回上一层，选中还原成进来时选的那一行。第一层没有上一层，返回 false
    back() {
      if (m.infoPage !== null) { m.infoPage = null; return true; }
      if (!m.path.length) return false;
      const id = m.path.pop();
      m.sel = Math.max(0, level().rows.findIndex((r) => r.id === id));
      toRows();
      return true;
    },
  };
}

// ---- 列表屏的排版尺寸。都是 HTML 原型在 480 × 352 的画布上量出来的（2026-12-09，浏览器里读的实际渲染值）----
// 一屏从上到下：顶栏 / 大标题 /（标题和列表之间的其它内容）/ 列表 / 详情块 / 底栏提示，块与块之间隔 gap。
// 剩下的高度分给三个自动留白：标题上面、标题下面、底栏上面，各三分之一（原型里靠 margin: auto，这里算出来给页面）。
const PX = {
  canvas: 352, pad: 28,                 // 画布高；上下留白 15 + 13
  bar: 23, foot: 20, gap: 10,           // 顶栏高、底栏高、块之间的间隔
  title: 27, bigTitle: 41, context: 24, // 标题一行；首页的标题更大；标题下面的说明 = 4 + 20
  row: 32, main: 32, home: 48,          // 普通行、主操作、首页的「开始跟练」
  metaW: 92,                            // 右栏最宽 13ch；更长的说明在这里面折成两行，行跟着变高
  twoLine: 44, hot: 37,                 // 右栏折成两行的行；正在调数值的那一行（右栏的数字 19 号）
  fact: 29, factPad: 8,                 // 详情块一行（4 + 20 + 4 + 细线 1）；详情块上下的留白
  chips: 30,                            // 顶部的分类标签一行（标签外面留着 2 像素给焦点的亮框，和动作库的小标签一样）
  textW: 395,                           // 一行里去掉 左竖条 2 + 左留白 7 + 图标 22 + 间隔 9 + 右留白 7 以后，留给「名字 + 右栏」的宽度
};
export const COLOR = { dim: '#8FC397', signal: '#40FF5E', dark: '#002008', focus: '#112514', main: '#0E2811' };   // 没选中的行、选中的行和主操作、亮底上的字、选中行的底、主操作的底

// 粗估一段 12 号字的宽度：汉字 12、空格 3.5、其它 6。只用来判断右栏会不会折行
const width12 = (s) => [...String(s)].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2E7F ? 12 : ch === ' ' ? 3.5 : 6), 0);

// 一行多高：主操作 32（首页那一条 48）；普通行 32，右栏太长会折成两行就是 44；正在调数值的那一行 37。层上可以用 rowH / mainH 改
function rowHeight(r, level, home, metaW) {
  if (home) return PX.home;
  if (r.main) return level.mainH || PX.main;
  if (r.hot) return PX.hot;
  if (r.value && !level.noWrap && width12(r.value) > metaW - 4) return PX.twoLine;
  return level.rowH || PX.row;
}

// 列表页要显示的东西：顶栏、大标题和它下面的一行、位置指示、一屏之内的行、详情块、底部的提示、手机翻页的开关、三个留白的高度。
// 选中的那行始终在屏里（窗口跟着它挪）。每行带 i（它在整层里的序号，手机点按要用）、图标 icon（字体里的字符）、
// 右栏 meta（时长、当前值、组数；没有就给空串）、这一行的颜色和字号（color / fs / is / ms）、高度 h 和它上面的间隔 mt，
// 以及底色和左竖条的开关：bandBody 普通行选中时的墨绿底、bandMain 主操作的底（没选中墨绿、选中亮绿）、bar 选中的左竖条。
// 模板里不做比较，只看这些开关。info 是这一层下面的详情块（确认方案下面的每个动作），只给人看、不能选中，不占 rows；
// 屏幕只有这么高，放得下几行就放几行（层上写了 infoMax 就不超过它），放不下的并成最后一行「…还有 N 段」。
// 层上带 tabs 时，标签行放在大标题和列表之间（原样带给页面，高度算进这一屏）。sel 给 -1 = 焦点不在行上（在分类标签上），列表里没有选中的行。
export function screenView(level, sel, showHint, anchor = sel) {
  const size = windowSize(level);
  const rows = level.rows || [];
  const from = Math.max(0, Math.min(anchor - 2, rows.length - size));
  const home = !!level.home;
  const metaW = level.metaW || PX.metaW;
  const gap = level.gap === undefined ? PX.gap : level.gap;
  const pad = level.pad === undefined ? PX.pad : level.pad;
  const small = (level.rowH || PX.row) < 30;                 // 行矮的时候字也小一号（一屏 7 行的动作库）
  const tabs = level.tabs || [];
  const tabsH = tabs.length ? PX.chips + gap : 0;           // 标签行一行，它和列表之间隔一个 gap（上面那个 gap 顶替了原来标题和列表之间那一个）

  const view = (r, j) => {
    const i = from + j, on = i === sel, main = !!r.main, isHome = main && home;
    const mw = r.value ? metaW : 0;
    return {
      i, id: r.id, icon: iconOf(r.icon), text: r.name, meta: r.value || '', sel: on, off: !on, main, body: !main,
      h: rowHeight(r, level, isHome, metaW), mt: j === 0 ? 0 : (home && j === 1 ? 6 : 4),
      color: on ? (main && !isHome ? COLOR.dark : COLOR.signal) : (main ? COLOR.signal : COLOR.dim),
      fs: small ? 14 : 16, is: small ? 16 : 18, ms: r.hot ? 19 : 12,   // 一页里所有选项一个字号（小陈 2026-12-09：主操作别再大一号）
      lh: 18, mlh: r.hot ? 22 : 18,                               // 行高要 ≥ 字号，不然 overflow: hidden 会把字裁掉
      tw: PX.textW - mw, mw, hasMeta: !!r.value, mfw: r.hot ? 'bold' : 'normal',
      bandBody: on && !main, bandMain: main && !isHome, bar: on && (!main || isHome),
      hasBand: main ? !isHome : on,                                  // 主操作选没选中都有底（首页那一条是透明的，不算）；普通行选中才有底
      bandColor: main && !isHome ? (on ? COLOR.signal : COLOR.main) : COLOR.focus,
      hot: !on && !!r.hot, hotOn: on && !!r.hot, plain: !on && !r.hot, selPlain: on && !r.hot,
    };
  };
  const shown = rows.slice(from, from + size).map(view);
  const rowsH = shown.reduce((h, r) => h + r.h + r.mt, 0);

  // 详情块放几行：把这屏固定的部分扣掉，剩下的高度里放得下几行就是几行
  const all = level.info || [];
  const titleH = level.big ? PX.bigTitle : PX.title;
  const heroH = titleH + (level.context ? PX.context : 0);
  const bodyH = level.bodyH || 0, below = level.belowH || 0;           // 标题和列表之间、列表和底栏之间另有内容时的高度
  const extra = (bodyH ? gap : 0) + (below ? gap : 0);
  const fixed = PX.bar + heroH + bodyH + below + rowsH + PX.foot + gap * 4 + extra + PX.factPad + tabsH;
  const max = level.infoMax || Math.floor((PX.canvas - pad - fixed) / PX.fact);
  const paged = level.infoPage !== undefined;
  const start = paged ? level.infoPage * max : 0;
  const overflow = !paged && max > 0 && all.length > max;
  const info = paged ? all.slice(start, start + max) : max < 1 ? [] : overflow ? all.slice(0, max - 1).concat([{ name: `…还有 ${all.length - max + 1} 段`, more: !!level.expandInfo }]) : all;

  // 三个自动留白。高度都给整数：运行时里小数高度会出偏差，而且内容只要比一屏高出一点点，第一块留白就会被压扁
  const used = PX.bar + heroH + bodyH + below + rowsH + PX.foot + extra + gap * (info.length ? 4 : 3) + (info.length ? info.length * PX.fact + PX.factPad : 0) + tabsH;
  const free = Math.max(0, PX.canvas - pad - used), third = Math.floor(free / 3), more = free - third * 3;
  return {
    tag: level.tag || '', name: level.title, nameSize: level.big ? 35 : 23, nameH: titleH, context: level.context || '', hasContext: !!level.context,
    pos: paged ? `${level.infoPage + 1} / ${Math.ceil(all.length / max)}` : sel >= 0 && rows.length > 1 ? `${sel + 1} / ${rows.length}` : '',
    rows: shown,
    tabs, hasTabs: tabs.length > 0,
    info: info.map((r, i) => ({ i, text: r.name, meta: r.value || '', more: !!r.more })), hasInfo: info.length > 0,
    hasMore: overflow && !!level.expandInfo,
    showHint: !!showHint, hint: level.hint || '前后滑选中 · 单击确认',
    blockGap: gap,
    gapT: third + (more > 0 ? 1 : 0), gapB: third + (more > 1 ? 1 : 0), gapF: third,
    prev: paged ? start > 0 : rows.length > size && anchor > 0,
    next: paged ? start + max < all.length : rows.length > size && anchor < rows.length - 1,
  };
}
