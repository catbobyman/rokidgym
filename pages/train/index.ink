<script def>
{
  "navigationBarTitleText": "跟练中"
}
</script>

<script setup>
import { PLANS } from '../../data/plans.js';
import { MOVES } from '../../data/moves.js';
import { createSession, trainKey } from '../../rules/session.js';
import { trainView } from '../../rules/train-view.js';
import { speak, stop } from '../../platform/speech.js';
import { currentPlan } from '../../platform/appstate.js';

// 跟练页：三个位置固定。第一行「现在的事  ▶操作  ◀退出」，中间是最大的倒计时（上方小字写明是训练还是休息）加右边的示范动画，
// 最后一行是暗的进度。四个状态都占这三个位置，人记住一次位置就够。
// 语音是主角：会话给什么口令就念什么。屏幕只负责被扫一眼，训练中不显示发力要点。
// 眼镜：单击暂停/继续，双击回首页。手机：点第一行的 ▶暂停 ◀退出。
export default {
  data: { title: '', toggleText: '', showToggle: true, showExit: true, showTimer: true, phaseLabel: '', timerText: '', metaText: '',
    spriteCls: 'sprite hidden', spriteStyle: '' },

  onLoad() {
    this.plan = currentPlan() || PLANS[0];          // 首页点「开始」时存下的方案；直接打开本页时用第一套内置方案
    this.session = createSession(this.plan, { moves: MOVES });
    this.hidden = false;
    this.apply();
    this.say(this.session.start());
    this.startTimer();
  },

  // 定时器只启动一次，之后一直跑到页面卸载。2026-12-02 模拟器实测：这个写法倒计时正常。
  // 之前两版动过它，都停在第一秒：一版只在 onShow 里启动；一版先 clearInterval 再 setInterval，还在 onHide 里清掉。
  // 具体是哪一样出的问题没有定位到，所以这三样都不用：第一个 setInterval 之前不调 clearInterval，onHide 不碰定时器。
  startTimer() {
    if (this.timer) return;
    this.timer = setInterval(() => this.say(this.session.tick()), 1000);
  },

  // 切走：只停语音。定时器照跑——文档说页面不可见时 setData 无效，跑了也没副作用；会话按真实时间补算，回来倒计时会追上
  onHide() { this.hidden = true; stop(); },
  // 回来：恢复语音
  onShow() { this.hidden = false; },
  // 首次显示完会触发一次（平台文档：onLoad → onShow → onReady）。万一 onShow 被意外抢在前面，这里兜底把语音恢复
  onReady() { this.hidden = false; },
  onUnload() { if (this.timer && typeof clearInterval === 'function') clearInterval(this.timer); this.timer = null; stop(); },

  // 会话给的事件 → 语音 + 刷新屏幕
  say(events) {
    for (const e of events) {
      if (this.hidden) break;                                   // 看不见的时候不播，免得回来积压一堆语音
      if (e.type === 'count') speak(e.text, true);              // 读数：插到队首先播
      else if (e.type === 'announce') speak(e.text);             // 预告：排队
      else if (e.type === 'pause') { stop(); speak('已暂停', true); }
      else if (e.type === 'resume') speak('继续', true);
    }
    this.apply();
  },

  apply() { this.setData(trainView(this.session.snapshot(), this.plan)); },

  toggle() { this.say(this.session.state.paused ? this.session.resume() : this.session.pause()); },
  exit() { wx.navigateBack(); },

  // 手机：点第一行右边的两个提示
  tapToggle() { this.toggle(); },
  tapExit() { this.exit(); },

  onKeyUp(event) {
    const act = trainKey(event.code);              // 单击 = 暂停/继续，双击 = 退出；其余键不处理也不拦
    if (!act) return;
    event.preventDefault();
    if (act === 'toggle') this.toggle(); else this.exit();
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr">
      <text class="title">{{title}}</text>
      <view class="acts">
        <view class="tap" ink:if="{{showToggle}}" bindtap="tapToggle"><text class="act">▶{{toggleText}}</text></view>
        <view class="tap" ink:if="{{showExit}}" bindtap="tapExit"><text class="act">◀退出</text></view>
      </view>
    </view>

    <view class="mid">
      <view class="mid-left">
        <text class="phase" ink:if="{{showTimer}}">{{phaseLabel}}</text>
        <text class="timer" ink:if="{{showTimer}}">{{timerText}}</text>
      </view>
      <view class="{{spriteCls}}" style="{{spriteStyle}}"></view>
    </view>

    <text class="meta">{{metaText}}</text>
  </view>
</page>

<style>
/* 三个亮度：倒计时和操作提示全亮；动作名六成；标签和进度三成五。字号：倒计时 48，动作名 24，操作 20，标签 14。
   平台事实（2026-12-02 模拟器实测）：竖排的弹性容器默认把子元素「按内容收缩、水平居中」。
   所以每个竖排容器都显式写 align-items: stretch，每个该占满一行的元素都显式写 width: 100%。 */
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 24px 24rpx 20px; box-sizing: border-box; background: #000; color: #40FF5E; }   /* 横向用 rpx：屏幕宽 = 480rpx，全彩眼镜 448 宽时自动缩小 */
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: center; width: 100%; }
.title { display: block; font-size: 24px; line-height: 32px; opacity: 0.6; }
.acts { display: flex; flex-direction: row; }
.tap { margin-left: 16rpx; padding: 6px 0; }
.act { display: block; font-size: 20px; line-height: 24px; }
/* 中间一排：左边倒计时（固定宽度），右边示范动画。动画隐藏时左边位置不变 */
.mid { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: row; align-items: center; justify-content: space-between; }
.mid-left { display: flex; flex-direction: column; align-items: flex-start; width: 200rpx; }   /* 倒计时一栏 200rpx + 动画 200px，在 448 宽的全彩眼镜上也放得下 */
.phase { display: block; font-size: 14px; line-height: 20px; opacity: 0.35; }
.timer { display: block; font-size: 48px; line-height: 56px; font-weight: bold; }
.meta { display: block; width: 100%; font-size: 14px; line-height: 20px; opacity: 0.35; }
/* 示范动画：元素尺寸等于素材一帧的原始尺寸（200），只用 background-position 逐帧挪。元素比帧小会每步错位，画面发抖 */
.sprite { width: 200px; height: 200px; background-repeat: no-repeat; background-position: 0 0; }
.sprite.hidden { display: none; }
/* SPRITE-CSS-BEGIN */
.sprite.hidden { display: none; }
.sprite-500 { width: 200px; height: 200px; animation: play-500 500ms steps(16) infinite; }
@keyframes play-500 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-600 { width: 200px; height: 200px; animation: play-600 600ms steps(16) infinite; }
@keyframes play-600 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-800 { width: 200px; height: 200px; animation: play-800 800ms steps(16) infinite; }
@keyframes play-800 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-900 { width: 200px; height: 200px; animation: play-900 900ms steps(16) infinite; }
@keyframes play-900 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-1100 { width: 200px; height: 200px; animation: play-1100 1100ms steps(16) infinite; }
@keyframes play-1100 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-1200 { width: 200px; height: 200px; animation: play-1200 1200ms steps(16) infinite; }
@keyframes play-1200 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-1300 { width: 200px; height: 200px; animation: play-1300 1300ms steps(16) infinite; }
@keyframes play-1300 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-1800 { width: 200px; height: 200px; animation: play-1800 1800ms steps(16) infinite; }
@keyframes play-1800 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-2000 { width: 200px; height: 200px; animation: play-2000 2000ms steps(16) infinite; }
@keyframes play-2000 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-2200 { width: 200px; height: 200px; animation: play-2200 2200ms steps(16) infinite; }
@keyframes play-2200 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-2300 { width: 200px; height: 200px; animation: play-2300 2300ms steps(16) infinite; }
@keyframes play-2300 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-2400 { width: 200px; height: 200px; animation: play-2400 2400ms steps(16) infinite; }
@keyframes play-2400 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-2700 { width: 200px; height: 200px; animation: play-2700 2700ms steps(16) infinite; }
@keyframes play-2700 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-2800 { width: 200px; height: 200px; animation: play-2800 2800ms steps(16) infinite; }
@keyframes play-2800 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-3000 { width: 200px; height: 200px; animation: play-3000 3000ms steps(16) infinite; }
@keyframes play-3000 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-3100 { width: 200px; height: 200px; animation: play-3100 3100ms steps(16) infinite; }
@keyframes play-3100 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-3200 { width: 200px; height: 200px; animation: play-3200 3200ms steps(16) infinite; }
@keyframes play-3200 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-3300 { width: 200px; height: 200px; animation: play-3300 3300ms steps(16) infinite; }
@keyframes play-3300 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-3600 { width: 200px; height: 200px; animation: play-3600 3600ms steps(16) infinite; }
@keyframes play-3600 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-3800 { width: 200px; height: 200px; animation: play-3800 3800ms steps(16) infinite; }
@keyframes play-3800 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-4200 { width: 200px; height: 200px; animation: play-4200 4200ms steps(16) infinite; }
@keyframes play-4200 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-5000 { width: 200px; height: 200px; animation: play-5000 5000ms steps(16) infinite; }
@keyframes play-5000 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-5400 { width: 200px; height: 200px; animation: play-5400 5400ms steps(16) infinite; }
@keyframes play-5400 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
/* SPRITE-CSS-END */
</style>
