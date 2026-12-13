// 生成离线 HTML，复用原始 ESM 和 .ink 脚本。Chrome 打开 file:// 即可，无外部请求。
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setupScript } from '../../../tests/page.js';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const imports = {};
function bundle(path) {
  const name = 'gym/' + relative(root, path);
  if (imports[name]) return name;
  imports[name] = 'pending';
  let code = readFileSync(path, 'utf8');
  if (path.endsWith('.ink')) code = setupScript(code);
  code = code.replace(/from\s+['"](\.[^'"]+)['"]/g, (_, rel) => "from '" + bundle(resolve(dirname(path), rel)) + "'");
  imports[name] = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
  return name;
}
const entry = bundle(resolve(root,'tools/agent-eval/coach/entry.js'));
const results = [process.argv[2],...process.argv.slice(4)].flatMap(file=>JSON.parse(readFileSync(file,'utf8')));
const html = readFileSync(new URL('./dashboard.html',import.meta.url),'utf8')
  .replace('/*MODULES*/', () => JSON.stringify({imports}))
  .replace('/*RESULTS*/', () => JSON.stringify(results).replaceAll('<','\\u003c'))
  .replace('/*ENTRY*/',entry);
writeFileSync(process.argv[3],html);
