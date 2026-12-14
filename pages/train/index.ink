<script def>
{
  "navigationBarTitleText": "跟练中"
}
</script>

<script setup>
import { navigate } from '../navigate.js';
import { defaultPlan } from '../../rules/builtin-plans.js';
import { MOVES } from '../../data/moves.js';
import { createSession, trainKey } from '../../rules/session.js';
import { trainView } from '../../rules/train-view.js';
import { createTrainingSpeech } from '../../platform/speech.js';
import { currentPlan, setCurrentPlan, currentDraft, setCurrentDraft, suspendedTraining, setSuspendedTraining } from '../../platform/appstate.js';
import { loadMemory, saveMemory, saveRecord, loadProfile } from '../../platform/storage.js';
import { bump, skipSignal } from '../../rules/memory.js';
import { makeRecord, summary } from '../../rules/record.js';
import { wakeOn, showVoicePage, hideVoicePage, exitAgent } from '../../platform/voice-page.js';
import { letSystemHandle, echoKey } from '../../rules/input.js';

const READY_SEC = 3;                               // 开练前先数这么多秒（屏幕正中只有数字）
// 行上的 go 写的是页面名，地址只在这里写
const PAGES = { history: '/pages/history/index' };

// 跟练页，照 HTML 原型（样子和尺寸是原型在 480 × 352 上量的数），三个画面（显示什么由 rules/train-view.js 翻译）：
//   准备：屏幕正中只有倒计时的数字（3、2、1），数完才开始第一组。
//   训练 / 休息 / 暂停：顶栏「训练 / 休息 / 已暂停」加方案名；动作名（右边写第几组）；左边最大的倒计时和要领，右边示范小人；
//                      下面是分格进度条（一组一格，做满的亮）和一排同样浅底、带图标的操作（倒退 / 暂停 / 跳过本组；休息时是 倒退 / 结束休息）。
//   练完：「练完了」、做满几组（大字）、用时，下面两行 完成 / 查看记录（列表和首页是同一套，模板和样式以首页那份为母版）。
// 操作（决策在 rules/session.js 的 trainKey）：单击暂停 / 继续（休息里是结束休息），向前滑跳过，向后滑倒退，双击退出；
// 练完那一屏前后滑在两行之间换、单击进选中的那行。手机上点那一排操作、点练完那一屏的行。
// 语音是主角：会话给什么口令就念什么。屏幕负责被扫一眼。
// 训练记录：一组一结束就存一次（同一次跟练覆盖同一条），退出和练完时再存最后一次。一组都没结束过就不留记录。
export default {
  data: { voiceListening: false, padCls: 'root ready', barCls: 'bar hidden', barTag: '', barRight: '',
    readyCls: 'ready', runCls: 'run hidden', doneCls: 'done hidden',
    timerText: '', name: '', context: '', cueLabel: '', cueText: '', showNext: false, nextText: '', segments: [],
    toggleText: '暂停', iconBack: '', iconToggle: '', iconSkip: '', showRest: false, showWork: false, hint: '',
    spriteCls: 'sprite hidden', spriteStyle: '', bigText: '', timeText: '',
    tag: '', nameSize: 23, nameH: 27, hasContext: false, pos: '', rows: [], gapT: 0, gapB: 0, gapF: 0, blockGap: 10, prev: false, next: false },

  onLoad() {
    this.hidden = false;
    this.listening = false;
    this.shown = false;                              // 首屏的开场口令等 onShow 再念：onLoad 时音频还没准备好
    this.pending = null;
    this.trainingSpeech = createTrainingSpeech();
    const saved = suspendedTraining();
    if (saved) {
      setSuspendedTraining(null);
      this.session = saved.session;
      this.plan = this.session.plan;
      // 另选了方案也不能静默替换未结束的跟练。先让用户明确结束旧会话。
      const another = currentPlan() !== this.plan;
      setCurrentPlan(this.plan);
      this.at = saved.at;
      this.doneSel = 0;
      this.apply();
      this.pending = another
        ? [{type:'announce', text:'上次跟练还在暂停，双击结束后再开新方案。'}]
        : [{type:'pause', text:'已暂停'}];
    } else this.begin(currentPlan() || defaultPlan());
    this.startTimer();
  },

  // 开练一套：从准备倒计时开始。进这一页时用，跟练中换一套时也用
  begin(plan) {
    this.proposal = null;
    this.session = createSession(plan, { moves: MOVES, readySec: READY_SEC });
    this.plan = this.session.plan;
    setCurrentPlan(this.plan);
    this.at = Date.now();                                             // 开练时刻，也是这次训练记录的标识
    this.kept = '';                                                   // 上一次存下的记录是什么样，没变就不重复存
    this.doneSel = 0;                                                 // 练完那一屏选中的是第几行（0 完成，1 查看记录）
    this.apply();
    const opening = this.session.start();
    if (this.shown) this.say(opening);              // 跟练中换一套：页面已经在显示，直接念
    else this.pending = opening;                    // 首次进页：等 onShow
  },

  // 跟练中确认换一套（新排的那套在工作台上）：手上这一次到此为止，已经做的照样存进训练记录，然后就在这一页开练新的。
  // 不退回上一页再进来：这一页可能就是最底下那一页，退不动；定时器也一直是同一个，接着用
  swap() {
    const draft = currentDraft();
    if (!draft) return;
    this.keep(true);
    this.trainingSpeech.stop();
    setCurrentDraft(null);                                            // 工作台上那份已经拿去练了，不留着
    this.begin(draft);
  },

  // 定时器只启动一次，之后一直跑到页面卸载。2026-12-02 模拟器实测：这个写法倒计时正常。
  // 之前两版动过它，都停在第一秒：一版只在 onShow 里启动；一版先 clearInterval 再 setInterval，还在 onHide 里清掉。
  // 具体是哪一样出的问题没有定位到，所以这三样都不用：第一个 setInterval 之前不调 clearInterval，onHide 不碰定时器。
  startTimer() {
    if (this.timer) return;
    this.timer = setInterval(() => this.say(this.session.tick()), 1000);
  },

  suspendTraining() {
    this.trainingSpeech.stop();
    this.session.pause();
    this.apply();
    this.keep(true);
    setSuspendedTraining({session:this.session, at:this.at});
  },

  // 切走：只停语音。定时器照跑——文档说页面不可见时 setData 无效，跑了也没副作用；会话按真实时间补算，回来倒计时会追上
  onHide() { this.hidden = true; hideVoicePage(this); this.trainingSpeech.stop(); },
  // 回来：恢复语音
  onShow() {
    showVoicePage(this, () => this.voiceContext(), (e) => {
      if (e.type === 'route') return navigate(this, e);
      if (e.type === 'proposal') {
        this.proposal = e.hint ? e : null;
        this.apply();
        return;
      }
      if (e.type === 'session' && e.action === 'exit-agent') {
        this.keep(true);
        this.trainingSpeech.stop();
        return exitAgent();
      }
      if (e.type === 'session') return this.sessionEffect(e);
      else if (e.type === 'goto' && e.page === 'train') this.swap();
      else return false;
    }, (active) => {
      this.listening = active;
      if (active) this.trainingSpeech.stop();
      else if (this.pending) { const ev = this.pending; this.pending = null; this.say(ev); }
    });
    this.hidden = false;
    this.shown = true;
    if (this.pending && !this.listening) { const ev = this.pending; this.pending = null; this.say(ev); }
  },
  // 模型可能在两次定时器之间返回。先结算到当前秒，再把不可变的阶段号交给语音层。
  voiceContext() {
    const last = this.session.state.lastTick;
    const events = this.session.tick();
    if (last !== this.session.state.lastTick) this.say(events);
    const session = this.session.snapshot();
    return { page: 'train', session, plan: this.plan, sessionId: this.at, phaseId: session.phaseId,
      hasNextExercise: this.session.hasNextExercise(), canSwitchSide: this.session.canSwitchSide() };
  },

  sessionEffect(e) {
    if (e.action === 'progress') return this.session.progress(e.field);
    if (e.action === 'history') {
      if (!this.session.state.done) return false;
      this.doneSel = 1;
      this.enterDone();
      return;
    }
    let say;
    if (e.action === 'safety-pause') {
      this.trainingSpeech.stop();
      say = this.session.safetyPause();
    } else if (e.action === 'extend-rest') say = this.session.extendRest(e.seconds);
    else if (e.action === 'adjust-sets') say = this.session.adjustSets(e.delta);
    else if (e.action === 'replace-move') {
      this.trainingSpeech.stop();
      say = this.session.replaceMove(e.slug);
      this.kept = '';   // 组数不变但动作名已变，更新本次记录。
    } else return this.perform(e.action);
    this.apply();
    return say;
  },

  // 首次显示完会触发一次（平台文档：onLoad → onShow → onReady）。万一 onShow 被意外抢在前面，这里兜底把语音恢复
  onReady() { this.hidden = false; },
  onUnload() { hideVoicePage(this); this.keep(true); if (this.timer && typeof clearInterval === 'function') clearInterval(this.timer); this.timer = null; this.trainingSpeech.stop(); },

  // 会话给的事件 → 语音 + 刷新屏幕
  say(events) {
    if (!this.hidden && !this.listening && events.length) {
      this.trainingSpeech.play(events.map(e => e.type === 'pause' ? { text: '已暂停' } : e.type === 'resume' ? { text: '继续' } : e));
    }
    this.apply();
  },

  apply() {
    const snap = this.session.snapshot();
    this.keep(false);
    const view = trainView(snap, this.plan, snap.done && this.record ? summary(this.record) : null, this.session.outcome(), this.doneSel);
    if (this.proposal && !snap.safety && !snap.done && Date.now() < this.proposal.expires) view.hint = this.proposal.hint;
    this.setData(view);
  },

  // 训练记录：每组的结果变了就存一次；last 是退出或卸载时的最后一次，用时变了也存。一组都没结束过时没有记录，什么都不存
  keep(last) {
    this.record = makeRecord(this.at, this.plan, MOVES, this.session.outcome(), loadProfile());
    if (!this.record) return;
    const mark = this.record.results.join() + this.record.finished + (last ? this.record.seconds : '');
    if (mark === this.kept) return;
    this.kept = mark;
    saveRecord(this.record);
  },

  // 四个动作，镜腿键和手机点按走同一套（决策在 rules/session.js 的 trainKey，看会话处在什么状态）
  toggle() { this.say(this.session.state.paused ? this.session.resume() : this.session.pause()); },   // 单击：暂停 / 继续
  skip() { this.say(this.session.skip()); },                                                          // 向前滑：跳过这一组，或结束休息
  back() { this.say(this.session.back()); },                                                          // 向后滑：回到上一组重做，休息里是重做刚做完的那组
  exit() { this.hidden = true; this.trainingSpeech.stop(); this.keep(true); wx.navigateBack({ fail: () => {
    this.hidden = false;
    if (typeof wx.redirectTo === 'function') wx.redirectTo({ url: '/pages/index/index', fail: () => this.setData({ voiceModeHint: '请双击镜腿退出' }) });
    else this.setData({ voiceModeHint: '请双击镜腿退出' });
  } }); },                                                     // 双击，或练完后的「完成」。走之前把训练记录存最后一次

  act(code) {
    const a = trainKey(this.session.state, code, this.doneSel);
    this.perform(a);
    return a;
  },

  // 做一个操作：'toggle' | 'skip' | 'back' | 'exit'。镜腿、手机点按、说话，最后都走到这里
  perform(a) {
    if (a === 'skip') {                                               // 偏好记忆：训练中跳过一组，这个动作扣一分（跳过休息不算）
      const slug = skipSignal(this.session.snapshot());
      if (slug) saveMemory(bump(loadMemory(), slug, -1, Date.now()));
    }
    if (a === 'toggle') this.toggle();
    else if (a === 'skip') this.skip();
    else if (a === 'back') this.back();
    else if (a === 'next-exercise') this.say(this.session.nextExercise());
    else if (a === 'switch-side') this.say(this.session.switchSide());
    else if (a === 'exit') this.exit();
  },

  // 被叫醒：听一句话，交给对话那条路（platform/agent.js）。
  // 控制这一次跟练的，做不做由 rules/commands.js 按会话现在的状态定，和镜腿是同一份规矩。
  // 确认换课后就在这一页开练（swap）
  onVoiceWakeup(event) { wakeOn(this, event); },

  // 手机：点那一排操作。点了做对应操作该做的事
  tapToggle() { this.cancelVoice?.(); this.act('Enter'); },
  tapSkip() { this.cancelVoice?.(); this.act('ArrowUp'); },
  tapBack() { this.cancelVoice?.(); this.act('ArrowDown'); },
  // 手机：点练完那一屏的行（完成 / 查看记录）
  tapRow(e) { this.cancelVoice?.(); this.doneSel = Number(e.currentTarget.dataset.i); this.enterDone(); },
  // 练完那一屏：进选中的那行
  enterDone() {
    if (this.doneSel === 1) wx.navigateTo({ url: PAGES.history });
    else this.exit();
  },

  onKeyUp(event) {
    if (echoKey(event)) { event.preventDefault(); return; }          // 松手补送的反方向键不算滑动
    const a = trainKey(this.session.state, event.code, this.doneSel);
    if (!a) { if (!letSystemHandle(event.code)) event.preventDefault(); return; }   // 不处理的键只放行双击，别的拦掉
    event.preventDefault();
    this.cancelVoice?.();
    if (a === 'next' || a === 'prev') { this.doneSel = (this.doneSel + 1) % 2; this.apply(); return; }   // 练完那一屏只有两行：前后滑就是在两行之间换
    if (a === 'history') { this.enterDone(); return; }
    this.act(event.code);
  },
};
</script>

<page>
  <view class="{{padCls}}">
    <view class="{{barCls}}">
      <view class="voice-chip" ink:if="{{voiceModeHint}}">
        <text class="voice-chip-ic">{{voiceIcon}}</text>
        <text class="voice-chip-tx">{{voiceModeHint}}</text>
      </view>
      <text class="tag" ink:else>{{barTag}}</text>
      <text class="tag">{{barRight}}</text>
    </view>

    <view class="{{readyCls}}" bindtap="tapToggle">
      <text class="ready-number">{{timerText}}</text>
      <text class="ready-hint" ink:if="{{hint}}">{{hint}}</text>
    </view>

    <view class="{{runCls}}">
      <view class="gap" style="height: 5px"></view>
      <view class="hero-r">
        <text class="name-r">{{name}}</text>
        <text class="context-r">{{context}}</text>
      </view>
      <view class="gap" style="height: 5px"></view>
      <view class="training">
        <view class="teach">
          <text class="timer">{{timerText}}</text>
          <view class="gap" style="height: 9px"></view>
          <view class="coach">
            <view class="coach-line"></view><view class="gap-w"></view>
            <view class="coach-text">
              <text class="cue-label">{{cueLabel}}</text>
              <text class="cue">{{cueText}}</text>
            </view>
          </view>
          <view class="gap" style="height: 6px" ink:if="{{showNext}}"></view>
          <text class="next" ink:if="{{showNext}}">{{nextText}}</text>
        </view>
        <view class="{{spriteCls}}" style="{{spriteStyle}}"></view>
      </view>
      <view class="gap" style="height: 5px"></view>
      <view class="progress">
        <view ink:for="{{segments}}" ink:key="i" class="segwrap">
          <view class="seg" style="width: {{item.w}}px; background-color: {{item.color}}"></view>
          <view class="seg-gap" ink:if="{{item.gap}}"></view>
        </view>
      </view>
      <view class="gap" style="height: 5px"></view>
      <view class="keys" ink:if="{{showRest}}">
        <view class="key" style="width: 219px" bindtap="tapBack"><view class="kpad"></view><text class="kic">{{iconBack}}</text><view class="ksp"></view><text class="ktx">倒退</text></view>
        <view class="key key-on" style="width: 219px" bindtap="tapSkip"><view class="kpad"></view><text class="kic">{{iconSkip}}</text><view class="ksp"></view><text class="ktx">结束休息</text></view>
      </view>
      <view class="keys" ink:if="{{showWork}}">
        <view class="key" style="width: 145px" bindtap="tapBack"><view class="kpad"></view><text class="kic">{{iconBack}}</text><view class="ksp"></view><text class="ktx">倒退</text></view>
        <view class="key key-on" style="width: 145px" bindtap="tapToggle"><view class="kpad"></view><text class="kic">{{iconToggle}}</text><view class="ksp"></view><text class="ktx">{{toggleText}}</text></view>
        <view class="key" style="width: 143px" bindtap="tapSkip"><view class="kpad"></view><text class="kic">{{iconSkip}}</text><view class="ksp"></view><text class="ktx">跳过本组</text></view>
      </view>
      <view class="gap" style="height: 14px"></view>
      <text class="foot-r">{{hint}}</text>
    </view>

    <view class="{{doneCls}}">
    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapT}}px"></view>

    <view class="hero">
      <text class="name" style="font-size: {{nameSize}}px; line-height: {{nameH}}px">{{name}}</text>
      <view class="gap" style="height: 4px" ink:if="{{hasContext}}"></view>
      <text class="context" ink:if="{{hasContext}}">{{context}}</text>
    </view>

    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapB}}px"></view>
    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapB}}px"></view>      <text class="big">{{bigText}}</text>
      <view class="gap" style="height: 10px"></view>
      <text class="context">{{timeText}}</text>
      <view class="gap" style="height: 10px"></view>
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

    <!-- 详情块：这一层下面的每个动作，只给人看、不能选中（小陈 2026-12-08：字要小，是详情，别抢上面选项的注意力） -->
    <view class="gap" style="height: {{blockGap}}px"></view>
    <view class="gap" style="height: {{gapF}}px"></view>

    <text class="foot voice-foot" ink:if="{{voiceModeHint}}">{{voiceModeHint}}</text>
    <text class="foot" ink:else>{{hint}}</text>
    </view>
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
.voice-chip { display: flex; flex-direction: row; align-items: center; height: 21px; padding: 0 8px; background-color: #40FF5E; border-radius: 2px; max-width: 220px; overflow: hidden; }
.voice-chip-ic { display: block; font-family: 'Rokidgym Icons', sans-serif; font-size: 14px; line-height: 21px; color: #002008; margin-right: 6px; }
.voice-chip-tx { display: block; font-size: 12px; line-height: 21px; font-weight: bold; color: #002008; white-space: nowrap; }
.acts { display: flex; flex-direction: row; align-items: center; justify-content: flex-end; }
.pos, .tap { display: block; font-family: 'Rokidgym Mono', sans-serif; font-size: 12px; line-height: 23px; font-weight: bold; color: #8FC397; }
.tap { width: 22px; text-align: center; }              /* 列表比一屏长时手机的翻页 ‹ › */
.gap { display: block; width: 100%; flex-shrink: 0; }
.hero { display: flex; flex-direction: column; align-items: flex-start; width: 100%; flex-shrink: 0; }
.name { display: block; width: 100%; font-weight: bold; color: #40FF5E; }
.context { display: block; width: 100%; font-size: 13px; line-height: 20px; color: #8FC397; }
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
.fact-row { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 28px; flex-shrink: 0; }
.fact-t, .fact-m { display: block; font-size: 13px; line-height: 28px; color: #8FC397; flex-shrink: 0; }
.fact-m { text-align: right; }
.fact-line { display: block; width: 100%; height: 1px; background-color: #25412A; }
.foot { display: block; width: 100%; height: 20px; font-size: 12px; line-height: 20px; color: #72A47A; flex-shrink: 0; }
/* 跟练页自己的部分：准备 / 训练 / 练完三个画面。尺寸照 HTML 原型在 480 × 352 上量的数（2026-12-09）。写在列表样式后面，隐藏规则更要靠后 */
.root.run { padding: 11px 19px; }                                   /* 训练 / 休息：上下留白 11 */
.root.ready { padding: 0; }                                         /* 准备：只有正中一个数字 */
/* 准备：146 号的等宽粗体数字放在屏幕正中（像 Keep 的倒计时） */
.ready { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 352px; flex-shrink: 0; }
.ready-hint { display: block; width: 442px; font-size: 20px; line-height: 28px; text-align: center; color: #40FF5E; }
.ready-number { display: block; width: 442px; font-family: 'Rokidgym Mono', sans-serif; font-size: 146px; line-height: 146px; font-weight: bold; text-align: center; color: #40FF5E; }
.run, .finish { display: flex; flex-direction: column; align-items: stretch; width: 100%; flex-shrink: 0; }
/* 训练 / 休息：动作名和组次一行；中间左边倒计时加要领（上下居中）、右边 190 高的示范小人 */
.hero-r { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 28px; flex-shrink: 0; }
.name-r { display: block; width: 320px; font-size: 24px; line-height: 28px; font-weight: bold; color: #40FF5E; white-space: nowrap; overflow: hidden; }
.context-r { display: block; width: 118px; font-size: 13px; line-height: 28px; color: #8FC397; text-align: right; }
.training { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 190px; flex-shrink: 0; }
.teach { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; width: 246px; height: 190px; flex-shrink: 0; }
/* 倒计时：等宽粗体 60 号。宽度写死、不换行（预览实测：不给宽度时大数字会被压扁还折行） */
.timer { display: block; width: 246px; white-space: nowrap; font-family: 'Rokidgym Mono', sans-serif; font-size: 44px; line-height: 44px; font-weight: bold; color: #40FF5E; }
/* 要领：左边一根 2 像素的竖线（原型是单侧边框，平台不一定支持，用一根细 view 代替），留白 8 */
.coach { display: flex; flex-direction: row; align-items: stretch; width: 246px; flex-shrink: 0; }
.coach-line { width: 2px; height: 100%; flex-shrink: 0; background-color: #315B37; }
.gap-w { width: 8px; height: 100%; flex-shrink: 0; }
.coach-text { display: flex; flex-direction: column; align-items: flex-start; width: 236px; flex-shrink: 0; }
.cue-label { display: block; font-size: 11px; line-height: 15px; font-weight: bold; color: #8FC397; }
.cue { display: block; width: 236px; font-size: 15px; line-height: 20px; color: #BDE3C0; }
.next { display: block; width: 236px; font-size: 11px; line-height: 15px; color: #8FC397; }
/* 示范小人：元素 190 高，整张雪碧图（16 帧单行 2560）连帧一起缩到 3040 × 190，所以每一帧正好 190。
   动起来靠按动画周期命名的样式名（sprite-m-周期），在下面标记区间里，由 tools/gen_moves.py 生成 */
.sprite { width: 190px; height: 190px; background-size: 3040px 190px; background-repeat: no-repeat; background-position: 0 0; flex-shrink: 0; }
/* 分格进度条：一组一格，做满的亮；每格的宽度（像素）由 rules/train-view.js 按格数算好，格与格之间 4 像素的空隙用一个 view 做 */
.progress { display: flex; flex-direction: row; align-items: center; width: 100%; height: 4px; flex-shrink: 0; }
.segwrap { display: flex; flex-direction: row; align-items: center; height: 4px; flex-shrink: 0; }
.seg { height: 4px; flex-shrink: 0; }
.seg-gap { width: 4px; height: 4px; flex-shrink: 0; }
/* 一排操作：同样浅底的框，里面是图标 + 字。三个的一排每个 145 宽，两个的一排每个 219 宽；单击会做的那个（中间那个 / 结束休息）亮框 */
.keys { display: flex; flex-direction: row; align-items: center; justify-content: space-between; width: 100%; height: 32px; flex-shrink: 0; }
.key { display: flex; flex-direction: row; align-items: center; height: 32px; flex-shrink: 0; background-color: #0D2110; border: 1px solid #244B2A; border-radius: 4px; box-sizing: border-box; }
.key-on { border: 1px solid #40FF5E; }
.kpad, .ksp { height: 100%; flex-shrink: 0; }
.kpad { width: 6px; }
.ksp { width: 4px; }
.kic { display: block; width: 18px; flex-shrink: 0; font-family: 'Rokidgym Icons'; font-size: 18px; line-height: 15px; text-align: center; color: #40FF5E; }
.ktx { display: block; flex-shrink: 0; font-size: 13px; line-height: 15px; font-weight: bold; color: #40FF5E; }
.foot-r { display: block; width: 100%; height: 19px; font-size: 12px; line-height: 19px; color: #72A47A; flex-shrink: 0; }
/* 练完：做满几组用大字（34 号），下面一行用时 */
.big { display: block; width: 100%; font-size: 34px; line-height: 39px; font-weight: bold; color: #40FF5E; flex-shrink: 0; }
/* 隐藏规则：一定写在各画面规则的后面（小陈 2026-12-04 在眼镜上遇到过：写在前面会被后面的 display: flex 盖掉） */
.bar.hidden, .ready.hidden, .run.hidden, .finish.hidden { display: none; }
/* SPRITE-CSS-BEGIN */
.sprite.hidden { display: none; }
.sprite-800 { width: 200px; height: 200px; animation: play-800 800ms steps(16) infinite; }
@keyframes play-800 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-800 { animation: play-m-800 800ms steps(16) infinite; }
@keyframes play-m-800 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-1280 { width: 200px; height: 200px; animation: play-1280 1280ms steps(16) infinite; }
@keyframes play-1280 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-1280 { animation: play-m-1280 1280ms steps(16) infinite; }
@keyframes play-m-1280 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-1300 { width: 200px; height: 200px; animation: play-1300 1300ms steps(16) infinite; }
@keyframes play-1300 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-1300 { animation: play-m-1300 1300ms steps(16) infinite; }
@keyframes play-m-1300 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-1400 { width: 200px; height: 200px; animation: play-1400 1400ms steps(16) infinite; }
@keyframes play-1400 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-1400 { animation: play-m-1400 1400ms steps(16) infinite; }
@keyframes play-m-1400 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-1600 { width: 200px; height: 200px; animation: play-1600 1600ms steps(16) infinite; }
@keyframes play-1600 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-1600 { animation: play-m-1600 1600ms steps(16) infinite; }
@keyframes play-m-1600 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-2000 { width: 200px; height: 200px; animation: play-2000 2000ms steps(16) infinite; }
@keyframes play-2000 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-2000 { animation: play-m-2000 2000ms steps(16) infinite; }
@keyframes play-m-2000 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-2080 { width: 200px; height: 200px; animation: play-2080 2080ms steps(16) infinite; }
@keyframes play-2080 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-2080 { animation: play-m-2080 2080ms steps(16) infinite; }
@keyframes play-m-2080 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-2200 { width: 200px; height: 200px; animation: play-2200 2200ms steps(16) infinite; }
@keyframes play-2200 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-2200 { animation: play-m-2200 2200ms steps(16) infinite; }
@keyframes play-m-2200 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-2240 { width: 200px; height: 200px; animation: play-2240 2240ms steps(16) infinite; }
@keyframes play-2240 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-2240 { animation: play-m-2240 2240ms steps(16) infinite; }
@keyframes play-m-2240 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-2267 { width: 200px; height: 200px; animation: play-2267 2267ms steps(16) infinite; }
@keyframes play-2267 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-2267 { animation: play-m-2267 2267ms steps(16) infinite; }
@keyframes play-m-2267 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-2400 { width: 200px; height: 200px; animation: play-2400 2400ms steps(16) infinite; }
@keyframes play-2400 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-2400 { animation: play-m-2400 2400ms steps(16) infinite; }
@keyframes play-m-2400 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
.sprite-2480 { width: 200px; height: 200px; animation: play-2480 2480ms steps(16) infinite; }
@keyframes play-2480 { from { background-position: 0 0; } to { background-position: -3200px 0; } }
.sprite-m-2480 { animation: play-m-2480 2480ms steps(16) infinite; }
@keyframes play-m-2480 { from { background-position: 0 0; } to { background-position: -3040px 0; } }
/* SPRITE-CSS-END */
.voice-foot { color: #40FF5E; font-weight: bold; }
</style>
