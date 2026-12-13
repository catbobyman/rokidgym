require('./tap.js');
// 模拟累计转写、宿主每句话后换一个识别会话和迟到回调。仅使用内存宿主。
const assert = require('node:assert/strict');
const { createVoiceMode } = require('../platform/listen.js');

let now = 1000, mic, timeout, timerId = 0;
Date.now = () => now;
global.setTimeout = (fn, ms) => {
  timeout = { fn, ms, id: ++timerId };
  return timerId;
};
global.clearTimeout = id => { if (timeout?.id === id) timeout = null; };
global.SpeechRecognition = class {
  start() {
    this.results = [];
    mic = this;
    return new Promise((_, reject) => { this.reject = reject; });
  }
  emit(...words) {
    const resultIndex = this.results.length;
    this.results.push(...words.map(transcript => [{ transcript }]));
    this.onresult({ results: this.results, resultIndex });
  }
  abort() { this.aborted = true; }
};

async function check() {
  const sent = [], canceled = [], hints = [];
  let complete;
  const mode = createVoiceMode((text, done) => {
    complete = done;
    sent.push(text);
    if (!text.startsWith('查询')) done();
    return () => { canceled.push(text); done(); };
  }, (_, hint) => hints.push(hint), () => false); // 跟练页不保留菜单的五分钟续说窗口
  mode.start();

  mic.emit('健健', '查询这周');
  mic.emit('健健');
  now += 900;
  complete();
  assert.equal(timeout.ms, 5100, '旧请求完成时不重开六秒，保留第二次唤起的剩余窗口');
  mic.emit('暂停');
  assert.deepEqual(sent.splice(0), ['查询这周', '暂停']);
  assert.equal(timeout, null);
  mic.emit('健健查询上次', '健健');
  complete();
  mic.emit('。');
  mic.emit('退出');
  assert.deepEqual(sent.splice(0), ['查询上次'], '跨过完成的旧唤起不能用于退出训练');

  mic.emit('健健查询记录');
  const oldTurn = complete;
  mic.emit('暂停');
  mic.emit('健健', '别暂停');
  assert.deepEqual(canceled, [], '未唤起或否定时不打断上一句');
  mic.emit('健健', '没劲了，真做不动了');
  oldTurn();
  assert.deepEqual(sent.splice(0), ['查询记录', '没劲了，真做不动了']);
  assert.deepEqual(canceled.splice(0), ['查询记录'], '紧急指令只取消一次旧请求');
  mic.emit('健健', '继续', '健健我膝盖很疼能停一下吗');
  mic.onresult({ results: mic.results, resultIndex: 0 });
  assert.deepEqual(sent.splice(0), ['我膝盖很疼能停一下吗'], '同批报告疼痛时不能先执行继续，重复累计转写也不重复提交');

  mic.emit('健健查询上次');
  mic.emit('健健');
  now += 6001;
  complete();
  mic.emit('暂停');
  assert.deepEqual(sent.splice(0), ['查询上次'], '过期的第二次唤起不能抢停');
  mic.emit('健健查询这周');
  mic.emit('健健');
  complete();
  mode.cancelCommand();
  mic.emit('暂停');
  assert.deepEqual(sent.splice(0), ['查询这周'], '页面交接不能继承抢停窗口');

  const old = mic;
  old.emit('健健查询今天');
  old.emit('健健');
  old.onend();
  old.onerror({ error: 'network' });
  old.emit('暂停');
  old.reject(new Error('迟到的 start 错误'));
  await Promise.resolve();
  assert.ok(mode.isOn() && mic !== old && !mic.aborted, '旧识别会话的迟到事件不能中止新会话');
  mic.emit('我头晕你停一下');
  assert.deepEqual(sent.splice(0), ['查询今天', '我头晕你停一下'], '跨宿主重开仍能抢停');
  assert.deepEqual(canceled.splice(0), ['查询今天']);
  mic.reject({ name: 'NotAllowedError' });
  await Promise.resolve();
  assert.ok(!mode.isOn() && mic.aborted && hints.at(-1) === '麦克风权限未开启。', '当前识别会话本身的失败仍要报告');
}
check().then(() => console.done('interrupt.test.js')).catch(e => { console.error(e); process.exit(1); });
