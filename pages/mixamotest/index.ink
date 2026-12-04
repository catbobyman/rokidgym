<script def>
{
  "navigationBarTitleText": "人物实验"
}
</script>

<script setup>
// 人物实验页（临时的）：Mixamo 的 Beta 人物渲成的雪碧图，在模拟器和眼镜上看效果。验收动作图用，做完就删。
// 动作列表在 MOVES 里：图在 assets/（都是 32 帧、单行 6400px 宽），每个周期一个 class（下面的 CSS，数值写死）。
// 单侧的拉伸有左右两张，名字带 -r 的是镜像。
// 关键姿势做的动作图名带 kf- 前缀，和旧的居家动作库区分（里面有同名的哑铃侧平举）。
// 写法照跟练页：图用 style 指定地址，周期用 class；元素尺寸等于一帧的 200，只用 background-position 逐帧挪。
// 操作：单击暂停 / 继续，向前滑下一个动作，向后滑上一个动作，双击退出（和跟练页一致；手机上点底部的按钮）。
const MOVES = [
  { slug: 'mixamo-back-squat', name: '杠铃深蹲', note: 'Mixamo 自带动作 + 杠铃', cycleMs: 2267 },
  { slug: 'kf-dumbbell-lateral-raise', name: '哑铃侧平举', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-seated-chest-press', name: '坐姿推胸', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-dumbbell-shoulder-press', name: '哑铃推肩', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-dumbbell-front-raise', name: '哑铃前平举', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-bent-over-lateral-raise', name: '俯身侧平举', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-upright-row', name: '直立划船', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-barbell-overhead-press', name: '杠铃推举', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-dumbbell-bicep-curl', name: '哑铃弯举', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-machine-shoulder-press', name: '推肩机', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-preacher-curl', name: '牧师凳弯举', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-lat-pulldown', name: '高位下拉', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-leg-extension', name: '腿屈伸', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-seated-cable-row', name: '坐姿绳索划船', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-bodyweight-squat', name: '徒手深蹲', note: 'Mixamo 自带动捕，空手', cycleMs: 2267 },
  { slug: 'kf-sumo-squat', name: '相扑深蹲', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-split-squat', name: '原地箭步蹲', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-bulgarian-split-squat', name: '保加利亚分腿蹲', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-romanian-deadlift', name: '罗马尼亚硬拉', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-deadlift', name: '硬拉', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-hip-thrust', name: '臀桥', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-standing-calf-raise', name: '站姿提踵', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-pull-up', name: '引体向上', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-chest-dips', name: '双杠臂屈伸', note: '没有用动捕，关键姿势做的', cycleMs: 2400 },
  { slug: 'kf-neck-flexion-stretch', name: '颈部前侧拉伸', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-neck-side-stretch', name: '颈部侧向拉伸', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-chest-opener-behind-head', name: '抱头扩胸', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-cross-body-shoulder-stretch', name: '手臂横拉', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-overhead-triceps-stretch', name: '过顶拉手肘', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-wrist-stretch', name: '手腕拉伸', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-chest-opener-clasped', name: '挺胸开肩', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-standing-side-bend', name: '站姿体侧屈', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-standing-quad-stretch', name: '站姿大腿前侧拉伸', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-child-pose', name: '婴儿式', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-cobra-stretch', name: '眼镜蛇式', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-cat-cow', name: '猫牛式', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-butterfly-stretch', name: '蝴蝶式', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-downward-dog', name: '下犬式', note: '静态拉伸，关键姿势做的', cycleMs: 1600 },
  { slug: 'kf-neck-side-stretch-r', name: '颈部侧向拉伸（右边）', note: '左边那个的镜像', cycleMs: 1600 },
  { slug: 'kf-cross-body-shoulder-stretch-r', name: '手臂横拉（右边）', note: '左边那个的镜像', cycleMs: 1600 },
  { slug: 'kf-overhead-triceps-stretch-r', name: '过顶拉手肘（右边）', note: '左边那个的镜像', cycleMs: 1600 },
  { slug: 'kf-wrist-stretch-r', name: '手腕拉伸（右腕）', note: '左边那个的镜像', cycleMs: 1600 },
  { slug: 'kf-standing-side-bend-r', name: '站姿体侧屈（往右弯）', note: '左边那个的镜像', cycleMs: 1600 },
  { slug: 'kf-standing-quad-stretch-r', name: '站姿大腿前侧拉伸（右腿）', note: '左边那个的镜像', cycleMs: 1600 },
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
      spriteCls: this.data.playing ? 'sprite sprite-' + m.cycleMs : 'sprite',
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

/* 雪碧图：元素尺寸等于一帧的原始尺寸 200，只用 background-position 逐帧挪。
   图都是 32 帧、单行 6400px 宽；每个周期一个 class，数值写死 */
.sprite { width: 200px; height: 200px; background-repeat: no-repeat; background-position: 0 0; background-size: 6400px 200px; }
.sprite-2267 { animation: play-2267 2267ms steps(32) infinite; }
@keyframes play-2267 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-2400 { animation: play-2400 2400ms steps(32) infinite; }
@keyframes play-2400 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-1600 { animation: play-1600 1600ms steps(32) infinite; }
@keyframes play-1600 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
</style>
