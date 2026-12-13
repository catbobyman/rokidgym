import { hear, submitVoiceText, discardProposal } from './agent.js';
import { createVoiceMode } from './listen.js';
import { stageOf } from '../rules/turn.js';
import { speak } from './speech.js';
import { setOpenPath } from './appstate.js';
import { iconOf } from '../data/icons.js';

let foreground = null, modeOn = false, modeHint = '', modePhase = 'wake';
const showMode = () => {
  if (!foreground) return;
  const { page, listening } = foreground;
  if (listening) {
    const awake = modeOn && (modePhase === 'command' || modePhase === 'interrupt');
    listening(awake);
    if (awake) foreground.origin = stageOf(foreground.where());
    else if (modePhase !== 'busy') foreground.origin = null;
  }
  page.setData({ voiceIcon: iconOf('microphone'), voiceModeOn: modeOn, voiceModeHint: modeHint });
};
const mode = createVoiceMode((text, done) => foreground && submitVoiceText(text, foreground.where, foreground.apply, done, foreground.origin),
  (on, hint, phase) => { modeOn = on; modeHint = hint; modePhase = phase; showMode(); },
  () => !foreground?.listening);  // 菜单页可连续说，进入跟练页时收回窗口
// 页面切换只交接指令，不新开识别。App 退后台才关闭整个模式。
export function showVoicePage(page, where, apply, listening) {
  if (foreground) hideVoicePage(foreground.page);
  else mode.cancelCommand();                       // 页面交接的间隙听到的唤起不带到下一页
  if (!modeOn) modeHint = '';                       // 上一页留下的收音失败提示不带到这一页
  const entry = { page, where, apply, listening, cancel: null };
  foreground = entry;
  if (listening && mode.isOn()) mode.cancelCommand();   // 从菜单带过来的长窗口，到会播报的页面先收回
  page.cancelVoice = () => {
    discardProposal(where);
    if (entry.cancel) entry.cancel();
    if (foreground === entry) mode.cancelCommand();
  };
  showMode();
}

export function hideVoicePage(page) {
  page.cancelVoice?.();
  if (foreground?.page === page) {
    if (foreground.listening) foreground.listening(false);
    foreground = null;
  }
}

export function toggleVoiceMode(page) {
  if (foreground?.page !== page) return;
  if (mode.isOn()) mode.stop();
  else { page.cancelVoice?.(); mode.start(); }
}

export function stopVoiceMode() {
  mode.stop();
  if (foreground) hideVoicePage(foreground.page);
}

export function wakeOn(page, event) {
  if (foreground?.page !== page) return;
  if (mode.isOn()) { event?.preventDefault?.(); return; }
  const entry = foreground;
  // 已识别、仍在等模型时再次按下助手键，允许用户打断。收音期间的重复键仍不叠开。
  if (entry.cancel && !page.data.voiceListening) entry.cancel();
  const cancel = hear(event, entry.where, entry.apply, (active) => {
    if (entry.listening) entry.listening(active);
    page.setData({ voiceListening: active, voiceModeHint: active ? '正在听…' : '' });
  });
  if (cancel) entry.cancel = cancel;
}

export function exitAgent() {
  if (typeof wx.exitMiniProgram !== 'function') return '这台眼镜暂不支持语音退出，请双击镜腿。';
  mode.stop();
  wx.exitMiniProgram({ fail: () => speak('退出没成功，请双击镜腿。') });
}

export function voiceBack(home = false) {
  if (home) setOpenPath([]);
  wx.navigateBack({ delta: home ? 99 : 1, fail: () => {
    if (home) {
      setOpenPath(null);
      if (typeof wx.redirectTo === 'function') wx.redirectTo({ url: '/pages/index/index', fail: () => speak('现在回不了首页。') });
      else speak('现在回不了首页。');
    } else speak('已经没有上一页了。');
  } });
}
