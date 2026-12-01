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
    this.all = all;
    return rows.map((r, i) => ({ ...r, _plan: all[i] }));
  },

  refresh() {
    this.idx = Math.min(this.idx || 0, this.data.rows.length - 1 || 0);
    const rows = this.load().map((r, i) => ({ ...r, cls: i === this.idx ? 'plan focused' : 'plan' }));
    this.setData({ rows, hint: '前后滑动选择 · 单击开始（我的方案可修改）' });
  },

  onKeyUp(event) {
    const c = event.code;
    event.preventDefault();
    const n = this.data.rows.length;
    if (c === 'ArrowUp' || c === 'ArrowRight') { this.idx = (this.idx + 1) % n; this.refresh(); }
    else if (c === 'ArrowDown' || c === 'ArrowLeft') { this.idx = (this.idx - 1 + n) % n; this.refresh(); }
    else if (c === 'Enter') {
      const r = this.data.rows[this.idx];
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
  <view class="container">
    <text class="title">跟练教练 · 今天练什么</text>
    <view class="list">
      <view ink:for="{{rows}}" ink:key="id" class="{{item.cls}}">
        <text class="name">{{item.name}}</text>
        <text class="meta">{{item.meta}}</text>
        <text class="desc">{{item.desc}}</text>
      </view>
    </view>
    <text class="hint">{{hint}}</text>
  </view>
</page>

<style>
.container { display: flex; flex-direction: column; height: 100vh; padding: 10px 18px; box-sizing: border-box; background: #000; }
.title { color: #40FF5E; font-size: 15px; line-height: 20px; margin: 2px 0 8px; }
.list { flex: 1; display: flex; flex-direction: column; gap: 8px; }
.plan { display: flex; flex-direction: column; padding: 8px 10px; border: 1px solid #40FF5E; border-radius: 8px; opacity: 0.45; }
.plan.focused { opacity: 1; }
.name { color: #40FF5E; font-size: 14px; line-height: 18px; }
.meta { color: #40FF5E; opacity: 0.75; font-size: 11px; line-height: 14px; margin-top: 2px; }
.desc { color: #40FF5E; opacity: 0.6; font-size: 11px; line-height: 14px; margin-top: 4px; }
.hint { color: #40FF5E; opacity: 0.55; font-size: 10px; line-height: 14px; text-align: center; margin-top: 6px; }
</style>
