<script def>
{
  "navigationBarTitleText": "Mixamo 人物实验"
}
</script>

<script setup>
// Mixamo 人物实验页（临时的）：Mixamo 的 Back Squat 原样渲染成 16 帧雪碧图，在模拟器和眼镜上看效果。
// 人物、材质、骨架、动作都是 FBX 文件自带的，没有重定向。
// 雪碧图：每帧 200×200、单行 16 帧、透明底（眼镜上黑 = 透）。周期 2267ms 是动作的原速。
// 写法照跟练页和平台实测过的规则：元素尺寸 = 一帧的 200，只用 background-position 逐帧挪，数值写死。
// 要看的：①颜色在全彩 / 单色绿眼镜上是什么样 ②定位圈认不认得出 ③200 的帧在屏幕上大小合不合适
// 操作：单击暂停 / 继续，双击退出（和跟练页一致；手机上点按钮）。
export default {
  data: { spriteCls: 'sprite sprite-2267', label: '深蹲 · Mixamo 原速' },

  toggle() {
    const on = this.data.spriteCls.indexOf('sprite-2267') < 0;     // 现在是停的 -> 要播
    this.setData({
      spriteCls: on ? 'sprite sprite-2267' : 'sprite',
      label: on ? '深蹲 · Mixamo 原速' : '已暂停',
    });
  },
  exit() { wx.navigateBack(); },

  tapSprite() { this.toggle(); },

  onKeyUp(event) {
    if (event.code !== 'Enter') return;                              // 其他的键不拦（双击退出交给系统）
    event.preventDefault();
    this.toggle();
  },
};
</script>

<page>
  <view class="root">
    <text class="title">Mixamo 人物实验</text>
    <view class="stage" bindtap="tapSprite">
      <view class="{{spriteCls}}"></view>
    </view>
    <text class="label">{{label}}</text>
    <text class="hint">单击 暂停 / 继续 · 双击退出</text>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; align-items: center; height: 100vh; padding: 24px 24rpx 20px; box-sizing: border-box; background: #000; color: #40FF5E; }
.title { font-size: 22px; font-weight: bold; opacity: 0.9; }
.stage { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; }
.label { font-size: 18px; opacity: 0.8; }
.hint { font-size: 14px; opacity: 0.5; margin-top: 6px; }

/* 雪碧图：元素尺寸等于一帧的原始尺寸 200，只用 background-position 逐帧挪 */
.sprite { width: 200px; height: 200px; background-image: url('/assets/mixamo-back-squat.png'); background-repeat: no-repeat; background-position: 0 0; background-size: 3200px 200px; }
.sprite-2267 { animation: play-2267 2267ms steps(16) infinite; }
@keyframes play-2267 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
</style>
