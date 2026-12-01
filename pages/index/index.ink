<script def>
{
  "navigationBarTitleText": "跟练教练"
}
</script>

<script setup>
import { PLANS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';

// 首页：方案列表 = 我的方案 + 预设方案 + 新建入口。
// 镜腿：前后滑动选择，单击开始（新建入口则进编排页）。
// 我的方案单击进编排页修改（编排页里可清空/删除）；预设方案单击直接开练。
export default {
  data: { rows: [], hint: '前后滑动选择 · 单击开始' },

  onShow() { this.refresh(); },

  load() {
    const mine = wx.getStorageSync('myPlans') || [];
    const all = [...mine.map(p => ({ ...p, mine: true })), ...PLANS];
    const rows = all.map((p, i) => {
      const sets = p.blocks.reduce((a, b) => a + b.sets, 0);
      const sec = p.blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
      return { id: p.id, name: p.name, mine: !!p.mine,
        desc: p.blocks.map(b => MOVES[b.slug].name).join(' · '),
        meta: `${Math.max(1, Math.round(sec / 60))} 分钟 · ${sets} 组` };
    });
    rows.push({ id: '__new', name: '+ 新建方案', desc: '从动作库挑动作，自己定组数和时长', meta: '', mine: false });
    rows.push({ id: '__sync', name: '同步测试', desc: '验证手机存的方案眼镜能否读到', meta: '', mine: false });
    this.all = all;
    return rows.map((r, i) => ({ ...r, _plan: all[i] }));
  },

  // 触屏（手机）：点哪项就选哪项并开始
  tapRow(e) { this.idx = Number(e.currentTarget.dataset.i); this.refresh(); this.start(); },
  tapNew() { this.idx = this.data.rows.length - 1; this.start(); },

  refresh() {
    this.idx = Math.min(this.idx || 0, this.data.rows.length - 1 || 0);
    const rows = this.load().map((r, i) => ({ ...r, cls: i === this.idx ? 'row on' : 'row' }));
    const seen = wx.getStorageSync('hint.index') || 0;
    this.setData({ rows, tipCls: seen >= 3 ? 'tip hide' : 'tip', hint: '滑动选择 · 单击开始' });
  },

  onKeyUp(event) {
    const c = event.code;
    event.preventDefault();
    const seen = wx.getStorageSync('hint.index') || 0;
    if (seen < 3) { wx.setStorageSync('hint.index', seen + 1); if (this.data.tipCls !== 'tip hide') this.setData({ tipCls: 'tip hide' }); }
    const n = this.data.rows.length;
    if (c === 'ArrowUp' || c === 'ArrowRight') { this.idx = (this.idx + 1) % n; this.refresh(); }
    else if (c === 'ArrowDown' || c === 'ArrowLeft') { this.idx = (this.idx - 1 + n) % n; this.refresh(); }
    else if (c === 'Enter') {
      const r = this.data.rows[this.idx];
      if (r.id === '__sync') { wx.navigateTo({ url: '/pages/synctest/index' }); return; }
      if (r.id === '__new') {
        getApp().globalData.draft = { id: 'mine-' + Date.now(), name: '我的方案 ' + new Date().toLocaleDateString(), blocks: [] };
        wx.navigateTo({ url: '/pages/builder/index' }); return;
      }
      if (r.mine) {                                  // 我的方案：进编排页改（也可以从那里删）
        getApp().globalData.draft = JSON.parse(JSON.stringify(r._plan));
        wx.navigateTo({ url: '/pages/builder/index' }); return;
      }
      getApp().globalData.plan = this.all[this.idx];
      wx.navigateTo({ url: '/pages/train/index' });
    } else return;
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr"><text>跟练教练</text><text class="r">{{rows.length}} 个方案</text></view>
    <scroll-view scroll-y class="list">
      <view ink:for="{{rows}}" ink:key="id" class="{{item.cls}}" data-i="{{index}}" bindtap="tapRow">
        <view class="t2"><text class="t">{{item.name}}</text><text class="s">{{item.meta}}</text></view>
        <text class="s" ink:if="{{item.cls == 'row on'}}">{{item.desc}}</text>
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
.row { border: 1px solid #40FF5E; border-radius: 10px; padding: 6px 12px; opacity: 0.32; margin-bottom: 6px; }
.row.on { border-width: 2px; padding: 5px 11px; opacity: 1; }
.t2 { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; }
.t { display: block; font-size: 14px; line-height: 20px; }
.s { display: block; font-size: 11px; line-height: 15px; opacity: 0.7; margin-top: 2px; }
.tip { display: block; font-size: 11px; line-height: 15px; opacity: 0.5; text-align: center; margin-top: 8px; }
.tip.hide { display: none; }
</style>
