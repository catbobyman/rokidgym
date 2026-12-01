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
  data: { rows: [], hint: '', field: '', total: '', empty: true, tipCls: 'tip', plusRow: -1, plusField: -1 },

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

  // ---- 触屏（手机）：点行选中，点胶囊弹出 −/+，点按钮调值。和镜腿共用 editor ----
  tapRow(e) { this.editor.state.row = Number(e.currentTarget.dataset.i); this.refresh(); },
  tapPill(e) {
    const d = e.currentTarget.dataset;
    this.editor.state.row = Number(d.i); this.editor.state.f = Number(d.f);
    this.setData({ plusRow: Number(d.i), plusField: Number(d.f) }); this.refresh();
  },
  tapAdj(e) {
    const d = e.currentTarget.dataset;
    this.editor.state.row = Number(d.i); this.editor.state.f = Number(d.f);
    this.editor.key(d.d === 'up' ? 'ArrowRight' : 'ArrowLeft');
    this.setData({ plusRow: -1, plusField: -1 }); this.refresh();
  },
  tapAdd() { this.goLibrary(); },
  tapSave() { this.onKeyUp({ code: 'Backspace', preventDefault() {} }); },
  tapDel(e) {
    const i = Number(e.currentTarget.dataset.i);
    this.draft.blocks.splice(i, 1);
    this.editor.state.row = Math.max(0, Math.min(this.editor.state.row, this.draft.blocks.length - 1));
    this.setData({ plusRow: -1 }); this.refresh();
    if (!this.draft.blocks.length) this.goLibrary();
  },

  refresh() {
    const blocks = this.draft.blocks, saved = (wx.getStorageSync('myPlans') || []).some(p => p.id === this.draft.id);
    const { row, f } = this.editor.state;
    const rows = blocks.map((b, i) => {
      const mk = (t, k) => (i === row && f === k) ? 'pill on' : 'pill';   // 高亮 = 正在调的项
      return { slug: b.slug, name: MOVES[b.slug].name, cls: i === row ? 'row on' : 'row',
        v0: b.sets + '组', v1: b.workSec + '秒', v2: b.restSec + '秒', c0: mk(0, 0), c1: mk(0, 1), c2: mk(0, 2) };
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

    <view class="lswrap"><scroll-view scroll-y class="list">
      <view ink:for="{{rows}}" ink:key="slug" class="{{item.cls}}" data-i="{{index}}" bindtap="tapRow">
        <view class="t2">
          <text class="t">{{item.name}}</text>
          <view class="del" data-i="{{index}}" catchtap="tapDel"><text>✕</text></view>
        </view>
        <view class="pills">
          <view class="{{item.c0}}" data-i="{{index}}" data-f="0" catchtap="tapPill"><text>{{item.v0}}</text></view>
          <view class="{{item.c1}}" data-i="{{index}}" data-f="1" catchtap="tapPill"><text>{{item.v1}}</text></view>
          <view class="{{item.c2}}" data-i="{{index}}" data-f="2" catchtap="tapPill"><text>{{item.v2}}</text></view>
        </view>
        <view class="adj" ink:if="{{plusRow == index}}">
          <view class="btn minus" data-i="{{index}}" data-f="{{plusField}}" data-d="down" catchtap="tapAdj"><text>−</text></view>
          <view class="btn plus" data-i="{{index}}" data-f="{{plusField}}" data-d="up" catchtap="tapAdj"><text>＋</text></view>
        </view>
      </view>
    </scroll-view></view>

    <text class="{{tipCls}}">{{hint}}</text>
    <view class="add" bindtap="tapAdd"><text>＋ 添加动作</text></view>
    <view class="save" bindtap="tapSave"><text>保存并返回</text></view>
  </view>
</page>

<style>
.root { position: relative; display: flex; flex-direction: column; height: 100vh; padding: 28px 16px 112px; box-sizing: border-box; background: #000; color: #40FF5E; max-width: 480px; margin: 0 auto; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; font-size: 12px; line-height: 16px; opacity: 0.55; margin-bottom: 8px; flex-shrink: 0; }
.r { display: block; }
.lswrap { flex: 1; min-height: 0; overflow: hidden; }
.list { height: 100%; }
.row { border: 1px solid #40FF5E; border-radius: 10px; padding: 6px 12px; opacity: 0.32; margin-bottom: 6px; }
.row.on { border-width: 2px; padding: 5px 11px; opacity: 1; }
.t2 { display: flex; flex-direction: row; justify-content: space-between; align-items: center; }
.t { display: block; font-size: 14px; line-height: 20px; }
.del { padding: 0 6px; opacity: 0.6; font-size: 14px; }
.pills { display: flex; flex-direction: row; gap: 6px; margin-top: 4px; }
.pill { border: 1px solid #40FF5E; border-radius: 10px; padding: 2px 10px; font-size: 12px; line-height: 16px; opacity: 0.7; }
.pill.on { background: #40FF5E; color: #000; opacity: 1; font-weight: bold; }
.adj { display: flex; flex-direction: row; gap: 8px; margin-top: 6px; }
.btn { flex: 1; border: 1px solid #40FF5E; border-radius: 8px; text-align: center; padding: 4px 0; font-size: 18px; line-height: 22px; }
.btn.plus { background: #40FF5E; color: #000; font-weight: bold; }
.add { position: absolute; left: 16px; right: 16px; bottom: 64px; border: 1px dashed #40FF5E; border-radius: 10px; text-align: center; padding: 7px 0; font-size: 13px; opacity: 0.6; }
.save { position: absolute; left: 16px; right: 16px; bottom: 12px; background: #40FF5E; color: #000; border-radius: 10px; text-align: center; padding: 8px 0; font-size: 14px; font-weight: bold; flex-shrink: 0; }
.tip { display: block; position: absolute; left: 16px; right: 16px; bottom: 100px; font-size: 10px; line-height: 13px; opacity: 0.45; text-align: center; }
.tip.hide { display: none; }
.tb text { display: block; }
.btn text { display: block; }
.add text { display: block; }
.save text { display: block; }
.del text { display: block; }
.pill text { display: block; }
</style>
