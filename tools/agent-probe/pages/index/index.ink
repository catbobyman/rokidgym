<script def>
{
  "navigationBarTitleText": "工具探测"
}
</script>

<script setup>
import { instructions, toolSpecs, checkCall } from '../../rules/tools.js';
import { CASES, CTX, REPLY, passes } from '../../cases.js';

// 工具探测页：在 AIUI Studio 模拟器里，拿平台真的模型把评测句表（cases.js）逐句问一遍，看它挑的调用对不对。
// 不上架，不在正式的 app.json 里。单独把 tools/agent-probe 这个文件夹导入 Studio。
// 它顺带回答 docs/adr/0006 里没验证过的两件事：一次请求会不会发出多个 toolcall、一句话要等多久。
// 操作：单击（或点「开始」）开跑，跑完再单击重跑；有失败的句子时前后滑翻看。完整结果同时打在控制台里（一行 JSON），方便抄出来。
// 平台的模型接口按全局对象 LanguageModel 用；没有这个全局对象时页面会直接说，那时要改成从 'language-model' 导入。
const TIMEOUT_MS = 8000;
const PAGE = 4;                                        // 一屏看几句失败的

const show = (call) => (call === REPLY ? '文字回答' : call ? call.name + JSON.stringify(call.args || {}) : '不调用');
const wantText = (want) => (Array.isArray(want) ? show(want[0]) : show(want));

// 问一句。返回 { calls 这次请求发出的全部调用, text 没调用时它回的那句话, ms 用了多久, err 出了什么事 }
async function ask(system, text, tools) {
  const started = Date.now();
  const calls = [];
  let session = null, timer = null, err = '', said = '';
  const work = (async () => {
    session = await LanguageModel.create({
      initialPrompts: [{ role: 'system', content: system }],
      tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
    });
    session.addEventListener('toolcall', (event) => {
      let args = event.arguments;
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch (e) { args = {}; } }
      calls.push({ name: event.functionName, args: args && typeof args === 'object' ? args : {} });
    });
    said = await session.prompt(text);
  })().catch((e) => { err = String((e && e.message) || e); });
  await Promise.race([work, new Promise((resolve) => { timer = setTimeout(() => { err = err || '超时'; resolve(); }, TIMEOUT_MS); })]);
  clearTimeout(timer);
  try { if (session) session.destroy(); } catch (e) { /* 已经销毁过 */ }
  return { calls, text: typeof said === 'string' ? said : '', ms: Date.now() - started, err };
}

export default {
  data: { status: '单击开始', line1: '', line2: '', line3: '', rows: [], pos: '', btnText: '开始' },

  onLoad() { this.running = false; this.fails = []; this.from = 0; },

  async start() {
    if (this.running) return;
    if (typeof LanguageModel === 'undefined') { this.setData({ status: '没有 LanguageModel 这个全局对象', line1: '要改成 import { LanguageModel } from \'language-model\'' }); return; }
    this.running = true;
    this.fails = []; this.from = 0;
    this.setData({ status: '查模型可不可用…', line1: '', line2: '', line3: '', rows: [], pos: '', btnText: '在跑' });
    let avail = '';
    try { avail = await LanguageModel.availability(); } catch (e) { avail = '出错：' + String((e && e.message) || e); }
    if (avail !== 'available') { this.running = false; this.setData({ status: '模型不可用：' + avail, btnText: '重试' }); return; }

    const out = [];
    let pass = 0, multi = 0, errs = 0;
    for (let i = 0; i < CASES.length; i++) {
      const c = CASES[i], ctx = CTX[c.at];
      const r = await ask(instructions(ctx), c.say, toolSpecs(ctx));
      const raw = r.calls[0] || null;
      const checked = checkCall(raw, ctx);              // 过了软件的校验以后的样子：用户实际碰到的是这个
      const said = raw ? '' : r.text;
      const ok = !r.err && passes(checked, c.want, said);
      if (ok) pass++;
      if (r.calls.length > 1) multi++;
      if (r.err) errs++;
      out.push({ say: c.say, at: c.at, ok, got: r.calls, text: r.text, ms: r.ms, err: r.err });
      if (!ok) this.fails.push({ id: 'f' + i, a: `[${c.at}] ${c.say}`, b: r.err ? r.err : `要 ${wantText(c.want)} 得 ${raw ? show(raw) : said ? '回「' + said.slice(0, 20) + '」' : '不调用'}` });
      this.setData({ status: `${i + 1}/${CASES.length}　通过 ${pass}`, line1: c.say });
    }
    const ms = out.map((x) => x.ms).sort((a, b) => a - b);
    console.log('AGENT-PROBE ' + JSON.stringify(out));
    this.running = false;
    this.setData({
      status: `通过 ${pass}/${CASES.length}`,
      line1: `每句 中位数 ${ms[Math.floor(ms.length / 2)]} 毫秒，最长 ${ms[ms.length - 1]} 毫秒`,
      line2: `一次请求发出多个调用的：${multi} 句`,
      line3: `出错或超时的：${errs} 句`,
      btnText: '重跑',
    });
    this.list();
  },

  list() {
    const rows = this.fails.slice(this.from, this.from + PAGE);
    this.setData({ rows, pos: this.fails.length ? `失败 ${this.from + 1}-${this.from + rows.length}/${this.fails.length}` : '没有失败的句子' });
  },

  turn(d) {
    if (this.running || !this.fails.length) return;
    const last = Math.max(0, this.fails.length - PAGE);
    this.from = Math.max(0, Math.min(last, this.from + d * PAGE));
    this.list();
  },

  tapStart() { this.start(); },
  tapNext() { this.turn(1); },
  tapPrev() { this.turn(-1); },

  onKeyUp(event) {
    if (event.code === 'Enter') { event.preventDefault(); this.start(); return; }
    if (event.code === 'ArrowUp') { event.preventDefault(); this.turn(1); return; }
    if (event.code === 'ArrowDown') { event.preventDefault(); this.turn(-1); }
  },
};
</script>

<page>
  <view class="root">
    <view class="hdr">
      <text class="status">{{status}}</text>
      <view class="acts">
        <view class="tap" bindtap="tapPrev"><text class="act">‹</text></view>
        <view class="tap" bindtap="tapNext"><text class="act">›</text></view>
        <view class="tap" bindtap="tapStart"><text class="act">▶{{btnText}}</text></view>
      </view>
    </view>
    <text class="line">{{line1}}</text>
    <text class="line">{{line2}}</text>
    <text class="line">{{line3}}</text>
    <text class="pos">{{pos}}</text>
    <view class="list">
      <view ink:for="{{rows}}" ink:key="id" class="row">
        <text class="say">{{item.a}}</text>
        <text class="got">{{item.b}}</text>
      </view>
    </view>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 12px 16rpx 8px; box-sizing: border-box; background: #000; color: #40FF5E; }
.hdr { display: flex; flex-direction: row; justify-content: space-between; align-items: center; width: 100%; }
.status { display: block; font-size: 20px; line-height: 28px; font-weight: bold; }
.acts { display: flex; flex-direction: row; align-items: center; }
.tap { margin-left: 16rpx; padding: 4px 0; }
.act { display: block; font-size: 18px; line-height: 24px; }
.line { display: block; width: 100%; font-size: 14px; line-height: 20px; opacity: 0.6; }
.pos { display: block; width: 100%; font-size: 14px; line-height: 20px; margin-top: 6px; }
.list { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; align-items: stretch; }
.row { display: flex; flex-direction: column; align-items: stretch; width: 100%; margin-top: 4px; }
.say { display: block; width: 100%; font-size: 14px; line-height: 18px; }
.got { display: block; width: 100%; font-size: 12px; line-height: 16px; opacity: 0.6; }
</style>
