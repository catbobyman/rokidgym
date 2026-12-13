<script def>
{
  "navigationBarTitleText": "按键记录"
}
</script>

<script setup>
// 临时诊断页（2026-12-13，验完删）：把镜腿按键按到达顺序显示出来，看清一次滑动送来几条事件、
// 有没有按下、松手那个键和主键隔多久。屏幕上是普通排版（绝对定位的浮层在眼镜上不显示）；
// 同时打 console（前缀 [keylog]），第一次事件会把 event 上所有字段和原型链打一遍。
// 单击 Enter 进真正的首页，方便看完按键接着验应用；这一页不拦别的键、不做业务。
export default {
  data: { lines: [], count: 0 },

  onLoad() {
    this.events = [];
    this.seq = 0;
    this.lastTs = null;
    this.dumped = false;
  },

  onKeyDown(event) { this.note('down', event); },
  onKeyUp(event) {
    this.note('up', event);
    if (event.code === 'Enter') {
      event.preventDefault();
      wx.redirectTo({ url: '/pages/index/index' });
    }
  },

  note(type, event) {
    this.seq += 1;
    if (!this.dumped) { this.dumped = true; this.dump(event); }
    const ts = typeof event.timeStamp === 'number' ? event.timeStamp : null;
    const gap = ts !== null && this.lastTs !== null ? ' +' + Math.round(ts - this.lastTs) + 'ms' : '';
    if (ts !== null) this.lastTs = ts;
    const text = '#' + this.seq + ' ' + (type === 'down' ? '↓' : '↑') + ' ' + event.code + (event.repeat ? ' *' : '') + gap;
    console.log('[keylog] ' + text + ' key=' + JSON.stringify(event.key) + ' repeat=' + JSON.stringify(event.repeat) + ' ts=' + JSON.stringify(event.timeStamp));
    this.events.push({ id: 'k' + this.seq, text });
    while (this.events.length > 8) this.events.shift();
    this.setData({ lines: this.events, count: this.seq });
  },

  dump(event) {
    try {
      const rows = [];
      for (const name of Object.getOwnPropertyNames(event)) {
        let value; try { value = event[name]; } catch (e) { value = '!' + e.message; }
        rows.push(name + '=' + (typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)) + ' (' + typeof value + ')');
      }
      console.log('[keylog] own fields: ' + rows.join(' | '));
      let proto = Object.getPrototypeOf(event), level = 0;
      while (proto && level < 5) {
        console.log('[keylog] proto ' + level + ': ' + Object.getOwnPropertyNames(proto).join(','));
        proto = Object.getPrototypeOf(proto); level += 1;
      }
    } catch (e) { console.log('[keylog] dump failed: ' + e.message); }
  },
};
</script>

<page>
  <view class="root">
    <text class="title">按键记录</text>
    <text class="hint">前滑 / 后滑各一次 · 单击进入应用</text>
    <text class="count">事件 #{{count}}</text>
    <view class="lines">
      <view ink:for="{{lines}}" ink:key="id" class="row">
        <text class="line">{{item.text}}</text>
      </view>
    </view>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 12px 16rpx 8px; box-sizing: border-box; background-color: #000; color: #40FF5E; }
.title { display: block; width: 100%; font-size: 18px; line-height: 26px; font-weight: bold; }
.hint { display: block; width: 100%; font-size: 12px; line-height: 18px; color: #8FC397; }
.count { display: block; width: 100%; font-size: 12px; line-height: 18px; color: #72A47A; }
.lines { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: stretch; }
.row { display: flex; flex-direction: column; align-items: stretch; width: 100%; margin-top: 4px; }
.line { display: block; width: 100%; font-size: 13px; line-height: 18px; color: #40FF5E; }
</style>
