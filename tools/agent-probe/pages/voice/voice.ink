<script def>
{
  "navigationBarTitleText": "语音探测"
}
</script>

<script setup>
// 语音探测页：一句话是怎么到页面手里的。把每个事件都打在控制台里（VOICE 开头）和屏幕上。
//   单击：开一次识别（continuous = false）
//   向前滑：开一个持续识别（continuous = true）
//   向后滑：停
//   被叫醒（onVoiceWakeup）：记下事件里有什么，然后也试着开一次识别，看叫醒算不算「用户交互」
const keysOf = (o) => { const out = []; for (let p = o; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) out.push(...Object.getOwnPropertyNames(p)); return out.filter((k, i) => out.indexOf(k) === i && !/^(constructor|NONE|CAPTURING_PHASE|AT_TARGET|BUBBLING_PHASE|initEvent|composedPath|stop|prevent|cancelBubble|returnValue|eventPhase|bubbles|cancelable|composed|defaultPrevented|propagationStopped|target|currentTarget|isTrusted|timeStamp)/.test(k)); };
const brief = (o) => { const out = {}; for (const k of keysOf(o)) { let v; try { v = o[k]; } catch (e) { v = '!' + e.message; } if (typeof v === 'function') continue; out[k] = (v && typeof v === 'object') ? (Array.isArray(v) ? v : '[object]') : v; } return out; };

export default {
  data: { status: '单击听一次　前滑持续听　后滑停', lines: [] },

  onLoad() { this.rows = []; this.rec = null; this.n = 0; this.note('有 SpeechRecognition：' + (typeof SpeechRecognition !== 'undefined')); },

  note(text) {
    console.log('VOICE ' + text);
    this.rows = [{ id: 'r' + (this.n++), t: text }].concat(this.rows).slice(0, 9);
    this.setData({ lines: this.rows });
  },

  listen(continuous, from) {
    if (typeof SpeechRecognition === 'undefined') { this.note('没有 SpeechRecognition'); return; }
    try { if (this.rec) this.rec.abort(); } catch (e) { /* 没在听 */ }
    const rec = new SpeechRecognition();
    this.rec = rec;
    rec.lang = 'zh-CN';
    rec.continuous = continuous;
    rec.interimResults = false;
    const tag = from + (continuous ? '持续' : '一次');
    rec.onstart = () => this.note(tag + ' onstart');
    rec.onend = () => this.note(tag + ' onend');
    rec.onerror = (e) => this.note(tag + ' onerror ' + JSON.stringify(brief(e)));
    rec.onresult = (e) => {
      let text = '';
      try { text = e.results[e.resultIndex][0].transcript; } catch (err) { text = '!取不到 ' + err.message; }
      this.note(tag + ' onresult「' + text + '」 ' + JSON.stringify(brief(e)));
    };
    try { rec.start(); this.note(tag + ' start() 调了'); } catch (e) { this.note(tag + ' start() 抛错 ' + e.message); }
  },

  onVoiceWakeup(event) {
    this.note('onVoiceWakeup ' + JSON.stringify(brief(event)));
    this.listen(false, '叫醒后');
  },

  tapOnce() { this.listen(false, '单击'); },

  onKeyUp(event) {
    if (event.code === 'Enter') { event.preventDefault(); this.listen(false, '单击'); return; }
    if (event.code === 'ArrowUp') { event.preventDefault(); this.listen(true, '前滑'); return; }
    if (event.code === 'ArrowDown') { event.preventDefault(); try { if (this.rec) this.rec.stop(); this.note('stop() 调了'); } catch (e) { this.note('stop() 抛错 ' + e.message); } }
  },
};
</script>

<page>
  <view class="root">
    <view class="tap" bindtap="tapOnce"><text class="status">{{status}}</text></view>
    <view class="list">
      <view ink:for="{{lines}}" ink:key="id" class="row">
        <text class="line">{{item.t}}</text>
      </view>
    </view>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 12px 16rpx 8px; box-sizing: border-box; background: #000; color: #40FF5E; }
.tap { width: 100%; }
.status { display: block; width: 100%; font-size: 16px; line-height: 24px; font-weight: bold; }
.list { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: stretch; }
.row { display: flex; flex-direction: column; align-items: stretch; width: 100%; margin-top: 4px; }
.line { display: block; width: 100%; font-size: 12px; line-height: 16px; opacity: 0.8; }
</style>
