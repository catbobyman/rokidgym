<script def>
{
  "navigationBarTitleText": "字体实验"
}
</script>

<script setup>
// 字体实验页（临时的，票 00 期间用）：同一句话分别用系统字体和像素字体显示，在模拟器和真机上对比。
// 平台文档只写了 @font-face 能加载自定义字体，没给写法；这里按标准写法试，路径用 /assets/ 开头。
// 要看的四件事：①像素字体有没有生效（字形明显变方块）②24px（12px 的 2 倍）和 48px（4 倍）是否锐利
// ③14px 这种非整数倍会不会糊 ④▶ ◀ · 这些符号在不在字体里（不在的话会不会退回系统字体，还是变成方框）。
export default {
  data: {},
};
</script>

<page>
  <view class="root">
    <text class="sys">系统字体 24 Rokidgym 全身入门</text>
    <text class="px24">像素字体 24 Rokidgym 全身入门</text>
    <text class="px48">00:18</text>
    <text class="px24">▶ 全身入门   ◀退出   7 分钟 · 10 组</text>
    <text class="px14">像素字体 14 向前滑选择 单击开始</text>
    <text class="sys14">系统字体 14 向前滑选择 单击开始</text>
    <text class="px24">斜 紧 势 垫 摇 ✓ ✕ −</text>
  </view>
</page>

<style>
@font-face {
  font-family: 'FusionPixel';
  src: url('/assets/fonts/fusion-pixel-12px.ttf');
}
.root { display: flex; flex-direction: column; align-items: stretch; padding: 24px; box-sizing: border-box; background: #000; color: #40FF5E; }
.sys { display: block; width: 100%; font-size: 24px; line-height: 40px; opacity: 0.6; }
.sys14 { display: block; width: 100%; font-size: 14px; line-height: 30px; opacity: 0.6; }
.px24 { display: block; width: 100%; font-family: 'FusionPixel'; font-size: 24px; line-height: 40px; }
.px14 { display: block; width: 100%; font-family: 'FusionPixel'; font-size: 14px; line-height: 30px; }
.px48 { display: block; width: 100%; font-family: 'FusionPixel'; font-size: 48px; line-height: 56px; }
</style>
