require('./tap.js');
// .ink 文件完整性：每个页面必须有 def/setup/page/style 四段，缺一则模拟器渲染失败；
// 页面里 this.foo() 调到的方法、模板里 bindtap/catchtap 绑定的方法，必须在页面里定义过
// （曾因 tapRow 调了不存在的 this.start()，手机端点一下就报错）；
// 反过来，定义了的触控入口（tap*）也必须在模板里绑定过（曾因重写模板丢了绑定，手机上点不到）。
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'pages');
let n = 0;
const check = (c, m) => { console.assert(c, m); n++; };
for (const pg of fs.readdirSync(dir)) {
  const f = path.join(dir, pg, 'index.ink');
  if (!fs.existsSync(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  for (const part of ['<script def>', '<script setup>', '</script>', '<page>', '</page>', '<style>', '</style>']) {
    check(s.includes(part), `${pg}: 缺 ${part}`);
  }
  const open = (s.match(/<script/g) || []).length, close = (s.match(/<\/script>/g) || []).length;
  check(open === close, `${pg}: <script> 开合不匹配 ${open}/${close}`);

  const defined = new Set([...s.matchAll(/^\s{2}(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm)].map(m => m[1]));
  const BUILTIN = ['setData'];
  for (const m of s.matchAll(/this\.([A-Za-z_$][\w$]*)\s*\(/g)) {
    if (!defined.has(m[1]) && !BUILTIN.includes(m[1])) check(false, `${pg}: 调了未定义的方法 this.${m[1]}()`);
  }
  const bound = [...s.matchAll(/(?:bind|catch)[a-z]+="([A-Za-z_$][\w$]*)"/g)].map(m => m[1]);
  for (const name of bound) check(defined.has(name), `${pg}: 模板绑定了未定义的方法 ${name}`);
  // 反过来也要查：定义了的触控入口（tap*）必须在模板里绑过，否则手机上点不到
  // （跟练页重写成纯文字行时，暂停/退出按钮就是这样丢的：方法还在，绑定没了）。
  for (const name of defined) {
    if (/^tap[A-Z]/.test(name) && !bound.includes(name)) check(false, `${pg}: 触控入口 ${name} 没有在模板里绑定，手机上点不到`);
  }
  // AIUI 两条硬规则：ink:for 的项 class 不能拼表达式（Studio 校验报 LIST_ITEM_DYNAMIC_CLASS）；display: flex 必须显式写 flex-direction（默认是 column）
  for (const m of s.matchAll(/<\w+[^>]*ink:for="[^"]*"[^>]*>/g)) {
    check(!/class="[^"]*\{\{/.test(m[0]), `${pg}: ink:for 的项 class 不能拼表达式: ${m[0].slice(0, 60)}`);
  }
  for (const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/display:\s*flex\b/.test(m[2])) check(/flex-direction/.test(m[2]), `${pg}: display: flex 没写 flex-direction: ${m[1].trim().slice(0, 40)}`);
  }
}
console.log(`inkcheck.test.js: ${n} checks`);
