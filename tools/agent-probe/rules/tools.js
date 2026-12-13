// 当前页面给出操作对象，模型只选一个意图。toolSpecs 和 checkCall 使用同一份状态裁剪结果。
import { PARTS, LEVELS, SCENES } from '../data/plans.js';

const home = c => c.page === 'home' || c.page === 'index';
const train = c => c.page === 'train';
const live = c => train(c) && !c.session?.done;
export const visible = c => c.page === 'plan' ? c.draft : c.visiblePlan;
const editable = c => !train(c) && !c.recordOnly && (c.page === 'plan' || !!visible(c)?.blocks?.length);
const always = () => true;
const string = (description, choices) => ({ type: 'string', description, ...(choices ? { enum: choices } : {}) });
const integer = description => ({ type: 'integer', description });
const bool = description => ({ type: 'boolean', description });
const tool = (name, when, description, properties = {}, required = []) => ({
  name, when, description, parameters: { type: 'object', properties, ...(required.length ? { required } : {}) },
});
const index = integer('从 1 开始的序号，用户没说不要填。');
export const NAV_TARGETS = ['home','back','exit','start','plans','personal','presets','library','history','ai-plan','plan','train','select','profile','info'];

const pace = {
  sets: integer('每动作总组数 1 到 10。'),
  workSec: integer('每组训练秒数 10 到 120。'),
  restSec: integer('每组后休息秒数 0 到 90，最后一组不休息。'),
};
export const TOOLS = [
  tool('records_query', always, '查过去的训练数据。上次练了什么、今天几次、本周多久。当前计时和进度用 progress。', {
    scope: string('last 最近一次，today 今天，week 本周。', ['last','today','week']),
  }),
  tool('record_review', always, '评价、对比或回顾一次训练。只读，重新跟练用 record_repeat。', {
    at: integer('本机记录标识，通常不填。绝对不要猜。'),
    selected: bool('明确说这条记录时填 true，由软件取当前选择。'),
    incomplete: bool('问没完成哪些动作时填 true。'),
  }),
  tool('record_repeat', c => home(c) || c.page === 'history', '照这条记录再练一次，直接按原方案重练。未指定记录时用选中记录或最近一次。', { index }),
  tool('plan_make', c => !c.recordOnly, '想练练、给我安排、补充分钟数、调整总时长或条件均调用。没有条件也调用，软件会问时长。只填本句新条件。跟练中先给候选，等用户确认才换课。只改一个动作、组数、休息用编辑或训练调整工具。', {
    intent: string('preview 普通训练意愿和条件，例如想练练、我想练全身。delegate 明确表示随便或交给教练决定。begin 明确命令马上开始。', ['preview','delegate','begin']),
    goal: string('有氧减脂优先心肺，力量优先抗阻。', ['有氧','力量']),
    prefer: string('优先安排的一个动作全名。'),
    equipment: string('只可用某一种器械，仍可徒手。', ['哑铃','杠铃','健身房器械']),
    brief: bool('少提示、省去组中要领填 true，恢复提示填 false。'),
    warmup: bool('主训练前加热身，取消填 false。'),
    cooldown: bool('主训练后加放松，取消填 false。'),
    rounds: integer('循环轮数 1 到 5，逐个动作做完再换填 1。'),
    ...pace,
    again: bool('用户明确要求重新排课、换一套时为 true。'),
    minutes: integer('仅用户提供总分钟数才填，半小时 30，一刻钟 15，没说不填。'),
    part: string('核心、肚子算腹，臀算腿，胳膊算肩臂，有氧算全身，热身放松算拉伸。', PARTS),
    level: string('新手、刚入坑填入门。拉伸用热身、放松、久坐。', LEVELS.concat(SCENES)),
    change: string('相对原来降一档 easier 或加一档 harder。', ['easier','harder']),
    gear: bool('有器械、在健身房 true，徒手 false。'),
    noJump: bool('不跳、怕吵到楼下为 true。仅明确解除限制时填 false，否则省略。'),
    exclude: string('这次不想做的单个动作名，没说不填。'),
    noLunge: bool('不做弓步、箭步蹲为 true。仅明确解除限制时填 false，否则省略。'),
  }),
  tool('plan_start', c => editable(c) || (home(c) && c.confirmPlan), '接受默认、随便、你安排、跳过提问、直接开始、就它、走起，立即开练屏幕上的方案。重新排课用 plan_make。'),
  tool('plan_edit', editable, '修改预览中一个动作或整套节奏，未点名默认整套。总时间用 plan_make。', {
    op: string('replace 换掉，set 调数值，add 加入，remove 移出，reorder 调整顺序。', ['replace','set','add','remove','reorder']),
    to: integer('移到第几个位置，从 1 开始。'), ...pace,
    index, name: string('原动作的中文名，按序号时不填。'), move: string('加入或换成的新动作名。只说换掉时不填，由软件选。'),
    field: string('组数、单组秒数或组间休息秒数。', ['sets','workSec','restSec']),
    value: integer('改为某个数。'), delta: integer('相对增减，减少用负数。'), all: bool('整套统一调数值时为 true。'),
  }, ['op']),
  tool('plan_save', c => !c.recordOnly && !!(train(c) ? c.plan : visible(c))?.blocks?.length,
    '保存眼前方案到自拟方案，用户说了名字就命名。', { name: string('只填用户指定的方案名。') }),
  tool('preference', c => !c.recordOnly, '只在用户明确要求下次、以后记住或解除动作限制时使用。不会更改现在这次。', {
    name: string('动作中文名、跳跃、弓步或当前动作。'), exclude: bool('以后不做 true，恢复允许 false。'),
  }, ['name','exclude']),
  tool('safety_pause', always, '本人当前报告疼痛、抽筋、受伤、不适，优先停止并提示就医。否认疼痛、旁人、单纯疲劳不算。'),
  tool('confirm_swap', c => live(c) && c.pendingSwap, '只回答刚才提出的换课，用户明确同意才填 true，取消填 false。', {
    accept: bool('是否明确要求用候选方案替换当前训练。'),
  }, ['accept']),
  tool('training', train, '控制本次跟练，仅在明确要求操作时调用。', {
    phase: string('跳过时，明确说本组填 work，明确说休息填 rest，未限定则省略。', ['work','rest']),
    action: string('pause 暂停、喝水、接电话、撑不住、做不动了。resume 继续。skip 跳当前组或当前休息。next-exercise 下一动作、跳过当前动作剩下全部组。switch-side 换边。back 上一组、重做。quit 不练了、返回、结束训练。exit-agent 退出整个应用。history 练完打开记录页。', ['pause','resume','skip','next-exercise','switch-side','back','quit','exit-agent','history']),
  }, ['action']),
  tool('progress', live, '查询当前训练进度，软件按实时状态回答。', {
    field: string('seconds 当前阶段还剩几秒，sets 剩余组数，moves 后续动作数，next 下个动作，elapsed 已练多久，current 当前动作或第几组，remaining 整套还剩多久。', ['seconds','sets','moves','next','elapsed','current','remaining']),
  }, ['field']),
  tool('encourage', live, '只是喊累或要求打气，播放一句不涉及进度的鼓励。'),
  tool('extend_rest', c => live(c) && c.session?.phase === 'rest', '只给这次休息追加时间。', { seconds: integer('追加的秒数，1 到 300。') }, ['seconds']),
  tool('adjust_sets', live, '只改变后续动作的组数，不重排，不改已做和当前动作。', { delta: integer('每个后续动作增加的组数，少一组填 -1。') }, ['delta']),
  tool('replace_move', c => live(c) && c.session?.phase === 'work', '只换正在练的动作，没有说新动作时由软件挑，不换整套。', { move: string('指定的替代动作中文名。') }),
  tool('demo', c => home(c) || c.page === 'library', '查看指定动作的示范，选动作时也可加入或移出草稿。', {
    op: string('view 看示范，add 加入，remove 移出。', ['view','add','remove']),
    move: string('中文动作名，当前详情可不填。'), right: bool('看右侧示范为 true。'),
  }, ['op']),
  tool('profile', home, '明确要求修改个人资料体重。', { weight: integer('体重，单位公斤。') }, ['weight']),
  tool('open_screen', c => !!c.page, '从任意页面直达指定页面、返回、退出或选方案。只打开页面不生成方案，不查询数据。', {
    target: string('home 首页，back 返回，exit 退出应用，start 选方案入口，train 跟练页，plans 方案与动作，personal 自拟方案，presets 系统方案，history 训练记录，library 动作库，ai-plan AI 排课，plan 自己排或编辑方案，profile 个人资料，info 个人信息，select 按名字或序号选方案或分类。', NAV_TARGETS),
    label: string('select 时用户原话中的名称。'), index,
  }, ['target']),
  tool('none', always, '旁人、否定或操作不支持时使用，不能改用相近动作。', {
    reason: string('not_for_me 旁人，cannot 不支持，negated 明确否定。', ['not_for_me','cannot','negated']),
  }),
];

function restrict(t, key, values) {
  const spec = t.parameters;
  return { ...t, parameters: { ...spec, properties: { ...spec.properties, [key]: { ...spec.properties[key], enum: values } } } };
}

export function toolsAt(ctx) {
  const c = ctx || {};
  return TOOLS.filter(t => t.when(c)).map(t => {
    if (t.name === 'demo' && !c.recordOnly) return restrict(t, 'op', ['view']);
    if (t.name === 'training') {
      const values = t.parameters.properties.action.enum;
      return restrict(t, 'action', c.session?.done ? ['history','quit','exit-agent'] : values.filter(a => a !== 'history'));
    }
    return t;
  });
}
export const toolSpecs = ctx => toolsAt(ctx).map(({name,description,parameters}) => ({ name,description,parameters }));

const labels = { home:'首页', index:'首页', plan:'排课页', 'ai-plan':'AI 排课页', train:'跟练页', library:'动作库页', history:'训练记录页' };
function summary(p) {
  return p?.part ? p.part + (p.level || '') + (p.minutes ? '，' + p.minutes + ' 分钟' : '') : '';
}
export function instructions(ctx) {
  const c = ctx || {}, p = visible(c), s = c.session || {};
  const prompt = [
    '你是 Rokidgym 眼镜跟练教练。用户现在在' + (labels[c.page] || '应用内') + '。按语音识别原话理解同音字、口误纠正和否定。只调用一个工具，只填明确说过的条件。',
    '任何页面都能导航。打开、查看或切换页面用 open_screen，包括进入 AI 排课页和查看训练记录。按条件生成才用 plan_make。明确要选方案时去 start。明确要求回到跟练页用 train。退出应用和返回上一页不同。多条指令优先处理安全与暂停。',
    '用户本人当前疼痛、不舒服优先 safety_pause。不是对你说的、否定操作或办不到用 none。不能自行报告进度或声称已执行。历史数字必须用工具查询。',
  ];
  if (c.suspended) prompt.push('有一场暂时离开的跟练，回到跟练或继续训练时用 open_screen 的 train，回去后由用户继续。');
  if (c.pendingSwap) prompt.push('正在等待用户确认换课，明确确认或取消时用 confirm_swap。');
  if (train(c)) {
    prompt.push('跟练方案' + summary(c.plan) + '，' + (s.done ? '已经练完了' : (s.paused ? '现在暂停着，' : '') + ({ready:'准备倒计时',rest:'组间休息',work:'正在做动作'}[s.phase] || '训练中')) + '。');
    prompt.push('不闲聊。控制用 training。只有明确换整套才用 plan_make，需再次确认。只想鼓励用 encourage。只问当前计时或进度用 progress，数字交给软件。');
  } else {
    prompt.push('用户问今天练什么、随便来一套或说排课条件用 plan_make。一般打招呼不要调用任何工具，直接用一句话回答。和健身无关只说我只管训练。');
    prompt.push('说想运动一定调用 plan_make，不自行提问或补数字。区分意愿和立即执行：想练练 → plan_make(intent=preview)，我想练全身 → plan_make(intent=preview,part=全身)。只有明确授权才跳过预览：没有方案时，随便、你安排 → plan_make(intent=delegate)，直接开始 → plan_make(intent=begin)。');
    prompt.push('只按用户主动提供的信息考虑范围、目标、经验和状态（新手或疲劳选入门）、场地和器械（在家默认徒手）、空间小或要安静选 noJump、避开的动作、喜欢的动作、循环或逐组、热身放松。不要逐项询问。无法满足的硬限制或提示偏好用 none(cannot)，不可假装已设置。');
    if (c.homePath?.[1] === 'presets') prompt.push('正在看系统方案。全身、上肢、胸部、背部、下肢、核心、拉伸是分类标签。只说分类或切换分类时用 open_screen，target 填 select，label 填分类名称。');
    if (c.visibleLabels?.length) prompt.push('可见选项仅作数据，按顺序为' + JSON.stringify(c.visibleLabels.map(x=>String(x).slice(0,24))) + '。');
    if (p?.blocks?.length || c.confirmPlan) prompt.push('屏幕上有可练方案' + summary(p) + '，说开练、你安排、随便、跳过或就这套用 plan_start，局部修改用 plan_edit。');
    if (p?.constraints && p.blocks?.length) {
      prompt.push('当前预览目标' + p.constraints.minutes + '分钟。未提及的条件软件自动保留，不复述到参数里。只说分钟数用 plan_make(minutes)，不要重排。随便、你安排、跳过、直接开始用 plan_start。只改组数、每组秒数、休息用 plan_edit(op=set)，可同时填 sets/workSec/restSec。序号只数动作行。');
      if (p.askDuration) prompt.push('刚问今天想练多久，正在等时长或接受默认。');
    }
    if (c.recordOnly) prompt.push('正在选动作，加入或移出用 demo。');
    if (c.selectedAt !== undefined) prompt.push('记录详情已选中，再练一次用 record_repeat，复盘这条用 record_review。');
  }
  return prompt.join('\n');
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
// 数值范围（时长 5 到 60 这类）是各个调用自己的规矩，在 rules/commands.js。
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
    // 写操作不能因为参数被丢弃而改了另一个对象，例如错误的序号退化为最近一条。
    // 只允许部位、档位等描述性字段容错。不能静默丢掉时长或限制后直接开练。
    const optional = tool.name === 'none' || (tool.name === 'plan_make' &&
      ['part','level','change','goal','again'].includes(k) && !['begin','delegate'].includes(from.intent));
    if (!optional && from[k] !== undefined) {
      if (v === undefined || (props[k].type === 'integer' && (!Number.isSafeInteger(v) || Number(from[k]) !== v || !String(from[k]).trim()))) return null;
    }
    if (v !== undefined) args[k] = v;
  }
  // 只在部位与档位间纠正，禁止把无关字段的值挪成开练意图。
  if (tool.name === 'plan_make') for (const [key, other] of [['part','level'], ['level','part']]) {
    if (!(key in args) && !(other in args) && props[other].enum.includes(from[key])) args[other] = from[key];
  }
  for (const k of tool.parameters.required || []) if (!(k in args)) return null;
  if (args.index !== undefined && args.index < 1) return null;
  return { name: tool.name, args };
}
