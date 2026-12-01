<script def>
{
  "navigationBarTitleText": "跟练中"
}
</script>

<script setup>
import { PLANS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';
import { createSession } from '../../lib/session.js';

// 跟练页：卡片(动作名/倒计时/组进度/要点) + 雪碧图动画 + 语音播报 + 镜腿控制。
// 播报策略：announce 用队列顺序播，count(读数) 用 immediate 插队；暂停时 cancel 清空。
export default {
  data: {
    name: '', cue: '', remain: 0, phaseText: '', progress: '', spriteCls: '', spriteStyle: '',
    phase: 'work', paused: false, done: false, noSprite: false, hint: '单击 暂停/继续 · 双击 退出',
  },

  onLoad() {
    const plan = getApp().globalData.plan || PLANS[0];
    this.plan = plan;
    this.session = createSession(plan, { moves: MOVES });
    this.apply(this.session.snapshot());
    this.say(this.session.start());
    // 定时器由 onShow 启动（首次 onLoad→onShow 必触发，避免起两个定时器跑双倍速）
  },

  // 运行时要求：页面不可见时停掉可见期定时器；回来时重建（先清再设，幂等）
  startTimer() {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.say(this.session.tick()), 1000);
  },

  onHide() {
    clearInterval(this.timer); this.timer = null;
    speechSynthesis.cancel();                 // 切走时停播报，避免回来后积压的语音一起涌出
  },

  onShow() {
    if (!this.session) return;
    if (this.session.state.done) { this.setData({ hint: '训练完成 · 双击返回' }); return; }
    this.startTimer();
  },

  onUnload() {
    clearInterval(this.timer);
    this.timer = null;
    speechSynthesis.cancel();
  },

  // 事件 -> 语音
  say(events) {
    for (const e of events) {
      if (e.type === 'count') this.speak(e.text, true);   // 读秒用 immediate 插队，不入队列
      else if (e.type === 'announce') this.speak(e.text);
      else if (e.type === 'pause') { speechSynthesis.cancel(); this.speak('已暂停', true); }
      else if (e.type === 'resume') this.speak('继续', true);
    }
    this.apply(this.session.snapshot());
  },

  speak(text, immediate) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = 1.3;
    speechSynthesis.speak(u, immediate ? 'immediate' : 'enqueue');
  },

  apply(s) {
    const m = s.move;
    this.setData({
      name: m.name, cue: m.cue, remain: s.remain, phase: s.phase, paused: s.paused, done: s.done,
      phaseText: s.done ? '完成' : s.paused ? '已暂停' : s.phase === 'rest' ? '休息' : '训练中',
      progress: `${s.doneSets}/${s.total} 组`,
      noSprite: !m.hasSprite,
      spriteCls: m.hasSprite ? 'sprite sprite-' + m.cycleMs : 'sprite hidden',
      spriteStyle: m.hasSprite ? `background-image:url(/assets/${s.slug}.png)` : '',
    });
  },

  

  onKeyUp(event) {
    if (event.code === 'Enter') {              // 单击: 暂停/继续
      event.preventDefault();
      this.say(this.session.state.paused ? this.session.resume() : this.session.pause());
    } else if (event.code === 'Backspace') {   // 双击: 退出（接管默认返回，避免直接退出智能体）
      event.preventDefault();
      wx.navigateBack();
    }
  },
};
</script>

<page>
  <view class="container {{phase}}">
    <view class="top">
      <text class="name">{{name}}</text>
      <text class="phase">跟练 · {{phaseText}}</text>
    </view>
    <text class="remain">{{remain}}</text>
    <view class="stage">
      <view class="{{spriteCls}}" style="{{spriteStyle}}"></view>
      <text class="cue" ink:if="{{noSprite}}">{{cue}}</text>
    </view>
    <text class="cue" ink:if="{{!noSprite}}">{{cue}}</text>
    <text class="progress">{{progress}}</text>
    <text class="hint">{{hint}}</text>
  </view>
</page>

<style>
.container { display: flex; flex-direction: column; align-items: center; height: 100vh; padding: 8px 14px; box-sizing: border-box; background: #000; }
.top { width: 100%; display: flex; justify-content: space-between; align-items: baseline; }
.name { color: #40FF5E; font-size: 15px; line-height: 20px; }
.phase { color: #40FF5E; opacity: 0.7; font-size: 11px; line-height: 14px; }
.remain { color: #40FF5E; font-size: 40px; line-height: 44px; font-weight: bold; }
.rest .remain { opacity: 0.6; }
.stage { position: relative; width: 200px; height: 200px; margin-top: 4px; }
.sprite {
  position: absolute; left: 0; top: 0;
  background-repeat: no-repeat; background-position: 0 0;
}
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
.cue { color: #40FF5E; font-size: 12px; line-height: 16px; text-align: center; margin-top: 4px; }
.progress { color: #40FF5E; opacity: 0.75; font-size: 12px; line-height: 16px; margin-top: 4px; }
.hint { color: #40FF5E; opacity: 0.5; font-size: 10px; line-height: 14px; margin-top: auto; }
</style>
