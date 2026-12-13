// 有明确边界的控制指令在本机处理。开放式表达仍由模型提取，校验和执行不分两套。
import { urgentAction, compact } from './voice-mode.js';
import { visible } from './tools.js';

const call = (name,args = {}) => ({name,args});
const number = text => {
  if (/^\d+$/.test(text)) return Number(text);
  const digits = '零一二三四五六七八九';
  const d = text.replace(/两/g, '二');
  if (d.length === 1 && d !== '十') return digits.indexOf(d);
  const [a,b] = d.split('十');
  return (a ? digits.indexOf(a) : 1) * 10 + (b ? digits.indexOf(b) : 0);
};
const QUICK_TRAIN = {
  resume: /^(?:好了)?(?:继续(?:练|训练)?|接着练|恢复训练)$/,
  'next-exercise': /^(?:请)?(?:帮我)?(?:换(?:到|成)?|切(?:换)?到|跳到)?下(?:一)?个动作$/,
  'switch-side': /^(换边|换一边|切换另一侧)$/,
  skip: /^(跳过(?:这|本|当前)?组?|这组不做了|下一组|下一个|结束休息|不歇了)$/,
  back: /^(上一组|重做上一组|倒退)$/,
  quit: /^(返回|返回上一页|上一页|退出(?:训练|跟练)|结束(?:训练|跟练)|不练了|今天就?到这[儿吧了]?)$/,
  'exit-agent': /^(退出|退出智能体|关闭智能体)$/,
};
const QUERY = {
  seconds: /^(?:我|现在)?(?:这组|本组|倒计时|休息)?还(?:有|剩)(几秒|多少秒)钟?$/,
  sets: /^(?:我|现在)?还(?:有|剩)(几|多少)组$/,
  moves: /^(?:后面|现在)?还(?:有|剩)(几|多少)个动作$/,
  next: /^(?:下一个|下个)(?:动作)?(?:是|做|练)?什么$/,
  current: /^(?:我|现在)?(?:第几组了?|这是什么动作)$/,
  elapsed: /^(?:我)?(?:已经)?练了多久了?$/,
  remaining: /^(?:我|整套)?还(?:有|剩)多久(?:结束)?$/,
};
function training(phrase,ctx) {
  const action = Object.keys(QUICK_TRAIN).find(a => QUICK_TRAIN[a].test(phrase));
  if (action) return call('training',{action});
  if (ctx.session?.done) {
    return /^(?:打开|查看|看)?(?:训练)?记录(?:页)?$/.test(phrase) ? call('training',{action:'history'}) : null;
  }
  const field = Object.keys(QUERY).find(k => QUERY[k].test(phrase));
  if (field) return call('progress',{field});
  const extend = phrase.match(/^(?:再|给我|再给我|让我)?(?:多歇|多休息|休息加|延长休息|再歇)(\d+|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])秒钟?$/);
  if (extend && ctx.session?.phase === 'rest') return call('extend_rest',{seconds:number(extend[1])});
  const adjust = phrase.match(/^(?:后面|剩下)的?(?:每个)?动作都?(少|多|加|减)做?([一二两三四五六七八九1-9])组$/);
  if (adjust) return call('adjust_sets',{delta:(/[少减]/.test(adjust[1]) ? -1 : 1)*number(adjust[2])});
  return null;
}
const QUICK_SCREEN = { 首页: 'home', 开始跟练: 'start', 自拟方案: 'personal', 系统方案: 'presets', 动作库: 'library', 训练记录: 'history', ai排课: 'ai-plan', 个人资料:'profile' };
// 只有不带新条件的整句才直接重排。带部位、时长等条件的仍交给模型提取。
const AGAIN = /^(?:请|麻烦)?(?:你)?(?:帮我|给我|替我)?(?:按(?:照)?(?:原来|之前|刚才|相同)的?条件|条件不变)?(?:重新(?:给我|帮我)?排(?:一下|一次|个|一套|一节)?(?:课|训练课|方案|训练计划)?|重排(?:一下|一次)?(?:课|方案)?|再(?:给我)?排一套|再来一套|换一套|换个方案|换个计划|换一套动作|重新生成(?:一套)?(?:方案|训练计划))(?:吧|好吗|可以吗)?$/;
export function replanIntent(text) {
  const p = compact(text);
  if (/(?:别|不要|不用|不想|无需|不要再)(?:给我|帮我)?(?:重新(?:给我|帮我)?排|重排|重新生成|换一套)/.test(p)) return 'keep';
  if (AGAIN.test(p)) return 'again';
  return /重新(?:给我|帮我)?排|重排|换一套|再排一套|重新生成/.test(p) ? 'change' : '';
}
export function quickCall(text, ctx) {
  const phrase = compact(text);
  const urgent = urgentAction(text);
  if (urgent === 'safety_pause') return call('safety_pause');
  if (ctx.page === 'train' && urgent) return call('training',{action:'pause'});
  const pref = phrase.match(/^(?:帮我记住|记住)?(?:以后|下次)(不要再?|别再?|不再|恢复|允许)(?:安排|做|练)?(.{1,16})$/);
  if (pref && !ctx.recordOnly) return call('preference',{name:pref[2],exclude:!['恢复','允许'].includes(pref[1])});
  if (!ctx.recordOnly && ['plan','ai-plan','train'].includes(ctx.page)) {
    if (replanIntent(phrase) === 'again') return call('plan_make');
    if (/^(?:请)?(?:别|不用|不要)(?:给我|帮我)?(?:重新排课|重排|重新排|换一套)了?$/.test(phrase)) return call('none',{reason:'negated'});
  }
  if (ctx.page === 'train') return training(phrase,ctx);
  const args = /^(返回|返回上一页|上一页|返回换方案)$/.test(phrase) ? { target: 'back' }
    : /^(退出|退出智能体|关闭智能体)$/.test(phrase) ? { target: 'exit' }
    : /^(回|返回)首页$/.test(phrase) ? { target: 'home' } : null;
  if (args) return call('open_screen',args);
  if (ctx.recordOnly) return null;
  if (ctx.page === 'home' || ctx.page === 'index' || ctx.page === 'history') {
    if (/^(?:按|照)上次(?:原样)?再练一次$/.test(phrase)) return call('record_repeat',{index:1});
    if (/^照这条记录(?:原样)?再练一次$/.test(phrase) && ctx.selectedAt === undefined) return call('none',{reason:'cannot'});
    if (/^(?:照这条记录)?(?:原样)?再练一次$/.test(phrase)) return call('record_repeat');
  }
  if (ctx.page === 'plan' || ctx.confirmPlan || visible(ctx)?.blocks?.length) {
    if (/^(?:好[了的]?|行|可以)?(?:开始(?:跟练|训练|这套训练|这套)?|开练|就这套)(?:吧|走起)?$/.test(phrase)) return call('plan_start');
    const replace = phrase.match(/^(?:把)?第([一二两三四五六七八九十]|\d+)个动作(?:换掉|换一个|换成(.+))$/);
    if (replace) return call('plan_edit',{op:'replace',index:number(replace[1]),...(replace[2]?{move:replace[2]}:{})});
  }
  if (ctx.page !== 'home' && ctx.page !== 'index') return null;
  const prefix = /^(?:请)?(?:帮我)?(?:打开|点击|点|进入|切换到|切到|选择|选)/;
  const label = phrase.replace(prefix, '');
  if (Object.prototype.hasOwnProperty.call(QUICK_SCREEN,label)) return call('open_screen',{target:QUICK_SCREEN[label]});
  const ordinal = label.match(/^第([一二两三四五六七八九十]|\d+)(?:个|套|项)$/);
  if (ctx.selecting && ordinal) return call('open_screen',{target:'select',index:number(ordinal[1])});
  if (label && ctx.selectionLabels?.some(name=>compact(name)===label)) return call('open_screen',{target:'select',label});
  return null;
}
