<script def>
{
  "navigationBarTitleText": "自己排"
}
</script>

<script setup>
import { navigate } from '../navigate.js';
import { currentDraft, setCurrentDraft, setCurrentPlan, takeDraftOverview } from '../../platform/appstate.js';
import { loadPlans, savePlans } from '../../platform/storage.js';
import { applyRhythm, createDraftMenu, draftKey, draftLevel, manualDraft, persist, refreshDraft, stepValue } from '../../rules/plan-edit.js';
import { screenView } from '../../rules/menu.js';
import { voiceOverviewKey, voiceOverviewState } from '../../rules/plan-overview.js';
import { wakeOn, showVoicePage, hideVoicePage, exitAgent, voiceBack } from '../../platform/voice-page.js';
import { letSystemHandle, echoKey } from '../../rules/input.js';

// 行上的 go 写的是页面名，地址只在这里写
const PAGES = { library: '/pages/library/index?pick=1' };

// 排课页（编辑方案），照 HTML 原型；样子和首页是同一套（模板和样式以首页那份为母版）。一层「编辑方案」——每个动作一行，右边是它的三个数；单击哪个动作就进那一层调它的数值；
// 下面是「选动作」（去动作库挑，挑完回来）、「整套节奏」（三个档，选一档先确认再整套套用），有动作时最下面是主操作「保存方案」。
// 调数值：进那一层后单击某一项开始调，前后滑加减，再单击确认；双击取消这次调整。
// 眼镜：向前滑下一行、向后滑上一行、单击进入、双击回上一层；第一层双击不拦，就是返回。手机：点哪行进哪行，调数值时点最下面那一排。
// 每一层显示什么在 rules/plan-edit.js 的 draftLevel，列表的机制在 rules/menu.js。
export default {
  data: { voiceListening: false, tag: '', name: '', nameSize: 23, nameH: 27, context: '', hasContext: false, pos: '', rows: [], gapT: 0, gapB: 0, gapF: 0, prev: false, next: false, hint: '',
    editing: false, valueText: '', showOverview: false, overviewCls: 'root overview-root hidden', listCls: 'root', overviewName: '', overviewSummary: '', moveRows: [], moveCards: [], overviewRows: [] },

  onLoad() { this.reload(); },
  reload() {
    const overview = takeDraftOverview();
    this.fromPicker = false;
    this.draft = currentDraft() || manualDraft(null, loadPlans());   // 首页「编辑方案」带着的那套；「自己排」进来的是一份空草稿，名字跳过已经用过的
    setCurrentDraft(this.draft);                                     // 去动作库选动作时改的就是它
    this.overview = overview && this.draft.blocks.length > 0;        // 仅新生成的语音方案先显示动作图览
    this.overviewSel = 0;
    this.editing = null;                                             // 正在调的那个数：{ index 第几段, field 哪一项, value 暂存的新值 }
    this.menu = createDraftMenu(() => draftLevel(this.menu.path(), this.draft, this.saved, this.editing));
  },
  // 这套方案是不是已经存过：打开时和每次回来时都问一遍（存过、又把动作删光的，才给「删除方案」）
  onShow() {
    showVoicePage(this, () => this.voiceContext(), (e) => {
      if (e.type === 'route') { setCurrentDraft(this.draft); return navigate(this, e); }
      if (e.type === 'goto' && e.page === 'train') { this.start(); return; }
      if (e.type === 'goto' && e.page === 'plan') { this.reload(); this.saved = loadPlans().some((p) => p.id === this.draft.id); this.refresh(e.hint); return; }
      if (e.type !== 'screen') return false;
      if (e.target === 'exit') return exitAgent();
      if (e.target === 'back') { if (this.editing || this.menu.path().length) this.back(); else voiceBack(); return; }
      return false;
    });
    this.saved = loadPlans().some((p) => p.id === this.draft.id);
    if (this.fromPicker) {                                           // 从动作库回来：选中停在「选动作」上，接着挑或往下走
      this.menu.select(this.menu.level().rows.findIndex((r) => r.id === 'add'));
      this.fromPicker = false;
    }
    this.refresh();
  },

  // 训练中换课会清空共享草稿。退回编辑页时，以本页显示的草稿为准。
  voiceContext() {
    return { page: 'plan', draft: this.draft, visiblePlan: this.draft.blocks.length ? this.draft : null };
  },

  // 这一层显示什么。正在调数值时，下面那一排（手机点的 − ＋ 取消 确认）跟着显示
  refresh(hint) {
    const menu = this.menu;
    menu.select(menu.sel());                                        // 行变少时，把选中拉回范围内
    const e = this.editing;
    const level = menu.level();
    if (hint && !this.draft.shortage) level.hint = hint;
    const base = Object.assign(screenView(Object.assign({}, level, { belowH: e ? 32 : 0 }), menu.sel(), true), {
      editing: !!e, valueText: e ? `${e.value} ${e.field === 'sets' ? '组' : '秒'}` : '',
    });
    if (this.overview && this.draft.blocks.length) {
      this.setData({ ...base, ...voiceOverviewState(this.draft, this.overviewSel), overviewCls: 'root overview-root', listCls: 'root hidden' });
      return;
    }
    this.setData({ ...base, showOverview: false, overviewCls: 'root overview-root hidden', listCls: 'root', moveRows: [], moveCards: [], overviewRows: [] });
  },

  // 执行动作图览的规则结果：开练 / 切回同一份草稿编辑 / 保存 / 退出 / 移动焦点
  runOverview(step) {
    this.overviewSel = step.sel;
    if (step.kind === 'start') { this.start(); return; }
    if (step.kind === 'edit') { this.overview = false; this.refresh(); return; }
    if (step.kind === 'save') { savePlans(persist(loadPlans(), this.draft)); this.exit(); return; }
    if (step.kind === 'exit') { this.exit(); return; }
    this.refresh();
  },

  // 进入选中的那一行
  enter() {
    const menu = this.menu;
    const res = menu.enter();
    if (res && res.pick) {                                           // 数值行：单击正在调的那一项 = 确认；单击别的项 = 换成调那一项
      if (this.editing && this.editing.field === res.pick.field && this.editing.index === res.pick.index) {
        this.confirm();
        return;
      } else this.editing = { index: res.pick.index, field: res.pick.field, value: this.draft.blocks[res.pick.index][res.pick.field] };
      this.refresh();
      return;
    }
    if (res && res.go === 'library') {
      setCurrentDraft(this.draft);                                // 跟练里换过一套时工作台可能已清空，选动作仍然改这一份
      this.fromPicker = true;
      wx.navigateTo({ url: PAGES.library });
      return;
    }
    if (res && res.go === 'apply') { applyRhythm(this.draft, res.rhythm); this.toEdit(); return; }
    if (res && res.go === 'save') { savePlans(persist(loadPlans(), this.draft)); this.exit(); return; }
    if (res && res.go === 'remove') { savePlans(persist(loadPlans(), Object.assign({}, this.draft, { blocks: [] }))); this.exit(); return; }
    if (res && res.go === 'back') menu.back();                      // 「取消」「返回」：回上一层
    this.refresh();
  },

  // 回上一层；第一层没有上一层就离开这一页。正在调数值时双击 = 取消这次调整
  back() {
    if (this.editing) { this.editing = null; this.refresh(); return; }
    if (this.menu.back()) this.refresh();
    else this.exit();
  },

  // 开练手上这一套（说「开始」）。这一页上没有对应的行：用手开练是回首页「开始跟练」里选
  start() {
    setCurrentPlan(manualDraft(this.draft));
    wx.navigateTo({ url: '/pages/train/index' });
  },

  // 被叫醒：听一句话，交给对话那条路（platform/agent.js）。已经在工作台上了，新排的那份直接换上来，不用跳页；说开始就开练
  onHide() { hideVoicePage(this); },
  onUnload() { hideVoicePage(this); },
  onVoiceWakeup(event) { wakeOn(this, event); },
  toEdit() { while (this.menu.back()); this.refresh(); },           // 回到「编辑方案」那一层
  exit() { setCurrentDraft(null); wx.navigateBack(); },

  // 调数值：向前滑加一档，向后滑减一档
  adjust(d) { this.editing.value = stepValue(this.editing.field, this.editing.value, d); this.refresh(); },
  confirm() {
    const { index, field, value } = this.editing;
    this.draft.blocks[index][field] = value;
    refreshDraft(this.draft);
    this.editing = null;
    this.refresh();
  },

  tapRow(e) {
    this.cancelVoice?.();
    const i = Number(e.currentTarget.dataset.i);
    if (this.overview) { this.runOverview(voiceOverviewKey('enter', i)); return; }
    this.menu.select(i);
    this.enter();
  },
  tapNext() { this.cancelVoice?.(); this.menu.page(1); this.refresh(); },
  tapPrev() { this.cancelVoice?.(); this.menu.page(-1); this.refresh(); },
  tapLess() { this.cancelVoice?.(); if (this.editing) this.adjust(-1); },
  tapMore() { this.cancelVoice?.(); if (this.editing) this.adjust(1); },
  tapCancel() { this.cancelVoice?.(); if (this.editing) this.back(); },
  tapConfirm() { this.cancelVoice?.(); if (this.editing) this.confirm(); },

  onKeyUp(event) {
    if (echoKey(event)) { event.preventDefault(); return; }          // 松手补送的反方向键不算滑动
    const act = draftKey(event.code, this.menu.path(), !!this.editing);
    if (!act) { if (!letSystemHandle(event.code)) event.preventDefault(); return; }   // 不处理的键只放行双击（第一层的双击交给系统），别的拦掉
    event.preventDefault();
    this.cancelVoice?.();
    if (this.overview) { this.runOverview(voiceOverviewKey(act, this.overviewSel)); return; }
    if (act === 'enter') { this.enter(); return; }
    if (act === 'back' || act === 'cancel') { this.back(); return; }
    if (act === 'more' || act === 'less') { this.adjust(act === 'more' ? 1 : -1); return; }
    this.menu.move(act === 'next' ? 1 : -1);
    this.refresh();
  },
};
</script>

<page>
  <view class="{{overviewCls}}">
    <view class="bar">
      <view class="voice-chip" ink:if="{{voiceModeHint}}">
        <text class="voice-chip-ic">{{voiceIcon}}</text>
        <text class="voice-chip-tx">{{voiceModeHint}}</text>
      </view>
      <text class="tag" ink:else>{{tag}}</text>
      <text class="pos">{{pos}}</text>
    </view>
    <view class="overview">
      <view class="heading">
        <text class="ov-title">{{overviewName}}</text>
        <text class="ov-summary">{{overviewSummary}}</text>
      </view>
      <view class="board">
        <view ink:for="{{moveCards}}" ink:key="id" class="move-card" style="left: {{item.x}}px; top: {{item.y}}px; width: {{item.width}}px; height: {{item.height}}px">
          <text class="move-num">{{item.num}}</text>
          <image class="move-fig" ink:if="{{item.src}}" src="{{item.src}}" mode="aspectFit" style="width: {{item.figureW}}px; height: {{item.figureH}}px"></image>
          <text class="move-name" style="font-size: {{item.font}}px">{{item.name}}</text>
        </view>
      </view>
    </view>
    <view class="overview-actions">
      <view ink:for="{{overviewRows}}" ink:key="id" class="overview-action" style="width: {{item.w}}px; background-color: {{item.bg}}; border-color: {{item.border}}" data-i="{{item.i}}" bindtap="tapRow">
        <text class="overview-label" style="color: {{item.color}}">{{item.text}}</text>
      </view>
    </view>
  </view>
  <view class="{{listCls}}">
    <view class="bar">
      <view class="voice-chip" ink:if="{{voiceModeHint}}">
        <text class="voice-chip-ic">{{voiceIcon}}</text>
        <text class="voice-chip-tx">{{voiceModeHint}}</text>
      </view>
      <text class="tag" ink:else>{{tag}}</text>
      <view class="acts">
        <text class="pos">{{pos}}</text>
        <text class="tap" ink:if="{{prev}}" bindtap="tapPrev">‹</text>
        <text class="tap" ink:if="{{next}}" bindtap="tapNext">›</text>
      </view>
    </view>

    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapT}}px"></view>

    <view class="hero">
      <text class="name" style="font-size: {{nameSize}}px; line-height: {{nameH}}px">{{name}}</text>
      <view class="gap" style="height: 4px" ink:if="{{hasContext}}"></view>
      <text class="context" ink:if="{{hasContext}}">{{context}}</text>
    </view>

    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapB}}px"></view>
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
    <!-- 手机：调数值时点这一排加减（眼镜用前后滑），样子和跟练页的按钮一样 -->
    <view class="gap" style="height: 10px" ink:if="{{editing}}"></view>
    <view class="controls" ink:if="{{editing}}">
      <view class="ctl" bindtap="tapLess"><text class="ctl-tx">−</text></view>
      <view class="ctl" bindtap="tapMore"><text class="ctl-tx">＋</text></view>
      <view class="ctl mid"><text class="ctl-tx">{{valueText}}</text></view>
      <view class="ctl" bindtap="tapCancel"><text class="ctl-tx">取消</text></view>
      <view class="ctl" bindtap="tapConfirm"><text class="ctl-tx">确认</text></view>
    </view>
    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapF}}px"></view>

    <text class="foot">{{hint}}</text>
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
.voice-chip { display: flex; flex-direction: row; align-items: center; height: 21px; padding: 0 8px; background-color: #40FF5E; border-radius: 2px; max-width: 300px; overflow: hidden; }
.voice-chip-ic { display: block; font-family: 'Rokidgym Icons', sans-serif; font-size: 14px; line-height: 21px; color: #002008; margin-right: 6px; }
.voice-chip-tx { display: block; font-size: 12px; line-height: 21px; font-weight: bold; color: #002008; white-space: nowrap; }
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
/* 手机调数值的那一排：同样的浅底框，和跟练页的按钮一个做法 */
.controls { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 32px; flex-shrink: 0; }
.ctl { display: flex; flex-direction: row; align-items: center; justify-content: center; width: 80px; height: 32px; background-color: #0D2110; border: 1px solid #244B2A; border-radius: 4px; }
.ctl.mid { width: 90px; }
.ctl-tx { display: block; font-size: 13px; line-height: 15px; font-weight: bold; color: #40FF5E; text-align: center; }
.overview-root { padding: 8px 19px; }
.overview { display: flex; flex-direction: column; align-items: stretch; width: 442px; height: 280px; flex-shrink: 0; }
.heading { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 442px; height: 36px; flex-shrink: 0; }
.ov-title { display: block; font-size: 21px; line-height: 26px; font-weight: bold; color: #40FF5E; }
.ov-summary { display: block; font-size: 11px; line-height: 16px; color: #8FC397; }
.board { position: relative; display: block; width: 442px; height: 244px; flex-shrink: 0; }
.move-card { box-sizing: border-box; position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; background-color: #0D2110; border: 1px solid #244B2A; flex-shrink: 0; }
.move-fig { display: block; flex-shrink: 0; }
.move-num { display: block; position: absolute; left: 4px; top: 2px; font-family: 'Rokidgym Mono', sans-serif; font-size: 9px; line-height: 12px; color: #8FC397; }
.move-name { display: block; height: 17px; line-height: 17px; font-weight: bold; color: #40FF5E; white-space: nowrap; }
.overview-actions { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 442px; height: 30px; flex-shrink: 0; }
.overview-action { box-sizing: border-box; display: flex; flex-direction: row; align-items: center; justify-content: center; height: 28px; border: 1px solid #244B2A; border-radius: 4px; flex-shrink: 0; }
.overview-label { display: block; font-size: 12px; line-height: 20px; font-weight: bold; color: #8FC397; white-space: nowrap; }
.root.hidden { display: none; }
</style>
