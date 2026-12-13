// 临时诊断（2026-12-13 加，眼镜上验完就删）：Color 上一次滑动会送来两个方向键（滑动时一个，松手时一个反方向的），
// 两次抵消，表现成「切不过去、动了又弹回」。这里把最近的按键序列画在顶栏中间（普通排版，眼镜上能看到），
// 用来确认松手那个键有没有对应的按下。每次推送给真机验证的版本，先递增 BUILD；# 后是页面加载次数。
const BUILD = 4;
const NAMES = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', Enter: 'E', Backspace: 'B' };
let events = [];
let loads = 0;
let current = null;
const put = () => {
  if (!current) return;
  try { current.setData({ diag: 'V' + BUILD + '·' + loads + ' ' + events.join(' ') }); } catch (_) { /* 页面可能已卸载 */ }
};
// 页面一显示就接管诊断行；别的页面之后迟到的事件不记
export function showDiag(page) { current = page; events = ['S']; put(); }
export function diagLoad() { loads++; }
// type 是 'down'（按下，记成小写）或 'up'（抬起，记成大写）；认识的方向键和确认、返回各用一个字母，别的键记前三个字符
export function diagKey(page, type, event) {
  if (page !== current) return;
  const name = NAMES[event.code] || '?' + String(event.code).slice(0, 3);
  events.push((type === 'down' ? name.toLowerCase() : name.toUpperCase()) + (event.repeat ? '*' : ''));
  while (events.length > 8) events.shift();
  put();
}
