// 把探测页要用的三个文件从仓库里抄过来：node tools/agent-probe/sync.mjs
// 探测页是单独导入 AIUI Studio 的一个小工程，够不着仓库里别的目录，所以要自带一份。抄过来的不手改，改原件再跑这个脚本。
// tests/agent-probe-sync.test.js 查两边是不是一样。
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..');
export const COPIES = [
  ['rules/tools.js', 'rules/tools.js'],
  ['data/plans.js', 'data/plans.js'],
  ['tools/agent-eval/cases.js', 'cases.js'],
];
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [from, to] of COPIES) {
    mkdirSync(dirname(join(here, to)), { recursive: true });
    copyFileSync(join(root, from), join(here, to));
    console.log(`${from} → tools/agent-probe/${to}`);
  }
}
