<script def>
{
  "navigationBarTitleText": "跟练教练"
}
</script>

<script setup>
import { PLANS } from '../../data/plans.js';
import { loadPlans, hintSeen, bumpHint } from '../../platform/storage.js';
import { setCurrentPlan } from '../../platform/appstate.js';
import { homeRows, moveSel, homeAction, homeView } from '../../rules/home.js';

// 首页只回答两件事：今天练什么、怎么开始。所以整屏只有方案列表，一行一套，左边名字、右边时长。
// 眼镜：向前滑下一行、向后滑上一行、单击开始；双击不处理也不拦，在首页双击就是退出智能体。
// 手机：点哪行直接开练。
export default {
  data: { pos: '', rows: [], showHint: true },

  onShow() { this.refresh(); },

  // 行的顺序和内容都在 rules/home.js 里定：自己排的在前，内置的在后
  rows() { return homeRows({ mine: loadPlans(), builtin: PLANS }); },

  refresh() {
    this.sel = moveSel(this.sel || 0, 0, this.rows().length);   // 方案变少时，把选中拉回范围内
    this.setData(homeView(this.rows(), this.sel, hintSeen('home') < 3));
  },

  start() {
    const row = this.rows()[this.sel];
    if (!row) return;
    setCurrentPlan(row.plan);
    wx.navigateTo({ url: '/pages/train/index' });
  },

  // 手机：点哪行就开练哪行
  tapRow(e) { this.sel = Number(e.currentTarget.dataset.i); this.start(); },

  onKeyUp(event) {
    const act = homeAction(event.code);
    if (!act) return;                       // 不处理的键（双击）不拦，交给系统
    event.preventDefault();
    if (act === 'start') { this.start(); return; }
    this.sel = moveSel(this.sel, act === 'next' ? 1 : -1, this.rows().length);
    if (hintSeen('home') < 3) bumpHint('home');
    this.refresh();
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr">
      <text class="title">跟练教练</text>
      <text class="pos">{{pos}}</text>
    </view>

    <view class="list">
      <view ink:for="{{rows}}" ink:key="id" class="row" data-i="{{index}}" bindtap="tapRow">
        <text class="mark">{{item.mark}}</text>
        <text class="name-on" ink:if="{{item.sel}}">{{item.name}}</text>
        <text class="name-off" ink:if="{{item.off}}">{{item.name}}</text>
        <text class="dur-on" ink:if="{{item.sel}}">{{item.duration}}</text>
        <text class="dur-off" ink:if="{{item.off}}">{{item.duration}}</text>
      </view>
    </view>

    <text class="hint" ink:if="{{showHint}}">向前滑选择 · 单击开始</text>
  </view>
</page>

<style>
/* 眼镜端的视觉语言，所有页面通用：
   三档亮度：当前内容全亮；标题和位置指示六成；其余内容和提示三成五。
   三档字号：主要内容 24，次要内容 20，标签和提示 14。行高 50。左右留白 24。没有框，没有线。 */
/* 平台事实（2026-12-02 模拟器实测）：竖排的弹性容器默认把子元素「按内容收缩、水平居中」，不是网页的撑满。
   所以每个竖排容器都显式写 align-items: stretch，每个该占满一行的元素都显式写 width: 100%。
   横向尺寸一律用 rpx（平台文档：屏幕宽 = 480rpx）。单色绿眼镜上 1rpx 就是 1px；全彩眼镜只有 448 宽，横向会自动缩到 93%，不会溢出。
   字号和纵向尺寸用 px。 */
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 20px 24rpx 16px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; width: 100%; }
.title { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
.pos { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
/* 列表在标题和提示之间垂直居中。方案不超过一屏时这样最稳；超过一屏的滚动归票 04 */
.list { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: stretch; justify-content: center; }
.row { display: flex; flex-direction: row; align-items: center; width: 100%; height: 50px; }
.mark { display: block; width: 34rpx; font-size: 20px; line-height: 50px; }
/* 两栏：名字占剩下的宽度，时长固定宽度靠右。两栏宽度都写死，不依赖平台的伸展行为 */
.name-on { display: block; flex: 1; width: 250rpx; font-size: 24px; line-height: 50px; font-weight: bold; }
.name-off { display: block; flex: 1; width: 250rpx; font-size: 24px; line-height: 50px; opacity: 0.35; }
.dur-on { display: block; width: 148rpx; text-align: right; font-size: 20px; line-height: 50px; }
.dur-off { display: block; width: 148rpx; text-align: right; font-size: 20px; line-height: 50px; opacity: 0.35; }
.hint { display: block; width: 100%; font-size: 14px; line-height: 20px; opacity: 0.35; margin-top: 8px; }
</style>
