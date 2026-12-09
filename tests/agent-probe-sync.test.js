require('./tap.js');
// 探测页（tools/agent-probe）自带的三个文件，要和仓库里的原件一模一样：node tests/agent-probe-sync.test.js
// 不一样就是改了原件没重抄，模拟器里量的就不是现在这张工具表。重抄：node tools/agent-probe/sync.mjs
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), probe = path.join(root, 'tools', 'agent-probe');
const read = (p) => fs.readFileSync(p, 'utf8');
const { COPIES } = require('../tools/agent-probe/sync.mjs');
const { setupScript } = require('./page.js');

console.assert(COPIES.length === 3, '抄三个文件');
for (const [from, to] of COPIES) console.assert(read(path.join(root, from)) === read(path.join(probe, to)), `${to} 和 ${from} 不一样，重跑 node tools/agent-probe/sync.mjs`);

// 三个探测页的四段要齐，脚本段要能解析（缺一段、少个逗号，模拟器里就是渲染失败），模板里绑的方法都定义过
for (const name of ['index', 'loop', 'voice']) {
  const ink = read(path.join(probe, 'pages', name, name + '.ink'));
  for (const tag of ['<script def>', '<script setup>', '<page>', '<style>']) console.assert(ink.indexOf(tag) >= 0, `探测页 ${name} 缺 ${tag}`);
  let parsed = true;
  try { require('child_process').execFileSync(process.execPath, ['--input-type=module', '--check'], { input: setupScript(ink), stdio: ['pipe', 'ignore', 'pipe'] }); } catch (e) { parsed = String(e.stderr); }
  console.assert(parsed === true, `探测页 ${name} 的脚本段解析不了: ` + parsed);
  for (const m of ink.matchAll(/bindtap="(\w+)"/g)) console.assert(new RegExp(`\\b${m[1]}\\s*\\(`).test(setupScript(ink)), `探测页 ${name} 的模板里绑了没定义的方法 ` + m[1]);
}
console.assert(JSON.parse(read(path.join(probe, 'app.json'))).pages.length === 3, '探测工程登记三个页面');

console.done('agent-probe-sync.test.js');
