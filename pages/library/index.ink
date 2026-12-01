<script def>
{
  "navigationBarTitleText": "动作库"
}
</script>

<script setup>
import { PARTS, LEVELS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';
import { createGridNav } from '../../lib/gridnav.js';

// 动作库：5 部位 × 3 难度 × 3 动作的网格，一屏只看当前一个动作（名字 + 要点 + 动画）。
// 镜腿：向前滑 = 下一个（到边切难度，难度到头切部位）；向后滑 = 上一个；单击 = 加入/移出方案；双击 = 完成返回。
// 已选动作放在 globalData.draft 里，编排页直接读，不靠页面栈调方法。
export default {
  data: { name: '', cue: '', pos: '', count: '', picked: '', pickedCls: '', tipCls: 'tip', spriteCls: '', spriteStyle: '', slug: '' },

  onLoad(query) {
    const app = getApp();
    if (!app.globalData.draft) app.globalData.draft = { id: 'mine-' + Date.now(), name: '我的方案', blocks: [] };
    this.draft = app.globalData.draft;
    this.nav = createGridNav(PARTS, LEVELS, (p, l) => this.moves(p, l).length,
      { part: query.part || '全身', level: query.level || '入门' });
    this.refresh();
  },

  moves(part, level) {
    return Object.entries(MOVES).filter(([, m]) => m.part === (part || this.nav.part()) && m.level === (level || this.nav.level()));
  },

  current() { return this.moves()[this.nav.index()]; },

  refresh() {
    const [slug, m] = this.current();
    const on = this.draft.blocks.some(b => b.slug === slug);
    const seen = wx.getStorageSync('hint.library') || 0;
    this.setData({ slug, name: m.name, cue: m.cue,
      pos: `${this.nav.part()} · ${this.nav.level()}`,
      count: `已选 ${this.draft.blocks.length}`,
      picked: on ? '✓ 已加入 · 单击移出' : '单击加入',
      pickedCls: on ? 'pk on' : 'pk',
      tipCls: seen >= 3 ? 'tip hide' : 'tip',
      spriteCls: m.hasSprite ? 'sprite sprite-' + m.cycleMs : 'sprite hidden',
      spriteStyle: m.hasSprite ? `background-image:url(/assets/${slug}.png)` : '' });
  },

  onKeyUp(event) {
    const c = event.code;
    const seen = wx.getStorageSync('hint.library') || 0;
    if (seen < 3) { wx.setStorageSync('hint.library', seen + 1); if (this.data.tipCls !== 'tip hide') this.setData({ tipCls: 'tip hide' }); }
    if (c === 'ArrowUp' || c === 'ArrowRight') this.nav.step(1);
    else if (c === 'ArrowDown' || c === 'ArrowLeft') this.nav.step(-1);
    else if (c === 'Enter') {
      const slug = this.current()[0];              // 直接取当前动作，不用 data 里的旧值（滑完立刻按会加错）
      const i = this.draft.blocks.findIndex(b => b.slug === slug);
      if (i >= 0) this.draft.blocks.splice(i, 1);
      else this.draft.blocks.push({ slug, sets: 2, workSec: 30, restSec: 15 });
    } else if (c === 'Backspace') { event.preventDefault(); wx.navigateBack(); return; }
    else return;
    event.preventDefault();
    this.refresh();
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr"><text>动作库</text><text class="r">{{pos}} · {{count}}</text></view>
    <view class="main">
      <text class="nm">{{name}}</text>
      <view class="stage">
        <view class="{{spriteCls}}" style="{{spriteStyle}}"></view>
      </view>
      <text class="cue">{{cue}}</text>
      <view class="{{pickedCls}}"><text>{{picked}}</text></view>
    </view>
    <text class="{{tipCls}}">滑动切换 · 单击加入 · 双击完成</text>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; height: 100vh; padding: 28px 16px 18px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; justify-content: space-between; font-size: 12px; line-height: 16px; opacity: 0.55; }
.r { font-variant-numeric: tabular-nums; }
.main { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.nm { font-size: 18px; line-height: 24px; font-weight: bold; }
.stage { position: relative; width: 160px; height: 160px; margin-top: 6px; }
.sprite { position: absolute; left: 0; top: 0; background-repeat: no-repeat; background-position: 0 0; }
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
.cue { font-size: 12px; line-height: 16px; opacity: 0.7; margin-top: 6px; text-align: center; }
.pk { margin-top: 10px; padding: 4px 14px; border: 1px solid #40FF5E; border-radius: 14px; opacity: 0.5; font-size: 12px; line-height: 16px; }
.pk.on { border-width: 2px; padding: 3px 13px; opacity: 1; }
.tip { font-size: 11px; line-height: 15px; opacity: 0.5; text-align: center; margin-top: 8px; }
.tip.hide { display: none; }
</style>
