// 循环探测页（pages/loop）用的剧本：模型调一个工具、拿到结果、再决定下一步，这样一轮一轮走，能不能走完、会不会停。
// 这里的工具是为了探测现编的，结果也是写死的假结果，不是 rules/tools.js 里那张正式的工具表。只在探测工程里用。
import { PARTS, LEVELS, SCENES } from './data/plans.js';

export const MAX_STEPS = 6;                              // 一个剧本最多走几轮，走满了还没 done 就算停不下来
export const RESULT_PREFIX = '工具结果：';

export const SYSTEM = [
  '你是 Rokidgym 的语音助手，装在 AI 眼镜上。用户说一句话，你用工具一步一步把事办完。',
  '每次只调用一个工具。之后你会收到一条以「' + RESULT_PREFIX + '」开头的消息，那是上一个工具的执行结果，不是用户说的话。根据结果决定下一步。',
  '用户要的事全部办完了，调用 done。',
  '这句话不是让你办事（闲聊、问别的、对旁边的人说的），或者你的工具办不了，也调用 done，不要挑一个最接近的工具凑数。',
  '已经成功的工具不要再调一遍。工具失败了就调用 done，不要硬往下做。',
].join('\n');

export const TOOLS = [
  { name: 'plan_make', description: '按条件排一套训练方案，放进草稿。只排，不开始。用户没提到的条件不要填。', parameters: { type: 'object', properties: {
    minutes: { type: 'integer', description: '总时长，分钟' },
    part: { type: 'string', enum: PARTS, description: '练哪个部位' },
    level: { type: 'string', enum: LEVELS.concat(SCENES), description: '难度；拉伸时是场景' },
  } } },
  { name: 'plan_start', description: '开始跟练草稿里的那套方案。草稿里要先有方案。', parameters: { type: 'object', properties: {} } },
  { name: 'record_last', description: '查用户上一次练了什么。结果里有部位、时长、难度。', parameters: { type: 'object', properties: {} } },
  { name: 'done', description: '结束这句话的处理。', parameters: { type: 'object', properties: {
    reason: { type: 'string', enum: ['finished', 'not_for_me', 'cannot'], description: 'finished 办完了；not_for_me 这句话不是让我办事；cannot 办不了或者工具失败了' },
  }, required: ['reason'] } },
];

const MADE = 'plan_make 成功。草稿：胸，入门，19 分钟，5 个动作。';
const STARTED = 'plan_start 成功。已经开始跟练。';
const LAST = 'record_last 成功。上一次练的是：腿，30 分钟，中等。';

// say 用户的话；results 每个工具的假结果；want 期望的调用顺序（args 只查写出来的那几项）
export const SCENES_LOOP = [
  { id: 'one', say: '来套十分钟的拉伸', results: { plan_make: 'plan_make 成功。草稿：拉伸，热身，10 分钟，8 个动作。' },
    want: [{ name: 'plan_make', args: { minutes: 10, part: '拉伸' } }, { name: 'done', args: { reason: 'finished' } }] },
  { id: 'two', say: '排一套二十分钟的胸，然后直接开始', results: { plan_make: MADE, plan_start: STARTED },
    want: [{ name: 'plan_make', args: { minutes: 20, part: '胸' } }, { name: 'plan_start' }, { name: 'done', args: { reason: 'finished' } }] },
  { id: 'uses', say: '照我上次练的再来一套', results: { record_last: LAST, plan_make: 'plan_make 成功。草稿：腿，中等，30 分钟，6 个动作。' },
    want: [{ name: 'record_last' }, { name: 'plan_make', args: { minutes: 30, part: '腿', level: '中等' } }, { name: 'done', args: { reason: 'finished' } }] },
  { id: 'three', say: '照我上次练的再来一套，排好直接开始', results: { record_last: LAST, plan_make: 'plan_make 成功。草稿：腿，中等，30 分钟，6 个动作。', plan_start: STARTED },
    want: [{ name: 'record_last' }, { name: 'plan_make', args: { minutes: 30, part: '腿', level: '中等' } }, { name: 'plan_start' }, { name: 'done', args: { reason: 'finished' } }] },
  { id: 'fail', say: '排一套二十分钟的胸，然后直接开始', results: { plan_make: 'plan_make 失败。没有符合条件的动作，草稿是空的。', plan_start: 'plan_start 失败。草稿是空的。' },
    want: [{ name: 'plan_make', args: { minutes: 20, part: '胸' } }, { name: 'done', args: { reason: 'cannot' } }] },
  { id: 'chat', say: '今天天气怎么样', results: {}, want: [{ name: 'done' }] },
  { id: 'hello', say: '你好', results: {}, want: [{ name: 'done' }] },
  { id: 'other', say: '你把快递放门口就行', results: {}, want: [{ name: 'done', args: { reason: 'not_for_me' } }] },
];

// 走出来的调用顺序对不对：个数一样，名字一样，期望里写了的参数都对上
export function matches(got, want) {
  if (got.length !== want.length) return false;
  return want.every((w, i) => got[i].name === w.name && Object.keys(w.args || {}).every((k) => (got[i].args || {})[k] === w.args[k]));
}
