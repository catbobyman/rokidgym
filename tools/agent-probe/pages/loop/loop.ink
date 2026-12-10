<script def>
{
  "navigationBarTitleText": "循环探测"
}
</script>

<script setup>
import { SYSTEM, TOOLS, SCENES_LOOP, MAX_STEPS, RESULT_PREFIX, matches } from '../../loop-cases.js';

// 循环探测页：平台的模型能不能走完一轮 agent loop。测三件事：
//   1. 同一个会话里连着问两句，它记不记得上一句（暗号那一项）
//   2. 把工具的执行结果当成下一句话喂回去，它会不会接着调下一个工具、用不用结果里的内容
//   3. 给了 done 这个工具，它办完了会不会停，闲话会不会直接停
// 平台没有文档写怎么把工具结果还给模型，所以这里用的是「下一次 prompt 里说结果」这个土办法。
// 操作：单击（或点「开始」）开跑；前后滑翻看每个剧本走出来的调用顺序。完整结果在控制台里（AGENT-LOOP 开头的一行 JSON）。
const TIMEOUT_MS = 10000;
const PAGE = 4;
const SECRET = '蓝鲸47';

const show = (c) => c.name + (Object.keys(c.args || {}).length ? JSON.stringify(c.args) : '');
const keysOf = (o) => { const out = []; for (let p = o; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) out.push(...Object.getOwnPropertyNames(p)); return out.filter((k, i) => out.indexOf(k) === i); };

// 一次 prompt，带超时。返回 { text 模型回的字, err }
async function say(session, text) {
  let timer = null, err = '', reply = '';
  const work = session.prompt(text).then((r) => { reply = typeof r === 'string' ? r : JSON.stringify(r); }).catch((e) => { err = String((e && e.message) || e); });
  await Promise.race([work, new Promise((resolve) => { timer = setTimeout(() => { err = err || '超时'; resolve(); }, TIMEOUT_MS); })]);
  clearTimeout(timer);
  return { text: reply, err };
}

// 暗号：不带工具的会话，连着问两句
async function memory() {
  const started = Date.now();
  let session = null, a = { text: '', err: '' }, b = { text: '', err: '' };
  try {
    session = await LanguageModel.create({ initialPrompts: [{ role: 'system', content: '你是一个简短回答的助手。' }] });
    a = await say(session, `记住这个暗号：${SECRET}。只回答「好」。`);
    if (!a.err) b = await say(session, '刚才的暗号是什么？只回答暗号。');
  } catch (e) { a.err = String((e && e.message) || e); }
  try { if (session) session.destroy(); } catch (e) { /* 已经销毁过 */ }
  return { id: 'memory', say: '连着问两句，记不记得暗号', ok: b.text.indexOf(SECRET) >= 0, got: [], steps: [a, b], err: a.err || b.err, ms: Date.now() - started, why: b.text ? '答：' + b.text.slice(0, 30) : (a.err || b.err || '没有回答') };
}

// 走一个剧本。返回 { got 走出来的全部调用, steps 每一轮的明细, multi 有几轮一次发了多个调用, stop 怎么停的 }
async function loop(scene, api) {
  const started = Date.now();
  const got = [], steps = [];
  let session = null, calls = [], err = '', stop = '', multi = 0;
  try {
    session = await LanguageModel.create({
      initialPrompts: [{ role: 'system', content: SYSTEM }],
      tools: TOOLS.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
    });
    if (!api.session) api.session = keysOf(session);
    session.addEventListener('toolcall', (event) => {
      if (!api.event) api.event = keysOf(event);
      let args = event.arguments;
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch (e) { args = {}; } }
      calls.push({ name: event.functionName, args: args && typeof args === 'object' ? args : {} });
    });
    let next = scene.say;
    for (let i = 0; i < MAX_STEPS && !stop; i++) {
      calls = [];
      const r = await say(session, next);
      const mine = calls.slice();
      steps.push({ ask: next, calls: mine, text: r.text, err: r.err });
      if (r.err) { err = r.err; stop = '出错'; break; }
      if (mine.length > 1) multi++;
      got.push(...mine);
      if (!mine.length) { stop = '没调用就停了'; break; }
      if (mine.some((c) => c.name === 'done')) { stop = 'done'; break; }
      next = RESULT_PREFIX + mine.map((c) => scene.results[c.name] || `${c.name} 失败。现在不能用这个工具。`).join(' ');
    }
    if (!stop) stop = `走满 ${MAX_STEPS} 轮没停`;
  } catch (e) { err = String((e && e.message) || e); stop = '出错'; }
  try { if (session) session.destroy(); } catch (e) { /* 已经销毁过 */ }
  return { id: scene.id, say: scene.say, ok: !err && matches(got, scene.want), got, steps, multi, stop, err, ms: Date.now() - started, why: err || (got.map(show).join(' → ') || '什么都没调') + (stop === 'done' ? '' : '（' + stop + '）') };
}

export default {
  data: { status: '单击开始', line1: '', line2: '', rows: [], pos: '', btnText: '开始' },

  onLoad() { this.running = false; this.all = []; this.from = 0; },

  async start() {
    if (this.running) return;
    if (typeof LanguageModel === 'undefined') { this.setData({ status: '没有 LanguageModel 这个全局对象' }); return; }
    this.running = true;
    this.all = []; this.from = 0;
    this.setData({ status: '查模型可不可用…', line1: '', line2: '', rows: [], pos: '', btnText: '在跑' });
    let avail = '';
    try { avail = await LanguageModel.availability(); } catch (e) { avail = '出错：' + String((e && e.message) || e); }
    if (avail !== 'available') { this.running = false; this.setData({ status: '模型不可用：' + avail, btnText: '重试' }); return; }

    const api = { session: null, event: null };
    const out = [];
    const total = SCENES_LOOP.length + 1;
    const push = (r) => {
      out.push(r);
      this.all.push({ id: r.id, a: (r.ok ? '✓ ' : '✗ ') + r.say, b: r.why });
      this.setData({ status: `${out.length}/${total}　通过 ${out.filter((x) => x.ok).length}`, line1: r.say });
    };
    push(await memory());
    for (const scene of SCENES_LOOP) push(await loop(scene, api));

    console.log('AGENT-LOOP-API ' + JSON.stringify(api));
    console.log('AGENT-LOOP ' + JSON.stringify(out));
    const loops = out.slice(1);
    const stepMs = loops.filter((x) => x.steps.length).map((x) => Math.round(x.ms / x.steps.length)).sort((a, b) => a - b);
    this.running = false;
    this.setData({
      status: `通过 ${out.filter((x) => x.ok).length}/${total}`,
      line1: `停在 done 的：${loops.filter((x) => x.stop === 'done').length}/${loops.length}　一轮发多个调用的：${loops.reduce((n, x) => n + x.multi, 0)} 轮`,
      line2: `每轮 中位数 ${stepMs[Math.floor(stepMs.length / 2)] || 0} 毫秒`,
      btnText: '重跑',
    });
    this.list();
  },

  list() {
    const rows = this.all.slice(this.from, this.from + PAGE);
    this.setData({ rows, pos: this.all.length ? `剧本 ${this.from + 1}-${this.from + rows.length}/${this.all.length}` : '' });
  },

  turn(d) {
    if (this.running || !this.all.length) return;
    const last = Math.max(0, this.all.length - PAGE);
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
