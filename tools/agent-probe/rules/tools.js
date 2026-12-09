// 工具表：软件对模型开放的全部操作（docs/adr/0006）。不碰界面和平台。
// 模型只做一件事：听用户一句话，从这张表里挑一个调用 { name, args }。听懂话是模型的事，这里没有词表，也不读原话。
// 工具对应用户要的结果（排一套方案、暂停），不对应镜腿键和点按。每个调用怎么执行在 rules/commands.js。
// 表里的 description 是写给模型看的：用户会怎么说、该填哪一项，都写在这里，这是模型认话的全部依据。想让它多认一种说法，改说明，不加规则。
// 软件这一头在这里只管三件事：现在能用哪几个（toolsAt）、发给模型的系统提示（instructions）、发来的调用合不合法（checkCall）。
//
// ctx 是软件现在的状态，由接线的那一层给：
//   page      现在是哪一页：'index' | 'library' | 'ai-plan' | 'plan' | 'train'
//   session   跟练页上会话的快照（rules/session.js 的 snapshot()），别的页面没有
//   memory / records / now   偏好记忆、训练记录、现在的时刻，执行排课时用
import { PARTS, LEVELS, SCENES } from '../data/plans.js';

export const TOOLS = [
  {
    name: 'plan_make',
    description: '按用户说的条件排一套跟练方案，放到屏幕上给他看，不会自己开练。用户说想练什么、练多久、想拉伸或热身、随便来一套时调用。用户没说到的条件不要填，软件会按他的习惯补上。',
    when: (ctx) => ctx.page !== 'train',
    parameters: {
      type: 'object',
      properties: {
        minutes: { type: 'integer', description: '总时长，单位分钟，5 到 60。半小时填 30，一刻钟填 15。用户没说就不填。' },
        part: { type: 'string', enum: PARTS, description: '练哪个部位。肚子、核心、马甲线算腹；臀、大腿、小腿算腿；肩膀、手臂、胳膊算肩臂；减脂、有氧、出汗算全身；热身、放松、舒展、坐久了活动一下算拉伸。用户没说就不填。' },
        level: { type: 'string', enum: LEVELS.concat(SCENES), description: '难度：入门（新手、简单点、轻松点）、中等、进阶（高强度、难一点的）。部位是拉伸时这一项改填场景：运动前填热身，运动后填放松，坐久了填久坐。用户没说就不填。' },
        gear: { type: 'boolean', description: '有没有器械（哑铃、杠铃、健身房器械）。用户提到自己在健身房、有哑铃或杠铃，就是有，填 true；说了没有器械、徒手、家里没东西，填 false。这些都没提到就不填。' },
        noJump: { type: 'boolean', description: '不要带跳跃的动作时填 true，例如怕吵到楼下、不想跳。' },
        noLunge: { type: 'boolean', description: '不要弓步、箭步这类动作时填 true。' },
      },
    },
  },
  {
    name: 'training',
    description: '跟练中的操作，和眼镜镜腿上的操作是同一组。只有用户明确下这几种指令时才调用。',
    when: (ctx) => ctx.page === 'train',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['pause', 'resume', 'skip', 'back', 'quit'],
          description: 'pause 暂停、停一下、等一下、等等，或者说自己要离开一下（我接个电话、我喝口水）；resume 继续、接着练、好了可以了；skip 跳过、下一个、这组不做了、不歇了直接来（跳过正在做的这一组，或者跳过这段休息）；back 倒退、上一组、重做、再来一遍刚才那组（回到上一组重做）；quit 不练了、结束、退出、今天到这。练完以后用户说返回、回去、好了，也是 quit。',
        },
      },
      required: ['action'],
    },
  },
];

// 现在能用哪几个。跟练中只有控制跟练那一个：练着的时候不让一句话把人带到别的页面（旁边有人说话也不会）
export const toolsAt = (ctx) => TOOLS.filter((t) => t.when(ctx || {}));

// 交给模型的那一份：只有名字、说明、参数（when 是软件自己用的）
export const toolSpecs = (ctx) => toolsAt(ctx).map((t) => ({ name: t.name, description: t.description, parameters: t.parameters }));

// 发给模型的系统提示：它是谁、软件现在什么状态、什么时候不该调用
const PAGE_NAME = { index: '首页', library: '动作库页', 'ai-plan': 'AI 排课页', plan: '自己排页', train: '跟练页' };
export function instructions(ctx) {
  const c = ctx || {};
  const common = [
    '你是 Rokidgym 的健身教练，运行在 AI 眼镜上。用户对你说了一句话，你替他操作这个健身软件：从给你的工具里挑一个调用。你只调用工具，不用文字回答。',
    '这句话来自语音识别，可能有同音错字，按健身语境理解。',
    '参数只填用户这句话里说到的，没说到的不要填，不要猜。',
  ];
  if (c.page === 'train') {
    const s = c.session || {};
    return common.concat([
      '用户正在跟着练' + (s.done ? '，这一套已经练完了' : s.paused ? '，现在暂停着' : '') + '。只有他明确下指令时才调用 training。',
      '他说的是不要做某件事（别暂停、先别跳过），或者说的是别的话（闲聊、自言自语、旁边的人在说话、和控制跟练无关），不要调用任何工具。',
      '他要的事这几个指令做不到（想换一套练、想排一套新的、想看动作库），也不要调用任何工具，不要挑一个最接近的凑数。',
    ]).join('\n');
  }
  return common.concat([
    `用户现在在${PAGE_NAME[c.page] || '软件里'}。`,
    '「今天练什么」「随便来一套」这类没说条件的话也是要排一套：调用 plan_make，参数都不填。',
    '用户说的和操作这个健身软件无关（问天气、订外卖、闲聊、打招呼），不要调用任何工具。',
  ]).join('\n');
}

// 一项参数合不合它的类型。合就返回整理过的值，不合返回 undefined。
// 数字和布尔可能是按类型填的，也可能是字符串（带参数打开页面时全是字符串）：数字串和 "true" / "false" 照样认
function valueOf(spec, v) {
  if (v === undefined || v === null || v === '') return undefined;
  if (spec.type === 'integer') {
    const n = typeof v === 'string' ? Number(v.trim()) : v;
    return typeof n === 'number' && isFinite(n) ? Math.round(n) : undefined;
  }
  if (spec.type === 'boolean') return v === true || v === 'true' ? true : v === false || v === 'false' ? false : undefined;
  if (typeof v !== 'string') return undefined;
  return !spec.enum || spec.enum.indexOf(v) >= 0 ? v : undefined;
}

// 发来的调用合不合法。合法就返回整理过的 { name, args }（只留表里有、类型也对的参数），不合法返回 null：
//   名字不在现在能用的里面：不执行；
//   必填的参数没填或填得不对：不执行；
//   可填可不填的参数填得不对：只丢那一项，不连累别的项（「练瑜伽二十分钟」里瑜伽不认识，二十分钟照样算数）。
// 数值范围（时长夹到 5 到 60 这类）是各个调用自己的规矩，在 rules/commands.js。
export function checkCall(raw, ctx) {
  if (!raw || typeof raw !== 'object') return null;
  const tool = toolsAt(ctx).filter((t) => t.name === raw.name)[0];
  if (!tool) return null;
  const from = raw.args && typeof raw.args === 'object' && !Array.isArray(raw.args) ? raw.args : {};
  const props = tool.parameters.properties, args = {};
  for (const k of Object.keys(props)) {
    const v = valueOf(props[k], from[k]);
    if (v !== undefined) args[k] = v;
  }
  for (const k of tool.parameters.required || []) if (!(k in args)) return null;
  return { name: tool.name, args };
}
