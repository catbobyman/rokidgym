<script def>
{
  "navigationBarTitleText": "同步测试"
}
</script>

<script setup>
// 跨设备存储实测：验证手机存的值眼镜能不能读到。
// 两组对照：① wx.setStorageSync（文档说 context 作用域）② saveThirdToken 的 meta（文档说 per account）
// 用法：手机上点「写入」→ 眼镜上点「读取」→ 看两条各自是 命中 还是 未命中。
import { createOpenAPI } from 'open';

const KEY = 'fitcoach_synctest';
const COMPANY = 'fitcoach';

export default {
  data: { log: '点「写入」在本机存一个值，换另一台设备点「读取」。', busy: false, tipCls: 'tip' },

  async api() {
    if (!this._api) this._api = await createOpenAPI();
    return this._api;
  },

  say(t) { this.setData({ log: (this.data.log + '\n' + t).split('\n').slice(-8).join('\n') }); },

  // ---- 写入：两套存储各写一个带时间戳的值 ----
  async write() {
    if (this.data.busy) return;
    this.setData({ busy: true });
    const stamp = new Date().toLocaleTimeString();
    let ua = '未知';
    try { ua = (navigator.userAgent || '').slice(0, 40); } catch (_) {}
    this.say('--- 写入 @ ' + stamp + ' ---');
    this.say('设备: ' + ua);
    try {
      wx.setStorageSync(KEY, stamp);
      this.say('① wx.storage 写入 ✓ ' + stamp);
    } catch (e) { this.say('① wx.storage 写入 ✗ ' + (e && e.message)); }
    try {
      const api = await this.api();
      const r = await api.agent.saveThirdToken({ body: { company: COMPANY, token: 'synctest', meta: JSON.stringify({ stamp, ua }) } });
      this.say('② token.meta 写入 ' + (r && r.code === 1 ? '✓ code=' + r.code : '✗ code=' + (r && r.code) + ' ' + (r && r.msg)));
    } catch (e) { this.say('② token.meta 写入 ✗ ' + (e && e.message)); }
    try {
      const api = await this.api();
      const p = await api.account.getProfile();
      this.say('accountId: ' + (p && p.data && (p.data.accountId || JSON.stringify(p.data).slice(0, 40)) || '无'));
    } catch (e) { this.say('accountId ✗ ' + (e && e.message)); }
    this.setData({ busy: false });
  },

  // ---- 读取：两套存储各读一次，看哪套命中 ----
  async read() {
    if (this.data.busy) return;
    this.setData({ busy: true });
    let ua = '未知';
    try { ua = (navigator.userAgent || '').slice(0, 40); } catch (_) {}
    this.say('--- 读取 ---');
    this.say('设备: ' + ua);
    try {
      const v = wx.getStorageSync(KEY);
      this.say('① wx.storage: ' + (v ? '命中 → ' + v : '未命中（空）'));
    } catch (e) { this.say('① wx.storage ✗ ' + (e && e.message)); }
    try {
      const api = await this.api();
      const r = await api.agent.getThirdToken();
      if (r && r.data && r.data.meta) {
        const m = JSON.parse(r.data.meta);
        this.say('② token.meta: 命中 → 写入于 ' + m.stamp + ' / ' + (m.ua || '?'));
      } else {
        this.say('② token.meta: 未命中（data 为空）code=' + (r && r.code));
      }
    } catch (e) { this.say('② token.meta ✗ ' + (e && e.message)); }
    this.setData({ busy: false });
  },

  tapWrite() { this.write(); },
  tapRead() { this.read(); },
  tapBack() { wx.navigateBack(); },
  onKeyUp(e) {
    const c = e.code;
    if (c === 'Enter') { e.preventDefault(); this.write(); }
    else if (c === 'Backspace') { e.preventDefault(); wx.navigateBack(); }
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr"><text>同步测试</text><text class="r">两端同一账号</text></view>
    <view class="btns">
      <view class="tb w" bindtap="tapWrite"><text>写入</text></view>
      <view class="tb" bindtap="tapRead"><text>读取</text></view>
    </view>
    <text class="log">{{log}}</text>
    <view class="back" bindtap="tapBack"><text>返回</text></view>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; height: 100vh; padding: 28px 16px 18px; box-sizing: border-box; background: #000; color: #40FF5E; max-width: 480px; margin: 0 auto; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; font-size: 12px; line-height: 16px; opacity: 0.55; margin-bottom: 10px; }
.r { display: block; opacity: 0.8; }
.btns { display: flex; flex-direction: row; gap: 8px; }
.tb { flex: 1; border: 1px solid #40FF5E; border-radius: 10px; text-align: center; padding: 10px 0; font-size: 14px; font-weight: bold; }
.tb.w { background: #40FF5E; color: #000; }
.log { display: block; flex: 1; margin-top: 12px; font-size: 12px; line-height: 18px; white-space: pre-wrap; opacity: 0.9; }
.back { margin-top: 8px; border: 1px solid #40FF5E; border-radius: 10px; text-align: center; padding: 8px 0; font-size: 13px; }
.tip { display: block; font-size: 11px; line-height: 15px; opacity: 0.5; text-align: center; margin-top: 6px; }
.tb text { display: block; }
.back text { display: block; }
</style>
