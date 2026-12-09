<script def>
{
  "navigationBarTitleText": "AI 排课"
}
</script>

<script setup>
import { hintSeen, bumpHint, loadMemory, saveMemory, loadRecords } from '../../platform/storage.js';
import { setCurrentPlan } from '../../platform/appstate.js';
import { menuAction, menuView } from '../../rules/menu.js';
import { createAiMenu } from '../../rules/ai-plan.js';
import { defaults, likesOf, notePick } from '../../rules/memory.js';
import { arrive, hear } from '../../platform/agent.js';

// 行上的 go 写的是页面名，地址只在这里写
const PAGES = { train: '/pages/train/index', plan: '/pages/plan/index' };

// AI 排课页：一页三层。条件层（时长 / 部位 / 难度 / 器械）→ 值层（选一个值就回到条件层）→ 结果层（排出来的方案）。
// 「排课」「开练」不混在列表里，各自是列表下面单独的一个按钮（2026-12-02 小陈定）。一进页面选中在第一行，滑到最后才到按钮。
// 眼镜：向前滑、向后滑移动选中（按钮是最后一站，到头绕回），单击进入，双击回上一层；第一层的双击不拦，就是返回首页。
//      动作行只给人看，单击没反应；滑到「开练」按钮单击才开练。
// 手机：点行进入，点按钮触发。列表比一屏长时右上角有「‹ ›」，点一下翻一屏：手机没有滑动，靠它翻页；眼镜用滑动就行。不判断设备。
// 每一层显示什么、怎么排，在 rules/ai-plan.js 和 rules/planner.js。
export default {
  data: { title: 'AI 排课', pos: '', rows: [], showHint: true, note: '', result: false, prev: false, next: false,
    button: null, btnName: '', btnSel: false, btnOff: false },

  // 条件记在菜单里。从跟练页返回时页面还在，所以条件和停在哪一层都还在。
  // 打开时的默认条件和好感度从偏好记忆和训练记录里来（常用时长、练过什么是从训练记录里数的）；在值层手选了难度、器械，记回记忆（记什么由 rules/memory.js 定）
  onLoad() {
    const mem = loadMemory(), records = loadRecords();
    this.menu = createAiMenu({
      initial: defaults(mem, records, Date.now()),
      likes: likesOf(mem, records),
      onPick: (pick) => saveMemory(notePick(loadMemory(), pick)),
    });
  },
  onShow() { arrive('ai-plan', (page) => wx.navigateTo({ url: PAGES[page] })); this.refresh(); },   // 从跟练页退回来、还要接着去别的页面的，接着走

  refresh() {
    const menu = this.menu;
    menu.select(menu.sel());                        // 行变少时，把选中拉回范围内
    const level = menu.level();
    const result = !!level.result;
    const view = menuView(level, menu.sel(), !result && hintSeen('ai-plan') < 3);
    this.setData(Object.assign(view, {
      result,
      note: level.note || '',                       // 结果层底部那一行：放宽了什么、排不满时的真实时长
      btnName: view.button ? view.button.name : '', // 列表下面的按钮：条件层是「排课」，结果层是「开练」
      btnSel: !!(view.button && view.button.sel),
      btnOff: !!(view.button && view.button.off),
    }));
  },

  // 被叫醒：听一句话，交给对话那条路（platform/agent.js）。排出来的方案放上工作台，去自己排页看和改
  onVoiceWakeup(event) { hear(event, () => ({ page: 'ai-plan' }), (e) => { if (e.type === 'goto') wx.navigateTo({ url: PAGES[e.page] }); }); },

  // 进入选中的那一行：选了一个值（菜单自己会回到条件层）、进了下一层、点了按钮去跟练页，或者什么也不发生
  enter() {
    const res = this.menu.enter();
    if (res && res.go) {
      setCurrentPlan(res.plan);
      wx.navigateTo({ url: PAGES[res.go] });
      return;
    }
    this.refresh();
  },

  // 手机：点哪行就选中哪行并进入。结果层的动作行点了没反应（它们只给人看）
  tapRow(e) { this.menu.select(Number(e.currentTarget.dataset.i)); this.enter(); },

  // 手机：点列表下面的按钮
  tapButton() {
    if (!this.data.button) return;
    this.menu.select(this.data.button.i);
    this.enter();
  },

  // 手机：列表比一屏长时翻一屏
  tapPrev() { this.menu.page(-1); this.refresh(); },
  tapNext() { this.menu.page(1); this.refresh(); },

  onKeyUp(event) {
    const menu = this.menu;
    const act = menuAction(event.code, menu.path());
    if (!act) return;                               // 不处理的键（条件层的双击）不拦，交给系统返回首页
    event.preventDefault();
    if (act === 'enter') { this.enter(); return; }
    if (act === 'back') menu.back();
    else menu.move(act === 'next' ? 1 : -1);
    if (hintSeen('ai-plan') < 3) bumpHint('ai-plan');
    this.refresh();
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr">
      <text class="title">{{title}}</text>
      <view class="acts">
        <text class="pos">{{pos}}</text>
        <text class="tap" ink:if="{{prev}}" bindtap="tapPrev">‹</text>
        <text class="tap" ink:if="{{next}}" bindtap="tapNext">›</text>
      </view>
    </view>

    <view class="list">
      <view ink:for="{{rows}}" ink:key="id" class="row" data-i="{{item.i}}" bindtap="tapRow">
        <text class="mark">{{item.mark}}</text>
        <text class="name-on" ink:if="{{item.sel}}">{{item.name}}</text>
        <text class="name-off" ink:if="{{item.off}}">{{item.name}}</text>
        <text class="val-on" ink:if="{{item.sel}}">{{item.value}}</text>
        <text class="val-off" ink:if="{{item.off}}">{{item.value}}</text>
      </view>
    </view>

    <view class="btn-on" ink:if="{{btnSel}}" bindtap="tapButton">
      <text class="mark">▶</text>
      <text class="btn-text-on">{{btnName}}</text>
    </view>
    <view class="btn-off" ink:if="{{btnOff}}" bindtap="tapButton">
      <text class="mark"></text>
      <text class="btn-text-off">{{btnName}}</text>
    </view>

    <view class="foot">
      <text class="note" ink:if="{{result}}">{{note}}</text>
      <text class="hint" ink:if="{{showHint}}">向前滑选择 · 单击进入 · 双击返回</text>
    </view>
  </view>
</page>

<style>
/* 视觉语言和首页一致：三档亮度（当前内容全亮，标题和操作六成，其余和提示三成五）；主要 24，次要 20，提示 14；行高 50；左右留白 24。没有框，没有线。
   平台事实（2026-12-02 模拟器实测）：竖排的弹性容器默认把子元素「按内容收缩、水平居中」，所以竖排容器都写 align-items: stretch，占满一行的元素写 width: 100%。
   横向尺寸用 rpx，字号和纵向尺寸用 px。 */
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 20px 24rpx 16px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; width: 100%; }
.title { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
.acts { display: flex; flex-direction: row; align-items: baseline; }
.pos { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
/* 右上角的翻页「‹ ›」。和跟练页一样，操作提示直接做成手机能点的文字，不另加一行按钮。
   上下只留 3：4 行加按钮正好占满一屏，留多了列表会被挤出去几像素 */
.tap { display: block; margin-left: 16rpx; padding: 3px 0; font-size: 22px; line-height: 20px; opacity: 0.6; }
/* 列表。下面放了按钮，一屏 4 行 = 200；更长的列表在 rules/menu.js 里开窗 */
.list { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: stretch; justify-content: center; }
.row { display: flex; flex-direction: row; align-items: center; width: 100%; height: 50px; }
.mark { display: block; width: 34rpx; font-size: 20px; line-height: 50px; }
/* 两栏：名字占剩下的宽度，右栏固定宽度靠右（当前值 / 组数）。两栏宽度都写死 */
.name-on { display: block; flex: 1; width: 250rpx; font-size: 24px; line-height: 50px; font-weight: bold; }
.name-off { display: block; flex: 1; width: 250rpx; font-size: 24px; line-height: 50px; opacity: 0.35; }
.val-on { display: block; width: 148rpx; text-align: right; font-size: 20px; line-height: 50px; }
.val-off { display: block; width: 148rpx; text-align: right; font-size: 20px; line-height: 50px; opacity: 0.35; }
/* 列表下面的按钮（排课 / 开练）：和列表的行同一个样子、同一个 ▶ 的位置，用一段留白和列表隔开。
   它是操作，没选中时也是六成（只给人看的行是三成五）；选中时全亮加粗 */
.btn-on { display: flex; flex-direction: row; align-items: center; width: 100%; height: 50px; margin-top: 12px; }
.btn-off { display: flex; flex-direction: row; align-items: center; width: 100%; height: 50px; margin-top: 12px; }
.btn-text-on { display: block; font-size: 24px; line-height: 50px; font-weight: bold; }
.btn-text-off { display: block; font-size: 24px; line-height: 50px; opacity: 0.6; }
/* 底部固定留一行：条件层放操作提示（只显示前三次），结果层放放宽说明 */
.foot { display: flex; flex-direction: column; align-items: stretch; width: 100%; min-height: 20px; margin-top: 8px; }
.note { display: block; width: 100%; font-size: 14px; line-height: 18px; opacity: 0.35; }
.hint { display: block; width: 100%; font-size: 14px; line-height: 20px; opacity: 0.35; }
</style>
