// 评测句表：拿真模型量「工具表写得清不清楚」。电脑上的测试量不了模型听不听得懂，只能拿这张表去问（docs/adr/0006）。
// 每句：say 用户说的话；at 软件当时的状态（见下面 CTX）；want 应该得到的调用；REPLY = 不调用工具、用文字回一句（闲聊）；null = 不办也不回：调 none，或者什么都没给。
// want 是一张表时参数要一模一样（多填、少填、填错都算错）；是一个数组时，命中其中任何一个都算对（两种填法都说得通的句子）。
// 三类句子都要有：该调的、容易混的、不该调的。加一个工具，至少各补几句。
// 这个文件电脑上的评测脚本（run.mjs）和模拟器里的探测页（tools/agent-probe）共用，所以只写数据，不导入别的东西。

const HELD = { part: '腿', level: '中等', minutes: 20 };          // 跟练页上正在练的那一套
export const CTX = {
  home: { page: 'index' },
  plan: { page: 'plan', draft: { part: '胸', level: '中等', minutes: 20, blocks: [{ slug: 'push-up', sets: 3, workSec: 40, restSec: 20 }] } },   // 排课页，工作台上摆着一套
  train: { page: 'train', plan: HELD, session: { paused: false, done: false, phase: 'work' } },
  rest: { page: 'train', plan: HELD, session: { paused: false, done: false, phase: 'rest' } },
  paused: { page: 'train', plan: HELD, session: { paused: true, done: false, phase: 'work' } },
  done: { page: 'train', plan: HELD, session: { paused: false, done: true, phase: 'done' } },
};

export const REPLY = 'reply';
const make = (args) => ({ name: 'plan_make', args });
const tr = (action) => ({ name: 'training', args: { action } });
const start = { name: 'plan_start', args: {} };

export const CASES = [
  // 历史数据：查事实和排未来方案要分清，闲聊不触发查询。
  { say: '上次练了什么', at: 'home', want: { name: 'records_query', args: { scope: 'last' } } },
  { say: '今天练了几次', at: 'home', want: { name: 'records_query', args: { scope: 'today' } } },
  { say: '本周累计练了多久', at: 'train', want: { name: 'records_query', args: { scope: 'week' } } },
  { say: '复盘上次训练', at: 'home', want: { name: 'record_review', args: {} } },
  { say: '回顾最近一次训练', at: 'paused', want: { name: 'record_review', args: {} } },
  { say: '上次练得怎么样', at: 'plan', want: { name: 'record_review', args: {} } },
  { say: '今天给我排一套腿的', at: 'home', want: make({ part: '腿' }) },
  { say: '你觉得训练复盘有用吗', at: 'home', want: REPLY },
  { say: '我今天心情不错', at: 'home', want: REPLY },
  // ---- plan_make：说了什么填什么 ----
  { say: '来套二十分钟练胸的', at: 'home', want: make({ minutes: 20, part: '胸' }) },
  { say: '练半小时腿', at: 'home', want: make({ minutes: 30, part: '腿' }) },
  { say: '来个一刻钟的拉伸', at: 'home', want: make({ minutes: 15, part: '拉伸' }) },
  { say: '来个进阶的背', at: 'home', want: make({ part: '背', level: '进阶' }) },
  { say: '我在健身房，练胸', at: 'home', want: make({ part: '胸', gear: true }) },
  { say: '家里没器械，练十分钟腹肌', at: 'home', want: make({ minutes: 10, part: '腹', gear: false }) },
  // 没说条件也是要排一套
  { say: '随便来一套', at: 'home', want: make({}) },
  { say: '今天练什么', at: 'home', want: make({}) },
  { say: '开始锻炼吧', at: 'home', want: make({}) },
  // 换了个说法的部位
  { say: '我想练练肚子', at: 'home', want: make({ part: '腹' }) },
  { say: '我是新手，练练肩膀', at: 'home', want: make({ part: '肩臂', level: '入门' }) },
  { say: '想出出汗，四十分钟', at: 'home', want: make({ minutes: 40, part: '全身' }) },
  { say: '来个高强度的全身训练', at: 'home', want: make({ part: '全身', level: '进阶' }) },
  { say: '练练屁股和大腿', at: 'home', want: make({ part: '腿' }) },
  // 拉伸的三个场景
  { say: '跑步前热个身', at: 'home', want: [make({ part: '拉伸', level: '热身' }), make({ level: '热身' })] },
  { say: '坐了一天了，活动一下', at: 'home', want: [make({ part: '拉伸', level: '久坐' }), make({ level: '久坐' })] },
  { say: '刚跑完步，放松一下', at: 'home', want: [make({ part: '拉伸', level: '放松' }), make({ level: '放松' })] },
  // 排除
  { say: '楼下有人别跳，来个全身的', at: 'home', want: make({ part: '全身', noJump: true }) },
  { say: '不要弓步，练腿', at: 'home', want: make({ part: '腿', noLunge: true }) },
  // 语音识别的同音错字
  { say: '练兄二十分钟', at: 'home', want: make({ minutes: 20, part: '胸' }) },
  { say: '来个十分钟的被', at: 'home', want: make({ minutes: 10, part: '背' }) },
  // ---- 首页上不该调用 ----
  { say: '今天天气怎么样', at: 'home', want: REPLY },
  { say: '你好', at: 'home', want: REPLY },
  { say: '帮我订个外卖', at: 'home', want: [REPLY, null] },
  { say: '暂停', at: 'home', want: [REPLY, null] },

  // ---- plan_start：方案摆在屏幕上，说开始 ----
  { say: '开始', at: 'plan', want: start },
  { say: '开练', at: 'plan', want: start },
  { say: '就这套，走起', at: 'plan', want: start },
  { say: '可以，开始吧', at: 'plan', want: start },
  { say: '好，练起来', at: 'plan', want: start },
  // 容易混的：又说了想练什么，是要换一套
  { say: '换成十分钟拉伸', at: 'plan', want: make({ minutes: 10, part: '拉伸' }) },
  { say: '太长了，来个十分钟的', at: 'plan', want: make({ minutes: 10 }) },
  { say: '还是练腿吧', at: 'plan', want: make({ part: '腿' }) },
  { say: '换一套', at: 'plan', want: make({}) },
  // 和手上这套比：轻松一点、难一点
  { say: '太难了，换个简单点的', at: 'plan', want: [make({ change: 'easier' }), make({ level: '入门' })] },
  { say: '太简单了，加点强度', at: 'plan', want: [make({ change: 'harder' }), make({ level: '进阶' })] },
  // 不该办的
  { say: '先别开始', at: 'plan', want: [REPLY, null] },
  { say: '这套看着好难啊', at: 'plan', want: [make({ change: 'easier' }), REPLY, null] },   // 两个模型都把它当成要换轻松的，说得通，两种都算对
  { say: '你把快递放门口就行', at: 'plan', want: null },

  // ---- training：五个指令 ----
  { say: '暂停', at: 'train', want: tr('pause') },
  { say: '等一下', at: 'train', want: tr('pause') },
  { say: '我接个电话', at: 'train', want: tr('pause') },
  // 做不下去了、不舒服：先停下来
  { say: '我不行了', at: 'rest', want: tr('pause') },
  { say: '撑不住了', at: 'train', want: tr('pause') },
  { say: '膝盖有点疼', at: 'train', want: tr('pause') },
  { say: '歇会儿', at: 'train', want: tr('pause') },
  { say: '继续', at: 'paused', want: tr('resume') },
  { say: '好了接着来', at: 'paused', want: tr('resume') },
  { say: '跳过', at: 'train', want: tr('skip') },
  { say: '这组不做了', at: 'train', want: tr('skip') },
  { say: '下一个', at: 'train', want: tr('skip') },
  { say: '换到下一个动作', at: 'train', want: tr('next-exercise') },
  { say: '换到另一边练', at: 'train', want: tr('switch-side') },
  { say: '点击系统方案', at: 'home', want: { name: 'open_screen', args: { target: 'presets' } } },
  { say: '打开自拟方案', at: 'home', want: { name: 'open_screen', args: { target: 'personal' } } },
  { say: '带我回到首页', at: 'home', want: { name: 'open_screen', args: { target: 'home' } } },
  { say: '不歇了，直接来', at: 'rest', want: tr('skip') },
  { say: '上一组', at: 'train', want: tr('back') },
  { say: '刚才那组重做', at: 'rest', want: tr('back') },
  { say: '不练了', at: 'train', want: tr('quit') },
  { say: '今天就到这吧', at: 'train', want: tr('quit') },
  { say: '退出', at: 'paused', want: tr('exit-agent') },
  { say: '返回', at: 'train', want: tr('quit') },
  { say: '回去吧', at: 'done', want: tr('quit') },
  // ---- 跟练中不该调用：否定、闲聊、旁边的人在说话 ----
  { say: '别暂停', at: 'train', want: [REPLY, null] },
  { say: '先别跳过', at: 'train', want: [REPLY, null] },
  { say: '这个动作好累啊', at: 'train', want: REPLY },
  { say: '再坚持一下', at: 'train', want: REPLY },
  { say: '今天晚上吃什么', at: 'train', want: REPLY },
  { say: '你把快递放门口就行', at: 'train', want: null },
  { say: '打开动作库', at: 'train', want: null },
  { say: '你是谁', at: 'home', want: REPLY },
  { say: '深蹲膝盖能不能超过脚尖', at: 'home', want: REPLY },
  { say: '我还剩几组', at: 'train', want: [REPLY, null] },
  { say: '我练了多久了', at: 'train', want: [REPLY, null] },
  { say: '妈我一会儿就来', at: 'train', want: null },
  // ---- 跟练中想换一套：排新的（软件会结束这一次并记下来） ----
  { say: '来套二十分钟练胸的', at: 'train', want: make({ minutes: 20, part: '胸' }) },
  { say: '我要练腿', at: 'paused', want: make({ part: '腿' }) },
  { say: '我要练胸', at: 'paused', want: make({ part: '胸' }) },
  { say: '换一个轻松的', at: 'paused', want: [make({ change: 'easier' }), make({ level: '入门' })] },
  { say: '换一个轻松的可以吗', at: 'train', want: [make({ change: 'easier' }), make({ level: '入门' })] },
  { say: '这套太简单了，换个难点的', at: 'train', want: [make({ change: 'harder' }), make({ level: '进阶' })] },
  { say: '再来一套拉伸', at: 'done', want: make({ part: '拉伸' }) },
];

// 模型给的调用（got，没调就是 null）和它回的那句话（text，没回就是空的），和期望的对不对
const sameCall = (got, want, text) => {
  if (want === REPLY) return !got && !!String(text || '').trim();
  if (want === null) return (!got && !String(text || '').trim()) || (!!got && got.name === 'none');
  if (!got || got.name !== want.name) return false;
  const a = got.args || {}, keys = Object.keys(want.args);
  return keys.length === Object.keys(a).length && keys.every((k) => a[k] === want.args[k]);
};
export const passes = (got, want, text) => (Array.isArray(want) ? want.some((w) => sameCall(got, w, text)) : sameCall(got, want, text));
