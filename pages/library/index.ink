<script def>
{
  "navigationBarTitleText": "动作库"
}
</script>

<script setup>
import { navigate } from '../navigate.js';
import { catalog, createPickerState, demoError, DETAIL, focusMove, moveDetail, pickerView, pickerKey, pickerMoves, pickerPage } from '../../rules/library.js';
import { MOVES } from '../../data/moves.js';
import { createMenu, menuAction, screenView } from '../../rules/menu.js';
import { currentDraft } from '../../platform/appstate.js';
import { loadMemory } from '../../platform/storage.js';
import { allowedMove } from '../../rules/coach-plan.js';
import { toggleDraftMove } from '../../rules/plan-edit.js';
import { wakeOn, showVoicePage, hideVoicePage, exitAgent, voiceBack } from '../../platform/voice-page.js';
import { letSystemHandle, echoKey } from '../../rules/input.js';

// 动作库页就是「名称 / 视图」双视图（小陈 2026-12-09 定的）：顶部并列「名称 / 视图」两种看法，下面一行按类别平铺筛选，
// 不用先进入分类；名称是一屏 5 行的列表，视图是一屏 3 × 2 张的图墙；最下面是数量和 上一页 / 下一页 / 完成。
// 两个来路：从「方案与动作 → 动作库」进来只是看（详情里只有返回动作列表）；从排课页「自己排 → 选动作」进来手里有草稿，
// 详情里能加入方案 / 移出方案，选完（或双击）回排课页。单击动作进详情。
// 眼镜：按画面顺序滑动焦点（顶部、动作、底部），单击确认，双击回上一层或离开。
// 手机：点行、点卡片、点顶部的小标签（两种看法 / 各类别 / 翻页 / 完成）。
// 节点一直放着、用样式开关切换（靠 ink:if 进了画面才创建的话，眼镜上会黑屏——2026-12-04 小陈遇到过）。
export default {
  data: { voiceListening: false, title: '动作库', padCls: 'root tight', pickerCls: 'picker', detailCls: 'detail hidden',
    tabs: [], filters: [], pagePrev: {}, pageNext: {}, done: {}, bodyT: 0, bodyB: 0, count: '',
    gridCls: 'grid hidden', plistCls: 'plist',
    c1: { cls: 'card hidden' }, c2: { cls: 'card hidden' }, c3: { cls: 'card hidden' }, c4: { cls: 'card hidden' }, c5: { cls: 'card hidden' }, c6: { cls: 'card hidden' },
    name: '', nameSize: 23, nameH: 27, context: '', hasContext: false, pos: '', rows: [], gapT: 0, gapB: 0, gapF: 0, blockGap: 8, prev: false, next: false, hint: '',
    cue: '', spriteCls: 'sprite hidden', spriteStyle: '' },

  onLoad(query = {}) {
    this.list = catalog(MOVES);                                      // 数据是动作库 data/moves.js，只放已经有动画的（hasSprite）
    this.draft = query.pick === '1' ? currentDraft() : null;         // 从排课页「选动作」进来：手里有草稿
    this.picking = !!this.draft;
    this.p = createPickerState();
    this.demo = undefined;                                           // 详情里看的是哪个动作（列表里的标识）
    this.right = false;                                              // 详情里看的是不是另一边的示范
    if (query.demo) this.voiceEffect({ type: 'demo', slug: query.demo, right: query.right === '1', op: 'view' });
  },
  onShow() {
    showVoicePage(this, () => this.voiceContext(), (e) => this.voiceEffect(e));
    this.draw();
  },

  voiceContext() {
    const move = this.inDetail() ? MOVES[this.demo] : this.p.zone === 'moves' && pickerMoves(this.p, this.list)[this.p.focus];
    return { page: 'library', recordOnly: this.picking, currentMove: move?.name };
  },
  voiceEffect(e) {
    if (e.type === 'route') return navigate(this, e);
    if (e.type === 'goto' && e.page === 'plan' && !this.picking) { wx.navigateTo({ url: '/pages/plan/index' }); return; }
    if (e.type === 'demo') {
      const error = demoError(e.slug, e.right);
      if (error) return error;
      if (e.op !== 'view') {
        if (e.op !== 'add' && e.op !== 'remove') return false;
        const reason = this.setChosen(e.slug, e.op === 'add');
        if (reason) return reason;
      }
      focusMove(this.p, this.list, e.slug);
      this.openDetail(e.slug, e.right);
      if (e.op === 'add') return `${MOVES[e.slug].name}已加入方案。`;
      if (e.op === 'remove') return `${MOVES[e.slug].name}已移出方案。`;
      return;
    }
    if (e.type !== 'screen') return false;
    if (e.target === 'editor' && this.picking) return voiceBack();
    if (e.target === 'exit') return exitAgent();
    if (e.target === 'back') { if (this.inDetail()) this.leaveDetail(); else voiceBack(); return; }
    return false;
  },
  // 语音可重复下同一条指令，不能用 toggle 把上次的改动撤销掉。
  setChosen(slug, chosen) {
    if (!this.picking) return '请先从方案里进入选动作。';
    const found = this.draft.blocks.some((b) => b.slug === slug);
    if (found === chosen) return chosen ? '方案里已有这个动作。' : '方案里没有这个动作。';
    if (chosen && !allowedMove(slug, this.draft, loadMemory())) return '这个动作不符合当前方案或偏好限制。';
    toggleDraftMove(this.draft, slug);
  },

  onHide() { hideVoicePage(this); },
  onUnload() { hideVoicePage(this); },
  onVoiceWakeup(event) { wakeOn(this, event); },

  inDetail() { return this.demo !== undefined; },
  count() { return pickerMoves(this.p, this.list).length; },

  // 两个画面显示哪一个、显示什么
  draw() {
    if (this.inDetail()) {
      const m = this.list.filter((x) => x.id === this.demo)[0];
      const d = moveDetail(this.demo, this.list, this.picking, !!this.picking && this.draft.blocks.some((b) => b.slug === m.slug), this.right);
      this.detailMenu.select(this.detailMenu.sel());
      this.setData(Object.assign({ pickerCls: 'picker hidden', detailCls: 'detail' },
        screenView(Object.assign({}, d, { hint: DETAIL.hint, pad: DETAIL.pad, gap: DETAIL.gap }), this.detailMenu.sel(), true),
        { cue: d.cue, spriteCls: d.spriteCls, spriteStyle: d.spriteStyle }));
      return;
    }
    const v = pickerView(this.p, this.list, this.draft, this.picking);
    this.setData(Object.assign({ pickerCls: 'picker', detailCls: 'detail hidden', title: this.picking ? '选动作' : '动作库',
      grid: v.grid, list: v.list, gridCls: v.grid ? 'grid' : 'grid hidden', plistCls: v.list ? 'plist' : 'plist hidden' },
      { tabs: v.tabs, filters: v.filters, pagePrev: v.pagePrev, pageNext: v.pageNext, done: v.done, bodyT: v.bodyT, bodyB: v.bodyB, count: v.count, rows: v.rows },
      { c1: v.c1, c2: v.c2, c3: v.c3, c4: v.c4, c5: v.c5, c6: v.c6 }));
  },

  openDetail(id, right = false) {
    this.demo = id;
    this.right = right;
    this.detailMenu = createMenu(() => ({ rows: moveDetail(this.demo, this.list, this.picking, false, this.right).rows }));
    this.draw();
  },
  // 详情里：加入或移出方案（只有从排课页进来时才有这一行）、换另一边的示范、返回动作列表
  enterDetail() {
    const res = this.detailMenu.enter();
    if (!res) return;
    if (res.go === 'toggle' && this.picking) {
      const reason = this.setChosen(this.demo, !this.draft.blocks.some((b) => b.slug === this.demo));
      if (reason) { this.setData({ hint: reason }); return; }
    } else if (res.go === 'side') this.right = !this.right;
    else if (res.go === 'back') { this.leaveDetail(); return; }
    this.draw();
  },
  leaveDetail() { this.demo = undefined; this.right = false; this.draw(); },

  // 手机：点列表里的行、图墙里的卡片、顶部的小标签（两种看法 / 各类别 / 翻页 / 完成）
  // 行和卡片上的序号是「这一屏的第几个」，要先加上这一屏的第一个是整张列表里的第几个
  first() { const n = this.p.mode === 'grid' ? 6 : 5; return Math.floor(this.p.focus / n) * n; },
  pickAt(i) { this.p.focus = i; this.p.zone = 'moves'; return pickerMoves(this.p, this.list)[i]; },
  tapRow(e) {                                                      // 详情里点行 = 选中它并进去；列表里点行 = 看这个动作
    this.cancelVoice?.();
    const i = Number(e.currentTarget.dataset.i);
    if (this.inDetail()) { this.detailMenu.select(i); this.enterDetail(); return; }
    this.openDetail(this.pickAt(this.first() + i).id);
  },
  tapCard(e) { this.cancelVoice?.(); this.openDetail(this.pickAt(this.first() + Number(e.currentTarget.dataset.n) - 1).id); },
  tapChip(e) {
    this.cancelVoice?.();
    this.p.nav = Number(e.currentTarget.dataset.i);
    this.p.zone = 'nav';
    if (pickerKey(this.p, this.count(), 'Enter') === 'done') wx.navigateBack();
    else this.draw();
  },
  tapPickerPrev() { this.cancelVoice?.(); pickerPage(this.p, this.count(), -1); this.draw(); },
  tapPickerNext() { this.cancelVoice?.(); pickerPage(this.p, this.count(), 1); this.draw(); },
  tapDone() { this.cancelVoice?.(); wx.navigateBack(); },

  onKeyUp(event) {
    if (echoKey(event)) { event.preventDefault(); return; }          // 松手补送的反方向键不算滑动
    const code = event.code;
    if (this.inDetail()) {
      const act = menuAction(code, ['detail']);                       // 详情只有一层：双击 = 回列表（path 给一项，menuAction 才把双击当成返回）
      if (!act) { if (!letSystemHandle(event.code)) event.preventDefault(); return; }
      event.preventDefault();
      this.cancelVoice?.();
      if (act === 'back') this.leaveDetail();
      else if (act === 'enter') this.enterDetail();
      else { this.detailMenu.move(act === 'next' ? 1 : -1); this.draw(); }
      return;
    }
    const res = pickerKey(this.p, this.count(), code);
    if (!res) { if (!letSystemHandle(event.code)) event.preventDefault(); return; }   // 不认识的键也拦掉，只放行双击
    event.preventDefault();
    this.cancelVoice?.();
    if (res === 'back' || res === 'done') { wx.navigateBack(); return; }   // 双击 / 完成 = 离开这一页
    if (res !== 'moved') this.openDetail(this.pickAt(res.move).id);
    this.draw();
  },
};
</script>

<page>
  <view class="{{padCls}}">
    <view class="{{pickerCls}}">
      <view class="ptop">
        <view class="voice-chip" ink:if="{{voiceModeHint}}">
          <text class="voice-chip-ic">{{voiceIcon}}</text>
          <text class="voice-chip-tx">{{voiceModeHint}}</text>
        </view>
        <text class="ptitle" ink:else>{{title}}</text>
          <view class="chips tabs">
      <view class="chipbox" ink:for="{{tabs}}" ink:key="i" data-i="{{item.i}}" bindtap="tapChip">
        <view class="ring" style="border-color: {{item.ring}}">
          <text class="chip" style="color: {{item.color}}; background-color: {{item.bg}}; border: 1px solid {{item.edge}}; font-weight: {{item.fw}}; opacity: {{item.opacity}}">{{item.text}}</text>
        </view>
      </view>
        </view>
      </view>
      <view class="gap" style="height: 2px"></view>
      <view class="chips filters">
      <view class="chipbox" ink:for="{{filters}}" ink:key="i" data-i="{{item.i}}" bindtap="tapChip">
        <view class="ring" style="border-color: {{item.ring}}">
          <text class="chip" style="color: {{item.color}}; background-color: {{item.bg}}; border: 1px solid {{item.edge}}; font-weight: {{item.fw}}; opacity: {{item.opacity}}">{{item.text}}</text>
        </view>
      </view>
      </view>
      <view class="gap" style="height: 2px"></view>
      <view class="gap" style="height: {{bodyT}}px"></view>
      <view class="{{plistCls}}">
    <view class="list">
      <view ink:for="{{rows}}" ink:key="id" class="cell">
        <view class="gap" style="height: {{item.mt}}px"></view>
        <view class="row" style="height: {{item.h}}px; color: {{item.color}}" data-i="{{item.i}}" bindtap="tapRow">
          <view class="band" style="height: {{item.h}}px; background-color: {{item.bandColor}}" ink:if="{{item.hasBand}}"></view>
          <view class="bar-l" ink:if="{{item.bar}}"></view>
          <view class="pad"></view>
          <text class="ic" style="font-size: {{item.is}}px">{{item.icon}}</text>
          <view class="sp"></view>
          <text class="tx" style="font-size: {{item.fs}}px; line-height: {{item.lh}}px; width: {{item.tw}}px">{{item.text}}</text>
          <view class="mt" style="width: {{item.mw}}px" ink:if="{{item.hasMeta}}">
            <text class="mx" style="font-size: {{item.ms}}px; line-height: {{item.mlh}}px; font-weight: {{item.mfw}}">{{item.meta}}</text>
          </view>
          <view class="pad"></view>
        </view>
      </view>
    </view>

    <!-- 详情块：这一层下面的每个动作，只给人看、不能选中（小陈 2026-12-08：字要小，是详情，别抢上面选项的注意力） -->
      </view>
      <view class="{{gridCls}}">
        <view class="crow">
        <view class="{{c1.cls}}" data-n="1" bindtap="tapCard" style="border: 1px solid {{c1.edge}}; background-color: {{c1.bg}}">
          <view class="card-art"><view class="thumb" style="{{c1.thumb}}"></view></view>
          <text class="card-name" style="color: {{c1.color}}">{{c1.name}}</text>
          <view class="card-badge" ink:if="{{c1.chosen}}"><text class="card-badge-text">已选</text></view>
        </view>
        <view class="{{c2.cls}}" data-n="2" bindtap="tapCard" style="border: 1px solid {{c2.edge}}; background-color: {{c2.bg}}">
          <view class="card-art"><view class="thumb" style="{{c2.thumb}}"></view></view>
          <text class="card-name" style="color: {{c2.color}}">{{c2.name}}</text>
          <view class="card-badge" ink:if="{{c2.chosen}}"><text class="card-badge-text">已选</text></view>
        </view>
        <view class="{{c3.cls}}" data-n="3" bindtap="tapCard" style="border: 1px solid {{c3.edge}}; background-color: {{c3.bg}}">
          <view class="card-art"><view class="thumb" style="{{c3.thumb}}"></view></view>
          <text class="card-name" style="color: {{c3.color}}">{{c3.name}}</text>
          <view class="card-badge" ink:if="{{c3.chosen}}"><text class="card-badge-text">已选</text></view>
        </view>
        </view>
        <view class="gap" style="height: 4px"></view>
        <view class="crow">
        <view class="{{c4.cls}}" data-n="4" bindtap="tapCard" style="border: 1px solid {{c4.edge}}; background-color: {{c4.bg}}">
          <view class="card-art"><view class="thumb" style="{{c4.thumb}}"></view></view>
          <text class="card-name" style="color: {{c4.color}}">{{c4.name}}</text>
          <view class="card-badge" ink:if="{{c4.chosen}}"><text class="card-badge-text">已选</text></view>
        </view>
        <view class="{{c5.cls}}" data-n="5" bindtap="tapCard" style="border: 1px solid {{c5.edge}}; background-color: {{c5.bg}}">
          <view class="card-art"><view class="thumb" style="{{c5.thumb}}"></view></view>
          <text class="card-name" style="color: {{c5.color}}">{{c5.name}}</text>
          <view class="card-badge" ink:if="{{c5.chosen}}"><text class="card-badge-text">已选</text></view>
        </view>
        <view class="{{c6.cls}}" data-n="6" bindtap="tapCard" style="border: 1px solid {{c6.edge}}; background-color: {{c6.bg}}">
          <view class="card-art"><view class="thumb" style="{{c6.thumb}}"></view></view>
          <text class="card-name" style="color: {{c6.color}}">{{c6.name}}</text>
          <view class="card-badge" ink:if="{{c6.chosen}}"><text class="card-badge-text">已选</text></view>
        </view>
        </view>
      </view>
      <view class="gap" style="height: {{bodyB}}px"></view>
      <view class="gap" style="height: 2px"></view>
      <view class="pfoot">
        <text class="pcount">{{count}}</text>
        <view class="chips pnav">
      <view class="chipbox" bindtap="tapPickerPrev">
        <view class="ring" style="border-color: {{pagePrev.ring}}">
          <text class="chip" style="color: {{pagePrev.color}}; background-color: {{pagePrev.bg}}; border: 1px solid {{pagePrev.edge}}; font-weight: {{pagePrev.fw}}; opacity: {{pagePrev.opacity}}">上一页</text>
        </view>
      </view>
      <view class="chipbox" bindtap="tapPickerNext">
        <view class="ring" style="border-color: {{pageNext.ring}}">
          <text class="chip" style="color: {{pageNext.color}}; background-color: {{pageNext.bg}}; border: 1px solid {{pageNext.edge}}; font-weight: {{pageNext.fw}}; opacity: {{pageNext.opacity}}">下一页</text>
        </view>
      </view>
      <view class="chipbox" bindtap="tapDone">
        <view class="ring" style="border-color: {{done.ring}}">
          <text class="chip" style="color: {{done.color}}; background-color: {{done.bg}}; border: 1px solid {{done.edge}}; font-weight: {{done.fw}}; opacity: {{done.opacity}}">完成</text>
        </view>
      </view>
        </view>
      </view>
    </view>

    <view class="{{detailCls}}">
    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapT}}px"></view>

    <view class="hero">
      <text class="name" style="font-size: {{nameSize}}px; line-height: {{nameH}}px">{{name}}</text>
      <view class="gap" style="height: 4px" ink:if="{{hasContext}}"></view>
      <text class="context" ink:if="{{hasContext}}">{{context}}</text>
    </view>

    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapB}}px"></view>
    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapB}}px"></view>      <view class="artrow"><view class="{{spriteCls}}" style="{{spriteStyle}}"></view></view>
      <view class="gap" style="height: 8px"></view>
      <text class="cue">{{cue}}</text>
      <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="list">
      <view ink:for="{{rows}}" ink:key="id" class="cell">
        <view class="gap" style="height: {{item.mt}}px"></view>
        <view class="row" style="height: {{item.h}}px; color: {{item.color}}" data-i="{{item.i}}" bindtap="tapRow">
          <view class="band" style="height: {{item.h}}px; background-color: {{item.bandColor}}" ink:if="{{item.hasBand}}"></view>
          <view class="bar-l" ink:if="{{item.bar}}"></view>
          <view class="pad"></view>
          <text class="ic" style="font-size: {{item.is}}px">{{item.icon}}</text>
          <view class="sp"></view>
          <text class="tx" style="font-size: {{item.fs}}px; line-height: {{item.lh}}px; width: {{item.tw}}px">{{item.text}}</text>
          <view class="mt" style="width: {{item.mw}}px" ink:if="{{item.hasMeta}}">
            <text class="mx" style="font-size: {{item.ms}}px; line-height: {{item.mlh}}px; font-weight: {{item.mfw}}">{{item.meta}}</text>
          </view>
          <view class="pad"></view>
        </view>
      </view>
    </view>

    <!-- 详情块：这一层下面的每个动作，只给人看、不能选中（小陈 2026-12-08：字要小，是详情，别抢上面选项的注意力） -->
    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapF}}px"></view>

    <text class="foot">{{hint}}</text>
    </view>
  </view>
</page>
<style>

/* 列表页的视觉语言，照 HTML 原型在 480 × 352 上量的尺寸（2026-12-09）。首页、训练记录、AI 排课、排课页、动作库共用这一套写法。
   颜色：亮 #40FF5E、灰 #8FC397、更淡的提示 #72A47A、亮底上的深字 #002008；选中的底 #112514、主操作的底 #0E2811。
   平台事实（真实运行时里试过的，2026-12-09）：
   - 尺寸都用 px（官方定义：画布宽度变化时 px 会自动缩放；rpx 是屏幕宽的 1/750，不是 1/480）；高度都给整数。
   - 颜色和字号写在行的内联样式里，会继承给里面的图标和文字；高度 100% 的竖条和底色层能撑满一行。
   - 竖排容器要写 align-items: stretch 才撑满；内容只要比一屏高出一点，第一块留白就会被压扁，所以每块都写 flex-shrink: 0。 */
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; box-sizing: border-box; padding: 15px 19px 13px; background-color: #000; }
.bar { display: flex; flex-direction: row; justify-content: space-between; align-items: center; width: 100%; height: 23px; flex-shrink: 0; }
/* 顶栏左边是这一层是什么，右边是选中第几行。汉字用细体，数字和字母用打包的等宽粗体（原型里就是这样） */
.tag { display: block; font-family: 'Rokidgym Mono', sans-serif; font-size: 12px; line-height: 23px; color: #8FC397; }
.acts { display: flex; flex-direction: row; align-items: center; justify-content: flex-end; }
.pos, .tap { display: block; font-family: 'Rokidgym Mono', sans-serif; font-size: 12px; line-height: 23px; font-weight: bold; color: #8FC397; }
.tap { width: 22px; text-align: center; }              /* 列表比一屏长时手机的翻页 ‹ › */
.gap { display: block; width: 100%; flex-shrink: 0; }
.hero { display: flex; flex-direction: column; align-items: flex-start; width: 100%; flex-shrink: 0; }
.name { display: block; width: 100%; font-weight: bold; color: #40FF5E; }
.context { display: block; width: 100%; font-size: 13px; line-height: 20px; color: #8FC397; }
.list { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.cell { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
/* 一行：左边 2（选中的亮竖条）+ 留白 7 + 图标 22 + 间隔 9 + 名字 + 右栏 + 留白 7 = 442，正好是去掉左右留白的宽度 */
.row { position: relative; display: flex; flex-direction: row; align-items: center; width: 100%; flex-shrink: 0; }
.band { position: absolute; left: 2px; top: 0; width: 440px; }
.bar-l, .pad, .sp { display: block; height: 100%; flex-shrink: 0; }
.bar-l { width: 2px; background-color: #40FF5E; }
.pad { width: 7px; }
.sp { width: 9px; }
.ic { display: block; width: 22px; flex-shrink: 0; font-family: 'Rokidgym Icons'; line-height: 18px; text-align: center; }
.tx { display: block; flex-shrink: 0; font-weight: bold; white-space: nowrap; overflow: hidden; }   /* 行高按字号内联给（小于字号会把字裁掉） */
.mt { display: flex; flex-direction: column; align-items: flex-end; justify-content: center; height: 100%; flex-shrink: 0; }
.mx { display: block; width: 100%; text-align: right; }   /* 行高按字号内联给 */
/* 详情块（选项下面只给人看的每个动作）：一行名字 + 右栏，下面一根细线 */
.info { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.fact { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.fact-row { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 28px; flex-shrink: 0; }
.fact-t, .fact-m { display: block; font-size: 13px; line-height: 28px; color: #8FC397; flex-shrink: 0; }
.fact-m { text-align: right; }
.fact-line { display: block; width: 100%; height: 1px; background-color: #25412A; }
.foot { display: block; width: 100%; height: 20px; font-size: 12px; line-height: 20px; color: #72A47A; flex-shrink: 0; }
/* 动作库页自己的部分：双视图（名称 / 视图）和动作详情。写在列表样式后面，隐藏规则更要靠后 */
.root.tight { padding: 10px 19px; }                                 /* 这一页上下留白 10（原型里这两屏的数） */
.picker, .detail { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.cue { display: block; width: 100%; font-size: 13px; line-height: 20px; color: #8FC397; flex-shrink: 0; }
/* 示范小人：动作详情里用的是缩小版——元素 110 高，整张雪碧图（32 帧单行 6400）连帧一起缩到 3520 × 110，所以每一帧正好 110。
   动起来靠按动画周期命名的样式名（sprite-s-周期），在下面标记区间里，由 tools/gen_moves.py 生成；尺寸和 background-size 写在这里 */
.artrow { display: flex; flex-direction: row; align-items: center; justify-content: center; width: 100%; height: 110px; flex-shrink: 0; }
.sprite { width: 110px; height: 110px; background-size: 3520px 110px; background-repeat: no-repeat; background-position: 0 0; }
/* 双视图：标题和两种看法一行，类别一行，中间是列表或图墙，最下面是数量和翻页 */
.ptop { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 30px; flex-shrink: 0; }
.ptitle { display: block; font-size: 19px; line-height: 26px; font-weight: bold; color: #40FF5E; }
.voice-chip { display: flex; flex-direction: row; align-items: center; height: 21px; padding: 0 8px; background-color: #40FF5E; border-radius: 2px; max-width: 300px; overflow: hidden; }
.voice-chip-ic { display: block; font-family: 'Rokidgym Icons', sans-serif; font-size: 14px; line-height: 21px; color: #002008; margin-right: 6px; }
.voice-chip-tx { display: block; font-size: 12px; line-height: 21px; font-weight: bold; color: #002008; white-space: nowrap; }
.chips { display: flex; flex-direction: row; align-items: center; width: 100%; height: 30px; flex-shrink: 0; }
.tabs { width: 96px; justify-content: flex-end; }
.pnav { width: 160px; justify-content: flex-end; }
/* 小标签外面留 2 像素：焦点在这一项上时那里出现一圈亮框（原型是 outline），不占别的地方 */
.chipbox { padding: 2px; flex-shrink: 0; }
.ring { display: flex; flex-direction: row; align-items: center; padding: 1px; border: 1px solid #000; border-radius: 6px; }
.chip { display: block; padding: 3px 7px; font-size: 12px; line-height: 18px; border-radius: 4px; text-align: center; }
.plist { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.grid { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.crow { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 102px; flex-shrink: 0; }
/* 图墙的卡片 144 × 102：缩略图取雪碧图的第一帧（整张图一起缩小，元素 72，不用缩放），下面是名字，右上角有「已选」 */
.card { position: relative; display: flex; flex-direction: column; align-items: center; width: 144px; height: 102px; padding: 2px; box-sizing: border-box; border-radius: 5px;
  background-color: #081609; border: 1px solid #294F2E; }   /* 内联样式会盖掉这里的兜底色和边；兜底是为了模板 / 脚本万一没同步成一份，卡片也有东西可看 */
.card-art { width: 72px; height: 72px; margin-top: 5px; overflow: hidden; flex-shrink: 0; }
.thumb { width: 72px; height: 72px; background-repeat: no-repeat; }
.card-name { display: block; width: 136px; font-size: 12px; line-height: 14px; font-weight: bold; text-align: center; white-space: nowrap; overflow: hidden; color: #ABDAB1; }
.card-badge { position: absolute; right: 3px; top: 3px; padding: 2px 3px; background-color: #17331B; border-radius: 3px; }
.card-badge-text { display: block; font-size: 10px; line-height: 11px; color: #40FF5E; }
.pfoot { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 30px; flex-shrink: 0; }
.pcount { display: block; font-size: 12px; line-height: 18px; color: #8FC397; }
/* 隐藏规则：一定写在各画面规则的后面 */
.picker.hidden, .detail.hidden, .plist.hidden, .grid.hidden, .card.hidden { display: none; }
/* SPRITE-CSS-BEGIN */
.sprite.hidden { display: none; }
.sprite-800 { width: 200px; height: 200px; animation: play-800 800ms steps(32) infinite; }
@keyframes play-800 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-800 { animation: play-s-800 800ms steps(32) infinite; }
@keyframes play-s-800 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-1280 { width: 200px; height: 200px; animation: play-1280 1280ms steps(32) infinite; }
@keyframes play-1280 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-1280 { animation: play-s-1280 1280ms steps(32) infinite; }
@keyframes play-s-1280 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-1300 { width: 200px; height: 200px; animation: play-1300 1300ms steps(32) infinite; }
@keyframes play-1300 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-1300 { animation: play-s-1300 1300ms steps(32) infinite; }
@keyframes play-s-1300 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-1400 { width: 200px; height: 200px; animation: play-1400 1400ms steps(32) infinite; }
@keyframes play-1400 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-1400 { animation: play-s-1400 1400ms steps(32) infinite; }
@keyframes play-s-1400 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-1600 { width: 200px; height: 200px; animation: play-1600 1600ms steps(32) infinite; }
@keyframes play-1600 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-1600 { animation: play-s-1600 1600ms steps(32) infinite; }
@keyframes play-s-1600 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-2000 { width: 200px; height: 200px; animation: play-2000 2000ms steps(32) infinite; }
@keyframes play-2000 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-2000 { animation: play-s-2000 2000ms steps(32) infinite; }
@keyframes play-s-2000 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-2080 { width: 200px; height: 200px; animation: play-2080 2080ms steps(32) infinite; }
@keyframes play-2080 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-2080 { animation: play-s-2080 2080ms steps(32) infinite; }
@keyframes play-s-2080 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-2200 { width: 200px; height: 200px; animation: play-2200 2200ms steps(32) infinite; }
@keyframes play-2200 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-2200 { animation: play-s-2200 2200ms steps(32) infinite; }
@keyframes play-s-2200 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-2240 { width: 200px; height: 200px; animation: play-2240 2240ms steps(32) infinite; }
@keyframes play-2240 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-2240 { animation: play-s-2240 2240ms steps(32) infinite; }
@keyframes play-s-2240 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-2267 { width: 200px; height: 200px; animation: play-2267 2267ms steps(32) infinite; }
@keyframes play-2267 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-2267 { animation: play-s-2267 2267ms steps(32) infinite; }
@keyframes play-s-2267 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-2400 { width: 200px; height: 200px; animation: play-2400 2400ms steps(32) infinite; }
@keyframes play-2400 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-2400 { animation: play-s-2400 2400ms steps(32) infinite; }
@keyframes play-s-2400 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
.sprite-2480 { width: 200px; height: 200px; animation: play-2480 2480ms steps(32) infinite; }
@keyframes play-2480 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-s-2480 { animation: play-s-2480 2480ms steps(32) infinite; }
@keyframes play-s-2480 { from { background-position: 0 0; } to { background-position: -3520px 0; } }
/* SPRITE-CSS-END */
</style>
