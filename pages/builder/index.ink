<script def>
{
  "navigationBarTitleText": "编排方案"
}
</script>

<script setup>
import { MOVES } from '../../lib/moves.js';
import { createEditor, persist, builderKey } from '../../lib/editor.js';

// 排课页：只负责调数值和保存（加动作在动作库页点"加入"）。
// 镜腿：前后滑 = 选动作（向前滑 = 下一行）；左右滑 = 调当前行高亮项（组数/时长/休息）；单击 = 切换调哪项；双击 = 保存并返回首页。
// 空列表时任何键都直接跳动作库。草稿在 globalData.draft，保存进 wx storage('myPlans')。
const LABELS = ['组数', '时长', '休息'];

export default {
  data: { rows: [], selRow: 0, selField: 0, hint: '', field: '', total: '', empty: true, tipCls: 'tip', plusRow: -1, plusField: -1 },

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
  tapSave() { this.doSave(); },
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
    const rows = blocks.map((b, i) => ({
      slug: b.slug, name: MOVES[b.slug].name,
      v0: b.sets + '组', v1: b.workSec + '秒', v2: b.restSec + '秒'
    }));
    const total = blocks.reduce((a, b) => a + b.sets * (b.workSec + b.restSec), 0);
    const seen = wx.getStorageSync('hint.builder') || 0;
    this.setData({ rows, selRow: row, selField: f, empty: !rows.length, field: rows.length ? '◀ 调整 ' + LABELS[f] + ' ▶' : '', tipCls: seen >= 3 ? 'tip hide' : 'tip',
      total: rows.length ? `共 ${Math.ceil(total / 60)} 分钟 · ${blocks.reduce((a, b) => a + b.sets, 0)} 组` : '',
      hint: rows.length ? '上下选动作 · 左右调数值 · 单击换项 · 双击保存'
                         : (saved ? '方案已清空，双击删除这个方案，其他键去动作库' : '方案是空的，按任意键去动作库挑动作') });
  },

  doSave() {
    wx.setStorageSync('myPlans', persist(wx.getStorageSync('myPlans') || [], this.draft));
    getApp().globalData.draft = null;
    wx.navigateBack();
  },

  onKeyUp(event) {
    const seen = wx.getStorageSync('hint.builder') || 0;
    if (seen < 3) { wx.setStorageSync('hint.builder', seen + 1); if (this.data.tipCls !== 'tip hide') this.setData({ tipCls: 'tip hide' }); }
    // 决策在 lib/editor.js 的 builderKey：双击 = 保存返回（永远优先）；空列表时其余键（含单击）都去动作库
    const r = builderKey(this.editor, event.code);
    if (!r) return;
    event.preventDefault();
    if (r === 'save') this.doSave();
    else if (r === 'library') this.goLibrary();
    else this.refresh();
  },

};
</script>

<page>
  <view class="root">
    <view class="hdr"><text>编排方案</text><text class="r">{{total}}</text></view>

    <view class="lswrap"><scroll-view scroll-y class="list">
      <view ink:for="{{rows}}" ink:key="slug" class="row" data-i="{{index}}" bindtap="tapRow">
        <view class="bar" ink:if="{{selRow === index}}"></view>
        <view class="row-inner" ink:if="{{selRow === index}}">
          <view class="t2">
            <text class="t">{{item.name}}</text>
            <view class="del" data-i="{{index}}" catchtap="tapDel"><text>✕</text></view>
          </view>
          <view class="pills">
            <view class="pill" data-i="{{index}}" data-f="0" catchtap="tapPill">
              <text>{{item.v0}}</text>
              <view class="pill-on" ink:if="{{selField === 0}}"></view>
            </view>
            <view class="pill" data-i="{{index}}" data-f="1" catchtap="tapPill">
              <text>{{item.v1}}</text>
              <view class="pill-on" ink:if="{{selField === 1}}"></view>
            </view>
            <view class="pill" data-i="{{index}}" data-f="2" catchtap="tapPill">
              <text>{{item.v2}}</text>
              <view class="pill-on" ink:if="{{selField === 2}}"></view>
            </view>
          </view>
        </view>
        <view class="row-dim" ink:if="{{selRow !== index}}">
          <view class="t2">
            <text class="t">{{item.name}}</text>
            <view class="del" data-i="{{index}}" catchtap="tapDel"><text>✕</text></view>
          </view>
          <view class="pills">
            <view class="pill" data-i="{{index}}" data-f="0" catchtap="tapPill"><text>{{item.v0}}</text></view>
            <view class="pill" data-i="{{index}}" data-f="1" catchtap="tapPill"><text>{{item.v1}}</text></view>
            <view class="pill" data-i="{{index}}" data-f="2" catchtap="tapPill"><text>{{item.v2}}</text></view>
          </view>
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
/* ink:for 的项 class 必须写死（AIUI 校验规则），所以边框和亮度放在子元素上：选中 = 粗框全亮 + 左侧亮条，其余 = 细框暗 */
.row { position: relative; margin-bottom: 6px; }
.bar { position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: #40FF5E; border-radius: 10px 0 0 10px; }
.row-inner { display: flex; flex-direction: column; border: 2px solid #40FF5E; border-radius: 10px; padding: 5px 11px; }
.row-dim { display: flex; flex-direction: column; border: 1px solid #40FF5E; border-radius: 10px; padding: 6px 12px; opacity: 0.32; }
.t2 { display: flex; flex-direction: row; justify-content: space-between; align-items: center; }
.t { display: block; font-size: 14px; line-height: 20px; }
.del { padding: 0 6px; opacity: 0.6; font-size: 14px; }
.pills { display: flex; flex-direction: row; gap: 6px; margin-top: 4px; }
.pill { border: 1px solid #40FF5E; border-radius: 10px; padding: 2px 10px; font-size: 12px; line-height: 16px; opacity: 0.7; position: relative; }
.pill.on { background: #40FF5E; color: #000; opacity: 1; font-weight: bold; }
.pill-on { position: absolute; left: 0; top: 0; bottom: 0; width: 2px; background: #40FF5E; border-radius: 10px 0 0 10px; }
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
