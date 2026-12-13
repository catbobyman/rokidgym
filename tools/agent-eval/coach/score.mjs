import { readFileSync,writeFileSync } from 'node:fs';
import { loadPage } from '../../../tests/page.js';
import { evaluate, scoreArchive } from './replay.js';
const pages={};
for(const key of ['index','plan','ai-plan','library','history','train'])pages[key]=await loadPage(key);
const log=JSON.parse(readFileSync(process.argv[2],'utf8'));
if(process.argv[4])log.push(...JSON.parse(readFileSync(process.argv[4],'utf8')));
const data=await evaluate(log,pages);
const archived=scoreArchive(log), misses=archived.filter(r=>!r.ok).map(r=>r.id);
console.log('Studio 归档严格匹配', (archived.length-misses.length)+'/'+archived.length, '偏差', misses.join(' '));
console.log('业务检查', data.filter(r=>r.ok).length+'/'+data.length);
if (data.some(r=>!r.ok)) process.exitCode=1;
if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(data,null,2)+'\n');
for(const key of 'PTSNHUQXLV'){
  const group=data.filter(r=>r.id[0]===key);
  if (!group.length) continue;
  console.log(key, group.filter(r=>r.ok).length+'/'+group.length, '目标未达',group.filter(r=>!r.ok).map(r=>r.id).join(' '),
    '路由未达',group.filter(r=>r.route===false).map(r=>r.id).join(' '));
}
const ms=log.map(r=>r[1]).sort((a,b)=>a-b);
console.log('模型耗时 ms, P50 / P95 / max',...([.5,.95,1].map(q=>ms[Math.ceil(q*ms.length)-1])));
