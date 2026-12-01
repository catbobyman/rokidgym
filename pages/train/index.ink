

<page>
  <view class="root">
    <view class="hdr">
      <text class="nm">{{name}}</text>
      <text class="ab">▶{{phaseText || '暂停'}} ◀退出</text>
    </view>

    <text class="ln">{{set}}</text>
    <text class="ln big" ink:if="{{timer != ''}}">{{timer}}</text>
    <text class="ln dim" ink:if="{{cue != ''}}">{{cue}}</text>

    <text class="ln meta">{{progress}}</text>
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
.meta { display: block; margin-top: auto; font-size: 16px; line-height: 22px; opacity: 0.55; }
</style>
