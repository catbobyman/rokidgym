<script def>
{
  "navigationBarTitleText": "跟练中"
}
</script>

<script setup>
import { PLANS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';
import { createSession, trainKey } from '../../lib/session.js';

// 跟练页：纯文字行（参考 Even Workout 眼镜端），无框无动画。语音是主角，屏幕只在需要看一眼时有几行字。
// 播报策略：announce 用队列顺序播，count(读数) 用 immediate 插队；暂停时 cancel 清空。
export default {
  data: { name: '', remain: 0, phaseText: '', set: '', progress: '', timer: '', cue: '', done: false, toggleText: '暂停' },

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
    if (this.session.state.done) return;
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
    const mm = Math.floor(s.remain / 60), ss = s.remain % 60;
    const toggleText = s.paused ? '继续' : '暂停';       // 顶部提示和手机入口共用这一个叫法
    this.setData({
      name: m.name,
      phaseText: s.done ? '完成' : s.phase === 'rest' ? '跳过休息' : toggleText,
      set: s.done ? '' : `第 ${s.doneSets + (s.phase === 'work' ? 1 : 0)}/${s.total} 组`,
      timer: s.done ? '' : `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`,
      progress: s.done ? `完成 · 共 ${s.total} 组` : `进度 ${s.doneSets}/${s.total}`,
      cue: s.phase === 'work' && !s.done ? m.cue : '',
      // 手机点按入口：完成后不再显示；文案如实反映它做的事（休息态点它也是暂停，所以不写「跳过休息」）
      done: s.done,
      toggleText,
    });
  },

  toggle() { this.say(this.session.state.paused ? this.session.resume() : this.session.pause()); },
  exit() { wx.navigateBack(); },

  // 手机：底行两个纯文字入口，和镜腿键走同一个 toggle / exit
  tapToggle() { this.toggle(); },
  tapExit() { this.exit(); },

  onKeyUp(event) {
    // 决策在 lib/session.js 的 trainKey：单击 = 暂停/继续，双击 = 退出；不处理的键不拦，交给系统
    const act = trainKey(event.code);
    if (!act) return;
    event.preventDefault();
    if (act === 'toggle') this.toggle();
    else this.exit();
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr">
      <text class="nm">{{name}}</text>
      <text class="ab">▶{{phaseText || '暂停'}} ◀退出</text>
    </view>

    <text class="ln">{{set}}</text>
    <text class="ln big" ink:if="{{timer != ''}}">{{timer}}</text>
    <text class="ln dim" ink:if="{{cue != ''}}">{{cue}}</text>

    <view class="meta">
      <text>{{progress}}</text>
      <view class="acts">
        <view class="tap" ink:if="{{done === false}}" bindtap="tapToggle"><text>{{toggleText}}</text></view>
        <view class="tap" bindtap="tapExit"><text>退出</text></view>
      </view>
    </view>
  </view>
</page>

<style>
/* 眼镜端跟练：左上对齐的纯文字行，行间留空，无背景框、无动画。
   字号按 Even G2 的 27px 行高体系折算到 480×352：正文 20、计时 26、meta 16。 */
.root { display: flex; flex-direction: column; height: 100vh; padding: 28px 20px 20px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; margin-bottom: 18px; }
.nm { display: block; font-size: 20px; line-height: 26px; }
.ab { font-size: 16px; line-height: 22px; }
.ln { display: block; font-size: 20px; line-height: 26px; margin-bottom: 10px; }
.big { font-size: 26px; line-height: 34px; }
.dim { opacity: 0.6; font-size: 17px; line-height: 22px; }
/* 底行：左边进度，右边是给手机点的两个入口（纯文字、无框；眼镜上就是操作提示）。 */
.meta { display: flex; flex-direction: row; justify-content: space-between; align-items: center; margin-top: auto; margin-bottom: 10px; font-size: 16px; line-height: 22px; opacity: 0.55; }
.acts { display: flex; flex-direction: row; }
.tap { padding: 4px 0 4px 16px; }
</style>
