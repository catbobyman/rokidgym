// 仅生成独立的无权限探测工程。沿用探测页样式和生产模型适配器。
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASES, CTX, LOOP, EXTRA } from './scenarios.js';
import { quickCall } from '../../../rules/commands.js';
import { checkCall } from '../../../rules/tools.js';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const out = resolve(process.argv[2]);
mkdirSync(out);
for (const [from, dest] of [['tools/agent-probe/app.js','app.js'], ['platform/model.js','platform/model.js'],
  ['rules/tools.js','rules/tools.js'], ['data/plans.js','data/plans.js'], ['tools/agent-eval/coach/scenarios.js','scenarios.js']]) {
  mkdirSync(dirname(resolve(out, dest)), {recursive:true});
  copyFileSync(resolve(root, from), resolve(out, dest));
}
const samples = process.argv[3] === '--extra' ? EXTRA : CASES.concat(LOOP);
for (const c of samples) {
  for (const w of c.want) if (w !== 'reply') assert.deepEqual(checkCall(w, CTX[c.at]), w, c.id);
}
writeFileSync(resolve(out,'app.json'), JSON.stringify({pages:['pages/index/index'],permissions:[],window:{navigationBarTitleText:'语义评测'}}));
mkdirSync(resolve(out,'pages/index'),{recursive:true});
const template = readFileSync(resolve(root,'tools/agent-probe/pages/index/index.ink'),'utf8');
const script = readFileSync(new URL('./probe.js',import.meta.url),'utf8');
const keys = samples.filter(c=>!quickCall(c.say,CTX[c.at])).map(c=>c.id);
writeFileSync(resolve(out,'ids.js'), 'export const IDS = ' + JSON.stringify(keys) + ';');
console.log('模型样本',keys.length,keys.join(' '));
writeFileSync(resolve(out,'pages/index/index.ink'),template.replace(/<script setup>[\s\S]*?<\/script>/, () => '<script setup>\n'+script+'\n</script>'));
console.log(out);
