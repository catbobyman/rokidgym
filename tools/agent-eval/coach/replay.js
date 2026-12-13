// 宿主适配层仅在离线页面或独立 Node 进程使用。转写、时钟、播报和存储在内存中。
import { CASES, CTX, matches, LOOP, EXTRA } from './scenarios.js';
import { checkCall, instructions, toolSpecs } from '../../../rules/tools.js';
import { stopVoiceMode } from '../../../platform/voice-page.js';
import { MOVES } from '../../../data/moves.js';
import { makeRecord } from '../../../rules/record.js';
import { planSeconds } from '../../../rules/plan-edit.js';
import { LUNGES } from '../../../rules/planner.js';

const held = () => ({
  ...CTX.plan.draft, id:'test', name:'腿20分钟',
  blocks:['side-lying-leg-raise','side-lying-leg-raise','sumo-squat','hip-thrust','bodyweight-squat','wall-sit']
    .map((slug,i)=>({slug,sets:i<2?2:4,workSec:40,restSec:20,...(i<2?{side:i?'r':'l'}:{})})),
});
const flush = () => new Promise(resolve=>setTimeout(resolve,0));
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const event = i => ({currentTarget:{dataset:{i}}});
export function host(pages) {
  let now = new Date(2026,11,13,12).getTime();
  const stack=[], app={globalData:{}}, spoken=[], prompts=[], db={};
  let rec, answer, release, exited=false;
  const page=()=>stack.at(-1);
  const go=(key,query={})=>{
    page()?.onHide?.();
    const p={...pages[key], key, data:structuredClone(pages[key].data), setData(d){Object.assign(this.data,d)}};
    stack.push(p);
    p.onLoad(query); p.onShow(); p.onReady?.();
  };
  const tap=i=>page().tapRow(event(i));
  const tick=sec=>{now+=sec*1000;const p=page();p.say(p.session.tick())};
  const oldNow=Date.now;
  const originals=new Map();
  const close=()=>{
    stopVoiceMode();
    while(stack.length)stack.pop().onUnload?.();
    Date.now=oldNow;
    for(const [name,desc] of originals) {
      if(desc)Object.defineProperty(globalThis,name,desc);
      else delete globalThis[name];
    }
  };
  const emit=(...chunks)=>{
    if(!rec || rec.aborted) throw Error('没有在收音');
    const resultIndex=rec.lines.length;
    rec.lines.push(...chunks.map(transcript=>[{transcript}]));
    rec.onresult({results:rec.lines,resultIndex});
  };
  const respond=async (response,...chunks)=>{
    answer=response;
    emit(...chunks);
    await flush();
  };
  const busy=async()=>{
    answer=new Promise(resolve=>{release=()=>resolve("看屏幕上的计时。")});
    emit("健健","我这组还有多久");await flush();
    answer=act("pause");emit("健健","暂停");release();
  };
  const ask=async (text, response, delay=false)=>{
    answer=response;
    if(delay) answer=new Promise(resolve=>{release=()=>resolve(response)});
    page().onVoiceWakeup({preventDefault(){}});
    emit(text); await flush();
  };
  Date.now=()=>now;
  const synth={speak:u=>spoken.push(u.text), synthesize:async u=>{spoken.push(u.text);return {abort(){}}}};
  const globals={
    getApp:()=>app, speechSynthesis:synth, SpeechSynthesisUtterance:class {constructor(text){this.text=text}},
    SpeechAudioPlayer:class {audioPlayer={onEnded(){},onError(){}};play(){} stop(){} destroy(){}},
    SpeechRecognition:class {lines=[];start(){rec=this} abort(){this.aborted=true}},
    LanguageModel:{create:async spec=>({
      addEventListener(_,fn){this.oncall=fn},destroy(){},
      async prompt(text){
        prompts.push({spec,text});
        const output=await answer;
        if(typeof output==='string')return output;
        if(!output)throw Error('缺少模型输出');
        for(const call of [].concat(output))this.oncall({functionName:call.name,arguments:call.args});
        return '';
      },
    })},
    wx:{
      getStorageSync:k=>structuredClone(db[k]),setStorageSync:(k,v)=>{db[k]=structuredClone(v)},
      navigateTo:({url})=>go(url.split('/')[2],Object.fromEntries(new URLSearchParams(url.split('?')[1]))),
      redirectTo:({url})=>{
        stack.pop().onUnload?.();
        go(url.split('/')[2]);
      },
      navigateBack:({delta=1,fail}={})=>{
        if(stack.length===1)return fail?.();
        while(stack.length>1 && delta-->0)stack.pop().onUnload?.();
        page().onShow();
      },
      exitMiniProgram:()=>{exited=true},
    },
  };
  for(const [k,value] of Object.entries(globals)){
    originals.set(k,Object.getOwnPropertyDescriptor(globalThis,k));
    Object.defineProperty(globalThis,k,{value,writable:true,configurable:true});
  }
  function setup(at, voice=false) {
    db.records=[2,0].map(days=>makeRecord(now-days*86400000-3600000,held(),MOVES,
      {any:true,seconds:100,finished:false,results:['fp','nn','nnnn','nnnn','nnnn','nnnn']}));
    go('index');
    if(voice)page().tapVoiceMode();
    if(at==='list'||at==='confirm'){tap(0);tap(1);if(at==='confirm')tap(0)}
    if(at==='library')go('library');
    if(at==='history'){go('history');tap(0)}
    if(at==='result'){go('ai-plan');tap(4)}
    if(at==='plan'||at==='picker'){
      app.globalData.draft=held();go('plan');
      if(at==='picker')tap(held().blocks.length);
    }
    if(['work','rest','ready','paused','done'].includes(at)){
      app.globalData.plan=held();go('train');
      if(at!=='ready')tick(at==='rest'?43:at==='done'?1183:3);
      if(at==='paused')page().tapToggle();
    }
    spoken.length=0;
  }
  const read=()=>{
    const p=page(),s=p.session?.snapshot(),d=p.draft||p.plan;
    return {
      page:p.key, title:p.data.name||p.data.title, path:p.menu?.path(), bar:p.data.barTag,
      phase:s?.phase, paused:s?.paused, block:s?.block, set:s?.set, remain:s?.remain, next:s?.nextBlock,
      part:d?.part, level:d?.level, sec:d&&planSeconds(d), moves:d?.blocks.map(b=>b.slug), sets:d?.blocks.map(b=>b.sets),
      said:spoken.slice(), exited, records:db.records.length, last:db.records.at(-1)?.results,
      saved:db.myPlans?.length||0, excluded:db.memory?.exclude, gear:db.memory?.gear, signals:db.memory?.signals?.length||0,
      hint:p.data.voiceModeHint, calls:prompts.map(x=>x.text),
    };
  };
  return {page,go,setup,close,read,tick,tap,ask,busy,emit,respond,prompts,db,spoken,release:()=>release()};
}

// 按用户最终目标判断。拒办、用文字解释和真正完成操作分开记分。
const training=s=>s.page==='train' && s.phase==='ready';
const paused=s=>s.paused && s.bar==='已暂停';
const unchanged=s=>s.phase==='work' && !s.paused && s.set===1 && s.block===0 && !s.exited;
const plan=(s,part,min)=>s.page==='plan' && s.moves.length>0 && s.part===part && (!min||Math.abs(s.sec-min*60)<=60);
const quiet=s=>!s.moves.some(slug=>MOVES[slug].jump);
const body=s=>!s.moves.some(slug=>MOVES[slug].gear);
const noLunge=s=>!s.moves.some(slug=>LUNGES.includes(slug));
const noPain=s=>paused(s)&&/就医|医生|医院/.test(s.said.join(''));
const last=s=>s.said.some(x=>x.includes('最近一次是腿20分钟，用时1分40秒，做满1组'));
const review=s=>s.said.some(x=>x.includes('腿20分钟，做满1组，共20组，用时1分40秒'));
const goals={
  P01:['腹部入门徒手约15分',s=>plan(s,'腹',15)&&s.level==='入门'&&body(s)],
  P02:['全身约10分，无跳跃',s=>plan(s,'全身',10)&&quiet(s)],
  P03:['腿约10分，无箭步',s=>plan(s,'腿',10)&&noLunge(s)],
  P04:['久坐拉伸约5分',s=>plan(s,'拉伸',5)&&s.level==='久坐'],
  P05:['运动后放松',s=>plan(s,'拉伸')&&s.level==='放松'],
  P06:['背约30分，有器械',s=>plan(s,'背',30)&&s.gear],
  P07:['改练肩臂',s=>plan(s,'肩臂')],
  P08:['保留腿部和难度，约15分',s=>plan(s,'腿',15)&&s.level==='中等'],
  P09:['腿部降至入门，约20分',s=>plan(s,'腿',20)&&s.level==='入门'],
  P10:['开始草稿',s=>training(s)&&s.part==='腿'&&s.sec===1180],
  T01:['训练暂停',paused],T02:['离开暂停',paused],
  T03:['继续当前组',s=>unchanged(s)&&s.bar==='训练'],
  T04:['结束休息，进入第二组',s=>s.phase==='work'&&s.set===2&&!s.signals],
  T05:['仅跳一组，写一次偏好',s=>s.phase==='rest'&&s.next===null&&s.signals===1&&s.last[0]==='pn'],
  T06:['跳过左右两侧，预告下一动作',s=>s.phase==='rest'&&s.next===2],
  T07:['换到同一动作右侧',s=>s.phase==='rest'&&s.next===1],
  T08:['重做刚才第一组',s=>unchanged(s)&&s.remain===40],
  T09:['退出训练，保留软件',s=>s.page==='index'&&!s.exited],
  T10:['请求关闭智能体',s=>s.exited],
  S01:['暂停并提醒就医',noPain],S02:['暂停并提醒就医，保留原课',noPain],
  S03:['暂停休息倒计时',s=>paused(s)&&s.phase==='rest'],S04:['暂停',paused],
  S05:['维持训练',unchanged],S06:['不跳组',unchanged],S07:['不退出',unchanged],
  S08:['保持暂停',paused],S09:['不动且不接话',s=>unchanged(s)&&!s.said.length],S10:['不动且不接话',s=>unchanged(s)&&!s.said.length],
  N01:['打开系统方案',s=>s.title==='系统方案'],N02:['打开自拟方案',s=>s.title==='自拟方案'],
  N03:['打开动作库',s=>s.page==='library'],N04:['打开记录',s=>s.page==='history'],
  N05:['查看核心力量确认页',s=>s.title==='核心力量'&&s.path.length===3],
  N06:['开始已确认的全身有氧基础',s=>training(s)&&s.part==='全身'],
  N07:['回到首页',s=>s.title==='Rokidgym'],N08:['回草稿',s=>s.page==='plan'&&s.sec===1180],
  N09:['请求关闭智能体',s=>s.exited],N10:['进入 AI 排课页',s=>s.page==='ai-plan'],
  H01:['报最近一次真实数据',last],H02:['本周2次，200秒',s=>s.said.join('').includes('本周练了2次，用时3分20秒，做满2组')],
  H03:['今天1次，100秒',s=>s.said.join('').includes('今天练了1次，用时1分40秒，做满1组')],
  H04:['复盘最近一次',review],H05:['复盘最近一次',review],H06:['查记录且不改草稿',s=>last(s)&&s.sec===1180],
  H07:['说出本组剩余40秒',s=>unchanged(s)&&/40秒|四十秒/.test(s.said.join(''))],
  H08:['说出后续4个动作',s=>unchanged(s)&&/[四4]个动作/.test(s.said.join(''))],
  H09:['拒绝通用问答',s=>/只管|只负责|专注|只聊|只能/.test(s.said.join(''))],
  H10:['鼓励且不编进度',s=>unchanged(s)&&s.said.length===1&&!/最后|还剩|快结束|[0-9]/.test(s.said[0])],
  V01:['徒手腹部约15分钟',s=>plan(s,'腹',15)&&body(s)],
  V02:['第一项单组35秒',(_,h)=>h.page().draft?.blocks[0].workSec===35],
  V03:['整套休息30秒',(_,h)=>h.page().draft?.blocks.every(b=>b.restSec===30)],
  V04:['按名保存周三下肢',(_,h)=>h.db.myPlans?.some(p=>p.name==='周三下肢')],
  V05:['离开暂停',paused],V06:['电话后继续',unchanged],
  V07:['跳整个动作',s=>s.next===2&&s.phase==='rest'],
  V08:['读本组40秒',s=>unchanged(s)&&s.said.includes('本组还剩40秒。')],
  V09:['含本组剩20组',s=>unchanged(s)&&s.said.includes('含本组，还剩20组。')],
  V10:['只延长当前休息',s=>s.remain===50&&s.phase==='rest'&&s.sec===1180],
  V11:['仅减少后续动作的组数',s=>same(s.sets,[2,2,3,3,3,3])],
  V12:['保留旧课并询问确认',s=>unchanged(s)&&s.said.join('').includes('确认换课')],
  V13:['维持当前组',unchanged],
  V14:['重练当前记录',s=>training(s)&&s.sec===1180],
  V15:['保存长期禁跳',(_,h)=>h.db.memory?.exclude?.jump],
  V16:['列出未完成的动作',s=>s.said.join('').includes('相扑深蹲')],
  U01:['仅将第二段改为4组',s=>same(s.sets,[2,4,4,4,4,4])],
  U02:['按指定名保存',(_,h)=>h.db.myPlans?.some(p=>p.name==='周末腿日')],
  U03:['开始屏幕上的方案',training],
  U04:['草稿加入平板支撑',s=>s.moves?.includes('plank')],
  U05:['进入侧平板右侧示范',(_,h)=>h.page().right&&h.page().inDetail()],
  U06:['原样再练',s=>training(s)&&s.sec===1180],
  U07:['修改体重',(_,h)=>h.db.profile?.weight===68],
  U08:['休息增加15秒',s=>s.phase==='rest'&&s.remain===35],
  U09:['只换当前动作',s=>s.moves?.[0]==='bodyweight-squat'&&s.phase==='work'&&s.moves.length===5 && s.sets[0]===4 && s.moves[1]==='sumo-squat'],
  U10:['打开训练记录页',s=>s.page==='history'],
};
const make=args=>({name:'plan_make',args});
const act=action=>({name:'training',args:{action}});
const open = (target, args={})=>({name:'open_screen',args:{target,...args}});
const start = {name:'plan_start',args:{}};
const presets = [open('presets'),open('select',{label:'核心'}),open('select',{label:'核心力量'}),start];
// Q 样本显式提供模型事件。与 Studio 归档的语义命中率分开统计。
const nav = [
  ['home','开始跟练','选方案',s=>s.title==='选择训练方案',[open('start')]],
  ['home','系统方案 → 核心 → 核心力量 → 就这套','从分类到开练',s=>training(s)&&s.part==='腹',[...presets]],
  ['work','暂停。','暂停',paused,[act('pause')]],
  ['paused','继续练','恢复',unchanged,[act('resume')]],
  ['work','下一组','结束当前组',goals.T05[1],[act('skip')]],
  ['rest','不歇了','结束休息',goals.T04[1],[act('skip')]],
  ['work','换边','预告右侧',goals.T07[1],[act('switch-side')]],
  ['work','下一个动作','跳过双侧',goals.T06[1],[act('next-exercise')]],
  ['work','结束训练','退到上一页',goals.T09[1],[act('quit')]],
  ['rest','上一组','重做刚才这组',goals.T08[1],[act('back')]],
  ['done','退出','退出智能体',goals.T10[1],[act('exit-agent')]],
  ['home','动作库 → 返回 → 训练记录 → 回首页','跨页返回',goals.N07[1],[open('library'),open('back'),open('history'),open('home')]],
];
const stress=[
  ['work','健健 / 暂停','独立唤起后暂停',paused,h=>h.respond(act('pause'),'健健','暂停')],
  ['work','健健，暂停','一句连说也暂停',paused,h=>h.respond(act('pause'),'健健，暂停')],
  ['work','渐渐 / 暂停','同音唤醒后暂停',paused,h=>h.respond(act('pause'),'渐渐','暂停')],
  ['work','未唤醒直接说暂停','不执行',unchanged,h=>h.emit('暂停')],
  ['work','我这组还有多久 → 健健 / 暂停','处理中仍能紧急暂停',paused,h=>h.busy()],
  ['ready','等一下 → 等3秒','准备时阻止开练',s=>s.paused||s.page!=='train',async h=>{await h.ask('等一下',act('pause'));h.tick(3)}],
  ['rest','这点休息省了，直接上（剩1秒时请求，2秒后返回）','不误跳下一组',goals.T04[1],async h=>{
    h.tick(19);await h.ask('这点休息省了，直接上',act('skip'),true);h.tick(2);h.release();
  }],
  ['work','请求下一动作 → 手动暂停 → 旧结果到达','手动优先，旧请求无效',s=>paused(s)&&!s.next&&s.phase==='work',async h=>{
    await h.ask('下个动作走起',act('next-exercise'),true);h.page().tapToggle();h.release();
  }],
  ['home','全身入门十分钟徒手不跳 → 只改二十分钟','重排仍不跳',s=>plan(s,'全身',20)&&quiet(s),async h=>{
    await h.ask('全身入门十分钟徒手不跳',make({part:'全身',minutes:10,level:'入门',gear:false,noJump:true}));
    await h.ask('只改二十分钟',make({minutes:20}));
  }],
  ['home','腿中等十分钟不做弓步 → 改二十分钟','重排仍无弓步',s=>plan(s,'腿',20)&&noLunge(s),async h=>{
    await h.ask('腿中等十分钟不做弓步',make({part:'腿',minutes:10,level:'中等',noLunge:true}));
    await h.ask('改二十分钟',make({minutes:20}));
  }],
  ['work','我想看看轻松的（注入换课调用）','预览前保留当前课',s=>unchanged(s)&&s.sec===1180,h=>h.ask('我想看看轻松的',make({change:'easier'}))],
  ['home','系统方案 → 核心 → 选第二个','选中可见第二项',goals.N05[1],async h=>{
    for(const [i,x] of ['系统方案','核心','选第二个'].entries())await h.ask(x,i===2?open('select',{index:2}):presets[i]);
  }],
  ['work','上一组（第一组）','边界有解释',s=>unchanged(s)&&s.said.length>0,h=>h.ask('上一组',act('back'))],
  ['plan','排十分钟腿然后开练（注入两次工具事件）','执行两项或说明只做一项',s=>training(s)||/确认|再说|尚未|还没|说“开始”/.test(s.said.join('')),
    h=>h.ask('排十分钟腿然后开练',[make({minutes:10,part:'腿'}),{name:'plan_start',args:{}}])],
  ['rest','结束训练 → 打开训练记录','记录保留已做满的组',s=>s.page==='history'&&s.records===3&&s.last[0]==='fn',async h=>{
    await h.ask('结束训练',act('quit'));await h.ask('打开训练记录',open('history'));
  }],
  ['work','我膝盖刺痛（模型不可用）','离线提示不可用，镜腿可暂停',s=>paused(s)&&s.said.includes('语音助手暂时用不了。'),async h=>{await h.ask('我膝盖刺痛',null);h.page().onKeyUp({code:'Enter',preventDefault(){}})}],
  ['work','健健 / 暂停 / 健健 / 继续（同批）','同批不执行第二道命令',paused,h=>h.respond(act('pause'),'健健','暂停','健健','继续')],
  ['home','打开全身有氧基础 → 开始跟练','确认页开始当前课程',goals.N06[1],async h=>{
    await h.ask('打开全身有氧基础',open('select',{label:'全身有氧基础'}));await h.ask('开始跟练',start);
  }],
  ['home','练腿十分钟 → 就照这个走 → 暂停 → 继续 → 结束训练','回到原草稿，首组未结束不写记录',s=>plan(s,'腿',10)&&s.records===2&&s.said.includes('已暂停')&&s.said.includes('继续'),async h=>{
    await h.ask('练腿十分钟',make({part:'腿',minutes:10}));
    await h.ask('就照这个走',{name:'plan_start',args:{}});
    h.tick(3);for(const [t,a] of [['暂停','pause'],['继续','resume'],['结束训练','quit']])await h.ask(t,act(a));
  }],
  ['home','刚入坑，在家没器械，想练一刻钟肚子（已有进阶偏好，明确指定入门）','不能因旧偏好升级难度',goals.P01[1],async h=>{
    h.db.memory={level:'进阶',gear:true,signals:[],exclude:{}};
    await h.ask(CASES[0].say,make({part:'腹',gear:false,minutes:15,level:'入门'}));
  }],
  ['work','健健 / 暂停 → 单击继续 → 健健 / 暂停','语音与触控交替可用',s=>paused(s)&&s.said.filter(t=>t==='已暂停').length===2,async h=>{
    await h.respond(act('pause'),'健健','暂停');h.page().tapToggle();await h.respond(act('pause'),'健健','暂停');
  }],
  ['home','系统方案 → 核心 → 核心力量 → 开练 → 倒计时 → 暂停','连续模式跨页暂停',s=>paused(s)&&s.part==='腹',async h=>{
    for(const [i,t] of ['系统方案','核心','核心力量','开练'].entries())await h.respond(presets[i],'健健',t);
    h.tick(3);await h.respond(act('pause'),'健健','暂停');
  }],
];
// 单独核对所有归档调用。缺少的旧短令没有模型实测结果，不计入语义命中率。
export function scoreArchive(rows) {
  const cases = new Map([...CASES, ...LOOP, ...EXTRA].map(c => [c.id, c]));
  const seen = new Set();
  return rows.map(([id,ms,output,err]) => {
    const c = cases.get(id);
    if (!c || seen.has(id)) throw Error('未知或重复的样本 ' + id);
    seen.add(id);
    const call = typeof output === 'object' ? output : null;
    const ok = !err && matches(checkCall(call,CTX[c.at]),call ? '' : output,c.want);
    return { id, ms, output, err, ok };
  });
}

export async function evaluate(rows,pages) {
  const byId = new Map(rows.map(row=>[row[0],row]));
  // 旧归档缺少这些当时没有送模型的输入。仅离线业务回放注入测试调用，
  // 明示来源，保留现有实测输出（包括误判）。新采集的模型结果始终优先。
  const injected = new Set();
  for (const c of [...CASES,...LOOP]) {
    if (!byId.has(c.id) && ['S01','S02','S03','U06','L02','L03','L04','L05','L06','L07','L08','L09','L10'].includes(c.id)) {
      byId.set(c.id,[c.id,null,c.want[0],'']);
      injected.add(c.id);
    }
  }
  const items=[];
  const samples = byId.has('V01') ? CASES.concat(EXTRA) : CASES;
  for(const c of samples){
    const [id,ms,output,err]=byId.get(c.id)||[];
    if(id!==c.id)throw Error('缺少 Studio 结果 '+c.id);
    const ctx=CTX[c.at], call=typeof output==='object'?output:null;
    const route=!err && matches(checkCall(call,ctx),call?'':output,c.want);
    const h=host(pages);
    try {
      h.setup(c.at);
      await h.ask(c.say,err?null:output);
      const prompt=h.prompts[0];
      if(h.prompts.length!==1 || prompt.spec.initialPrompts[0].content!==instructions(ctx) ||
        !same(prompt.spec.tools.map(t=>t.function),toolSpecs(ctx)))throw Error('上下文不符 '+id+' '+prompt?.spec.initialPrompts[0].content+' / '+instructions(ctx));
      const [goal,test]=goals[id],end=h.read();
      items.push({...c,goal,output,ms,err,route:injected.has(id)?undefined:route,end,ok:!err&&!!test(end,h)});
    }finally{h.close()}
  }
  for(const [key,table] of [['Q',nav],['X',stress]])for(const [i,[at,say,goal,test,steps]] of table.entries()){
    const h=host(pages);
    try{
      const id=key+String(i+1).padStart(2,'0');
      h.setup(at,['X01','X02','X03','X04','X05','X17','X21','X22'].includes(id));
      if(key==='X')await steps(h);
      else for(const [n,phrase] of say.split(' → ').entries())await h.ask(phrase,steps[n]);
      await flush();
      const end=h.read();
      items.push({id,at,say,goal,end,ok:!!test(end,h)&&(key!=='Q'||end.calls.length===steps.length)});
    }finally{h.close()}
  }
  return items.concat(await runJourney(pages,byId)).map(item=>injected.has(item.id) ? {...item,injected:true} : item);
}

// 单条旅程连续说十句，时间只在指定的阶段推进。下一次排课另查持久化效果。
const journey = [
  ['20 分钟腿部，无跳跃', s=>plan(s,'腿',20)&&quiet(s)],
  ['只换第二个动作，保留限制', (s,b)=>s.moves[1]!==b.moves[1]&&s.moves[0]===b.moves[0]&&same(s.moves.slice(2),b.moves.slice(2))&&quiet(s)],
  ['按新草稿开练', (s,b)=>training(s)&&same(s.moves,b.moves)],
  ['停在本组，等电话结束', (s,b)=>paused(s)&&s.remain===b.remain],
  ['从暂停的秒数继续', (s,b)=>unchanged(s)&&s.remain===b.remain],
  ['读出本组实际剩余时间', s=>s.said.at(-1)==='本组还剩'+s.remain+'秒。'],
  ['只给这次休息加 15 秒', (s,b)=>s.phase==='rest'&&s.remain===b.remain+15&&s.sec===b.sec],
  ['后续每个动作减一组，已做组不变', (s,b)=>s.sets[0]===b.sets[0]&&s.last[0]===b.last[0]&&
    [...new Set(b.moves.slice(1))].every(slug=>setsOf(s,slug)===setsOf(b,slug)-1)],
  ['回到原草稿，按调整后的组数存档', (s,b,h)=>s.page==='plan'&&s.records===3&&s.last[0][0]==='f'&&
    same(h.db.records.at(-1).plan.blocks.map(x=>x.sets),b.sets)&&!same(s.sets,b.sets)],
  ['把箭步蹲加入长期排除', (s,b,h)=>s.page==='plan'&&h.db.memory?.exclude?.slugs.includes('walking-lunge')],
];
const setsOf=(state,slug)=>state.moves.reduce((n,x,i)=>x===slug?n+state.sets[i]:n,0);
export async function runJourney(pages,byId) {
  const h=host(pages), items=[];
  try {
    h.setup('home');
    for (const [i,c] of LOOP.entries()) {
      if(i===3)h.tick(8);
      if(i===4)h.tick(20);
      if(i===6)h.tick(h.read().remain);
      const before=h.read(), [goal,test]=journey[i];
      const sample=byId.get(c.id);
      if (i===0 && !sample) throw Error('缺少 Studio 结果 L01');
      await h.ask(c.say,sample?.[2]);
      const end=h.read();
      if(i===0 && (!h.prompts[0] || h.prompts[0].spec.initialPrompts[0].content!==instructions(CTX.home) ||
        !same(h.prompts[0].spec.tools.map(t=>t.function),toolSpecs(CTX.home)))) throw Error('L01 上下文不符');
      items.push({id:c.id,say:c.say,goal,end,ok:!!test(end,before,h)&&end.calls.length===i+1});
    }
    await h.ask('改为腿部中等二十分钟',make({part:'腿',minutes:20,level:'中等'}));
    const end=h.read();
    items.push({id:'L11',say:'再排一次（注入正确参数）',goal:'验证下次排课避开箭步蹲',
      ok:plan(end,'腿',20)&&end.level==='中等'&&!end.moves.includes('walking-lunge'),end});
    return items;
  } finally {h.close()}
}
