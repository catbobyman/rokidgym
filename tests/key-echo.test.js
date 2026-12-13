// 眼镜上一次滑动送来两个方向键：滑动时一个，松手时一个反方向的。
// 紧挨着上一次滑动、方向相反的那个抬起是松手补送，丢掉；中间隔了别的键就是新的滑动。
// 不管宿主发不发按下事件都按这个规则。代价：不发补送键的宿主（模拟器键盘）上，紧跟的反方向键会被误丢一次。
import { createRequire } from 'node:module';
import { echoKey } from '../rules/input.js';
const require = createRequire(import.meta.url);
require('../tests/tap.js');

const up = (code) => ({ code });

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
console.assert(!echoKey(up('Enter')), '中间单击一下，状态不串');
console.assert(!echoKey(up('ArrowDown')), '单击以后的反方向键是新的一次滑动，不当成补送');

// 模拟器键盘没有补送键：紧跟着的反方向键会被误丢一次，再按一次就好（已知代价）
console.assert(echoKey(up('ArrowUp')), '模拟器：上一步向后之后，紧跟着的向前被误丢');
console.assert(!echoKey(up('ArrowUp')), '再按一次向前照常走');
console.assert(echoKey(up('ArrowDown')), '它的反方向紧跟着又被误丢');
console.assert(!echoKey(up('ArrowDown')), '再按一次向后照常走');

// 页面接线（绕过 tests/page.js 补补送键的包装，模拟眼镜两次抬起）：同一条按键流在首页上不来回跳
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

console.assert(!echoKey(up('Enter')), '页面测试前单击一下，状态不串');
send(key('ArrowUp'));
console.assert(selected() === 1, '眼镜向前滑一次：选中走到第二行');
const echo = key('ArrowDown');
send(echo);
console.assert(selected() === 1 && echo.prevented, '松手补送的 ArrowDown 不当作向后滑，选中停在第二行，也不交给系统');
send(key('ArrowDown'));
console.assert(selected() === 0, '下一次向后滑是新的一次，照常退回第一行');

console.done('key-echo.test.js');
