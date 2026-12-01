<script def>
{
  "navigationBarTitleText": "编排方案"
}
</script>

<script setup>
import { PARTS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';

// 个人方案编排：列表里每个动作一行(组数/时长/休息)，镜腿上下选行，左右调数值，单击进动作库加动作，双击保存。
// ponytail: 持久化用 wx.setStorageSync 本地存，换设备会丢；上后端时换成接口。
const FIELDS = ['sets', 'workSec', 'restSec'];
const STEP = { sets: 1, workSec: 5, restSec: 5 };
const MIN = { sets: 1, workSec: 10, restSec: 0 };
const MAX = { sets: 10, workSec: 120, restSec: 90 };

export default {
  data: { rows: [], hint: '', fieldText: '', total: '' },

  onLoad() {
    const saved = wx.getStorageSync('myPlans') || [];
    this.plans = saved;
    this.plan = { id: 'mine-' + Date.now(), name: '我的方案', blocks: [], editing: true };
    this.row = 0; this.field = 0;       // 0=组数 1=时长 2=休息
    this.part = '全身';
    this.refresh();
  },

  setPicked(slugs) {
    for (const s of slugs) {
      if (!this.plan.blocks.find(b => b.slug === s)) this.plan.blocks.push({ slug: s, sets: 2, workSec: 30, restSec: 15 });
    }
    this.refresh();
  },

  refresh() {
    const rows = this.plan.blocks.map((b, i) => {
      const m = MOVES[b.slug];
      const vals = [b.sets + '组', b.workSec + '秒', b.restSec + '秒'];
      return { slug: b.slug, name: m.name, cls: i === this.row ? 'row focused' : 'row',
        sets: this.mark(vals[0], 0), work: this.mark(vals[1], 1), rest: this.mark(vals[2], 2) };
    });
    const total = this.plan.blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
    this.setData({ rows, fieldText: ['组数', '时长', '休息'][this.field], total: rows.length ? `共 ${Math.ceil(total / 60)} 分钟` : '',
      hint: rows.length ? '上下选动作 · 左右调数值 · 单击换项/加动作 · 双击保存' : '单击从动作库添加动作' });
  },

  mark(text, f) { return (this.field === f && this.row < this.plan.blocks.length) ? '[' + text + ']' : text; },

  adjust(d) {
    const b = this.plan.blocks[this.row];
    if (!b) return;
    const k = FIELDS[this.field];
    b[k] = Math.min(MAX[k], Math.max(MIN[k], b[k] + d * STEP[k]));
    this.refresh();
  },

  onKeyUp(event) {
    const c = event.code;
    if (!this.plan.blocks.length && c !== 'Enter' && c !== 'Backspace') return;
    if (c === 'ArrowDown') { this.row = Math.min(this.plan.blocks.length - 1, this.row + 1); this.refresh(); }
    else if (c === 'ArrowUp') { this.row = Math.max(0, this.row - 1); this.refresh(); }
    else if (c === 'ArrowRight') { this.adjust(1); }
    else if (c === 'ArrowLeft') { this.adjust(-1); }
    else if (c === 'Enter') {
      this.field = (this.field + 1) % 4;       // 组数→时长→休息→"添加动作"
      if (this.field === 3) {
        wx.navigateTo({ url: `/pages/library/index?part=${this.part}&level=入门&picked=${this.plan.blocks.map(b => b.slug).join(',')}` });
        this.field = 0;
      } else this.refresh();
    } else if (c === 'Backspace') {
      if (!this.plan.blocks.length) return;
      this.plans = this.plans.filter(p => p.id !== this.plan.id).concat([this.plan]);
      wx.setStorageSync('myPlans', this.plans);
      wx.navigateBack();
    }
    event.preventDefault();
  },
};
</script>

<page>
  <view class="container">
    <text class="total">{{total}}</text>
    <view class="rows">
      <view ink:for="{{rows}}" ink:key="slug" class="{{item.cls}}">
        <text class="name">{{item.name}}</text>
        <text class="vals">{{item.sets}} · {{item.work}} · {{item.rest}}</text>
      </view>
    </view>
    <text class="hint">{{hint}}</text>
  </view>
</page>

<style>
.container { display: flex; flex-direction: column; height: 100vh; padding: 10px 18px; box-sizing: border-box; background: #000; }
.total { color: #40FF5E; opacity: 0.75; font-size: 12px; line-height: 16px; margin-bottom: 6px; }
.rows { flex: 1; display: flex; flex-direction: column; gap: 6px; }
.row { display: flex; justify-content: space-between; padding: 6px 10px; border: 1px solid #40FF5E; border-radius: 6px; opacity: 0.4; }
.row.focused { opacity: 1; }
.name { color: #40FF5E; font-size: 13px; line-height: 18px; }
.vals { color: #40FF5E; font-size: 13px; line-height: 18px; }
.hint { color: #40FF5E; opacity: 0.5; font-size: 10px; line-height: 14px; text-align: center; margin-top: 6px; }
</style>
