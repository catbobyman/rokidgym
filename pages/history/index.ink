<script def>
{
  "navigationBarTitleText": "训练记录"
}
</script>

<script setup>
import { navigate } from '../navigate.js';
import { setCurrentPlan } from '../../platform/appstate.js';
import { loadRecords } from '../../platform/storage.js';
import { menuAction, screenView } from '../../rules/menu.js';
import { createHistoryMenu, repeatRecord } from '../../rules/history.js';
import { wakeOn, showVoicePage, hideVoicePage, exitAgent, voiceBack } from '../../platform/voice-page.js';
import { letSystemHandle, echoKey } from '../../rules/input.js';

// 行上的 go 写的是页面名，地址只在这里写
const PAGES = { train: '/pages/train/index', plan: '/pages/plan/index' };

// 训练记录页：一次跟练一条，新的在最上面；单击看一条，只有一行「再练一次」（照 HTML 原型）。
// 样子和首页是同一套（模板和样式以首页那份为母版）。
// 眼镜：向前滑下一行、向后滑上一行、单击进入、双击回上一层（第一层双击不拦，就是返回首页）。手机：点哪行进哪行，右上角 ‹ › 翻一屏。
export default {
  data: { voiceListening: false, tag: '', name: '', nameSize: 23, nameH: 27, context: '', hasContext: false, pos: '', rows: [], gapT: 0, gapB: 0, gapF: 0, prev: false, next: false, hint: '' },
  info: [],

  onLoad() { this.menu = createHistoryMenu(() => loadRecords()); },
  onShow() {
    showVoicePage(this, () => this.voiceContext(), (e) => this.voiceEffect(e));
    this.menu.select(this.menu.sel()); this.refresh();
  },

  selectedAt() { const [at] = this.menu.path(); return at === undefined ? undefined : Number(at); },
  voiceContext() {
    const selectedAt = this.selectedAt();
    const visiblePlan = selectedAt === undefined ? undefined : repeatRecord(loadRecords(), undefined, selectedAt).plan;
    return { page: 'history', selectedAt, visiblePlan };
  },
  voiceEffect(e) {
    if (e.type === 'route') return navigate(this, e);
    if (e.type === 'goto' && e.page === 'plan') { wx.navigateTo({ url: PAGES.plan }); return; }
    if (e.type !== 'screen') return false;
    if (e.target === 'begin') return this.selectedAt() === undefined ? '请先选一条记录。' : this.repeat();
    if (e.target === 'repeat') return this.repeat(e.index);
    if (e.target === 'exit') return exitAgent();
    if (e.target === 'back') { if (this.menu.back()) this.refresh(); else voiceBack(); return; }
    return false;
  },
  repeat(index) {
    const { plan, say } = repeatRecord(loadRecords(), index, this.selectedAt());
    if (!plan) return say;
    setCurrentPlan(plan);
    wx.navigateTo({ url: PAGES.train });
  },

  refresh() { this.setData(screenView(this.menu.level(), this.menu.sel(), true)); },

  // 进入选中的那一行。再练一次：记录里的方案去掉已经不在动作库的动作，还有动作才去跟练页
  enter() {
    const res = this.menu.enter();
    if (res && res.go === 'train') return this.repeat();
    this.refresh();
  },

  tapRow(e) { this.cancelVoice?.(); this.menu.select(Number(e.currentTarget.dataset.i)); this.enter(); },
  tapNext() { this.cancelVoice?.(); this.menu.page(1); this.refresh(); },
  tapPrev() { this.cancelVoice?.(); this.menu.page(-1); this.refresh(); },

  onHide() { hideVoicePage(this); },
  onUnload() { hideVoicePage(this); },
  onVoiceWakeup(event) { wakeOn(this, event); },

  onKeyUp(event) {
    if (echoKey(event)) { event.preventDefault(); return; }          // 松手补送的反方向键不算滑动
    const act = menuAction(event.code, this.menu.path());
    if (!act) { if (!letSystemHandle(event.code)) event.preventDefault(); return; }
    event.preventDefault();
    this.cancelVoice?.();
    if (act === 'enter') { this.enter(); return; }
    if (act === 'back') this.menu.back();
    else this.menu.move(act === 'next' ? 1 : -1);
    this.refresh();
  },
};
</script>

<page>
  <view class="root">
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
</style>
