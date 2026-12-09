<script def>
{
  "navigationBarTitleText": "动作库"
}
</script>

<script setup>
import { catalog, createLibraryMenu, createMovePicker, libraryDetail, libraryKey } from '../../rules/library.js';
import { MOVES } from '../../data/moves.js';
import { menuView } from '../../rules/menu.js';
import { currentDraft } from '../../platform/appstate.js';
import { toggleDraftMove } from '../../rules/plan-edit.js';
import { hear } from '../../platform/agent.js';

// 动作库页：两层列表（类别 → 动作），进了动作是详情：小人加名字。每一层显示什么、详情显示什么在 rules/library.js，列表的机制在 rules/menu.js。
// 数据是动作库 data/moves.js，只放已经有动画的（hasSprite）。
// 眼镜：向前滑选行、单击进入；详情里向前滑下一个动作、向后滑上一个（同一类里绕着走），单击暂停 / 继续，双击回上一层；
//       第一层双击不拦，交给系统（回首页）。手机：点哪行进哪行，一屏放不下时点标题右边的 ‹ › 翻页（同首页）；
//       详情里点「上一个」「下一个」「暂停」「返回」，点小人也暂停。
// 模板里只看开关（showList / item.sel / 各种样式名），不做比较、不取反：运行时支不支持比较没人验证过。
// 小人、名字、操作行的节点一直放着，用样式开关（stageCls / detailCls / navCls）：靠 ink:if 进详情才创建的话，眼镜上会黑屏。
// 动画：数据里给出样式名（按一轮多长命名的 sprite-2400 这类，在下面的样式里）和图片地址；暂停时不给样式名，小人就停在第一帧。
export default {
  data: { title: '动作库', pos: '', rows: [], showList: true, inDetail: false, prev: false, next: false,
    stageCls: 'stage hidden', detailCls: 'detail hidden', navCls: 'nav hidden', name: '', meta: '', toggleText: '暂停', spriteCls: 'sprite hidden', spriteStyle: '', picking: false, listHint: '' },

  onLoad(query = {}) {
    this.list = catalog(MOVES);
    this.draft = query.pick === '1' ? currentDraft() : null;
    this.menu = this.draft ? createMovePicker(this.list, this.draft) : createLibraryMenu(this.list);
    this.still = false;                                               // 详情里小人是不是停着
  },
  onShow() { this.refresh(); },

  // 被叫醒：听一句话，交给对话那条路（platform/agent.js）。排出来的方案放上工作台，去自己排页看和改。
  // 从自己排页进来挑动作的时候不接：手上正改着一份草稿，这时换一份会把两页弄乱
  onVoiceWakeup(event) { if (!this.draft) hear(event, () => ({ page: 'library' }), (e) => { if (e.type === 'goto') wx.navigateTo({ url: '/pages/plan/index' }); }); },

  // 在列表里：这一层显示什么；在动作详情里：这个动作的动画和名字
  refresh() {
    const menu = this.menu;
    if (menu.path().length === 2) {
      this.setData(Object.assign({ inDetail: true, showList: false, prev: false, next: false, stageCls: 'stage', detailCls: 'detail', navCls: 'nav', title: '动作库', pos: '', rows: [] },
        libraryDetail(menu.path()[1], this.list, this.still)));
      return;
    }
    menu.select(menu.sel());                        // 行变少时，把选中拉回范围内
    const picking = !!this.draft;
    const listHint = picking && menu.path().length ? '滑动选行 · 单击加入或移除 · 双击回分类' : '向前滑选择 · 单击进入 · 双击返回';
    this.setData(Object.assign({ inDetail: false, showList: true, stageCls: 'stage hidden', detailCls: 'detail hidden', navCls: 'nav hidden', picking, listHint }, menuView(menu.level(), menu.sel(), false)));
  },

  // 进入选中的那一行：在列表里 = 进下一层；在详情里 = 暂停 / 继续
  enter() {
    if (this.menu.path().length === 2) { this.still = !this.still; this.refresh(); return; }
    const row = this.menu.row();
    if (this.draft && row && row.pick) toggleDraftMove(this.draft, row.pick.slug);
    else this.menu.enter();
    this.refresh();
  },

  // 向前（d = 1）/ 向后（d = -1）：在列表里 = 移动选中；在详情里 = 同一类里的下一个 / 上一个动作（到头绕回来）
  step(d) {
    const menu = this.menu;
    if (menu.path().length !== 2) { menu.move(d); this.refresh(); return; }
    menu.back();                                     // 回到这一类的列表，选中还停在刚才看的那个动作上
    menu.move(d);
    menu.enter();
    this.still = false;
    this.refresh();
  },

  // 双击：回上一层。第一层没有上一层，交给系统
  back() {
    if (this.menu.back()) { this.still = false; this.refresh(); }
    else if (this.draft) wx.navigateBack();
  },

  tapRow(e) { this.menu.select(Number(e.currentTarget.dataset.i)); this.enter(); },
  tapNext() { this.step(1); },
  tapPrev() { this.step(-1); },
  tapPageNext() { this.menu.page(1); this.refresh(); },              // 手机：标题右边的 › ‹，列表翻一屏（详情里不显示）
  tapPagePrev() { this.menu.page(-1); this.refresh(); },
  tapToggle() { this.enter(); },
  tapSprite() { this.enter(); },
  tapBack() { this.back(); },

  onKeyUp(event) {
    const act = libraryKey(event.code, this.menu.path(), !!this.draft);
    if (!act) return;                               // 不处理的键（第一层的双击）不拦，交给系统
    event.preventDefault();
    if (act === 'enter') { this.enter(); return; }
    if (act === 'back') { this.back(); return; }
    this.step(act === 'next' ? 1 : -1);
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr">
      <text class="title">{{title}}</text>
      <view class="acts">
        <text class="pos" ink:if="{{showList}}">{{pos}}</text>
        <text class="pg" ink:if="{{picking}}" bindtap="tapBack">返回</text>
        <text class="pg" ink:if="{{prev}}" bindtap="tapPagePrev">‹</text>
        <text class="pg" ink:if="{{next}}" bindtap="tapPageNext">›</text>
      </view>
    </view>

    <view class="list" ink:if="{{showList}}">
      <view ink:for="{{rows}}" ink:key="id" class="row" data-i="{{item.i}}" bindtap="tapRow">
        <text class="mark">{{item.mark}}</text>
        <text class="name-on" ink:if="{{item.sel}}">{{item.name}}</text>
        <text class="name-off" ink:if="{{item.off}}">{{item.name}}</text>
        <text class="dur-on" ink:if="{{item.sel}}">{{item.value}}</text>
        <text class="dur-off" ink:if="{{item.off}}">{{item.value}}</text>
      </view>
    </view>

    <view class="{{stageCls}}">
      <view class="{{spriteCls}}" style="{{spriteStyle}}" bindtap="tapSprite"></view>
    </view>

    <view class="{{detailCls}}">
      <text class="name">{{name}}</text>
      <text class="meta">{{meta}}</text>
    </view>

    <view class="{{navCls}}">
      <view class="tap" bindtap="tapPrev"><text class="navtxt">‹ 上一个</text></view>
      <view class="tap" bindtap="tapToggle"><text class="navtxt">{{toggleText}}</text></view>
      <view class="tap" bindtap="tapNext"><text class="navtxt">下一个 ›</text></view>
      <view class="tap" bindtap="tapBack"><text class="navtxt">返回</text></view>
    </view>

    <text class="hint" ink:if="{{showList}}">{{listHint}}</text>
  </view>
</page>

<style>
/* 视觉语言和首页一致：三档亮度（当前内容全亮；标题和位置指示六成；其余和提示三成五），左右留白 24，行高 50。
   平台事实（2026-12-02 模拟器实测）：竖排的弹性容器默认把子元素「按内容收缩、水平居中」，
   所以每个竖排容器都显式写 align-items，每个该占满一行的元素都显式写 width: 100%。
   横向尺寸一律用 rpx（屏幕宽 = 480rpx），字号和纵向尺寸用 px。 */
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 20px 24rpx 16px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; width: 100%; }
.title { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
.acts { display: flex; flex-direction: row; align-items: baseline; }
.pos { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
.pg { display: block; margin-left: 16rpx; padding: 3px 0; font-size: 22px; line-height: 20px; opacity: 0.6; }   /* 手机的翻页按钮，同首页 */
/* 列表在标题和提示之间垂直居中，一屏 5 行 */
.list { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: stretch; justify-content: center; }
.row { display: flex; flex-direction: row; align-items: center; width: 100%; height: 50px; }
.mark { display: block; width: 34rpx; font-size: 20px; line-height: 50px; }
/* 两栏：名字占剩下的宽度，右栏（有几个 / 档位）固定宽度靠右。两栏宽度都写死，不依赖平台的伸展行为 */
.name-on { display: block; flex: 1; width: 250rpx; font-size: 24px; line-height: 50px; font-weight: bold; }
.name-off { display: block; flex: 1; width: 250rpx; font-size: 24px; line-height: 50px; opacity: 0.35; }
.dur-on { display: block; width: 148rpx; text-align: right; font-size: 20px; line-height: 50px; }
.dur-off { display: block; width: 148rpx; text-align: right; font-size: 20px; line-height: 50px; opacity: 0.35; }
.hint { display: block; width: 100%; font-size: 14px; line-height: 20px; opacity: 0.35; margin-top: 8px; }
/* 详情：小人居中，下面是名字和「类别 · 档位」，最后一行是操作（手机点这里；眼镜上只是提示）。
   这三块（stage / detail / nav）的节点一直放着，在列表里用 hidden 关掉、进了详情再打开 —— 不要改成 ink:if 进详情才创建：
   新建的节点在同一次更新里换图片和样式，眼镜上会黑屏（2026-12-04 小陈在 Rokid 上遇到）。跟练页的小人一直是这么做的 */
.stage { display: flex; flex-direction: row; justify-content: center; align-items: center; width: 100%; height: 200px; margin-top: 2px; }
.stage.hidden { display: none; }
.detail { display: flex; flex-direction: column; align-items: center; width: 100%; }
.detail.hidden { display: none; }
.name { display: block; width: 100%; text-align: center; font-size: 24px; line-height: 32px; font-weight: bold; }
.meta { display: block; width: 100%; text-align: center; font-size: 20px; line-height: 26px; opacity: 0.6; }
.nav { display: flex; flex-direction: row; justify-content: space-between; align-items: center; width: 100%; margin-top: 4px; }
.nav.hidden { display: none; }
.tap { padding: 6px 0; }
.navtxt { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
/* 示范动画：元素尺寸等于一帧的原始尺寸 200，只用 background-position 逐帧挪（元素比帧小会每步错位，画面发抖）。
   下面标记区间里的样式由 tools/gen_moves.py 生成（32 帧、单行 6400px；一轮多长不同的动作各一个样式名），别手改 */
.sprite { width: 200px; height: 200px; background-repeat: no-repeat; background-position: 0 0; }
.sprite.hidden { display: none; }
/* SPRITE-CSS-BEGIN */
.sprite.hidden { display: none; }
.sprite-800 { width: 200px; height: 200px; animation: play-800 800ms steps(32) infinite; }
@keyframes play-800 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-1300 { width: 200px; height: 200px; animation: play-1300 1300ms steps(32) infinite; }
@keyframes play-1300 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-1400 { width: 200px; height: 200px; animation: play-1400 1400ms steps(32) infinite; }
@keyframes play-1400 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-1600 { width: 200px; height: 200px; animation: play-1600 1600ms steps(32) infinite; }
@keyframes play-1600 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-2000 { width: 200px; height: 200px; animation: play-2000 2000ms steps(32) infinite; }
@keyframes play-2000 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-2267 { width: 200px; height: 200px; animation: play-2267 2267ms steps(32) infinite; }
@keyframes play-2267 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
.sprite-2400 { width: 200px; height: 200px; animation: play-2400 2400ms steps(32) infinite; }
@keyframes play-2400 { from { background-position: 0 0; } to { background-position: -6400px 0; } }
/* SPRITE-CSS-END */
</style>
