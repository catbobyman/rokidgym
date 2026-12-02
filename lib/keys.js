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
