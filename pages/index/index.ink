<script def>
{
  "navigationBarTitleText": "Rokidgym"
}
</script>

<script setup>
import { loadPlans, hintSeen, bumpHint } from '../../platform/storage.js';
import { setCurrentDraft, setCurrentPlan } from '../../platform/appstate.js';
import { menuAction, menuView } from '../../rules/menu.js';
import { createHomeMenu } from '../../rules/home.js';
import { manualDraft } from '../../rules/plan-edit.js';
import { arrive, hear } from '../../platform/agent.js';

// 行上的 go 写的是页面名，地址只在这里写
const PAGES = { train: '/pages/train/index', 'ai-plan': '/pages/ai-plan/index', library: '/pages/library/index', plan: '/pages/plan/index' };

// 首页是一个四层的菜单，每一层都是「标题 + 几行」，一屏放得下，不用滚动（一屏 5 行）：
//   Rokidgym → 预设方案 → 系统方案 → 全身 / 胸 / 背 / 肩臂 / 腿 / 腹 / 拉伸 → 入门 / 中等 / 进阶（拉伸是 热身 / 放松 / 久坐；单击开练）
// 第一层另有「动作库」（单击去看每个动作的动画）和「AI 排课」（单击去排课页）。菜单的机制在 rules/menu.js，每一层显示什么在 rules/home.js。
// 眼镜：向前滑下一行、向后滑上一行、单击进入（最后一层是开练）、双击回上一层；第一层双击不拦，就是退出智能体。
// 手机：点哪行进哪行；系统方案那一层有 7 类、超过一屏，右上角的 › ‹ 翻一屏（和 AI 排课页一样）。
export default {
  data: { title: 'Rokidgym', pos: '', rows: [], prev: false, next: false, showHint: true },

  // 走到哪一层、选中第几行记在菜单里。从跟练页返回时页面还在，所以还停在刚才那一层
  onLoad() { this.menu = createHomeMenu(() => loadPlans()); },
  onShow() { arrive('home', (page) => wx.navigateTo({ url: PAGES[page] })); this.refresh(); },   // 从跟练页退回来、还要接着去别的页面的（跟练中说了换一套），接着走

  // 这一层显示什么、每一行进去是哪，全在 rules/home.js 里定
  refresh() {
    const menu = this.menu;
    const path = menu.path();
    if (path[1] === 'mine' && path.length === 3 && !loadPlans().some((p) => p.id === path[2])) menu.back();
    menu.select(menu.sel());                        // 行变少时，把选中拉回范围内
    this.setData(menuView(menu.level(), menu.sel(), hintSeen('home') < 3));
  },

  // 进入选中的那一行：去别的页面，进下一层，或者什么也不发生
  enter() {
    const res = this.menu.enter();
    if (res && res.go) {                            // 方案行带着方案去跟练页；「AI 排课」去排课页
      if (res.go === 'plan') setCurrentDraft(manualDraft(res.plan, loadPlans()));
      else if (res.plan) setCurrentPlan(res.plan);
      wx.navigateTo({ url: PAGES[res.go] });
      return;
    }
    this.refresh();                                 // 进了下一层；或者点到的是占位行，没反应，只把选中移过去
  },

  // 手机：点哪行就进哪行
  tapRow(e) { this.menu.select(Number(e.currentTarget.dataset.i)); this.enter(); },
  // 手机：列表比一屏长时，点右上角的 › ‹ 翻一屏（选中跳 5 行，到头就停）
  tapNext() { this.menu.page(1); this.refresh(); },
  tapPrev() { this.menu.page(-1); this.refresh(); },

  // 被叫醒：听一句话，交给对话那条路（platform/agent.js）。说了要练什么，排出来的方案放上工作台，去自己排页看和改
  onVoiceWakeup(event) { hear(event, () => ({ page: 'home' }), (e) => { if (e.type === 'goto') wx.navigateTo({ url: PAGES[e.page] }); }); },

  onKeyUp(event) {
    const menu = this.menu;
    const act = menuAction(event.code, menu.path());
    if (!act) return;                               // 不处理的键（第一层的双击）不拦，交给系统
    event.preventDefault();
    if (act === 'enter') { this.enter(); return; }
    if (act === 'back') menu.back();
    else menu.move(act === 'next' ? 1 : -1);
    if (hintSeen('home') < 3) bumpHint('home');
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
        <text class="dur-on" ink:if="{{item.sel}}">{{item.value}}</text>
        <text class="dur-off" ink:if="{{item.off}}">{{item.value}}</text>
      </view>
    </view>

    <text class="hint" ink:if="{{showHint}}">向前滑选择 · 单击进入 · 双击退出</text>
  </view>
</page>

<style>
/* 眼镜端的视觉语言，所有页面通用：
   三档亮度：当前内容全亮；标题和位置指示六成；其余内容和提示三成五。
   三档字号：主要内容 24，次要内容 20，标签和提示 14。行高 50。左右留白 24。没有框，没有线。 */
/* 平台事实（2026-12-02 模拟器实测）：竖排的弹性容器默认把子元素「按内容收缩、水平居中」，不是网页的撑满。
   所以每个竖排容器都显式写 align-items: stretch，每个该占满一行的元素都显式写 width: 100%。
   横向尺寸一律用 rpx（平台文档：屏幕宽 = 480rpx）。单色绿眼镜上 1rpx 就是 1px；全彩眼镜只有 448 宽，横向会自动缩到 93%，不会溢出。
   字号和纵向尺寸用 px。 */
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 20px 24rpx 16px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; width: 100%; }
.title { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
/* 右上角：位置指示，加上列表比一屏长时的翻页（手机点，眼镜用滑动）。写法和 AI 排课页一样 */
.acts { display: flex; flex-direction: row; align-items: baseline; }
.pos { display: block; font-size: 14px; line-height: 20px; opacity: 0.6; }
.tap { display: block; margin-left: 16rpx; padding: 3px 0; font-size: 22px; line-height: 20px; opacity: 0.6; }
/* 列表在标题和提示之间垂直居中。一屏最多 5 行 = 250，眼镜高 352 去掉上下留白放得下，所以不用滚动；更长的列表开一个小窗 */
.list { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: stretch; justify-content: center; }
.row { display: flex; flex-direction: row; align-items: center; width: 100%; height: 50px; }
.mark { display: block; width: 34rpx; font-size: 20px; line-height: 50px; }
/* 两栏：名字占剩下的宽度，时长固定宽度靠右。两栏宽度都写死，不依赖平台的伸展行为。菜单行没有时长，右栏是空的 */
.name-on { display: block; flex: 1; width: 250rpx; font-size: 24px; line-height: 50px; font-weight: bold; }
.name-off { display: block; flex: 1; width: 250rpx; font-size: 24px; line-height: 50px; opacity: 0.35; }
.dur-on { display: block; width: 148rpx; text-align: right; font-size: 20px; line-height: 50px; }
.dur-off { display: block; width: 148rpx; text-align: right; font-size: 20px; line-height: 50px; opacity: 0.35; }
.hint { display: block; width: 100%; font-size: 14px; line-height: 20px; opacity: 0.35; margin-top: 8px; }
</style>
