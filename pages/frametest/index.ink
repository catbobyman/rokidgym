<script def>
{
  "navigationBarTitleText": "帧率实验"
}
</script>

<script setup>
// 帧率实验页（临时的）：同一个动作用 16 / 32 / 48 / 64 帧出的雪碧图，在模拟器和眼镜上比流畅度、看能不能显示。定下帧数后做完就删。
// 图在 assets/ft-<动作>-<帧数>.png，每档帧数一个 class（下面的 CSS，数值写死）。
// 32 帧的图是一整行 6400px 宽；48、64 帧的图排成多行（每行 16 帧），每一帧在 CSS 里写一个停点，x、y 一起跳。
// 操作：单击暂停 / 继续，向前滑下一个，向后滑上一个，双击退出（手机上点底部的按钮）。
const MOVES = [
  { slug: 'ft-cat-cow-16', name: '猫牛式 · 16 帧', note: '每秒 6.7 帧 · 图 3200×200', cls: 's16' },
  { slug: 'ft-cat-cow-32', name: '猫牛式 · 32 帧', note: '每秒 13.3 帧 · 图 6400×200', cls: 's32' },
  { slug: 'ft-cat-cow-48', name: '猫牛式 · 48 帧（排 3 行）', note: '每秒 20.0 帧 · 图 3200×600', cls: 's48' },
  { slug: 'ft-cat-cow-64', name: '猫牛式 · 64 帧（排 4 行）', note: '每秒 26.7 帧 · 图 3200×800', cls: 's64' },
  { slug: 'ft-pull-up-16', name: '引体向上 · 16 帧', note: '每秒 6.7 帧 · 图 3200×200', cls: 's16' },
  { slug: 'ft-pull-up-32', name: '引体向上 · 32 帧', note: '每秒 13.3 帧 · 图 6400×200', cls: 's32' },
  { slug: 'ft-pull-up-48', name: '引体向上 · 48 帧（排 3 行）', note: '每秒 20.0 帧 · 图 3200×600', cls: 's48' },
  { slug: 'ft-pull-up-64', name: '引体向上 · 64 帧（排 4 行）', note: '每秒 26.7 帧 · 图 3200×800', cls: 's64' },
];

export default {
  data: { spriteCls: '', spriteStyle: '', label: '', note: '', pos: '', playing: true, i: 0 },

  onLoad() { this.show(0); },

  show(i) {
    const n = MOVES.length;
    this.setData({ i: (i + n) % n });
    this.refresh();
  },
  refresh() {
    const m = MOVES[this.data.i];
    this.setData({
      spriteCls: this.data.playing ? 'sprite ' + m.cls : 'sprite',
      spriteStyle: 'background-image:url(/assets/' + m.slug + '.png)',
      label: m.name,
      note: m.note,
      pos: (this.data.i + 1) + '/' + MOVES.length,
    });
  },
  toggle() { this.setData({ playing: !this.data.playing }); this.refresh(); },
  exit() { wx.navigateBack(); },

  tapStage() { this.toggle(); },
  tapNext() { this.show(this.data.i + 1); },
  tapPrev() { this.show(this.data.i - 1); },

  onKeyUp(event) {
    if (event.code === 'Enter') { event.preventDefault(); this.toggle(); }           // 其他的键不拦（双击退出交给系统）
    else if (event.code === 'ArrowUp') { event.preventDefault(); this.show(this.data.i + 1); }
    else if (event.code === 'ArrowDown') { event.preventDefault(); this.show(this.data.i - 1); }
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr">
      <text class="title">{{label}}</text>
      <text class="pos">{{pos}}</text>
    </view>
    <view class="stage" bindtap="tapStage">
      <view class="{{spriteCls}}" style="{{spriteStyle}}"></view>
    </view>
    <text class="note">{{note}} · 单击暂停 / 继续</text>
    <view class="nav">
      <view class="navtap" bindtap="tapPrev"><text class="navtxt">‹ 上一个</text></view>
      <view class="navtap" bindtap="tapNext"><text class="navtxt">下一个 ›</text></view>
    </view>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 24px 24rpx 20px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; flex-direction: row; align-items: center; justify-content: space-between; }
.title { font-size: 24px; font-weight: bold; opacity: 0.9; }
.pos { font-size: 16px; opacity: 0.45; }
.stage { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.note { font-size: 14px; opacity: 0.5; text-align: center; }
.nav { display: flex; flex-direction: row; align-items: center; justify-content: space-between; margin-top: 8px; }
.navtap { padding: 8px 20rpx; }
.navtxt { display: block; font-size: 18px; opacity: 0.8; }

/* 雪碧图：元素尺寸等于一帧的原始尺寸 200，只用 background-position 逐帧挪。多行的图每一帧一个停点，steps(1, end) 保证是跳不是滑 */
.sprite { width: 200px; height: 200px; background-repeat: no-repeat; background-position: 0 0; }
.s16 { background-size: 3200px 200px; animation: s16 2400ms steps(16) infinite; }
@keyframes s16 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.s32 { background-size: 6400px 200px; animation: s32 2400ms steps(32) infinite; }
@keyframes s32 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.s48 { background-size: 3200px 600px; animation: s48 2400ms steps(1, end) infinite; }
@keyframes s48 { 0% { background-position: 0 0; } 2.083333% { background-position: -200px 0; } 4.166667% { background-position: -400px 0; } 6.250000% { background-position: -600px 0; } 8.333333% { background-position: -800px 0; } 10.416667% { background-position: -1000px 0; } 12.500000% { background-position: -1200px 0; } 14.583333% { background-position: -1400px 0; } 16.666667% { background-position: -1600px 0; } 18.750000% { background-position: -1800px 0; } 20.833333% { background-position: -2000px 0; } 22.916667% { background-position: -2200px 0; } 25.000000% { background-position: -2400px 0; } 27.083333% { background-position: -2600px 0; } 29.166667% { background-position: -2800px 0; } 31.250000% { background-position: -3000px 0; } 33.333333% { background-position: 0 -200px; } 35.416667% { background-position: -200px -200px; } 37.500000% { background-position: -400px -200px; } 39.583333% { background-position: -600px -200px; } 41.666667% { background-position: -800px -200px; } 43.750000% { background-position: -1000px -200px; } 45.833333% { background-position: -1200px -200px; } 47.916667% { background-position: -1400px -200px; } 50.000000% { background-position: -1600px -200px; } 52.083333% { background-position: -1800px -200px; } 54.166667% { background-position: -2000px -200px; } 56.250000% { background-position: -2200px -200px; } 58.333333% { background-position: -2400px -200px; } 60.416667% { background-position: -2600px -200px; } 62.500000% { background-position: -2800px -200px; } 64.583333% { background-position: -3000px -200px; } 66.666667% { background-position: 0 -400px; } 68.750000% { background-position: -200px -400px; } 70.833333% { background-position: -400px -400px; } 72.916667% { background-position: -600px -400px; } 75.000000% { background-position: -800px -400px; } 77.083333% { background-position: -1000px -400px; } 79.166667% { background-position: -1200px -400px; } 81.250000% { background-position: -1400px -400px; } 83.333333% { background-position: -1600px -400px; } 85.416667% { background-position: -1800px -400px; } 87.500000% { background-position: -2000px -400px; } 89.583333% { background-position: -2200px -400px; } 91.666667% { background-position: -2400px -400px; } 93.750000% { background-position: -2600px -400px; } 95.833333% { background-position: -2800px -400px; } 97.916667% { background-position: -3000px -400px; } 100% { background-position: 0 0; } }
.s64 { background-size: 3200px 800px; animation: s64 2400ms steps(1, end) infinite; }
@keyframes s64 { 0% { background-position: 0 0; } 1.562500% { background-position: -200px 0; } 3.125000% { background-position: -400px 0; } 4.687500% { background-position: -600px 0; } 6.250000% { background-position: -800px 0; } 7.812500% { background-position: -1000px 0; } 9.375000% { background-position: -1200px 0; } 10.937500% { background-position: -1400px 0; } 12.500000% { background-position: -1600px 0; } 14.062500% { background-position: -1800px 0; } 15.625000% { background-position: -2000px 0; } 17.187500% { background-position: -2200px 0; } 18.750000% { background-position: -2400px 0; } 20.312500% { background-position: -2600px 0; } 21.875000% { background-position: -2800px 0; } 23.437500% { background-position: -3000px 0; } 25.000000% { background-position: 0 -200px; } 26.562500% { background-position: -200px -200px; } 28.125000% { background-position: -400px -200px; } 29.687500% { background-position: -600px -200px; } 31.250000% { background-position: -800px -200px; } 32.812500% { background-position: -1000px -200px; } 34.375000% { background-position: -1200px -200px; } 35.937500% { background-position: -1400px -200px; } 37.500000% { background-position: -1600px -200px; } 39.062500% { background-position: -1800px -200px; } 40.625000% { background-position: -2000px -200px; } 42.187500% { background-position: -2200px -200px; } 43.750000% { background-position: -2400px -200px; } 45.312500% { background-position: -2600px -200px; } 46.875000% { background-position: -2800px -200px; } 48.437500% { background-position: -3000px -200px; } 50.000000% { background-position: 0 -400px; } 51.562500% { background-position: -200px -400px; } 53.125000% { background-position: -400px -400px; } 54.687500% { background-position: -600px -400px; } 56.250000% { background-position: -800px -400px; } 57.812500% { background-position: -1000px -400px; } 59.375000% { background-position: -1200px -400px; } 60.937500% { background-position: -1400px -400px; } 62.500000% { background-position: -1600px -400px; } 64.062500% { background-position: -1800px -400px; } 65.625000% { background-position: -2000px -400px; } 67.187500% { background-position: -2200px -400px; } 68.750000% { background-position: -2400px -400px; } 70.312500% { background-position: -2600px -400px; } 71.875000% { background-position: -2800px -400px; } 73.437500% { background-position: -3000px -400px; } 75.000000% { background-position: 0 -600px; } 76.562500% { background-position: -200px -600px; } 78.125000% { background-position: -400px -600px; } 79.687500% { background-position: -600px -600px; } 81.250000% { background-position: -800px -600px; } 82.812500% { background-position: -1000px -600px; } 84.375000% { background-position: -1200px -600px; } 85.937500% { background-position: -1400px -600px; } 87.500000% { background-position: -1600px -600px; } 89.062500% { background-position: -1800px -600px; } 90.625000% { background-position: -2000px -600px; } 92.187500% { background-position: -2200px -600px; } 93.750000% { background-position: -2400px -600px; } 95.312500% { background-position: -2600px -600px; } 96.875000% { background-position: -2800px -600px; } 98.437500% { background-position: -3000px -600px; } 100% { background-position: 0 0; } }
</style>
