<script def>
{
  "navigationBarTitleText": "跟练教练"
}
</script>

<script setup>
import { PLANS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';

// 方案列表：镜腿前后滑动选中，单击开始。选中项亮，其余暗。
export default {
  data: {
    rows: [].map((p, i) => ({
      id: p.id, name: p.name, desc: p.desc, mins: p.mins + ' 分钟',
      sets: p.blocks.reduce((a, b) => a + b.sets, 0) + ' 组',
      moves: p.blocks.map(b => MOVES[b.slug].name).join(' · '),
      cls: i === 0 ? 'plan focused' : 'plan',
    })),
    hint: '前后滑动选择 · 单击开始',
  },

  onLoad() {
    this.idx = 0;
    const mine = wx.getStorageSync('myPlans') || [];
    this.all = [...mine, ...PLANS];
    const rows = this.all.map((p, i) => {
      const sets = p.blocks.reduce((a, b) => a + b.sets, 0);
      const sec = p.blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
      return { id: p.id, name: p.name + (i < mine.length ? ' · 我的' : ''),
        desc: p.blocks.map(b => MOVES[b.slug].name).join(' · '),
        mins: Math.max(1, Math.round(sec / 60)) + ' 分钟', sets: sets + ' 组',
        cls: i === 0 ? 'plan focused' : 'plan' };
    });
    rows.push({ id: '__new', name: '+ 新建方案', desc: '从动作库挑动作，自己定组数和时长', mins: '', sets: '', cls: rows.length ? 'plan' : 'plan focused' });
    this.setData({ rows });
  },

  refresh() {
    this.setData({ rows: this.data.rows.map((r, i) => ({ ...r, cls: i === this.idx ? 'plan focused' : 'plan' })) });
  },

  start() {
    const r = this.data.rows[this.idx];
    if (r.id === '__new') { getApp().globalData.draft = { id: 'mine-' + Date.now(), name: '我的方案', blocks: [] }; wx.navigateTo({ url: '/pages/builder/index' }); return; }
    getApp().globalData.plan = this.all[this.idx];
    wx.navigateTo({ url: '/pages/train/index' });
  },

  onKeyUp(event) {
    const c = event.code;
    if (c === 'ArrowUp' || c === 'ArrowDown' || c === 'ArrowLeft' || c === 'ArrowRight') {
      this.idx = (this.idx + (c === 'ArrowUp' || c === 'ArrowRight' ? 1 : this.data.rows.length - 1)) % this.data.rows.length;
      this.refresh();
      event.preventDefault();
    } else if (c === 'Enter') {
      this.start();
    }
  },
};
</script>

<page>
  <view class="container">
    <text class="title">今天练什么？</text>
    <view class="list">
      <view ink:for="{{rows}}" ink:key="id" class="{{item.cls}}">
        <text class="name">{{item.name}}</text>
        <text class="meta">{{item.mins}} · {{item.sets}}</text>
        <text class="desc">{{item.moves}}</text>
      </view>
    </view>
    <text class="hint">{{hint}}</text>
  </view>
</page>

<style>
.container { display: flex; flex-direction: column; height: 100vh; padding: 10px 18px; box-sizing: border-box; background: #000; }
.title { color: #40FF5E; font-size: 15px; line-height: 20px; margin: 4px 0 8px; }
.list { flex: 1; display: flex; flex-direction: column; gap: 8px; }
.plan { display: flex; flex-direction: column; padding: 8px 10px; border: 1px solid #40FF5E; border-radius: 8px; opacity: 0.45; }
.plan.focused { opacity: 1; }
.name { color: #40FF5E; font-size: 14px; line-height: 18px; }
.meta { color: #40FF5E; opacity: 0.75; font-size: 11px; line-height: 14px; margin-top: 2px; }
.desc { color: #40FF5E; opacity: 0.6; font-size: 11px; line-height: 14px; margin-top: 4px; }
.hint { color: #40FF5E; opacity: 0.55; font-size: 10px; line-height: 14px; text-align: center; margin-top: 6px; }
</style>
