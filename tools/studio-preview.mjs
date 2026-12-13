// 只在新建的 Studio 预览副本中启用模拟文字输入。真机打包直接使用仓库源码。
import { existsSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
if (!process.argv[2]) throw Error('请指定要新建的 Studio 预览目录');
const dest = resolve(process.argv[2]);
const app = readFileSync(join(root, 'app.js'), 'utf8');
if (!app.includes('studioTextInput: false')) throw Error('请检查模拟文字输入开关');
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', 'AGENTS.md', 'app.json', 'assets', 'data', 'pages', 'platform', 'rules', ':(exclude)rules/*.test.js'],
  { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
mkdirSync(dest);
for (const file of files) {
  if (!existsSync(join(root, file))) continue; // 已删除但还没提交
  mkdirSync(dirname(join(dest, file)), {recursive:true});
  copyFileSync(join(root, file), join(dest, file));
}
writeFileSync(join(dest, 'app.js'), app.replace('studioTextInput: false', 'studioTextInput: true'));
console.log('Studio 模拟输入专用目录', dest);
