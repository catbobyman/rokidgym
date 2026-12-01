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
    bar: '', set: '', rootCls: '',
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
    // 新一组/新动作开始 → 满版亮框闪 1.2s（余光必见）
    if (events.some(e => e.type === 'announce' && /第\d+组/.test(e.text))) this.pulseFlash();
    for (const e of events) {
      if (e.type === 'count') this.speak(e.text, true);   // 读秒用 immediate 插队，不入队列
      else if (e.type === 'announce') this.speak(e.text);
      else if (e.type === 'pause') { speechSynthesis.cancel(); this.speak('已暂停', true); }
      else if (e.type === 'resume') this.speak('继续', true);
    }
    this.apply(this.session.snapshot());
  },

  pulseFlash() {
    this.flash = false; this.apply(this.session.snapshot());
    setTimeout(() => { this.flash = true; this.apply(this.session.snapshot()); }, 30);
    setTimeout(() => { this.flash = false; if (this.session) this.apply(this.session.snapshot()); }, 1300);
  },

  speak(text, immediate) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = 1.3;
    speechSynthesis.speak(u, immediate ? 'immediate' : 'enqueue');
  },

  apply(s) {
    const m = s.move;
    const b = s.blockData;
    const total = s.phase === 'rest' ? b.restSec : b.workSec;           // 当段总秒数，用于进度条
    const left = total ? Math.round(s.remain / total * 20) : 0;        // 20 格，随剩余缩短
    const warn = s.phase === 'work' && !s.done && s.remain <= 10 && s.remain > 0;
    const root = [s.phase === 'rest' ? 'rest' : '', s.done ? 'done' : '', warn ? 'warn-on' : 'warn-off', this.flash ? 'flash-on' : ''].join(' ').trim();
    this.setData({
      name: m.name, cue: m.cue, remain: s.remain, phase: s.phase, paused: s.paused, done: s.done,
      phaseText: s.done ? '完成' : s.paused ? '已暂停' : s.phase === 'rest' ? '休息' : '训练中',
      set: `${s.doneSets + (s.phase === 'work' ? 1 : 0)}/${s.total} 组`,
      bar: '━'.repeat(left) + '─'.repeat(20 - left),
      rootCls: root,
      noSprite: !m.hasSprite,
      spriteCls: m.hasSprite ? 'sprite sprite-' + m.cycleMs : 'sprite hidden',
      spriteStyle: m.hasSprite ? `background-image:url(/assets/${s.slug}.png)` : '',
    });
  },

  

  toggle() { this.say(this.session.state.paused ? this.session.resume() : this.session.pause()); },
  exit() { wx.navigateBack(); },

  // 手机：点屏幕任意处暂停/继续，底部两个按钮
  tapToggle() { this.toggle(); },
  tapExit() { this.exit(); },

  onKeyUp(event) {
    if (event.code === 'Enter') {              // 单击: 暂停/继续
      event.preventDefault();
      this.toggle();
    } else if (event.code === 'Backspace') {   // 双击: 退出（接管默认返回，避免直接退出智能体）
      event.preventDefault();
      this.exit();
    }
  },
};
</script>

<page>
  <view class="root {{rootCls}}">
    <view class="hdr">
      <text>{{phaseText}}</text>
      <text class="r">{{set}}</text>
    </view>

    <view class="main">
      <text class="nm">{{name}}</text>
      <text class="bar">{{bar}}</text>
      <view class="warn"></view>
      <text class="rem">{{remain}}</text>
      <view class="warn"></view>
      <view class="stage">
        <view class="{{spriteCls}}" style="{{spriteStyle}}"></view>
      </view>
      <text class="cue">{{cue}}</text>
    </view>

    <view class="flash"></view>
    <view class="btns">
      <view class="tb" bindtap="tapToggle"><text>暂停 / 继续</text></view>
      <view class="tb" bindtap="tapExit"><text>退出</text></view>
    </view>
    <text class="tip">{{hint}}</text>
  </view>
</page>

<style>
/* 跟练页视觉：参考 set-rest-timer 的组间计时论证。
   三段固定槽位，数字永远在同一 y；进度条随剩余缩短；≤10s 上下亮条闪；组间切换满版框闪。 */
.root { position: relative; display: flex; flex-direction: column; height: 100vh; padding: 28px 16px 18px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; justify-content: space-between; font-size: 12px; line-height: 16px; opacity: 0.55; }
.r { font-variant-numeric: tabular-nums; }
.main { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.nm { font-size: 15px; line-height: 20px; opacity: 0.85; }
.main > * { flex-shrink: 0; }
.bar { font-size: 11px; line-height: 13px; letter-spacing: 1px; opacity: 0.8; margin-top: 4px; font-variant-numeric: tabular-nums; }
.warn { height: 4px; width: 200px; border-radius: 3px; background: #40FF5E; margin: 3px 0; }
.warn-on .warn { animation: blink 1s steps(1) infinite; }
.warn-off .warn { opacity: 0; }
.rem { font-size: 60px; line-height: 62px; font-weight: bold; font-variant-numeric: tabular-nums; }
.stage { position: relative; width: 100px; height: 100px; margin-top: 2px; display: flex; align-items: center; justify-content: center; }
.sprite { width: 160px; height: 160px; background-repeat: no-repeat; background-position: 0 0; transform: scale(0.625); transform-origin: center center; flex-shrink: 0; }
.sprite.hidden { display: none; }
/* SPRITE-CSS-BEGIN */
.sprite.hidden { display: none; }
.sprite-500 { width: 160px; height: 160px; animation: play-500 500ms steps(16) infinite; }
@keyframes play-500 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-600 { width: 160px; height: 160px; animation: play-600 600ms steps(16) infinite; }
@keyframes play-600 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-800 { width: 160px; height: 160px; animation: play-800 800ms steps(16) infinite; }
@keyframes play-800 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-900 { width: 160px; height: 160px; animation: play-900 900ms steps(16) infinite; }
@keyframes play-900 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-1100 { width: 160px; height: 160px; animation: play-1100 1100ms steps(16) infinite; }
@keyframes play-1100 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-1200 { width: 160px; height: 160px; animation: play-1200 1200ms steps(16) infinite; }
@keyframes play-1200 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-1300 { width: 160px; height: 160px; animation: play-1300 1300ms steps(16) infinite; }
@keyframes play-1300 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-1800 { width: 160px; height: 160px; animation: play-1800 1800ms steps(16) infinite; }
@keyframes play-1800 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-2000 { width: 160px; height: 160px; animation: play-2000 2000ms steps(16) infinite; }
@keyframes play-2000 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-2200 { width: 160px; height: 160px; animation: play-2200 2200ms steps(16) infinite; }
@keyframes play-2200 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-2300 { width: 160px; height: 160px; animation: play-2300 2300ms steps(16) infinite; }
@keyframes play-2300 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-2400 { width: 160px; height: 160px; animation: play-2400 2400ms steps(16) infinite; }
@keyframes play-2400 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-2700 { width: 160px; height: 160px; animation: play-2700 2700ms steps(16) infinite; }
@keyframes play-2700 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-2800 { width: 160px; height: 160px; animation: play-2800 2800ms steps(16) infinite; }
@keyframes play-2800 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-3000 { width: 160px; height: 160px; animation: play-3000 3000ms steps(16) infinite; }
@keyframes play-3000 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-3100 { width: 160px; height: 160px; animation: play-3100 3100ms steps(16) infinite; }
@keyframes play-3100 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-3200 { width: 160px; height: 160px; animation: play-3200 3200ms steps(16) infinite; }
@keyframes play-3200 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-3300 { width: 160px; height: 160px; animation: play-3300 3300ms steps(16) infinite; }
@keyframes play-3300 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-3600 { width: 160px; height: 160px; animation: play-3600 3600ms steps(16) infinite; }
@keyframes play-3600 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-3800 { width: 160px; height: 160px; animation: play-3800 3800ms steps(16) infinite; }
@keyframes play-3800 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-4200 { width: 160px; height: 160px; animation: play-4200 4200ms steps(16) infinite; }
@keyframes play-4200 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-5000 { width: 160px; height: 160px; animation: play-5000 5000ms steps(16) infinite; }
@keyframes play-5000 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
.sprite-5400 { width: 160px; height: 160px; animation: play-5400 5400ms steps(16) infinite; }
@keyframes play-5400 { from { background-position: 0 0; } to { background-position: -2560px 0; } }
/* SPRITE-CSS-END */
.stage .sprite { width: 160px; height: 160px; }
.cue { font-size: 12px; line-height: 16px; opacity: 0.7; margin-top: 2px; }
.flash { position: absolute; left: 0; top: 0; right: 0; bottom: 0; border: 8px solid #40FF5E; border-radius: 16px; box-sizing: border-box; opacity: 0; pointer-events: none; }
.flash-on .flash { animation: boxblink 0.6s steps(1) 2; }
@keyframes blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
@keyframes boxblink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
.btns { display: flex; gap: 8px; margin-top: 6px; flex-shrink: 0; }
.tb { flex: 1; border: 1px solid #40FF5E; border-radius: 10px; text-align: center; padding: 6px 0; font-size: 12px; line-height: 16px; }
.tip { font-size: 10px; line-height: 14px; opacity: 0.45; text-align: center; margin-top: 4px; }

/* 休息：整体压暗，数字缩小 */
.rest .nm, .rest .cue, .rest .stage, .rest .bar { opacity: 0.3; }
.rest .rem { opacity: 0.75; font-size: 48px; line-height: 50px; }
.rest .warn { display: none; }
/* 完成 */
.done .rem { font-size: 32px; line-height: 36px; }
.done .warn, .done .bar { display: none; }
</style>
