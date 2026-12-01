<script def>
{
  "navigationBarTitleText": "编排方案"
}
</script>

<script setup>
import { MOVES } from '../../lib/moves.js';
import { createEditor } from '../../lib/editor.js';

// 编排页：只负责调数值和保存（加动作在动作库页点"加入"）。
// 镜腿：上下 = 选动作；左右 = 调当前行高亮项（组数/时长/休息）；单击 = 切换调哪项；双击 = 保存并返回首页。
// 空列表时任何操作都直接跳动作库。草稿在 globalData.draft，保存进 wx storage('myPlans')。
const LABELS = ['组数', '时长', '休息'];

export default {
  data: { rows: [], hint: '', field: '', total: '', empty: true },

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
    const blocks = this.draft.blocks;
    const rows = blocks.map((b, i) => {
      const vals = [b.sets + '组', b.workSec + '秒', b.restSec + '秒'];
      const { row, f } = this.editor.state;
      const mk = (t, k) => f === k ? '[' + t + ']' : t;
      return { slug: b.slug, name: MOVES[b.slug].name, cls: i === row ? 'row focused' : 'row',
        v0: mk(vals[0], 0), v1: mk(vals[1], 1), v2: mk(vals[2], 2) };
    });
    const total = blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
    this.setData({ rows, empty: !rows.length, field: rows.length ? '调整：' + LABELS[this.editor.state.f] : '',
      total: rows.length ? `共 ${Math.ceil(total / 60)} 分钟 · ${blocks.reduce((a, b) => a + b.sets, 0)} 组` : '',
      hint: rows.length ? '上下选动作 · 左右调数值 · 单击换项 · 双击保存' : '方案是空的，按任意键去动作库挑动作' });
  },

  onKeyUp(event) {
    event.preventDefault();
    if (event.code === 'Backspace') {            // 返回键永远优先, 空列表也要能退出去
      getApp().globalData.draft = null;
      wx.navigateBack(); return;
    }
    const r = this.editor.key(event.code);
    if (r === 'library') this.goLibrary();
    else if (r === 'saved') {
      const saved = (wx.getStorageSync('myPlans') || []).filter(p => p.id !== this.draft.id);
      wx.setStorageSync('myPlans', saved.concat([this.draft]));
      getApp().globalData.draft = null;
      wx.navigateBack();
    } else if (r) this.refresh();
  },

};
</script>

<page>
  <view class="container">
    <text class="title">编排方案</text>
    <text class="total">{{total}}</text>
    <text class="field">{{field}}</text>
    <view class="rows">
      <view ink:for="{{rows}}" ink:key="slug" class="{{item.cls}}">
        <text class="name">{{item.name}}</text>
        <text class="vals">{{item.v0}} · {{item.v1}} · {{item.v2}}</text>
      </view>
    </view>
    <text class="hint">{{hint}}</text>
  </view>
</page>

<style>
.container { display: flex; flex-direction: column; height: 100vh; padding: 10px 18px; box-sizing: border-box; background: #000; }
.title { color: #40FF5E; font-size: 15px; line-height: 20px; }
.total { color: #40FF5E; opacity: 0.75; font-size: 12px; line-height: 16px; }
.field { color: #40FF5E; font-size: 12px; line-height: 16px; margin-bottom: 6px; }
.rows { flex: 1; display: flex; flex-direction: column; gap: 6px; }
.row { display: flex; justify-content: space-between; padding: 6px 10px; border: 1px solid #40FF5E; border-radius: 6px; opacity: 0.4; }
.row.focused { opacity: 1; }
.name { color: #40FF5E; font-size: 13px; line-height: 18px; }
.vals { color: #40FF5E; font-size: 13px; line-height: 18px; }
.hint { color: #40FF5E; opacity: 0.5; font-size: 10px; line-height: 14px; text-align: center; margin-top: 6px; }
</style>
