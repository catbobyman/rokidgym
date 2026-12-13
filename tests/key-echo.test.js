// 眼镜上一次滑动送来两个方向键：滑动时一个，松手时一个反方向的。松手那个没有对应的按下，
// 不能算一次滑动；有按下的方向键抬起照常算。宿主从不发按下事件时退回全收。
import { keyDown, echoKey } from '../rules/input.js';

const up = (code) => ({ code });
const down = (code) => ({ code });

// 还没收到过按下事件：故意只说抬起也照算，模拟器/只转发标准键的环境保持原样
console.assert(!echoKey(up('ArrowUp')) && !echoKey(up('ArrowDown')), '没收到过按下事件时，方向键抬起照常算滑动');
console.assert(!echoKey(up('Enter')), '确认键不是方向键，不算补送的键');
keyDown(down('Enter'));
console.assert(!echoKey(up('ArrowDown')), '只收到确认键的按下时，方向键抬起照常算（宿主可能只给部分键发按下）');

// 向前滑：按下 ArrowUp，抬起 ArrowUp 算一次；松手补送的 ArrowDown 抬起没有按下，丢掉
keyDown(down('ArrowUp'));
console.assert(!echoKey(up('ArrowUp')), '有按下的方向键抬起算一次滑动');
console.assert(echoKey(up('ArrowDown')), '松手补送的反方向键只有抬起，丢掉，不退回上一项');

// 向后滑：按下 ArrowDown，抬起 ArrowDown 照常算，不被上一次的补送状态连带丢掉
keyDown(down('ArrowDown'));
console.assert(!echoKey(up('ArrowDown')), '真正的向后滑有按下，照常算一次滑动');

// 按下后一直没抬起（按键重复）也不会重复计数
keyDown(down('ArrowUp'));
keyDown(down('ArrowUp'));
console.assert(!echoKey(up('ArrowUp')), '连续按下只算一次抬起');
console.assert(echoKey(up('ArrowUp')), '抬起之后再来一次没有按下的抬起才算补送');

// 页面接线：同一条眼镜按键流在首页上不来回跳
global.wx = {
  store: {},
  getStorageSync: (k) => global.wx.store[k],
  setStorageSync: (k, v) => { global.wx.store[k] = v; },
  navigated: [],
  navigateTo: ({ url }) => { global.wx.navigated.push(url); },
};
global.getApp = () => ({ globalData: { plan: null, draft: null } });
const { loadPage } = await import('./page.js');
const page = Object.assign({}, await loadPage('index'));
page.data = { ...page.data };
page.setData = (o) => Object.assign(page.data, o);
page.onLoad(); page.onShow();
const press = (code) => ({ code, prevented: false, preventDefault() { this.prevented = true; } });
const selected = () => page.data.rows.findIndex((r) => r.sel);

page.onKeyDown(press('ArrowUp'));
page.onKeyUp(press('ArrowUp'));
console.assert(selected() === 1, '向前滑一次：选中走到第二行');
const echo = press('ArrowDown');
page.onKeyUp(echo);
console.assert(selected() === 1 && echo.prevented, '松手补送的 ArrowDown 不当作向后滑，选中停在第二行，也不交给系统');
page.onKeyDown(press('ArrowDown'));
page.onKeyUp(press('ArrowDown'));
console.assert(selected() === 0, '真正的向后滑有按下，照常退回第一行');

console.log('key-echo.test.js: all asserts passed');
