// 方案与草稿读写走 platform/appstate.js。
import { stopVoiceMode } from './platform/voice-page.js';

export default {
  onLaunch() { console.log('fitcoach launch'); },
  onHide() { stopVoiceMode(); },
  globalData: { plan: null, draft: null, studioTextInput: false },
};
