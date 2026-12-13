// 枚举排课器参数空间。给足正确槽位，第二句只改时长。分别检查首轮和同一草稿重排。
import { PARTS, levelsOf } from '../../../data/plans.js';
import { MOVES } from '../../../data/moves.js';
import { MINUTES, LUNGES } from '../../../rules/planner.js';
import { run } from '../../../rules/commands.js';
import { planSeconds } from '../../../rules/plan-edit.js';
const make=(args,ctx)=>run({name:'plan_make',args},ctx).effects;
const draft=effects=>effects.find(e=>e.type==='setDraft')?.draft;
for(const flag of ['noJump','noLunge']){
  const violates=p=>p.blocks.some(b=>flag==='noJump'?MOVES[b.slug].jump:LUNGES.includes(b.slug));
  const counts={requested:0,empty:0,firstViolation:0,overMinuteOff:0,retimed:0,retimedEmpty:0,retimedViolation:0};
  for(const part of PARTS)for(const level of levelsOf(part))for(const gear of [true,false])for(const minutes of MINUTES){
    counts.requested++;
    const effects=make({part,level,gear,minutes,[flag]:true},{page:'home'});
    const plan=draft(effects);
    if(!plan){counts.empty++;continue}
    if(violates(plan))counts.firstViolation++;
    if(Math.abs(planSeconds(plan)-minutes*60)>60)counts.overMinuteOff++;
    const memory=effects.find(e=>e.type==='saveMemory').memory;
    const next=draft(make({minutes:minutes===60?55:minutes+5},{page:'plan',draft:plan,memory}));
    if(!next){counts.retimedEmpty++;continue}
    counts.retimed++;
    if(violates(next))counts.retimedViolation++;
  }
  console.log(flag,counts);
}
