<script def>
{
  "navigationBarTitleText": "编排方案"
}
</script>

<script setup>
import { MOVES } from '../../lib/moves.js';
import { createEditor, persist } from '../../lib/editor.js';

// 编排页：只负责调数值和保存（加动作在动作库页点"加入"）。
// 镜腿：上下 = 选动作；左右 = 调当前行高亮项（组数/时长/休息）；单击 = 切换调哪项；双击 = 保存并返回首页。
// 空列表时任何操作都直接跳动作库。草稿在 globalData.draft，保存进 wx storage('myPlans')。
const LABELS = ['组数', '时长', '休息'];

export default {
  data: { rows: [], hint: '', field: '', total: '', empty: true, tipCls: 'tip' },

  onShow() {
    const app = getApp();
    if (!app.globalData.draft) app.globalData.draft = { id: 'mine-' + Date.now(), name: '我的方案', blocks: [] };
    if (!this.editor || this.draft !== app.globalData.draft) {   // 新草稿才重建, 从动作库回来保持光标
      this.draft = app.globalData.draft;
      this.editor = createEditor(this.draft);
    }
    this.refresh();
  },

  goLibrary() { wx.navigateTo({ url: '/pages/library/index' }); },

  refresh() {
    const blocks = this.draft.blocks, saved = (wx.getStorageSync('myPlans') || []).some(p => p.id === this.draft.id);
    const rows = blocks.map((b, i) => {
      const vals = [b.sets + '组', b.workSec + '秒', b.restSec + '秒'];
      const { row, f } = this.editor.state;
      const mk = (t, k) => f === k ? '[' + t + ']' : t;      // 正在调的项加方括号
      return { slug: b.slug, name: MOVES[b.slug].name, cls: i === row ? 'row on' : 'row',
        v0: mk(vals[0], 0), v1: mk(vals[1], 1), v2: mk(vals[2], 2) };
    });
    const total = blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
    const seen = wx.getStorageSync('hint.builder') || 0;
    this.setData({ rows, empty: !rows.length, field: rows.length ? '◀ 调整 ' + LABELS[this.editor.state.f] + ' ▶' : '', tipCls: seen >= 3 ? 'tip hide' : 'tip',
      total: rows.length ? `共 ${Math.ceil(total / 60)} 分钟 · ${blocks.reduce((a, b) => a + b.sets, 0)} 组` : '',
      hint: rows.length ? '上下选动作 · 左右调数值 · 单击换项 · 双击保存'
                         : (saved ? '方案已清空，双击删除这个方案，其他键去动作库' : '方案是空的，按任意键去动作库挑动作') });
  },

  onKeyUp(event) {
    event.preventDefault();
    const seen = wx.getStorageSync('hint.builder') || 0;
    if (seen < 3) { wx.setStorageSync('hint.builder', seen + 1); if (this.data.tipCls !== 'tip hide') this.setData({ tipCls: 'tip hide' }); }
    if (event.code === 'Backspace') {            // 返回键永远优先
      wx.setStorageSync('myPlans', persist(wx.getStorageSync('myPlans') || [], this.draft));   // 空方案 = 删除
      getApp().globalData.draft = null;
      wx.navigateBack(); return;
    }
    const r = this.editor.key(event.code);
    if (r === 'library') this.goLibrary();
    else if (r) this.refresh();
  },

};
</script>

<page>
  <view class="root">
    <view class="hdr"><text>编排方案</text><text class="r">{{total}}</text></view>
    <text class="fld">{{field}}</text>
    <view class="list">
      <view ink:for="{{rows}}" ink:key="slug" class="{{item.cls}}">
        <view class="t2"><text class="t">{{item.name}}</text><text class="v">{{item.v0}} · {{item.v1}} · {{item.v2}}</text></view>
      </view>
    </view>
    <text class="{{tipCls}}">{{hint}}</text>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; height: 100vh; padding: 28px 16px 18px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; justify-content: space-between; font-size: 12px; line-height: 16px; opacity: 0.55; }
.r { font-variant-numeric: tabular-nums; }
.fld { font-size: 13px; line-height: 18px; font-weight: bold; margin: 8px 0 2px; }
.list { flex: 1; display: flex; flex-direction: column; gap: 6px; justify-content: center; }
.row { border: 1px solid #40FF5E; border-radius: 10px; padding: 6px 12px; opacity: 0.32; }
.row.on { border-width: 2px; padding: 5px 11px; opacity: 1; }
.t2 { display: flex; justify-content: space-between; align-items: baseline; }
.t { font-size: 14px; line-height: 20px; }
.v { font-size: 13px; line-height: 18px; font-variant-numeric: tabular-nums; }
.tip { font-size: 11px; line-height: 15px; opacity: 0.5; text-align: center; margin-top: 8px; }
.tip.hide { display: none; }
</style>
