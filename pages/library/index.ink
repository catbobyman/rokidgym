<script def>
{
  "navigationBarTitleText": "动作库"
}
</script>

<script setup>
import { PARTS, LEVELS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';
import { createGridNav } from '../../lib/gridnav.js';
import { dirOf } from '../../lib/keys.js';

// 动作库：5 部位 × 3 难度 × 3 动作的网格，一屏只看当前一个动作（名字 + 要点 + 动画）。
// 镜腿：向前滑 = 下一个（到边切难度，难度到头切部位）；向后滑 = 上一个；单击 = 加入/移出方案；双击 = 完成返回。
// 已选动作放在 globalData.draft 里，编排页直接读，不靠页面栈调方法。
export default {
  data: { name: '', cue: '', pos: '', count: '', picked: '', pickedCls: '', tipCls: 'tip', spriteCls: '', spriteStyle: '', slug: '', list: [], parts: PARTS, navPi: 0, curIdx: 0 },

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

  // ---- 触屏（手机）：点列表项切到该动作并加入；点加入胶囊；点完成返回 ----
  tapItem(e) { this.nav.state.idx = Number(e.currentTarget.dataset.i); this.togglePick(); },
  tapPick() { this.togglePick(); },
  tapDone() { wx.navigateBack(); },
  tapPart(e) { const p = PARTS.indexOf(e.currentTarget.dataset.p); if (p >= 0) { this.nav.state.pi = p; this.nav.state.idx = 0; this.refresh(); } },
  togglePick() {
    const slug = this.current()[0];
    const i = this.draft.blocks.findIndex(b => b.slug === slug);
    if (i >= 0) this.draft.blocks.splice(i, 1);
    else this.draft.blocks.push({ slug, sets: 2, workSec: 30, restSec: 15 });
    this.refresh();
  },

  refresh() {
    const [slug, m] = this.current();
    const on = this.draft.blocks.some(b => b.slug === slug);
    const seen = wx.getStorageSync('hint.library') || 0;
    // 当前部位×难度下的全部动作，给手机列表用
    const list = this.moves().map(([sl, mm], i) => ({
      slug: sl, name: mm.name, i,
      picked: this.draft.blocks.some(b => b.slug === sl) ? '✓' : '',
    }));
    this.setData({ slug, name: m.name, cue: m.cue, list,
      pos: `${this.nav.part()} · ${this.nav.level()}`,
      navPi: this.nav.state.pi, curIdx: this.nav.index(),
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
    const d = dirOf(c);
    if (d) this.nav.step(d);                            // 向前滑 = 下一个
    else if (c === 'Enter') {
      this.togglePick();
    } else if (c === 'Backspace') { event.preventDefault(); wx.navigateBack(); return; }
    else return;
    event.preventDefault();
    this.refresh();
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr"><text>动作库</text><text class="r">{{count}}</text></view>

    <view class="tabs">
      <view ink:for="{{parts}}" ink:key="*this" class="tb" data-p="{{item}}" bindtap="tapPart">
        <text class="tb-dim" ink:if="{{navPi !== index}}">{{item}}</text>
        <text class="tb-on" ink:if="{{navPi === index}}">{{item}}</text>
        <view class="tb-bar" ink:if="{{navPi === index}}"></view>
      </view>
    </view>

    <view class="main">
      <text class="nm">{{name}}</text>
      <view class="stage">
        <view class="{{spriteCls}}" style="{{spriteStyle}}"></view>
      </view>
      <text class="cue">{{cue}}</text>
      <view class="{{pickedCls}}" bindtap="tapPick"><text>{{picked}}</text></view>
    </view>

    <scroll-view scroll-y class="ls">
      <view ink:for="{{list}}" ink:key="slug" class="li" data-i="{{index}}" bindtap="tapItem">
        <text class="ln-dim" ink:if="{{curIdx !== index}}">{{item.name}}</text>
        <text class="ln-on" ink:if="{{curIdx === index}}">{{item.name}}</text>
        <text class="chk">{{item.picked}}</text>
        <view class="li-bar" ink:if="{{curIdx === index}}"></view>
      </view>
    </scroll-view>

    <view class="done" bindtap="tapDone"><text>完成 · 返回编排</text></view>
    <text class="{{tipCls}}">眼镜：滑动切换 · 单击加入 · 双击完成</text>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; height: 100vh; padding: 24px 16px 12px; box-sizing: border-box; background: #000; color: #40FF5E; max-width: 480px; margin: 0 auto; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; font-size: 12px; line-height: 16px; opacity: 0.55; flex-shrink: 0; }
.r { display: block; }
.tabs { display: flex; flex-direction: row; gap: 4px; margin: 4px 0 2px; flex-shrink: 0; }
/* ink:for 的项 class 必须写死（AIUI 校验规则），选中态放在子元素上：选中 = 文字最亮 + 标记条，其余 = 暗 */
.tb { flex: 1; border: 1px solid #40FF5E; border-radius: 8px; text-align: center; padding: 3px 0; font-size: 11px; line-height: 14px; position: relative; }
.tb-dim { display: block; opacity: 0.4; }
.tb-on { display: block; opacity: 1; font-weight: bold; }
.tb-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: #40FF5E; border-radius: 0 0 8px 8px; }
.main { display: flex; flex-direction: column; align-items: center; flex-shrink: 0; padding: 2px 0; }
.nm { display: block; font-size: 15px; line-height: 18px; font-weight: bold; }
.stage { position: relative; width: 70px; height: 70px; margin-top: 0; display: flex; flex-direction: row; align-items: center; justify-content: center; }
.sprite { width: 160px; height: 160px; background-repeat: no-repeat; background-position: 0 0; transform: scale(0.44); transform-origin: center center; flex-shrink: 0; }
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
.stage .sprite { width: 160px; height: 160px; }
.cue { display: block; font-size: 11px; line-height: 14px; opacity: 0.7; margin-top: 2px; text-align: center; }
.chk { font-weight: bold; opacity: 0.7; }
.pk { margin-top: 2px; padding: 2px 10px; border: 1px solid #40FF5E; border-radius: 12px; opacity: 0.5; font-size: 11px; line-height: 14px; }
.pk.on { background: #40FF5E; color: #000; border-width: 2px; padding: 2px 11px; opacity: 1; font-weight: bold; }
.ls { flex: 1; min-height: 0; max-height: 110px; }
.li { display: flex; flex-direction: row; justify-content: space-between; padding: 2px 10px; border-radius: 8px; font-size: 12px; line-height: 16px; position: relative; }
.ln-dim { display: block; opacity: 0.45; }
.ln-on { display: block; opacity: 1; font-weight: bold; }
.li-bar { position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: #40FF5E; border-radius: 8px 0 0 8px; }
.ln { display: block; }
.done { margin-top: 4px; border: 1px solid #40FF5E; border-radius: 10px; text-align: center; padding: 5px 0; font-size: 12px; flex-shrink: 0; }
.tip { display: block; font-size: 10px; line-height: 14px; opacity: 0.45; text-align: center; margin-top: 4px; flex-shrink: 0; }
.tip.hide { display: none; }
.tb text { display: block; }
.done text { display: block; }
.pk text { display: block; }
</style>
