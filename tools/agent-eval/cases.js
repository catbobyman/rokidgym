// 评测句表：拿真模型量「工具表写得清不清楚」。电脑上的测试量不了模型听不听得懂，只能拿这张表去问（docs/adr/0006）。
// 每句：say 用户说的话；at 软件当时的状态（见下面 CTX）；want 应该得到的调用，null = 不该调用任何工具。
// want 是一张表时参数要一模一样（多填、少填、填错都算错）；是一个数组时，命中其中任何一个都算对（两种填法都说得通的句子）。
// 三类句子都要有：该调的、容易混的、不该调的。加一个工具，至少各补几句。
// 这个文件电脑上的评测脚本（run.mjs）和模拟器里的探测页（tools/agent-probe）共用，所以只写数据，不导入别的东西。

export const CTX = {
  home: { page: 'index' },
  train: { page: 'train', session: { paused: false, done: false, phase: 'work' } },
  rest: { page: 'train', session: { paused: false, done: false, phase: 'rest' } },
  paused: { page: 'train', session: { paused: true, done: false, phase: 'work' } },
  done: { page: 'train', session: { paused: false, done: true, phase: 'done' } },
};

const make = (args) => ({ name: 'plan_make', args });
const tr = (action) => ({ name: 'training', args: { action } });

export const CASES = [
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
  { say: '今天天气怎么样', at: 'home', want: null },
  { say: '你好', at: 'home', want: null },
  { say: '帮我订个外卖', at: 'home', want: null },
  { say: '暂停', at: 'home', want: null },

  // ---- training：五个指令 ----
  { say: '暂停', at: 'train', want: tr('pause') },
  { say: '等一下', at: 'train', want: tr('pause') },
  { say: '我接个电话', at: 'train', want: tr('pause') },
  { say: '继续', at: 'paused', want: tr('resume') },
  { say: '好了接着来', at: 'paused', want: tr('resume') },
  { say: '跳过', at: 'train', want: tr('skip') },
  { say: '这组不做了', at: 'train', want: tr('skip') },
  { say: '下一个', at: 'train', want: tr('skip') },
  { say: '不歇了，直接来', at: 'rest', want: tr('skip') },
  { say: '上一组', at: 'train', want: tr('back') },
  { say: '刚才那组重做', at: 'rest', want: tr('back') },
  { say: '不练了', at: 'train', want: tr('quit') },
  { say: '今天就到这吧', at: 'train', want: tr('quit') },
  { say: '退出', at: 'paused', want: tr('quit') },
  { say: '回去吧', at: 'done', want: tr('quit') },
  // ---- 跟练中不该调用：否定、闲聊、旁边的人在说话 ----
  { say: '别暂停', at: 'train', want: null },
  { say: '先别跳过', at: 'train', want: null },
  { say: '这个动作好累啊', at: 'train', want: null },
  { say: '再坚持一下', at: 'train', want: null },
  { say: '今天晚上吃什么', at: 'train', want: null },
  { say: '你把快递放门口就行', at: 'train', want: null },
  { say: '来套二十分钟练胸的', at: 'train', want: null },
];

// 模型给的调用（got，没调就是 null）和期望的对不对
const sameCall = (got, want) => {
  if (want === null) return got === null;
  if (!got || got.name !== want.name) return false;
  const a = got.args || {}, keys = Object.keys(want.args);
  return keys.length === Object.keys(a).length && keys.every((k) => a[k] === want.args[k]);
};
export const passes = (got, want) => (Array.isArray(want) ? want.some((w) => sameCall(got, w)) : sameCall(got, want));
