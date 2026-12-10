// 平台接口：本机存储的存和读。全项目只有 platform/ 下的文件调用平台的存储功能。
// 现在只有「本机」这一层；账号级那一层在 account.js。票 18 把两层并成统一的存取接口时，只改这里。
import { putRecord, dropRecord } from '../rules/record.js';
import { playablePlans } from '../rules/plan-edit.js';

// 个人方案
export function loadPlans() { return playablePlans(wx.getStorageSync('myPlans') || []); }
export function savePlans(plans) { wx.setStorageSync('myPlans', plans); }

// 偏好记忆：一张表（形状见 rules/memory.js）。没存过返回 null，规则层会当成一张空表
export function loadMemory() { return wx.getStorageSync('memory') || null; }
export function saveMemory(mem) { wx.setStorageSync('memory', mem); }

// 个人资料：现在只有体重（算热量要）。没设过返回 null，规则层按 65 公斤算（rules/energy.js 的 DEFAULT_WEIGHT）
export function loadProfile() { return wx.getStorageSync('profile') || null; }
export function saveProfile(profile) { wx.setStorageSync('profile', profile); }

// 训练记录：一张列表，新的在后（一条的形状见 rules/record.js）。没存过返回空列表
// 存一条：同一个开练时刻的覆盖旧的（一次跟练会存好几次），只留最近 50 条，留几条由 rules/record.js 定
export function loadRecords() { return wx.getStorageSync('records') || []; }
export function saveRecord(record) { wx.setStorageSync('records', putRecord(loadRecords(), record)); }
export function removeRecord(at) { wx.setStorageSync('records', dropRecord(loadRecords(), at)); }

// 操作提示显示过几次（每个页面只显示前几次，次数由页面自己定）
export function hintSeen(page) { return wx.getStorageSync('hint.' + page) || 0; }
export function bumpHint(page) { wx.setStorageSync('hint.' + page, hintSeen(page) + 1); }

// 直接读写一个本机键值：给同步测试页拿本机存储和账号级存储做对照
export function readLocal(key) { return wx.getStorageSync(key); }
export function writeLocal(key, value) { wx.setStorageSync(key, value); }
