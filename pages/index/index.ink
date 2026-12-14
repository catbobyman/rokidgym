<script def>
{
  "navigationBarTitleText": "Rokidgym"
}
</script>

<script setup>
import { navigate } from '../navigate.js';
import { loadPlans, loadProfile, saveProfile, loadRecords } from '../../platform/storage.js';
import { normalizeProfile, stepProfile } from '../../rules/energy.js';
import { setCurrentDraft, setCurrentPlan, takeOpenPath, suspendedTraining } from '../../platform/appstate.js';
import { menuAction } from '../../rules/menu.js';
import { createHomeMenu, profileWithWeight, visiblePlanRows } from '../../rules/home.js';
import { planOverview, overviewActions, overviewActionStyle, overviewButtonWidth } from '../../rules/plan-overview.js';
import { repeatRecord } from '../../rules/history.js';
import { demoError } from '../../rules/library.js';
import { manualDraft } from '../../rules/plan-edit.js';
import { wakeOn, showVoicePage, hideVoicePage, toggleVoiceMode, exitAgent } from '../../platform/voice-page.js';
import { letSystemHandle, echoKey } from '../../rules/input.js';
import { iconOf } from '../../data/icons.js';

// 行上的 go 写的是页面名，地址只在这里写
const PAGES = { train: '/pages/train/index', 'ai-plan': '/pages/ai-plan/index', library: '/pages/library/index', plan: '/pages/plan/index', history: '/pages/history/index' };

// 首页是一个菜单，每一层都是「顶栏一行 + 大标题 + 几行」，一屏放得下，不用滚动（一屏 5 行，更长的开一个小窗）：
//   Rokidgym（开始跟练 / 方案与动作 / 个人资料（体重、训练记录））
//   开始跟练 → 自拟方案 / 系统方案 / AI 排课 → 选一套 → 确认方案（开始这套训练 / 返回换方案，下面是每个动作的详情块）
//     系统方案：顶上一排分类标签，下面只列当前这一类（2026-12-10 小陈定的：要分类导航，不是一整列）
//   方案与动作 → 自拟方案（打开一套：开始跟练 / 编辑方案；最后一行「自己排」去排课页）/ 系统方案 / AI 排课 / 动作库
//   个人资料 → 个人信息（体重 / 身高 / 性别 / 年龄，单击调）/ 训练记录
//   两个来路里的自拟方案不一样（照 HTML 原型）：从「开始跟练」进来只列已有的方案；从「方案与动作」进来才有「自己排」。
// 每一层显示什么、每一行进去是哪，全在 rules/home.js 里定；每一行多高、留白多少，在 rules/menu.js 的 screenView 里算。
// 样子照 HTML 原型（2026-12-09 在 480 × 352 上量的）：顶栏小字；大标题；列表每行「图标 + 名字 + 右栏」，
// 选中的行左边一根亮竖条、整行墨绿底、字变亮；主操作平时墨绿底亮字，选中时亮绿底深字；首页的「开始跟练」透明底、更大。
// 眼镜：向前滑下一行、向后滑上一行、单击进入、双击回上一层；第一层双击不拦，就是退出智能体。
//   分类标签排在方案前面：前后滑只移焦点，单击切分类。
// 手机：点哪行进哪行；右上角的 ‹ › 翻一屏（和别的列表页一样）。
export default {
  data: { voiceListening: false, tag: '', name: '', nameSize: 23, nameH: 27, context: '', hasContext: false, pos: '', rows: [], info: [], tabs: [], hasTabs: false, gapT: 0, gapB: 0, gapF: 0, prev: false, next: false, hint: '',
    showOverview: false, overviewCls: 'root overview-root hidden', listCls: 'root', overviewName: '', overviewSummary: '', moveRows: [], moveCards: [], overviewRows: [], moreStyle: { w: 144, bg: '#0D2110', border: '#244B2A', color: '#8FC397' } },

  onLoad() {
    this.adjust = null;                                           // 个人资料里正在调的那一项 { field, value }（null = 没在调）
    this.menu = createHomeMenu(() => loadPlans(), undefined, () => loadProfile(), () => this.adjust, true, suspendedTraining);
    this.setData({ voiceIcon: iconOf('microphone'), voiceModeOn: false, voiceModeHint: '' });
  },
  onShow() {
    showVoicePage(this, () => this.voiceContext(), (e) => this.voiceEffect(e));
    const pending = takeOpenPath();                        // 别的页面让首页直接打开某一层（AI 排课的结果加入自拟方案以后）
    if (pending) return this.openHome(Array.isArray(pending) ? {path:pending} : pending);
    this.refresh();
  },

  openHome({path, tab}) {
    this.adjust = null;
    if (tab !== undefined) { this.menu.open(path.slice(0, 2)); this.menu.pickTab(tab); }
    this.menu.open(path);
    this.refresh();
  },

  refresh() {
    const menu = this.menu;
    if (menu.zone() === 'rows') menu.select(menu.sel());          // 行变少时，把选中拉回范围内（焦点在分类标签上时不动它）
    const view = menu.draw();
    // 一套方案的确认页 / 详情页：整套动作换成图览（和 AI 排课结果同一套），下面是这一层原来的两行操作和明细入口
    const moreCount = view.hasMore ? 1 : 0;
    const plan = menu.level().plan;
    const overview = plan && !view.inInfo && plan.blocks?.length
      ? { ...planOverview(plan), overviewCls: 'root overview-root', listCls: 'root hidden', overviewRows: overviewActions(view.rows, moreCount),
        moreStyle: overviewActionStyle(false, !!view.moreHot, overviewButtonWidth(view.rows.length + moreCount)) }
      : { showOverview: false, overviewCls: 'root overview-root hidden', listCls: 'root', moveRows: [], moveCards: [], overviewRows: [] };
    this.setData({ ...view, ...overview });
  },

  // 进入选中的那一行：去别的页面、进下一层、回上一层，或者什么也不发生
  enter(manual = false) {
    const menu = this.menu;
    if (manual) this.cancelVoice?.();
    if (menu.level().fields) {                                        // 个人信息：单击一项 = 开始调 / 确认；性别单击直接换
      const row = menu.row();
      const cur = normalizeProfile(loadProfile());
      if (this.adjust !== null) {                                     // 正在调：单击 = 确认
        saveProfile(Object.assign({}, cur, { [this.adjust.field]: this.adjust.value }));
        this.adjust = null;
      } else if (row.id === 'sex') {                                  // 性别：单击直接男 / 女切换并存下
        saveProfile(Object.assign({}, cur, { sex: cur.sex === 'female' ? 'male' : 'female' }));
      } else {
        this.adjust = { field: row.id, value: cur[row.id] };
      }
      this.refresh();
      return;
    }
    const res = this.menu.enter();
    if (res && res.go === 'voice') { this.tapVoiceMode(); return; }
    if (res && res.go === 'back') { this.menu.back(); this.refresh(); return; }      // 「返回换方案」：回上一层，选中还原
    if (res && res.go) {                            // 方案行带着方案去跟练页；「编辑方案」带着方案去排课页；「AI 排课」去排课页，「动作库」去动作库页
      if (res.go === 'plan') setCurrentDraft(manualDraft(res.plan, loadPlans()));
      else if (res.plan) setCurrentPlan(res.plan);
      wx.navigateTo({ url: PAGES[res.go] });
      return;
    }
    this.refresh();                                 // 进了下一层
  },

  tapRow(e) { this.cancelVoice?.(); this.menu.select(Number(e.currentTarget.dataset.i)); this.enter(); },
  // 个人资料里正在调的那一项：前后滑加减一档，单击确认存下来，双击取消
  weigh(d) { this.adjust = { field: this.adjust.field, value: stepProfile(this.adjust.field, this.adjust.value, d) }; this.refresh(); },
  tapNext() { this.cancelVoice?.(); this.menu.page(1); this.refresh(); },
  tapPrev() { this.cancelVoice?.(); this.menu.page(-1); this.refresh(); },
  tapTab(e) { this.cancelVoice?.(); this.menu.pickTab(Number(e.currentTarget.dataset.i)); this.refresh(); },     // 手机点顶部的分类标签
  tapMore() { this.cancelVoice?.(); this.menu.more(); this.refresh(); },
  tapVoiceMode() { if (this.data.hasVoiceMode) toggleVoiceMode(this); },

  onHide() { hideVoicePage(this); },
  onUnload() { hideVoicePage(this); },
  onVoiceWakeup(event) { wakeOn(this, event); },
  voiceContext() {
    const homePath = this.menu.path();
    const visiblePlan = this.menu.level().plan;
    const visibleLabels = visiblePlanRows(this.menu).map((r) => r.text);
    return { page:'home', homePath, visiblePlan, confirmPlan:!!visiblePlan, visibleLabels };
  },
  voiceEffect(e) {
    if (e.type === 'route') return navigate(this, e);
    if (e.type === 'goto' && e.page === 'plan') { wx.navigateTo({ url: PAGES.plan }); return; }
    if (e.type === 'profile') {
      const profile = profileWithWeight(loadProfile(), e.weight);
      if (!profile) return '体重请说三十到二百之间的整数公斤。';
      saveProfile(profile);
      if (this.adjust?.field === 'weight') this.adjust = null;
      this.refresh();
      return `体重已改为${profile.weight}公斤。`;
    }
    if (e.type === 'demo') {
      if (e.op !== 'view') return '请先从方案里进入选动作。';
      const error = demoError(e.slug, e.right);
      if (error) return error;
      wx.navigateTo({ url: PAGES.library + '?demo=' + e.slug + (e.right ? '&right=1' : '') });
      return;
    }
    return e.type === 'screen' ? this.voiceNav(e) : false;
  },
  voiceNav({ target, label, index }) {
    const menu = this.menu;
    if (target === 'exit') return exitAgent();
    if (target === 'back') {
      if (this.adjust !== null) this.adjust = null;
      else if (!menu.back()) return '已经在首页了。';
    } else if (target === 'begin' || target === 'repeat') {
      // 明细展开时菜单的单击只会收起明细，语音开始始终使用当前可见方案。
      const result = target === 'repeat' ? repeatRecord(loadRecords(), index) : menu.level();
      if (!result.plan) return result.say || '请先选一套方案。';
      setCurrentPlan(result.plan);
      wx.navigateTo({ url: PAGES.train });
      return;
    } else if (target === 'select' && index !== undefined) {
      const row = Number.isInteger(index) && visiblePlanRows(menu)[index - 1];
      if (!row || (label && label !== row.text)) return '当前屏幕没有这套方案。';
      menu.select(row.i); this.enter(); return;
    } else return false;
    this.adjust = null;
    this.refresh();
  },

  onKeyUp(event) {
    if (echoKey(event)) { event.preventDefault(); return; }          // 松手补送的反方向键不算滑动
    const menu = this.menu;
    const act = menuAction(event.code, menu.path());
    if (act === 'enter') {
      event.preventDefault();
      this.enter(true);
      return;
    }
    if (act || event.code === 'Backspace') this.cancelVoice?.();
    if (!act) { if (!letSystemHandle(event.code)) event.preventDefault(); return; }   // 不处理的键只放行双击（交给系统退出智能体），别的拦掉
    event.preventDefault();
    if (this.adjust !== null) {                                       // 正在调体重：前后滑加减、双击取消
      if (act === 'back') { this.adjust = null; this.refresh(); return; }
      this.weigh(act === 'next' ? 1 : -1);
      return;
    }
    if (act === 'back') menu.back();
    else menu.move(act === 'next' ? 1 : -1);
    this.refresh();
  },
};
</script>

<page>
  <view class="{{overviewCls}}">
    <view class="bar">
      <view class="voice-chip" ink:if="{{voiceModeHint}}">
        <text class="voice-chip-ic">{{voiceIcon}}</text>
        <text class="voice-chip-tx">{{voiceModeHint}}</text>
      </view>
      <text class="tag" ink:else>{{tag}}</text>
      <view class="acts">
        <text class="pos">{{pos}}</text>
        <view class="voice-control" ink:if="{{hasVoiceMode}}" bindtap="tapVoiceMode">
          <view class="voice-focus" ink:if="{{voiceModeHot}}"></view>
          <text class="ic">{{voiceIcon}}</text>
          <text class="voice-label" ink:if="{{voiceModeOn}}">开</text>
          <text class="voice-label" ink:else>语音</text>
        </view>
      </view>
    </view>
    <view class="overview">
      <view class="heading">
        <text class="ov-title">{{overviewName}}</text>
        <text class="ov-summary">{{overviewSummary}}</text>
      </view>
      <view class="board">
        <view ink:for="{{moveCards}}" ink:key="id" class="move-card" style="left: {{item.x}}px; top: {{item.y}}px; width: {{item.width}}px; height: {{item.height}}px">
          <text class="move-num">{{item.num}}</text>
          <image class="move-fig" ink:if="{{item.src}}" src="{{item.src}}" mode="aspectFit" style="width: {{item.figureW}}px; height: {{item.figureH}}px"></image>
          <text class="move-name" style="font-size: {{item.font}}px">{{item.name}}</text>
        </view>
      </view>
    </view>
    <view class="overview-actions">
      <view ink:for="{{overviewRows}}" ink:key="id" class="overview-action" style="width: {{item.w}}px; background-color: {{item.bg}}; border-color: {{item.border}}" data-i="{{item.i}}" bindtap="tapRow">
        <text class="overview-label" style="color: {{item.color}}">{{item.text}}</text>
      </view>
      <view class="overview-action" ink:if="{{hasMore}}" style="width: {{moreStyle.w}}px; background-color: {{moreStyle.bg}}; border-color: {{moreStyle.border}}" bindtap="tapMore">
        <text class="overview-label" style="color: {{moreStyle.color}}">明细</text>
      </view>
    </view>
  </view>
  <view class="{{listCls}}">
    <view class="bar">
      <view class="voice-chip" ink:if="{{voiceModeHint}}">
        <text class="voice-chip-ic">{{voiceIcon}}</text>
        <text class="voice-chip-tx">{{voiceModeHint}}</text>
      </view>
      <text class="tag" ink:else>{{tag}}</text>
      <view class="acts">
        <text class="pos">{{pos}}</text>
        <text class="tap" ink:if="{{prev}}" bindtap="tapPrev">‹</text>
        <text class="tap" ink:if="{{next}}" bindtap="tapNext">›</text>
        <view class="voice-control" ink:if="{{hasVoiceMode}}" bindtap="tapVoiceMode">
          <view class="voice-focus" ink:if="{{voiceModeHot}}"></view>
          <text class="ic">{{voiceIcon}}</text>
          <text class="voice-label" ink:if="{{voiceModeOn}}">开</text>
          <text class="voice-label" ink:else>语音</text>
        </view>
      </view>
    </view>

    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapT}}px"></view>

    <view class="hero">
      <text class="name" style="font-size: {{nameSize}}px; line-height: {{nameH}}px">{{name}}</text>
      <view class="gap" style="height: 4px" ink:if="{{hasContext}}"></view>
      <text class="context" ink:if="{{hasContext}}">{{context}}</text>
    </view>

    <view class="gap" style="height: {{blockGap}}px"></view>

    <!-- 顶部的分类标签（系统方案）：点一个只看这一类；眼镜滑到头再滑，焦点来到这里 -->
    <view class="chips" ink:if="{{hasTabs}}">
      <view class="chipbox" ink:for="{{tabs}}" ink:key="i" data-i="{{item.i}}" bindtap="tapTab">
        <view class="ring" style="border-color: {{item.ring}}">
          <text class="chip" style="color: {{item.color}}; background-color: {{item.bg}}; border: 1px solid {{item.edge}}; font-weight: {{item.fw}}; opacity: {{item.opacity}}">{{item.text}}</text>
        </view>
      </view>
    </view>
    <view class="gap" style="height: {{blockGap}}px" ink:if="{{hasTabs}}"></view>
    <view class="gap" style="height: {{gapB}}px"></view>
<!--BODY-->
    <view class="list">
      <view ink:for="{{rows}}" ink:key="id" class="cell">
        <view class="gap" style="height: {{item.mt}}px"></view>
        <view class="row" style="height: {{item.h}}px; color: {{item.color}}" data-i="{{item.i}}" bindtap="tapRow">
          <view class="band" style="height: {{item.h}}px; background-color: {{item.bandColor}}" ink:if="{{item.hasBand}}"></view>
          <view class="bar-l" ink:if="{{item.bar}}"></view>
          <view class="pad"></view>
          <text class="ic" style="font-size: {{item.is}}px">{{item.icon}}</text>
          <view class="sp"></view>
          <text class="tx" style="font-size: {{item.fs}}px; line-height: {{item.lh}}px; width: {{item.tw}}px">{{item.text}}</text>
          <view class="mt" style="width: {{item.mw}}px" ink:if="{{item.hasMeta}}">
            <text class="mx" style="font-size: {{item.ms}}px; line-height: {{item.mlh}}px; font-weight: {{item.mfw}}">{{item.meta}}</text>
          </view>
          <view class="pad"></view>
        </view>
      </view>
    </view>

    <!-- 动作明细只读，只有超出一屏的展开入口可选。 -->
<!--INFO-->
    <view class="gap" style="height: {{blockGap}}px" ink:if="{{hasInfo}}"></view>
    <view class="gap" style="height: 4px" ink:if="{{hasInfo}}"></view>
    <view class="info" ink:if="{{hasInfo}}">
      <view ink:for="{{info}}" ink:key="i" class="fact">
        <view class="fact-row" ink:if="{{item.more}}" bindtap="tapMore">
          <view class="more-band" ink:if="{{moreHot}}"></view>
          <text class="fact-open">{{item.text}}</text>
          <text class="fact-open">查看明细 ›</text>
        </view>
        <view class="fact-row" ink:else>
          <text class="fact-t">{{item.text}}</text>
          <text class="fact-m">{{item.meta}}</text>
        </view>
        <view class="fact-line"></view>
      </view>
    </view>
    <view class="gap" style="height: 4px" ink:if="{{hasInfo}}"></view>
<!--/INFO-->
<!--PREFOOT-->
    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapF}}px"></view>

    <text class="foot">{{hint}}</text>
  </view>
</page>

<style>
/* 列表页的视觉语言，照 HTML 原型在 480 × 352 上量的尺寸（2026-12-09）。首页、训练记录、AI 排课、排课页、动作库共用这一套写法。
   颜色：亮 #40FF5E、灰 #8FC397、更淡的提示 #72A47A、亮底上的深字 #002008；选中的底 #112514、主操作的底 #0E2811。
   平台事实（真实运行时里试过的，2026-12-09）：
   - 尺寸都用 px（官方定义：画布宽度变化时 px 会自动缩放；rpx 是屏幕宽的 1/750，不是 1/480）；高度都给整数。
   - 颜色和字号写在行的内联样式里，会继承给里面的图标和文字；高度 100% 的竖条和底色层能撑满一行。
   - 竖排容器要写 align-items: stretch 才撑满；内容只要比一屏高出一点，第一块留白就会被压扁，所以每块都写 flex-shrink: 0。 */
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; box-sizing: border-box; padding: 15px 19px 13px; background-color: #000; }
.bar { display: flex; flex-direction: row; justify-content: space-between; align-items: center; width: 100%; height: 23px; flex-shrink: 0; }
/* 顶栏左边是这一层是什么，右边是选中第几行。汉字用细体，数字和字母用打包的等宽粗体（原型里就是这样） */
.tag { display: block; font-family: 'Rokidgym Mono', sans-serif; font-size: 12px; line-height: 23px; color: #8FC397; }
.voice-chip { display: flex; flex-direction: row; align-items: center; height: 21px; padding: 0 8px; background-color: #40FF5E; border-radius: 2px; max-width: 300px; overflow: hidden; }
.voice-chip-ic { display: block; font-family: 'Rokidgym Icons', sans-serif; font-size: 14px; line-height: 21px; color: #002008; margin-right: 6px; }
.voice-chip-tx { display: block; font-size: 12px; line-height: 21px; font-weight: bold; color: #002008; white-space: nowrap; }
.acts { display: flex; flex-direction: row; align-items: center; justify-content: flex-end; }
.pos, .tap { display: block; font-family: 'Rokidgym Mono', sans-serif; font-size: 12px; line-height: 23px; font-weight: bold; color: #8FC397; }
.tap { width: 22px; text-align: center; }              /* 列表比一屏长时手机的翻页 ‹ › */
.voice-control { position: relative; display: flex; flex-direction: row; align-items: center; justify-content: center; width: 56px; height: 23px; flex-shrink: 0; color: #40FF5E; }
.voice-focus { position: absolute; left: 0; top: 0; width: 54px; height: 21px; border: 1px solid #40FF5E; }
.voice-label { display: block; font-size: 12px; line-height: 23px; }
.gap { display: block; width: 100%; flex-shrink: 0; }
.hero { display: flex; flex-direction: column; align-items: flex-start; width: 100%; flex-shrink: 0; }
.name { display: block; width: 100%; font-weight: bold; color: #40FF5E; }
.context { display: block; width: 100%; font-size: 13px; line-height: 20px; color: #8FC397; }
/* 顶部的分类标签，和动作库的小标签同一种：当前分类亮字加粗、墨绿底；焦点在它上面时外面一圈亮框。标签外面留着 2 像素给亮框，这一行算 30 高 */
.chips { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 30px; flex-shrink: 0; }
.chipbox { flex-shrink: 0; padding: 2px; }
.ring { display: flex; flex-direction: row; align-items: center; padding: 1px; border: 1px solid #000; border-radius: 6px; }
.chip { display: block; padding: 3px 7px; font-size: 12px; line-height: 18px; border-radius: 4px; text-align: center; }
.list { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.cell { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
/* 一行：左边 2（选中的亮竖条）+ 留白 7 + 图标 22 + 间隔 9 + 名字 + 右栏 + 留白 7 = 442，正好是去掉左右留白的宽度 */
.row { position: relative; display: flex; flex-direction: row; align-items: center; width: 100%; flex-shrink: 0; }
.band { position: absolute; left: 2px; top: 0; width: 440px; }
.bar-l, .pad, .sp { display: block; height: 100%; flex-shrink: 0; }
.bar-l { width: 2px; background-color: #40FF5E; }
.pad { width: 7px; }
.sp { width: 9px; }
.ic { display: block; width: 22px; flex-shrink: 0; font-family: 'Rokidgym Icons'; line-height: 18px; text-align: center; }
.tx { display: block; flex-shrink: 0; font-weight: bold; white-space: nowrap; overflow: hidden; }   /* 行高按字号内联给（小于字号会把字裁掉） */
.mt { display: flex; flex-direction: column; align-items: flex-end; justify-content: center; height: 100%; flex-shrink: 0; }
.mx { display: block; width: 100%; text-align: right; }   /* 行高按字号内联给 */
/* 详情块（选项下面只给人看的每个动作）：一行名字 + 右栏，下面一根细线 */
.info { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.fact { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
.fact-row { position: relative; display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 28px; flex-shrink: 0; }
.more-band { position: absolute; left: 0; top: 0; width: 100%; height: 28px; background-color: #112514; }
.fact-open { display: block; font-size: 13px; line-height: 28px; color: #40FF5E; }
.fact-t, .fact-m { display: block; font-size: 13px; line-height: 28px; color: #8FC397; flex-shrink: 0; }
.fact-m { text-align: right; }
.fact-line { display: block; width: 100%; height: 1px; background-color: #25412A; }
.foot { display: block; width: 100%; height: 20px; font-size: 12px; line-height: 20px; color: #72A47A; flex-shrink: 0; }
.overview-root { padding: 8px 19px; }
.overview { display: flex; flex-direction: column; align-items: stretch; width: 442px; height: 280px; flex-shrink: 0; }
.heading { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 442px; height: 36px; flex-shrink: 0; }
.ov-title { display: block; font-size: 21px; line-height: 26px; font-weight: bold; color: #40FF5E; }
.ov-summary { display: block; font-size: 11px; line-height: 16px; color: #8FC397; }
.board { position: relative; display: block; width: 442px; height: 244px; flex-shrink: 0; }
.move-card { box-sizing: border-box; position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; background-color: #0D2110; border: 1px solid #244B2A; flex-shrink: 0; }
.move-fig { display: block; flex-shrink: 0; }
.move-num { display: block; position: absolute; left: 4px; top: 2px; font-family: 'Rokidgym Mono', sans-serif; font-size: 9px; line-height: 12px; color: #8FC397; }
.move-name { display: block; height: 17px; line-height: 17px; font-weight: bold; color: #40FF5E; white-space: nowrap; }
.overview-actions { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 442px; height: 30px; flex-shrink: 0; }
.overview-action { box-sizing: border-box; display: flex; flex-direction: row; align-items: center; justify-content: center; height: 28px; border: 1px solid #244B2A; border-radius: 4px; flex-shrink: 0; }
.overview-label { display: block; font-size: 12px; line-height: 20px; font-weight: bold; color: #8FC397; white-space: nowrap; }
.root.hidden { display: none; }
</style>
