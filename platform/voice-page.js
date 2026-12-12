import { hear } from './agent.js';
import { speak } from './speech.js';
import { setOpenPath } from './appstate.js';

// 只有正在收音的页面显示提示；切走时注销这次对话。
export function wakeOn(page, event, where, apply, listening) {
  const cancel = hear(event, where, apply, (active) => {
    if (listening) listening(active);
    page.setData({ voiceListening: active });
  });
  if (cancel) page.cancelVoice = cancel;
}

export function exitAgent() {
  if (typeof wx.exitMiniProgram !== 'function') return '这台眼镜暂不支持语音退出，请双击镜腿。';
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
