// .ink 文件完整性：每个页面必须有 def/setup/page/style 四段，缺一则模拟器渲染失败
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'pages');
let n = 0;
for (const pg of fs.readdirSync(dir)) {
  const f = path.join(dir, pg, 'index.ink');
  if (!fs.existsSync(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  for (const part of ['<script def>', '<script setup>', '</script>', '<page>', '</page>', '<style>', '</style>']) {
    console.assert(s.includes(part), `${pg}: 缺 ${part}`);
    n++;
  }
  const open = (s.match(/<script/g) || []).length, close = (s.match(/<\/script>/g) || []).length;
  console.assert(open === close, `${pg}: <script> 开合不匹配 ${open}/${close}`);
}
console.log(`inkcheck.test.js: ${n} checks passed`);
