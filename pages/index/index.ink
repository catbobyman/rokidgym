<script def>
{
  "navigationBarTitleText": "跟练教练"
}
</script>

<script setup>
import { PLANS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';
import { dirOf } from '../../lib/keys.js';

// 首页：方案列表 = 我的方案 + 预设方案 + 新建入口。
// 镜腿：向前滑 = 下一项，向后滑 = 上一项，单击开始（新建入口则进排课页）。
// 我的方案单击进编排页修改（编排页里可清空/删除）；预设方案单击直接开练。
export default {
  data: { rows: [], selIdx: 0, hint: '前后滑动选择 · 单击开始' },

  onShow() { this.refresh(); },

  load() {
    const mine = wx.getStorageSync('myPlans') || [];
    const all = [...mine.map(p => ({ ...p, mine: true })), ...PLANS];
    const rows = all.map((p, i) => {
      const sets = p.blocks.reduce((a, b) => a + b.sets, 0);
      const sec = p.blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
      return { id: p.id, name: p.name, mine: !!p.mine, _idx: i,
        desc: p.blocks.map(b => MOVES[b.slug].name).join(' · '),
        meta: `${Math.max(1, Math.round(sec / 60))} 分钟 · ${sets} 组` };
    });
    rows.push({ id: '__new', name: '+ 新建方案', desc: '从动作库挑动作，自己定组数和时长', meta: '', mine: false });
    rows.push({ id: '__sync', name: '同步测试', desc: '验证手机存的方案眼镜能否读到', meta: '', mine: false });
    this.all = all;
    return rows.map((r, i) => ({ ...r, _plan: all[i] }));
  },

  // 触屏（手机）：点哪项就选哪项并开始
  tapRow(e) { this.idx = Number(e.currentTarget.dataset.i); this.refresh(); this.activate(); },
  tapNew() { this.activate(); },

  activate() {
    const r = this.data.rows[this.idx];
    if (!r) return;
    if (r.id === '__sync') { wx.navigateTo({ url: '/pages/synctest/index' }); return; }
    if (r.id === '__new') {
      getApp().globalData.draft = { id: 'mine-' + Date.now(), name: '我的方案 ' + new Date().toLocaleDateString(), blocks: [] };
      wx.navigateTo({ url: '/pages/builder/index' }); return;
    }
    if (r.mine) {
      getApp().globalData.draft = JSON.parse(JSON.stringify(r._plan));
      wx.navigateTo({ url: '/pages/builder/index' }); return;
    }
    getApp().globalData.plan = this.all[this.idx];
    wx.navigateTo({ url: '/pages/train/index' });
  },

  refresh() {
    this.idx = Math.min(this.idx || 0, this.data.rows.length - 1 || 0);
    const rows = this.load();
    const seen = wx.getStorageSync('hint.index') || 0;
    this.setData({ rows, selIdx: this.idx, tipCls: seen >= 3 ? 'tip hide' : 'tip', hint: '滑动选择 · 单击开始' });
  },

  onKeyUp(event) {
    const c = event.code;
    const seen = wx.getStorageSync('hint.index') || 0;
    if (seen < 3) { wx.setStorageSync('hint.index', seen + 1); if (this.data.tipCls !== 'tip hide') this.setData({ tipCls: 'tip hide' }); }
    const n = this.data.rows.length;
    const d = dirOf(c);
    if (d) { event.preventDefault(); this.idx = (this.idx + d + n) % n; this.refresh(); }   // 向前滑 = 下一项
    else if (c === 'Enter') { event.preventDefault(); this.activate(); }                   // 和触屏走同一个 activate，不另抄一份
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr"><text>跟练教练</text><text class="r">{{rows.length}} 个方案</text></view>
    <scroll-view scroll-y class="list">
      <view ink:for="{{rows}}" ink:key="id" class="row" data-i="{{index}}" bindtap="tapRow">
        <view class="bar" ink:if="{{selIdx === index}}"></view>
        <view class="row-inner" ink:if="{{selIdx === index}}">
          <view class="t2"><text class="t">{{item.name}}</text><text class="s">{{item.meta}}</text></view>
          <text class="s">{{item.desc}}</text>
        </view>
        <view class="row-dim" ink:if="{{selIdx !== index}}">
          <view class="t2"><text class="t">{{item.name}}</text><text class="s">{{item.meta}}</text></view>
        </view>
      </view>
    </scroll-view>
    <text class="{{tipCls}}">{{hint}}</text>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; height: 100vh; padding: 28px 16px 18px; box-sizing: border-box; background: #000; color: #40FF5E; max-width: 480px; margin: 0 auto; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; font-size: 12px; line-height: 16px; opacity: 0.55; margin-bottom: 10px; }
.r { display: block; }
.list { flex: 1; min-height: 0; }
/* ink:for 的项 class 必须写死（AIUI 校验规则），所以边框和亮度放在子元素上：选中 = 粗框全亮 + 左侧亮条，其余 = 细框暗 */
.row { position: relative; margin-bottom: 6px; }
.bar { position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: #40FF5E; border-radius: 10px 0 0 10px; }
.row-inner { display: flex; flex-direction: column; border: 2px solid #40FF5E; border-radius: 10px; padding: 5px 11px; }
.row-dim { display: flex; flex-direction: column; border: 1px solid #40FF5E; border-radius: 10px; padding: 6px 12px; opacity: 0.32; }
.t2 { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; }
.t { display: block; font-size: 14px; line-height: 20px; }
.s { display: block; font-size: 11px; line-height: 15px; opacity: 0.7; margin-top: 2px; }
.tip { display: block; font-size: 11px; line-height: 15px; opacity: 0.5; text-align: center; margin-top: 8px; }
.tip.hide { display: none; }
</style>
