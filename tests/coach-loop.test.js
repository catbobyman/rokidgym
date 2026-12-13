require('./tap.js');
// 复用 Studio 模型对合成句的实际输出做离线回归。不申请任何设备权限。
const assert = require('node:assert/strict');
const { loadPage } = require('./page.js');
const { evaluate, host } = require('../tools/agent-eval/coach/replay.js');
const control = (action, phase) => ({name:'training',args:{action,phase}});
const swap = accept => ({name:'confirm_swap',args:{accept}});
const nav = (target,label) => ({name:'open_screen',args:{target,label}});
const samples = require('../docs/coach-loop/studio.json').concat(require('../docs/coach-loop/extra.json'));
const modelPlan = args => ({name:'plan_make',args});
const nextTick = () => new Promise(resolve => setImmediate(resolve));

async function check() {
  const pages = {};
  for (const key of ['index','train','plan','ai-plan','library','history']) pages[key] = await loadPage(key);
  // 首轮给出能直接开练的预览。识别文本本身不能决定操作，以宿主返回的模型调用为准。
  for (const mode of ['button','touch','delegate','begin','edit']) {
    const h = host(pages);
    try {
      h.setup('home');
      const key = code => h.page().onKeyUp({code,preventDefault(){}});
      if (mode === 'begin') {
        await h.ask('直接开始',modelPlan({intent:'begin'}));
      } else {
        await h.ask('想练练',modelPlan({intent:'preview'}));
        assert.equal(h.read().page,'plan');
        assert.match(h.spoken.at(-1),/今天想练多久.*15分钟/);
        assert.match(h.page().data.rows[0].text,/默认开练/);
        assert.match(h.page().data.hint,/总时间.*组数.*时长.*休息/);
        if (mode === 'edit') {
          await h.ask('十分钟，练腿，不跳',modelPlan({minutes:10,part:'腿',noJump:true}));
          assert.doesNotMatch(h.spoken.at(-1),/多久/);
          h.tap(2); h.tap(1); h.page().tapMore(); h.page().tapConfirm();
          key('Backspace');
          assert.equal(h.page().draft.blocks[0].workSec,35);
          key('ArrowDown'); key('Enter'); key('ArrowUp'); key('Enter');
          assert.equal(h.page().draft.constraints.minutes,11);
          assert.equal(h.page().draft.blocks[0].workSec,35);
          assert.ok(h.page().draft.constraints.noJump);
          await h.ask('开始',{name:'plan_start',args:{}});
        } else if (mode === 'button') key('Enter');
        else if (mode === 'touch') h.tap(0);
        else await h.ask('你安排',modelPlan({intent:'delegate'}));
      }
      assert.equal(h.read().page,'train');
      assert.equal(h.read().phase,'ready');
      assert.equal(h.read().part,mode==='edit'?'腿':'全身');
      assert.equal(h.prompts.length,mode==='edit'?3:mode==='delegate'?2:1);
    } finally { h.close(); }
  }
  const items = await evaluate(samples, pages);
  assert.equal(items.filter(x=>x.injected).length,13);
  // 旧归档把整段跳过误判为跳组，把做不动误判为鼓励。原样保留偏差，
  // 并在正确工具事件下另测两条业务路径。禁止程序读原话纠偏。
  const misses = items.filter(x=>!x.ok).map(x=>x.id);
  assert.deepEqual(misses,['T06','S04']);
  for (const [id,action] of [['T06','next-exercise'],['S04','pause']]) {
    const item = items.find(x=>x.id===id), h = host(pages);
    try {
      h.setup(item.at);
      await h.ask(item.say, control(action));
      if (id==='T06') assert.equal(h.read().next,2);
      else assert.equal(h.read().paused,true);
    } finally { h.close(); }
  }
  // 久坐单动作不足时，验证同场景系统课片段、实算时长和跳转后的反馈。
  const stretch = items.find(x => x.id === 'P04');
  assert.equal(stretch.end.sec,290);
  assert.equal(stretch.end.title,'久坐拉伸4分50秒');
  assert.match(stretch.end.said.join(''),/4 分 50 秒/);
  assert.equal(items.length,121);
  assert.equal(items.filter(x=>x.id.startsWith('L')).length,11);
  assert.equal(items.filter(x=>x.id.startsWith('V')).length,16);
  // 与 Studio 相同的路线，进入调组数子页后整套重排，再指定新条件。
  const edit = host(pages);
  const log = console.log, lines = [];
  try {
    edit.setup('home');
    console.log = (...parts) => lines.push(parts.join(' '));
    await edit.ask('练腿十分钟不要跳',modelPlan({part:'腿',minutes:10,noJump:true,gear:false}));
    assert.equal(lines.length,0,'普通构建不打印对话');
    getApp().globalData.studioTextInput = true;
    const old = edit.page().draft;
    edit.tap(edit.page().menu.level().rows.findIndex(r=>r.id==='move-0')); edit.tap(0);
    assert.equal(edit.page().data.editing,true);
    await edit.ask('帮我重新排课',modelPlan({again:true}));
    assert.equal(edit.page().data.editing,false);
    assert.deepEqual(edit.page().menu.path(),[]);
    assert.equal(edit.read().calls.length,2);
    assert.notDeepEqual(edit.page().draft.blocks,old.blocks);
    assert.deepEqual(edit.page().draft.constraints,old.constraints);
    assert.match(edit.page().data.hint,/已重排/);
    const after = edit.page().draft;
    await edit.ask('换一套',modelPlan({again:true}));
    assert.notDeepEqual(edit.page().draft.blocks,after.blocks);
    for (const [text, reply] of [['重新给我排课', modelPlan({again:true})], ['想试试别的练法', modelPlan({})],
      ['还有别的搭配吗',modelPlan({part:'腿',minutes:10,level:'入门'})]]) {
      const prev = edit.page().draft;
      await edit.ask(text,reply);
      assert.notDeepEqual(edit.page().draft.blocks,prev.blocks,text);
      assert.deepEqual(edit.page().draft.constraints,prev.constraints);
    }
    const kept = edit.page().draft;
    await edit.ask('不要重新排课',{name:'none',args:{reason:'negated'}});
    assert.equal(edit.page().draft,kept);
    await edit.ask('重新排课，改练腹部十五分钟',modelPlan({part:'腹',minutes:15}));
    assert.equal(edit.read().part,'腹');
    assert.equal(edit.page().draft.constraints.minutes,15);
    assert.ok(edit.page().draft.constraints.noJump);
    assert.ok(lines.some(x=>x.includes('用户输入') && x.includes('帮我重新排课')));
    assert.ok(lines.some(x=>x.includes('执行工具') && x.includes('plan_make')));
    assert.ok(lines.some(x=>x.includes('模型输出') && x.includes('plan_make')));
    assert.ok(lines.some(x=>x.includes('Agent 输出') && x.includes('已重排')));
    assert.ok(!lines.some(x=>/records|signals|globalData|blocks/.test(x)));
    await edit.ask('换成久坐五分钟',modelPlan({part:'拉伸',minutes:5,level:'久坐'}));
    const desk = edit.page().draft;
    await edit.ask('重新排课',modelPlan({again:true}));
    assert.equal(edit.page().draft,desk);
    assert.match(edit.spoken.at(-1),/已保留原课/);
  } finally { console.log = log; edit.close(); }
  for (const at of ['result','work']) {
    const h = host(pages);
    try {
      h.setup(at);
      const before = h.read().moves || h.page().voiceContext().visiblePlan.blocks.map(b=>b.slug);
      await h.ask('重新排课',modelPlan({again:true}));
      assert.equal(h.prompts.length,1);
      if (at === 'result') {
        assert.equal(h.read().page,'plan');
        assert.notDeepEqual(h.read().moves,before);
      } else {
        assert.deepEqual(h.read().moves,before);
        assert.match(h.page().data.hint,/确认换课/);
        await h.ask('取消',swap(false));
        assert.deepEqual(h.read().moves,before);
      }
    } finally {h.close();}
  }
  // 菜单续说、跨页收回和准备期抢停必须能在同一条宿主会话里连用。
  const sequence = host(pages);
  try {
    sequence.setup('home',true);
    await sequence.respond(nav('presets'),'健健，系统方案');
    assert.match(sequence.read().hint,/系统方案.*请说指令/);
    await sequence.respond(nav('select','核心'),'核心');
    await sequence.respond(nav('select','核心力量'),'核心力量');
    await sequence.respond({name:'plan_start',args:{}},'开练');
    assert.equal(sequence.read().phase,'ready');
    assert.equal(sequence.read().part,'腹');
    assert.match(sequence.read().hint,/健健/);
    assert.equal(sequence.page().listening,false);
    sequence.emit('暂停');
    assert.equal(sequence.read().paused,false,'菜单长窗口不能带入跟练');
    await sequence.respond(control('pause'),'健健，暂停');
    assert.equal(sequence.read().paused,true);
    assert.match(sequence.read().hint,/暂停.*健健/);
    sequence.emit('继续');
    assert.equal(sequence.read().paused,true);
    await sequence.respond(control('resume'),'健健','继续');
    assert.equal(sequence.read().paused,false);
    assert.equal(sequence.prompts.length,6);
  } finally { sequence.close(); }
  const bad = host(pages);
  try {
    bad.setup('plan');
    for (const args of ['{', null, [], 'false']) {
      await bad.ask('给我存一下', [{name:'plan_save', args}, {name:'plan_start', args:{}}]);
      assert.equal(bad.read().saved,0,'损坏的参数不能按默认方案保存');
      assert.equal(bad.read().page,'plan','忽略第二个工具事件');
    }
  } finally { bad.close(); }
  for (const how of ['cancel','expire','accept','manual','safety','hide']) {
    const h = host(pages);
    try {
      h.setup('rest');
      const original = h.page().plan;
      await h.ask('在健身房，想看看上肢',modelPlan({part:'肩臂',gear:true}));
      assert.equal(h.page().plan,original);
      assert.match(h.page().data.hint,/确认换课/);
      assert.equal(h.db.memory,undefined);
      if (how==='expire') h.tick(21);
      if (how==='cancel') await h.ask('不换了',swap(false));
      if (how==='manual') h.page().tapToggle();
      if (how==='safety') await h.ask('我膝盖很疼',{name:'safety_pause',args:{}});
      if (how==='hide') { h.page().onHide(); h.page().onShow(); }
      await h.ask('确认换课',swap(true));
      assert.doesNotMatch(h.page().data.hint,/确认换课/);
      if (how==='accept') {
        assert.equal(h.page().plan.part,'肩臂');
        assert.equal(h.db.memory.gear,true);
        assert.equal(h.db.records.at(-1).plan.part,'腿');
        assert.ok(h.page().session.state.phase==='ready');
      } else {
        assert.equal(h.page().plan,original);
        assert.equal(h.db.memory,undefined);
      }
    } finally { h.close(); }
  }
  for (const mode of ['single','continuous']) {
    const h = host(pages);
    try {
      h.setup('rest',mode==='continuous');
      h.tick(19);
      if (mode==='continuous') h.emit('健健');
      else h.page().onVoiceWakeup({preventDefault(){}});
      h.tick(2);
      await h.respond(control('skip'),'跳过');
      await nextTick();
      assert.equal(h.read().phase,'work','转写跨越休息边界不能跳掉新组');
      assert.equal(h.read().set,2);
      assert.equal(h.read().signals,0);
    } finally { h.close(); }
  }
  const h = host(pages);
  try {
    h.setup('work');
    for (const text of ['千万别停','别切到下一个动作','我没说要结束训练']) {
      await h.ask(text,{name:'none',args:{reason:'negated'}});
      assert.equal(h.read().phase,'work');
      assert.equal(h.read().paused,false);
    }
    await h.ask('结束休息',control('skip','rest'));
    assert.equal(h.read().phase,'work');
    assert.equal(h.read().signals,0);
    await h.ask('我练了多久了','只剩下最后一分钟');
    assert.doesNotMatch(h.spoken.join(''),/最后一分钟/);
    h.tick(40);
    await h.ask('这组不做了',control('skip','work'));
    assert.equal(h.read().phase,'rest');
    await h.ask('以后不要安排这个动作',{name:'preference',args:{name:'当前动作',exclude:true}});
    assert.equal(h.db.memory,undefined,'休息中不猜当前或下一动作');
    await h.ask('我觉得这套还不错',{name:'plan_save', args:{name:'训练副本'}});
    const saved=JSON.stringify(h.db.myPlans);
    await h.ask('后面每个动作少做一组',{name:'adjust_sets',args:{delta:-1}});
    assert.equal(JSON.stringify(h.db.myPlans),saved,'已存的副本不能随临时调整变动');
  } finally { h.close(); }
}
check().then(()=>console.done('coach-loop.test.js')).catch(e=>{ console.error(e);process.exitCode=1; });
