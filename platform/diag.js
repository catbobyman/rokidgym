// 临时诊断（2026-12-13 加，眼镜上验完就删）：Color 上滑动不对，模拟器里复现不了；绝对定位的浮层在眼镜上又看不到。
// 顶栏中间用普通排版显示最近一条事件：先证明装的是新包，再看眼镜实际送来的按键，和页面的隐藏、卸载。
const MARK = '诊断版 1213';
let last = MARK;
let current = null;
const put = (page) => { try { page.setData({ diag: last }); } catch (_) { /* 页面可能已卸载 */ } };
// 页面一显示就接管诊断行，并重置成版本标记；别的页面之后迟到的事件不记
export function showDiag(page) { current = page; last = MARK; put(page); }
export function diag(page, text) { if (page !== current) return; last = String(text).slice(0, 24); put(page); }
