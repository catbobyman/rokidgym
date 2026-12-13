// 镜腿滑动 → 键：向前滑 = ArrowUp，向后滑 = ArrowDown。
// 约定「向前滑 = 下一项」，和手机上手指往前滑、看下面的内容一致。
// 返回 1 下一项 / -1 上一项 / 0 不是方向键。想整体反过来只改下面两个数组。
const NEXT = ['ArrowUp', 'ArrowRight'];
const PREV = ['ArrowDown', 'ArrowLeft'];

export function dirOf(code) {
  if (NEXT.indexOf(code) >= 0) return 1;
  if (PREV.indexOf(code) >= 0) return -1;
  return 0;
}

// 页面不处理的键要不要交给系统：只有交给系统的双击（返回、退出智能体）放行，别的键就算不认识也拦掉。
// 依据：2026-12-01 的版本（be56d3d）首页收到任何键都先拦，眼镜上滑动正常；12-02 起改成只拦认识的键（d8102b2），
// 一次滑动连带送来的别的键就被放行，系统自己滚动或挪焦点，高亮跳回去。拦掉双击会退不出智能体，所以它例外。
// 【未验证：真机】2026-12-13 按小陈的反馈改（12-01 那版以后眼镜上滑动一直不对）；模拟器只转发标准键，在这里验证不了。
export const letSystemHandle = (code) => code === 'Backspace';

// 眼镜上实测：向前滑，按住时页面收到 ArrowUp，一松手又收到一个 ArrowDown，两次方向相抵（向后滑反之）。
// 松手那个键只有抬起、没有对应的按下。所以收到过方向键的按下以后，方向键的抬起必须有同码的按下才算一次滑动，
// 没有按下的抬起丢掉。宿主从不给方向键发按下事件时退回全收，模拟器和只转发标准键的环境不受影响。
const held = new Set();
let sawSwipeDown = false;
export function keyDown(event) {
  if (!dirOf(event.code)) return;
  held.add(event.code);
  sawSwipeDown = true;
}
// true = 这次抬起是松手补送的反方向键，不当作滑动
export function echoKey(event) {
  if (!dirOf(event.code) || !sawSwipeDown) return false;
  return !held.delete(event.code);
}
