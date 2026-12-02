// 页面之间共享的状态只有两项，读写都走 platform/appstate.js，页面不直接碰这里
export default {
  onLaunch() { console.log('fitcoach launch'); },
  globalData: { plan: null, draft: null },
};
