// 平台接口：页面之间共享的状态。全项目只有 platform/ 下的文件碰全局对象。
const g = () => getApp().globalData;

// 当前要练的方案
export function currentPlan() { return g().plan || null; }
export function setCurrentPlan(plan) { g().plan = plan; }

// 排到一半的草稿；overview 标记刚通过语音排出的方案，进排课页先展示姿势图览（取一次就清掉）
export function currentDraft() { return g().draft || null; }
export function setCurrentDraft(draft, overview = false) { g().draft = draft; g().draftOverview = !!overview; }
export function takeDraftOverview() { const on = !!g().draftOverview; g().draftOverview = false; return on; }

// 首页下次显示时直接走到哪一层（AI 排课的结果加入自拟方案以后，回首页直接打开自拟方案那一层）。取一次就清掉
export function setOpenPath(path) { g().openPath = path; }
export function takeOpenPath() { const path = g().openPath || null; g().openPath = null; return path; }

// 页面卸载后仍可接回同一场已暂停的跟练。只在当前应用会话内持有，不写入训练记录。
export function suspendedTraining() { return g().suspended || null; }
export function setSuspendedTraining(value) { g().suspended = value; }
