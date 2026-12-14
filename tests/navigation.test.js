require('./tap.js');
// 每一跳从真实页面的 onVoiceWakeup 进入。替身只提供宿主与模型事件。
const assert = require('node:assert/strict');
const { loadPage } = require('./page.js');
const { host } = require('../tools/agent-eval/coach/replay.js');
const { checkCall } = require('../rules/tools.js');
const pages = {};
const screen = (target, args = {}) => ({name:'open_screen', args:{target, ...args}});
const go = async (h, target, args) => {
  const before = h.prompts.length;
  await h.ask('请带我过去', screen(target, args));
  assert.equal(h.prompts.length, before + 1);
  const spec = h.prompts.at(-1).spec.tools.find(t => t.function.name === 'open_screen');
  assert.ok(spec.function.parameters.properties.target.enum.includes(target));
};
const key = (h, code) => h.page().onKeyUp({code,preventDefault(){}});
async function scenario(at, test) {
  const h = host(pages);
  try { h.setup(at); await test(h); } finally { h.close(); }
}
async function check() {
  const names = require('../app.json').pages.map(path=>path.split('/')[1]);
  for (const name of names) pages[name] = await loadPage(name);
  const targets = names.map(name=>name==='index'?'home':name);
  let count = 0;
  for (const from of targets) for (const to of targets) {
    if (from === to) continue;
    await scenario('work', async h => {
      const original = h.page().session, id = h.page().at, records = structuredClone(h.db.records);
      h.tick(7);
      const remain = h.read().remain;
      if (from !== 'train') await go(h, from);
      assert.equal(h.page().voiceContext().page, from);
      await go(h, to);
      assert.equal(h.page().voiceContext().page, to, from+' → '+to);
      if (to !== 'train') await go(h, 'train');
      assert.equal(h.page().session, original);
      assert.equal(h.page().at, id);
      h.tick(90);
      assert.equal(h.read().remain, remain);
      assert.ok(h.read().paused);
      assert.deepEqual(h.db.records, records, '第一组未结束不写记录');
      key(h,'Enter'); h.tick(1);
      assert.equal(h.read().remain, remain-1);
      h.page().tapToggle();
      assert.ok(h.read().paused);
      count++;
    });
  }
  assert.equal(count, 30);
  for (const at of ['home','history','library','plan','ai-plan']) {
    await scenario(at,async h=>{
      if (at === 'history') key(h,'Backspace');
      if (at === 'plan') h.page().draft.blocks = [];
      const records = structuredClone(h.db.records);
      await go(h,'train');
      assert.equal(h.read().title,'选择训练方案');
      assert.deepEqual(h.db.records,records);
      assert.equal(getApp().globalData.plan,undefined);
    });
  }
  for (const at of ['confirm','result','plan','history']) {
    await scenario(at,async h=>{
      const plan = h.page().voiceContext().visiblePlan;
      await go(h,'train');
      assert.equal(h.read().page,'train');
      assert.equal(h.page().plan.id,plan.id);
      assert.equal(h.read().phase,'ready');
    });
  }
  await scenario('picker',async h=>{
    const draft = h.page().draft;
    await go(h,'plan');
    assert.equal(h.page().draft,draft);
    await go(h,'history'); await go(h,'library');
    assert.equal(h.page().picking,false);
    await go(h,'plan');
    assert.equal(h.page().draft,draft);
  });
  await scenario('rest',async h=>{
    h.tick(3);
    const id = h.page().at;
    await go(h,'info');
    assert.equal(h.read().title,'个人信息');
    assert.equal(h.db.records.at(-1).at,id);
    assert.equal(h.db.records.at(-1).seconds,43);
    await go(h,'home');
    const resume = h.page().data.rows.find(r=>r.id==='resume');
    assert.ok(resume);
    h.tap(resume.i);
    assert.equal(h.read().phase,'rest');
    assert.equal(h.read().remain,17);
    assert.equal(h.read().paused,true);
    key(h,'Backspace');
    assert.equal(h.read().page,'index');
    assert.ok(!h.page().data.rows.some(r=>r.id==='resume'));
    assert.equal(h.db.records.length,3);
  });
  await scenario('done',async h=>{
    const records = structuredClone(h.db.records);
    await go(h,'library');
    assert.ok(!getApp().globalData.suspended);
    await go(h,'select',{label:'核心力量'});
    assert.equal(h.read().title,'核心力量');
    key(h,'Backspace');
    assert.match(h.page().data.context,/核心/);
    assert.deepEqual(h.db.records,records);
  });
  await scenario('work',async h=>{
    await go(h,'select',{label:'不存在的方案'});
    assert.equal(h.read().paused,false);
    assert.equal(checkCall(screen('/pages/train/index'),h.page().voiceContext()),null);
    await h.ask('回首页',screen('home'),true);
    h.page().tapToggle(); h.release();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(h.read().page,'train','手动操作后不能被迟到的跳转带走');
    await h.ask('回首页',null);
    assert.equal(h.read().page,'train','模型不可用不能按原话导航');
  });
}
check().then(()=>console.done('navigation.test.js')).catch(e=>{console.error(e);process.exitCode=1;});
