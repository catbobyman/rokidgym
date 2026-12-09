<script def>
{
  "navigationBarTitleText": "自己排"
}
</script>

<script setup>
import { currentDraft, setCurrentDraft, setCurrentPlan } from '../../platform/appstate.js';
import { loadPlans, savePlans } from '../../platform/storage.js';
import { draftKey, draftMenu, draftSummary, editValue, fieldLabel, manualDraft, persist, stepValue } from '../../rules/plan-edit.js';
import { menuView } from '../../rules/menu.js';
import { arrive, hear } from '../../platform/agent.js';

export default {
  data: { title: '自己排', summary: '', rows: [], hint: '', pos: '', prev: false, next: false, editing: false, browsing: true, value: '' },

  onLoad() {
    this.draft = currentDraft() || manualDraft(null);
    setCurrentDraft(this.draft);
    this.menu = draftMenu(this.draft, loadPlans().some((p) => p.id === this.draft.id));
  },
  onShow() {
    if (arrive('plan', () => {})) { this.reload(); return; }      // 从跟练页退回来，工作台上已经换了一套（跟练中说了换一套）：换上来
    if (this.fromPicker) {
      this.menu.select(this.menu.level().rows.findIndex((r) => r.id === 'add'));
      this.fromPicker = false;
    }
    this.refresh();
  },

  refresh() {
    const menu = this.menu;
    menu.select(Math.min(menu.sel(), menu.level().rows.length - 1));
    const edit = this.pending;
    this.setData(edit ? {
      title: fieldLabel(edit.field), editing: true, browsing: false, value: editValue(edit.field, edit.value), summary: '', pos: '', prev: false, next: false,
      hint: '前后滑加减 · 单击确认 · 双击取消',
    } : { ...menuView(menu.level(), menu.sel(), false), editing: false, browsing: true,
      summary: draftSummary(this.draft), hint: '滑动选行 · 单击确认 · 双击返回' });
  },

  enter() {
    const pending = this.pending;
    if (pending) {
      this.draft.blocks[pending.index][pending.field] = pending.value;
      this.pending = null;
      this.refresh();
      return;
    }
    const row = this.menu.row();
    if (row && row.pick) {
      const { index, field } = row.pick;
      this.pending = { index, field, value: this.draft.blocks[index][field] };
      this.refresh();
      return;
    }
    const res = this.menu.enter();
    if (res && res.go === 'library') {
      this.fromPicker = true;
      wx.navigateTo({ url: '/pages/library/index?pick=1' });
      return;
    }
    if (res && res.go === 'train') { this.start(); return; }
    if (res && res.go === 'back') { this.tapBack(); return; }
    if (res && res.go === 'save') {
      savePlans(persist(loadPlans(), this.draft));
      this.exit();
      return;
    }
    this.refresh();
  },

  // 开练手上这一套。点「开练」和说「开始」走的都是这里
  start() {
    setCurrentPlan(manualDraft(this.draft));
    wx.navigateTo({ url: '/pages/train/index' });
  },

  // 被叫醒：听一句话，交给对话那条路（platform/agent.js）。已经在工作台上了，新排的那份直接换上来，不用跳页；说开始就开练
  onVoiceWakeup(event) {
    hear(event, () => ({ page: 'plan' }), (e) => {
      if (e.type !== 'goto') return;
      if (e.page === 'train') this.start(); else this.reload();
    });
  },
  reload() { this.pending = null; this.fromPicker = false; this.onLoad(); this.refresh(); },

  exit() { setCurrentDraft(null); wx.navigateBack(); },
  cancel() { this.pending = null; this.refresh(); },
  adjust(direction) {
    const edit = this.pending;
    edit.value = stepValue(edit.field, edit.value, direction);
    this.refresh();
  },
  tapLess() { this.adjust(-1); },
  tapMore() { this.adjust(1); },
  tapConfirm() { this.enter(); },
  tapCancel() { this.cancel(); },
  tapBack() { if (this.menu.back()) this.refresh(); else this.exit(); },
  tapRow(e) { this.menu.select(Number(e.currentTarget.dataset.i)); this.enter(); },
  tapNext() { this.menu.page(1); this.refresh(); },
  tapPrev() { this.menu.page(-1); this.refresh(); },

  onKeyUp(event) {
    const act = draftKey(event.code, this.menu.path(), !!this.pending);
    if (!act) return;
    event.preventDefault();
    if (act === 'enter') this.enter();
    else if (act === 'cancel') this.cancel();
    else if (act === 'back') this.tapBack();
    else if (act === 'more' || act === 'less') this.adjust(act === 'more' ? 1 : -1);
    else { this.menu.move(act === 'next' ? 1 : -1); this.refresh(); }
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr">
      <text class="title">{{title}}</text>
      <view class="acts">
        <text class="pos">{{pos}}</text>
        <text class="tap" ink:if="{{browsing}}" bindtap="tapBack">返回</text>
        <text class="tap" ink:if="{{prev}}" bindtap="tapPrev">‹</text>
        <text class="tap" ink:if="{{next}}" bindtap="tapNext">›</text>
      </view>
    </view>
    <text class="summary" ink:if="{{browsing}}">{{summary}}</text>
    <view class="list" ink:if="{{browsing}}">
      <view ink:for="{{rows}}" ink:key="id" class="row" data-i="{{item.i}}" bindtap="tapRow">
        <text class="mark">{{item.mark}}</text>
        <text class="name-on" ink:if="{{item.sel}}">{{item.name}}</text>
        <text class="name-off" ink:if="{{item.off}}">{{item.name}}</text>
        <text class="value-on" ink:if="{{item.sel}}">{{item.value}}</text>
        <text class="value-off" ink:if="{{item.off}}">{{item.value}}</text>
      </view>
    </view>
    <view class="list" ink:if="{{editing}}">
      <view class="controls">
        <text class="choice" bindtap="tapLess">−</text>
        <text class="number">{{value}}</text>
        <text class="choice" bindtap="tapMore">+</text>
      </view>
      <view class="controls">
        <text class="choice" bindtap="tapCancel">取消</text>
        <text class="choice" bindtap="tapConfirm">确认</text>
      </view>
    </view>
    <text class="hint">{{hint}}</text>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 20px 24rpx 16px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; width: 100%; }
.acts { display: flex; flex-direction: row; align-items: baseline; }
.title, .pos, .summary { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
.tap { display: block; margin-left: 16rpx; font-size: 22px; line-height: 20px; opacity: 0.6; }
.list { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: stretch; justify-content: center; }
.row { display: flex; flex-direction: row; align-items: center; width: 100%; height: 48px; }
.mark { display: block; width: 32rpx; font-size: 20px; line-height: 48px; }
.name-on, .name-off { display: block; flex: 1; width: 212rpx; font-size: 20px; line-height: 24px; }
.name-on { font-weight: bold; }
.value-on, .value-off { display: block; width: 166rpx; font-size: 16px; line-height: 24px; text-align: right; }
.controls { display: flex; flex-direction: row; justify-content: space-between; align-items: center; width: 100%; }
.choice { display: block; font-size: 18px; padding: 8px 12rpx; opacity: 0.6; }
.number { display: block; font-size: 36px; font-weight: bold; }
.name-off, .value-off, .hint { opacity: 0.35; }
.hint { display: block; width: 100%; font-size: 14px; line-height: 20px; margin-top: 8px; }
</style>
