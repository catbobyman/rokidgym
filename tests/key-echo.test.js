// 眼镜上一次滑动送来两个方向键：滑动时一个，松手时一个反方向的，松手那个不算滑动。
// 滑动没有按下事件（只有单击有），所以不靠按下配对时，靠「补送的键紧挨着上一次滑动、方向相反」来丢。
// 宿主给方向键发按下事件时（模拟器、网页预览），改成按配对判断：没有按下的抬起才算补送。
// 宿主只转发标准键、没有补送键时，配对逻辑照样全收。
import { keyDown, echoKey } from '../rules/input.js';

const up = (code) => ({ code });
const down = (code) => ({ code });

// ---- 眼镜：滑动不发按下事件，松手补送的键紧挨着上一次滑动 ----
console.assert(!echoKey(up('Enter')), '确认键不是方向键，不算补送的键');
console.assert(!echoKey(up('ArrowUp')), '向前滑的第一下算一次滑动');
console.assert(echoKey(up('ArrowDown')), '紧挨着、方向相反的抬起是松手补送的，丢掉，不退回上一项');
console.assert(!echoKey(up('ArrowUp')), '连着向前滑，第二次照常算');
console.assert(echoKey(up('ArrowDown')), '第二次补送的照样丢掉');
console.assert(!echoKey(up('ArrowDown')), '直接向后滑，第一下算一次');
console.assert(echoKey(up('ArrowUp')), '向后滑松手补送的丢掉');
console.assert(!echoKey(up('ArrowUp')) && echoKey(up('ArrowDown')), '向前滑一下，又一次');
console.assert(!echoKey(up('ArrowDown')) && echoKey(up('ArrowUp')), '再向后滑一下，两次滑动各算一次，没有被上一次的补送连带丢掉');
console.assert(!echoKey(up('ArrowUp')), '向前滑一下');
console.assert(!echoKey(up('Enter')), '中间单击一下');
console.assert(!echoKey(up('ArrowDown')), '单击以后的反方向键是新的一次滑动，不当成补送');

// 页面接线（绕过 tests/page.js 补按下的包装，模拟眼镜）：同一条按键流在首页上不来回跳
console.assert(!echoKey(up('Enter')), '两段按键流之间单击一下，状态不串');
global.wx = {
  store: {},
  getStorageSync: (k) => global.wx.store[k],
  setStorageSync: (k, v) => { global.wx.store[k] = v; },
  navigated: [],
  navigateTo: ({ url }) => { global.wx.navigated.push(url); },
};
global.getApp = () => ({ globalData: { plan: null, draft: null } });
const { loadPage } = await import('./page.js');
const page = await loadPage('index');
page.data = { ...page.data };
page.setData = (o) => Object.assign(page.data, o);
page.onLoad(); page.onShow();
const key = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
const selected = () => page.data.rows.findIndex((r) => r.sel);
const send = (event) => page.raw.onKeyUp.call(page, event);

send(key('ArrowUp'));
console.assert(selected() === 1, '眼镜向前滑一次：选中走到第二行');
const echo = key('ArrowDown');
send(echo);
console.assert(selected() === 1 && echo.prevented, '松手补送的 ArrowDown 不当作向后滑，选中停在第二行，也不交给系统');
send(key('ArrowDown'));
console.assert(selected() === 0, '下一次向后滑是新的一次，照常退回第一行');

// ---- 发按下事件的宿主（模拟器、网页预览）：按下和抬起配对 ----
keyDown(down('Enter'));
console.assert(!echoKey(up('ArrowDown')), '只收到确认键的按下时，方向键抬起照常算（宿主可能只给部分键发按下）');

// 向前滑：按下 ArrowUp，抬起 ArrowUp 算一次；松手补送的 ArrowDown 抬起没有按下，丢掉
keyDown(down('ArrowUp'));
console.assert(!echoKey(up('ArrowUp')), '有按下的方向键抬起算一次滑动');
console.assert(echoKey(up('ArrowDown')), '没有按下的反方向键丢掉');

// 向后滑：按下 ArrowDown，抬起 ArrowDown 照常算
keyDown(down('ArrowDown'));
console.assert(!echoKey(up('ArrowDown')), '真正的向后滑有按下，照常算一次滑动');

// 按下后一直没抬起（按键重复）也不会重复计数
keyDown(down('ArrowUp'));
keyDown(down('ArrowUp'));
console.assert(!echoKey(up('ArrowUp')), '连续按下只算一次抬起');
console.assert(echoKey(up('ArrowUp')), '抬起之后再来一次没有按下的抬起才算补送');

console.log('key-echo.test.js: all asserts passed');
