// 平台接口：页面之间共享的状态。全项目只有 platform/ 下的文件碰全局对象。
const g = () => getApp().globalData;

// 当前要练的方案
export function currentPlan() { return g().plan || null; }
export function setCurrentPlan(plan) { g().plan = plan; }

// 排到一半的草稿
export function currentDraft() { return g().draft || null; }
export function setCurrentDraft(draft) { g().draft = draft; }

// 上一页露面以后接着要去的页面（跟练页退回时留下的），取一次就清掉
export function setNextPage(page) { g().next = page; }
export function takeNextPage() { const page = g().next || null; g().next = null; return page; }
