// 目标来自已校验的工具枚举。首页各层沿用原菜单路径，不能由模型拼 URL。
import { voiceChoice, voiceChoices } from './home.js';
import { visible } from './tools.js';

const refuse = say => ({ ok:false, say, effects:[] });
const effect = (e, say = '') => ({ ok:true, say, effects:[e] });
const local = (target, args = {}) => effect({type:'screen', target, ...args});

export function openScreen({target, label, index}, ctx) {
  const home = ctx.page === 'home' || ctx.page === 'index';
  const training = ctx.page === 'train';
  if (target === 'exit' || target === 'back') {
    return training ? effect({type:'session', action:target === 'exit' ? 'exit-agent' : 'exit'}) : local(target);
  }
  if (target === 'train') {
    if (training) return refuse('已经在跟练页了。');
    if (ctx.suspended) return effect({type:'route', target});
    if (visible(ctx)?.blocks?.length) {
      return ctx.page === 'plan' ? effect({type:'goto',page:'train'}) : local('begin');
    }
    // 不拿别页留下的方案或上次的记录开练。
    return effect({type:'route', target:'start', path:['start']}, '请先选一套方案。');
  }
  if (target === 'plan' && ctx.recordOnly) return local('editor');
  if (target === ctx.page && !home) return refuse('已经在这一页了。');

  const base = ctx.homePath?.[0] === 'plans' ? 'plans' : 'start';
  const paths = {
    home:[], start:['start'], plans:['plans'], personal:[base,'personal'], presets:[base,'presets'],
    profile:['profile'], info:['profile','info'],
  };
  const route = {type:'route', target};
  if (target === 'select') {
    if (index !== undefined) {
      const shown = ctx.visibleLabels?.[index - 1];
      if (!shown) return refuse('当前屏幕没有这套方案。');
      return local(target, {index, label:shown});
    }
    if (!label?.trim()) return refuse('你要选哪一项？');
    const found = voiceChoice(label, voiceChoices(ctx.homePath || [], ctx.plans || []));
    if (found.length > 1) return refuse('有重名方案，请直接选屏幕上要练的那一套。');
    if (!found.length) return refuse('没找到这个分类或方案。');
    route.path = found[0].path;
    route.tab = found[0].tab;
  } else if (paths[target]) route.path = paths[target];
  else if (!['library','history','ai-plan','plan'].includes(target)) return refuse('现在做不了。');

  if (training && ctx.session && !ctx.session.done) {
    route.suspend = true;
    return effect(route, '跟练已暂停，说“回到跟练页”可查看进度。');
  }
  return effect(route);
}
