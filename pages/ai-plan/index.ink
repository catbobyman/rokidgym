<script def>
{
  "navigationBarTitleText": "AI 排课"
}
</script>

<script setup>
import { navigate } from '../navigate.js';
import { loadMemory, saveMemory, loadRecords, loadPlans, savePlans } from '../../platform/storage.js';
import { setCurrentPlan, setOpenPath } from '../../platform/appstate.js';
import { menuAction } from '../../rules/menu.js';
import { createAiMenu } from '../../rules/ai-plan.js';
import { planOverview, overviewActions, overviewActionStyle, overviewButtonWidth } from '../../rules/plan-overview.js';
import { defaults, likesOf, notePick } from '../../rules/memory.js';
import { manualDraft, persist } from '../../rules/plan-edit.js';
import { wakeOn, showVoicePage, hideVoicePage, exitAgent, voiceBack } from '../../platform/voice-page.js';
import { letSystemHandle, echoKey } from '../../rules/input.js';

// 行上的 go 写的是页面名，地址只在这里写
const PAGES = { train: '/pages/train/index', plan: '/pages/plan/index' };

// AI 排课页，一页三层，样子和首页是同一套（照 HTML 原型在 480 × 352 上量的尺寸；模板和样式以首页那份为母版，tmp 之外别各页自己改）：
//   条件层：时长 / 部位 / 难度 / 器械 四行，最下面一行是主操作「排课」。一进来选中在第一行，不默认停在「排课」上。
//   值层：单击一个值 = 选它并回到条件层。
//   结果层：排课器按当前条件现算。最上面是主操作「开始跟练」，下面是「加入自拟方案」「先不练」，再往下是每个动作的详情块（只给人看、不能选中）。
//          概要列真实时长，排不满时在底栏说明。
// 「加入自拟方案」= 把排出来的这套存成一套个人方案，回到首页的自拟方案列表（和原型一致）。
// 唤醒后也可直接说训练需求。
// 眼镜：向前滑、向后滑移动选中，单击进入，双击回上一层；条件层的双击不拦，就是返回首页。
// 手机：点行进入。列表比一屏长时右上角有「‹ ›」，点一下翻一屏。不判断设备。
// 每一层显示什么、怎么排，在 rules/ai-plan.js 和 rules/planner.js；打开时的默认条件和好感度从偏好记忆和训练记录里来。
export default {
  data: { voiceListening: false, tag: '', name: '', nameSize: 23, nameH: 27, context: '', hasContext: false, pos: '', rows: [], gapT: 0, gapB: 0, gapF: 0, prev: false, next: false, hint: '',
    showOverview: false, overviewCls: 'root overview-root hidden', listCls: 'root', overviewName: '', overviewSummary: '', moveRows: [], moveCards: [], overviewRows: [], moreStyle: { w: 107, bg: '#0D2110', border: '#244B2A', color: '#8FC397' } },

  onLoad() {
    const mem = loadMemory(), records = loadRecords();
    this.kept = false;                                               // 这一套结果已经加入过自拟方案
    this.menu = createAiMenu({
      initial: defaults(mem, records, Date.now()),
      getMemory: loadMemory,
      likes: likesOf(mem, records),
      onPick: (pick) => saveMemory(notePick(loadMemory(), pick)),    // 在值层手选了难度、器械，记回记忆（记什么由 rules/memory.js 定）
      kept: () => this.kept,
    });
  },
  onShow() {
    showVoicePage(this, () => this.voiceContext(), (e) => this.voiceEffect(e));
    this.refresh();
  },

  voiceContext() {
    return { page: 'ai-plan', planConditions: { ...this.menu.cond() }, visiblePlan: this.menu.level().plan };
  },
  voiceEffect(e) {
    if (e.type === 'route') return navigate(this, e);
    if (e.type === 'goto' && e.page === 'plan') { wx.navigateTo({ url: PAGES.plan }); return; }
    if (e.type !== 'screen') return false;
    if (e.target === 'begin') return this.start(this.voiceContext().visiblePlan);
    if (e.target === 'exit') return exitAgent();
    if (e.target === 'back') { if (this.menu.back()) this.refresh(); else voiceBack(); return; }
    return false;
  },
  start(plan) {
    if (!plan?.blocks.length) return '请先排一套方案。';
    setCurrentPlan(plan);
    wx.navigateTo({ url: PAGES.train });
  },

  refresh() {
    const menu = this.menu;
    if (menu.zone() === 'rows') menu.select(menu.sel());            // 不抢走明细展开入口上的焦点
    const view = menu.draw();
    const plan = menu.level().plan;
    const moreCount = view.hasMore ? 1 : 0;
    const show = !!(plan && !view.inInfo);
    const overview = show
      ? { ...planOverview(plan), overviewCls: 'root overview-root', listCls: 'root hidden', overviewRows: overviewActions(view.rows, moreCount),
        moreStyle: overviewActionStyle(false, !!view.moreHot, overviewButtonWidth(view.rows.length + moreCount)) }
      : { showOverview: false, overviewCls: 'root overview-root hidden', listCls: 'root', moveRows: [], moveCards: [], overviewRows: [] };
    this.setData({ ...view, ...overview });
  },

  // 被叫醒：听一句话，交给对话那条路（platform/agent.js）。排出来的方案放上工作台，去排课页看和改
  onHide() { hideVoicePage(this); },
  onUnload() { hideVoicePage(this); },
  onVoiceWakeup(event) { wakeOn(this, event); },

  // 进入选中的那一行：选了一个值（菜单自己会回到条件层）、进了下一层、去跟练页、加入自拟方案，或者什么也不发生
  enter() {
    const res = this.menu.enter();
    if (!res || res === 'down' || res === 'picked') { this.refresh(); return; }
    if (res.go === 'train') return this.start(res.plan);
    if (res.go === 'keep') {
      if (!this.kept) {                                              // 存成一套个人方案：标识用下一个空着的「方案 N」，名字沿用排课器给的
        const plans = loadPlans();
        savePlans(persist(plans, Object.assign({}, res.plan, { id: manualDraft(null, plans).id })));
        this.kept = true;
      }
      this.refresh();                                            // 那一行改写成「已加入自拟方案」（从跟练页回来时看得到）
      setOpenPath(['plans', 'personal']);                           // 回首页直接打开自拟方案那一层，新方案就在列表里
      wx.navigateBack({delta:99});
      return;
    }
    if (res.go === 'back') { this.menu.back(); }                     // 先不练 / 返回改条件：回条件层
    this.refresh();
  },

  // 手机：点哪行就选中哪行并进入
  tapRow(e) { this.cancelVoice?.(); this.menu.select(Number(e.currentTarget.dataset.i)); this.enter(); },
  tapNext() { this.cancelVoice?.(); this.menu.page(1); this.refresh(); },
  tapPrev() { this.cancelVoice?.(); this.menu.page(-1); this.refresh(); },
  tapMore() { this.cancelVoice?.(); this.menu.more(); this.refresh(); },

  onKeyUp(event) {
    if (echoKey(event)) { event.preventDefault(); return; }          // 松手补送的反方向键不算滑动
    const menu = this.menu;
    const act = menuAction(event.code, menu.path());
    if (!act) { if (!letSystemHandle(event.code)) event.preventDefault(); return; }   // 不处理的键只放行双击（交给系统返回首页），别的拦掉
    event.preventDefault();
    this.cancelVoice?.();
    if (act === 'enter') { this.enter(); return; }
    if (act === 'back') menu.back();
    else menu.move(act === 'next' ? 1 : -1);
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
      <view class="overview-action" ink:if="{{hasMore}}" style="width: {{moreStyle.w}}px; background-color: {{moreStyle.bg}}; border-color: {{moreStyle.border}}" bindtap="tapMore">
        <text class="overview-label" style="color: {{moreStyle.color}}">明细</text>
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
<!--INFO-->
    <view class="gap" style="height: {{blockGap}}px" ink:if="{{hasInfo}}"></view>
    <view class="gap" style="height: 4px" ink:if="{{hasInfo}}"></view>
    <view class="info" ink:if="{{hasInfo}}">
      <view ink:for="{{info}}" ink:key="i" class="fact">
        <view class="fact-row" ink:if="{{item.more}}" bindtap="tapMore">
          <view class="more-band" ink:if="{{moreHot}}"></view>
          <text class="fact-open">{{item.text}}</text>
          <text class="fact-open">查看明细 ›</text>
        </view>
        <view class="fact-row" ink:else>
          <text class="fact-t">{{item.text}}</text>
          <text class="fact-m">{{item.meta}}</text>
        </view>
        <view class="fact-line"></view>
      </view>
    </view>
    <view class="gap" style="height: 4px" ink:if="{{hasInfo}}"></view>
<!--/INFO-->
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
.fact-row { position: relative; display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 28px; flex-shrink: 0; }
.more-band { position: absolute; left: 0; top: 0; width: 100%; height: 28px; background-color: #112514; }
.fact-open { display: block; font-size: 13px; line-height: 28px; color: #40FF5E; }
.fact-t, .fact-m { display: block; font-size: 13px; line-height: 28px; color: #8FC397; flex-shrink: 0; }
.fact-m { text-align: right; }
.fact-line { display: block; width: 100%; height: 1px; background-color: #25412A; }
.foot { display: block; width: 100%; height: 20px; font-size: 12px; line-height: 20px; color: #72A47A; flex-shrink: 0; }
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
