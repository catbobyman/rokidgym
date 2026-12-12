// 工具表：软件对模型开放的全部操作（docs/adr/0006）。不碰界面和平台。
// 模型只做一件事：听用户一句话，从这张表里挑一个调用 { name, args }。听懂话是模型的事，这里没有词表，也不读原话。
// 工具对应用户要的结果（排一套方案、暂停），不对应镜腿键和点按。每个调用怎么执行在 rules/commands.js。
// 表里的 description 是写给模型看的：用户会怎么说、该填哪一项，都写在这里，这是模型认话的全部依据。想让它多认一种说法，改说明，不加规则。
// 软件这一头在这里只管三件事：现在能用哪几个（toolsAt）、发给模型的系统提示（instructions）、发来的调用合不合法（checkCall）。
//
// ctx 是软件现在的状态，由接线的那一层给：
//   page      现在是哪一页：'index' | 'library' | 'ai-plan' | 'plan' | 'train'
//   draft     工作台上的那套方案（草稿），没有就是空的
//   plan      跟练页上正在练的那套方案，别的页面没有
//   session   跟练页上会话的快照（rules/session.js 的 snapshot()），别的页面没有
//   memory / records / now   偏好记忆、训练记录、现在的时刻，执行排课时用
import { PARTS, LEVELS, SCENES } from '../data/plans.js';

export const NAV_TARGETS = ['home', 'back', 'exit', 'start', 'personal', 'presets', 'library', 'history', 'ai-plan', 'select'];
export const TOOLS = [
  {
    name: 'records_query',
    description: '查询真实训练历史。用户问上次练了什么、今天练了几次、本周练了多久或训练记录时调用；不要自己编数字。',
    when: () => true,
    parameters: { type: 'object', properties: { scope: { type: 'string', enum: ['last', 'today', 'week'], description: 'last 最近一次；today 今天；week 本周。用户没指定范围时填 last。' } } },
  },
  {
    name: 'record_review',
    description: '复盘一次真实训练。用户说复盘、回顾上次训练、上次练得怎么样时调用；不填时间表示最近一次。',
    when: () => true,
    parameters: { type: 'object', properties: { at: { type: 'integer', description: '训练记录的开练时间，Unix 毫秒。用户没有明确选中某条记录时不要填。' } } },
  },
  {
    name: 'plan_make',
    description: '按用户说的条件排一套跟练方案，放到屏幕上给他看。没在跟练时不会自己开练。用户说想练什么、练多久、想拉伸或热身、随便来一套、想换一套时调用。用户没说到的条件不要填：手上已经有一套时软件沿用那一套的，没有就按他的习惯补。跟练中也能调用：软件会结束现在这一次、把已经做的记进训练记录，排出新的直接接着练。',
    when: () => true,
    parameters: {
      type: 'object',
      properties: {
        minutes: { type: 'integer', description: '总时长，单位分钟，5 到 60。半小时填 30，一刻钟填 15。用户没说就不填。' },
        part: { type: 'string', enum: PARTS, description: '练哪个部位。肚子、核心、马甲线算腹；臀、大腿、小腿算腿；肩膀、手臂、胳膊算肩臂；减脂、有氧、出汗算全身；热身、放松、舒展、坐久了活动一下算拉伸。用户没说就不填。' },
        level: { type: 'string', enum: LEVELS.concat(SCENES), description: '难度：入门（新手、简单点、轻松点）、中等、进阶（高强度、难一点的）。部位是拉伸时这一项改填场景：运动前填热身，运动后填放松，坐久了填久坐。用户没说就不填。' },
        change: { type: 'string', enum: ['easier', 'harder'], description: '和手上这一套比，要轻松一点填 easier（太难了、太累了换个轻松的、简单点的），要难一点填 harder（太简单了、加点强度）。用户说了具体难度（入门、中等、进阶）就填 level，不填这一项。' },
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
          enum: ['pause', 'resume', 'skip', 'next-exercise', 'switch-side', 'back', 'quit', 'exit-agent'],
          description: 'pause 暂停、停一下、等一下、等等，或者说自己要离开一下（我接个电话、我喝口水），或者说自己做不下去了、哪里不舒服（我不行了、撑不住了、做不动了、歇会儿、腿抽筋了、有点疼）；resume 继续、接着练、好了可以了；skip 跳过、下一个、这组不做了、不歇了直接来（跳过正在做的这一组，或者跳过这段休息）；next-exercise 明确说换下一个动作，跳过这个动作剩下的组；switch-side 换边，不等于换动作；back 倒退、上一组、重做、再来一遍刚才那组（回到上一组重做）；quit 返回上一页、退出训练、不练了、结束、今天到这。练完以后说回去、好了，也是 quit。exit-agent 退出、退出智能体、关闭智能体，关闭整个智能体，不是只退出训练。',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'plan_start',
    description: '开始跟练屏幕上摆着的这套方案。用户看过方案以后说开始、开练、就这套、可以了走起时调用。用户说的是想练什么（部位、时长、难度、换一套），那是要重新排，调 plan_make，不是这个。',
    when: (ctx) => ctx.page === 'plan' || (ctx.page === 'home' && !!ctx.confirmPlan),
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'open_screen',
    description: '打开已有页面或方案，不生成新方案。首页可打开开始跟练、自拟方案、系统方案、动作库、训练记录、AI 排课，或按名称选系统方案类别、已有方案；在其他非跟练页面，用户说「退出」就是要退出整个智能体，要回上一层会说「返回」，也可以回首页。问上次练了什么用 records_query，不打开记录页。',
    when: (ctx) => ctx.page !== 'train' && !!ctx.page,
    parameters: { type: 'object', properties: {
      target: { type: 'string', enum: NAV_TARGETS, description: 'home 回首页，back 返回，exit 退出智能体，start 打开选方案的入口，personal 自拟方案，presets 系统方案，library 动作库，history 训练记录，ai-plan AI 排课，select 按名称选择。' },
      label: { type: 'string', description: '仅 select 填用户说的分类名或方案名；不要猜测。' },
    }, required: ['target'] },
  },
  {
    name: 'none',
    description: '只在两种情况调用：这句话明显不是对你说的；或者用户明确要软件做一件事但别的工具都做不到。用户是在跟你说话（打招呼、闲聊、喊累、问问题）时不要调这个，直接用文字回答他。',
    when: () => true,
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', enum: ['not_for_me', 'cannot'], description: 'not_for_me：这句话明显是对旁边的人说的，不是对你说的（你把快递放门口就行、妈我一会儿就来）。cannot：用户明确要软件做一件事，但别的工具都做不到（打开动作库、删掉这个方案、把这个动作换掉）。' },
      },
    },
  },
];

// 现在能用哪几个。不按页面把工具锁死：一个工具只在它根本没东西可操作时才不给（没在跟练就没有跟练可控制，屏幕上没摆方案就没有可开练的）。
// 其余的都交给模型自己挑，该不该做、做了要连带什么，执行时软件再定（rules/commands.js）。
// 早先跟练中只给 training，理由是怕旁边的人一句话把页面带走；但每句话都要先叫醒才会听，这条理由站不住，反而让「暂停了说我要练腿」没反应。
// none 什么时候都在：给模型一个「这句话不用办」的出口，不然它会挑一个最接近的工具凑数（模拟器实测）。
// 用户只是跟它说话时，它不调用工具、直接用文字回答，那句回答由软件念出来（长度由 rules/commands.js 的 replyOf 管）
export const toolsAt = (ctx) => TOOLS.filter((t) => t.when(ctx || {}) && (!(ctx && ctx.recordOnly) || ['records_query', 'record_review', 'none', 'open_screen'].includes(t.name)));

// 交给模型的那一份：只有名字、说明、参数（when 是软件自己用的）
export const toolSpecs = (ctx) => toolsAt(ctx).map((t) => ({ name: t.name, description: t.description, parameters: t.parameters }));

// 发给模型的系统提示：它是谁、软件现在什么状态、什么时候不该调用
const planName = (p) => (p && p.part ? `${p.part}${p.level || ''}${p.minutes ? `，${p.minutes} 分钟` : ''}` : '');
const PAGE_NAME = { home: '首页', index: '首页', library: '动作库页', 'ai-plan': 'AI 排课页', plan: '排课页', train: '跟练页', history: '训练记录页' };
export function instructions(ctx) {
  const c = ctx || {};
  const common = [
    '你是 Rokidgym 的健身教练，运行在 AI 眼镜上。用户对你说了一句话，你替他操作这个健身软件：他要软件做事，就从给你的工具里挑一个调用，这时不用文字回答。',
    '他只是在跟你说话（打招呼、闲聊、喊累、问问题），不要调用任何工具，直接用一句话回答他：口语、简短、不超过三十个字，像教练。和健身无关的事（天气、外卖、新闻）不要编答案，说一句你只管训练就行。他说哪里疼，让他先停下、别硬撑、严重就去看医生，不给医疗建议。当前跟练进度看不到，不能编；训练历史要调用工具。你没调用工具就是什么都没做：回答里不要说已经暂停了、已经开始了、已经换好了这类话。',
    '这句话来自语音识别，可能有同音错字，按健身语境理解。',
    '历史记录、今天或本周练了多少请调用 records_query；复盘上次训练请调用 record_review。历史数字只从工具结果读取，不要编。',
    '参数只填用户这句话里说到的，没说到的不要填，不要猜。',
  ];
  if (c.page === 'train') {
    const s = c.session || {}, name = planName(c.plan);
    return common.concat([
      '用户正在跟着练一套方案' + (name ? `（${name}）` : '') + (s.done ? '，这一套已经练完了' : s.paused ? '，现在暂停着' : '') + '。',
      '控制这一次跟练（暂停、继续、跳过、倒退、结束）调用 training。',
      '他想换一套练、换个部位、换个时长、换个轻松点或难点的，调用 plan_make，只填他说要改的那一项。只是喊累、给自己打气（好累啊、再坚持一下），不算要换，也不用停。',
      '他说自己做不下去了、撑不住了、哪里疼或不舒服，先替他停下来：调用 training，action 填 pause。',
      '他只是喊累、给自己打气、闲聊，或者说的是不要做某件事（别暂停、先别跳过），不调用工具，用一句话回他（鼓励一下、答应一声）。',
      '这句话明显是对旁边的人说的，调用 none，reason 填 not_for_me。',
      '他明确要软件做一件事，但这些工具都做不到（训练中想打开动作库、想把动作替换成另一个特定动作），调用 none，reason 填 cannot。',
    ]).join('\n');
  }
  const ready = c.page === 'plan' && !!c.draft && (c.draft.blocks || []).length > 0;
  return common.concat([
    `用户现在在${PAGE_NAME[c.page] || '软件里'}。`,
    '「今天练什么」「随便来一套」这类没说条件的话也是要排一套：调用 plan_make，参数都不填。',
    '要打开已有菜单、按名称选分类或方案、返回时用 open_screen，不要重新排课。只有当前确认页或已有草稿才可直接开始。',
  ], ready ? [
    `屏幕上摆着一套排好的方案${planName(c.draft) ? `（${planName(c.draft)}）` : ''}，还没开练。他说开始、就这套，调用 plan_start；他又说了想练什么、想改哪一项（短一点、换个部位、轻松点），是要换一套，调用 plan_make，只填他说要改的那一项。`,
  ] : [], [
    '他明确要软件做一件事但这些工具都做不到，调用 none，reason 填 cannot；这句话明显是对旁边的人说的，调用 none，reason 填 not_for_me。',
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
//   填错了格子：一个值在这一项的名单里没有，却正好在另一项（还空着）的名单里，就挪过去。模拟器里模型把「拉伸」填进难度那一格，两次都是。
// 数值范围（时长夹到 5 到 60 这类）是各个调用自己的规矩，在 rules/commands.js。
export function checkCall(raw, ctx) {
  if (!raw || typeof raw !== 'object') return null;
  const tool = toolsAt(ctx).filter((t) => t.name === raw.name)[0];
  if (!tool) return null;
  const from = raw.args && typeof raw.args === 'object' && !Array.isArray(raw.args) ? raw.args : {};
  const props = tool.parameters.properties, args = {};
  if (tool.name === 'records_query' && from.scope !== undefined && !['last', 'today', 'week'].includes(from.scope)) return null;
  if (tool.name === 'record_review' && from.at !== undefined && (!['number', 'string'].includes(typeof from.at) || String(from.at).trim() === '' || !Number.isSafeInteger(Number(from.at)) || Number(from.at) < 0)) return null;
  for (const k of Object.keys(props)) {
    const v = valueOf(props[k], from[k]);
    if (v !== undefined) args[k] = v;
  }
  for (const k of Object.keys(props)) {
    if (k in args || typeof from[k] !== 'string') continue;
    const home = Object.keys(props).filter((o) => !(o in args) && (props[o].enum || []).indexOf(from[k]) >= 0)[0];
    if (home) args[home] = from[k];
  }
  for (const k of tool.parameters.required || []) if (!(k in args)) return null;
  return { name: tool.name, args };
}
