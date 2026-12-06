<script def>
{
  "navigationBarTitleText": "跟练中"
}
</script>

<script setup>
import { defaultPlan } from '../../rules/builtin-plans.js';
import { MOVES } from '../../data/moves.js';
import { createSession, trainKey } from '../../rules/session.js';
import { trainView } from '../../rules/train-view.js';
import { speak, stop } from '../../platform/speech.js';
import { currentPlan } from '../../platform/appstate.js';
import { loadMemory, saveMemory, saveRecord } from '../../platform/storage.js';
import { bump, skipSignal } from '../../rules/memory.js';
import { makeRecord, summary } from '../../rules/record.js';

// 跟练页：三个位置固定。第一行「现在的事  ▶暂停  ◀退出」，休息时在它下面多一行下一个动作的发力要点；
// 中间是最大的倒计时（上方小字写明是训练还是休息）加右边的示范动画；最后一行是暗的进度，右边是「跳过」「倒退」。
// 三个操作（决策在 rules/session.js 的 trainKey）：单击暂停/继续，向前滑跳过，向后滑倒退，双击退出。手机上点对应的文字。
// 语音是主角：会话给什么口令就念什么。屏幕只负责被扫一眼。
// 训练记录：一组一结束就存一次（同一次跟练覆盖同一条），退出和练完时再存最后一次。一组都没结束过就不留记录。
// 练完的那一屏不显示倒计时，换成三行小结：做满几组、用时、训练重点。
export default {
  data: { title: '', toggleText: '', showToggle: true, showExit: true, showTimer: true, phaseLabel: '', timerText: '', metaText: '',
    showCue: false, cueText: '', showNav: true, spriteCls: 'sprite hidden', spriteStyle: '',
    showSummary: false, sumSets: '', sumTime: '', sumFocus: '', showFocus: false },

  onLoad() {
    this.plan = currentPlan() || defaultPlan();      // 首页进到第四层单击的那套；直接打开本页时用出厂自带的「全身入门」
    this.session = createSession(this.plan, { moves: MOVES });
    this.at = Date.now();                                             // 开练时刻，也是这次训练记录的标识
    this.kept = '';                                                   // 上一次存下的记录是什么样，没变就不重复存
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
  onUnload() { this.keep(true); if (this.timer && typeof clearInterval === 'function') clearInterval(this.timer); this.timer = null; stop(); },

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

  apply() {
    const snap = this.session.snapshot();
    this.keep(false);
    this.setData(trainView(snap, this.plan, snap.done && this.record ? summary(this.record) : null));
  },

  // 训练记录：每组的结果变了就存一次；last 是退出或卸载时的最后一次，用时变了也存。一组都没结束过时没有记录，什么都不存
  keep(last) {
    this.record = makeRecord(this.at, this.plan, MOVES, this.session.outcome());
    if (!this.record) return;
    const mark = this.record.results.join() + this.record.finished + (last ? this.record.seconds : '');
    if (mark === this.kept) return;
    this.kept = mark;
    saveRecord(this.record);
  },

  // 四个动作，镜腿键和手机点按走同一套（决策在 rules/session.js 的 trainKey，看会话处在什么状态）
  toggle() { this.say(this.session.state.paused ? this.session.resume() : this.session.pause()); },   // 单击：暂停 / 继续
  skip() { this.say(this.session.skip()); },                                                          // 向前滑：跳过这一组，或跳过休息
  back() { this.say(this.session.back()); },                                                          // 向后滑：回到上一组重做
  exit() { this.keep(true); wx.navigateBack(); },                                                     // 双击，或做完之后的「返回」。走之前把训练记录存最后一次

  act(code) {
    const a = trainKey(this.session.state, code);
    if (a === 'skip') {                                               // 偏好记忆：训练中跳过一组，这个动作扣一分（跳过休息不算）
      const slug = skipSignal(this.session.snapshot());
      if (slug) saveMemory(bump(loadMemory(), slug, -1, Date.now()));
    }
    if (a === 'toggle') this.toggle();
    else if (a === 'skip') this.skip();
    else if (a === 'back') this.back();
    else if (a === 'exit') this.exit();
    return a;
  },

  // 手机：点第一行的「▶暂停」「◀退出」，点最后一行的「跳过」「倒退」。点了做对应操作该做的事
  tapToggle() { this.act('Enter'); },
  tapExit() { this.exit(); },
  tapSkip() { this.act('ArrowUp'); },
  tapBack() { this.act('ArrowDown'); },

  onKeyUp(event) {
    const a = trainKey(this.session.state, event.code);
    if (!a) return;                                // 不处理的键不拦
    event.preventDefault();
    this.act(event.code);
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

    <text class="cue" ink:if="{{showCue}}">{{cueText}}</text>

    <view class="sum" ink:if="{{showSummary}}">
      <text class="sumline">{{sumSets}}</text>
      <text class="sumline">{{sumTime}}</text>
      <text class="sumline" ink:if="{{showFocus}}">{{sumFocus}}</text>
    </view>

    <view class="mid">
      <view class="mid-left">
        <text class="phase" ink:if="{{showTimer}}">{{phaseLabel}}</text>
        <text class="timer" ink:if="{{showTimer}}">{{timerText}}</text>
      </view>
      <view class="{{spriteCls}}" style="{{spriteStyle}}"></view>
    </view>

    <view class="foot">
      <text class="meta">{{metaText}}</text>
      <view class="nav" ink:if="{{showNav}}">
        <view class="navtap" bindtap="tapSkip"><text class="navtxt">跳过 ›</text></view>
        <view class="navtap" bindtap="tapBack"><text class="navtxt">‹ 倒退</text></view>
      </view>
    </view>
  </view>
</page>

<style>
/* 三个亮度：倒计时、「训练 / 休息」和操作提示全亮；动作名和要点六成；进度三成五。
   字号：倒计时 48，「训练 / 休息」24 粗体，动作名 22，操作 20，要点 18，进度和跳过倒退 14。
   平台事实（2026-12-02 模拟器实测）：竖排的弹性容器默认把子元素「按内容收缩、水平居中」。
   所以每个竖排容器都显式写 align-items: stretch，每个该占满一行的元素都显式写 width: 100%。 */
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 24px 24rpx 20px; box-sizing: border-box; background: #000; color: #40FF5E; }   /* 横向用 rpx：屏幕宽 = 480rpx，全彩眼镜 448 宽时自动缩小 */
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: center; width: 100%; }
.title { display: block; font-size: 22px; line-height: 30px; opacity: 0.6; }   /* 动作名：比原来小一点 */
.acts { display: flex; flex-direction: row; }
.tap { margin-left: 16rpx; padding: 6px 0; }
.act { display: block; font-size: 20px; line-height: 24px; }
/* 中间一排：左边倒计时（固定宽度），右边示范动画。动画隐藏时左边位置不变 */
.mid { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: row; align-items: center; justify-content: space-between; }
.mid-left { display: flex; flex-direction: column; align-items: flex-start; width: 200rpx; }   /* 倒计时一栏 200rpx + 动画 200px，在 448 宽的全彩眼镜上也放得下 */
/* 「训练」「休息」是当前状态的标题：大、亮、粗。小陈 2026-12-02 要求比原来更显眼 */
.phase { display: block; font-size: 24px; line-height: 30px; font-weight: bold; }
.timer { display: block; font-size: 48px; line-height: 56px; font-weight: bold; }
.cue { display: block; width: 100%; font-size: 18px; line-height: 24px; opacity: 0.6; margin-top: 4px; }   /* 休息时才显示：下一个动作的发力要点 */
/* 练完的三行小结：主要内容，全亮，22 号字 */
.sum { display: flex; flex-direction: column; align-items: stretch; width: 100%; margin-top: 12px; }
.sumline { display: block; width: 100%; font-size: 22px; line-height: 40px; }
.foot { display: flex; flex-direction: row; justify-content: space-between; align-items: center; width: 100%; }
.meta { display: block; font-size: 14px; line-height: 20px; opacity: 0.35; }
.nav { display: flex; flex-direction: row; }
.navtap { margin-left: 16rpx; padding: 6px 0; }
.navtxt { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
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
