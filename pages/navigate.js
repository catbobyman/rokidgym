// 六页共用的跳转接线。menu 路径和是否暂停已由规则层确定。
import { setCurrentPlan, setOpenPath, setSuspendedTraining } from '../platform/appstate.js';
import { speak } from '../platform/speech.js';

const URLS = {
  library:'/pages/library/index', history:'/pages/history/index', 'ai-plan':'/pages/ai-plan/index',
  plan:'/pages/plan/index', train:'/pages/train/index',
};

export function navigate(page, route) {
  const { path, tab, target, suspend } = route;
  if (path && page.openHome) { page.openHome({path, tab}); return; }
  if (route.plan) setCurrentPlan(route.plan);
  if (suspend) page.suspendTraining();
  const fail = () => {
    if (suspend) setSuspendedTraining(null);
    if (path) setOpenPath(null);
    speak('页面打开失败，请重试。');
  };
  if (path) {
    setOpenPath({path, tab});
    wx.navigateBack({delta:99, fail:() => {
      if (typeof wx.redirectTo === 'function') wx.redirectTo({url:'/pages/index/index', fail});
      else fail();
    }});
    return;
  }
  const url = URLS[target];
  if (!url) return false;
  // 首页留在栈底。横向跳转替换当前页，避免连续语音导航堆满页面栈。
  if (!page.openHome && typeof wx.redirectTo === 'function') wx.redirectTo({url, fail});
  else wx.navigateTo({url, fail});
}
