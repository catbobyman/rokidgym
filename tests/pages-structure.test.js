require('./tap.js');
// .ink 文件完整性：每个页面必须有 def/setup/page/style 四段，缺一则模拟器渲染失败；
// 页面里 this.foo() 调到的方法、模板里 bindtap/catchtap 绑定的方法，必须在页面里定义过
// （曾因 tapRow 调了不存在的 this.start()，手机端点一下就报错）；
// 反过来，定义了的触控入口（tap*）也必须在模板里绑定过（曾因重写模板丢了绑定，手机上点不到）。
const fs = require('fs'), path = require('path'), execFileSync = require('child_process').execFileSync;
const { setupScript } = require('./page.js');
const dir = path.join(__dirname, '..', 'pages');
let n = 0;
const check = (c, m) => { console.assert(c, m); n++; };
// 界面上不许再出现的叫法。前八个来自 GLOSSARY.md 的 Avoid，「新建方案」是票 05 定的：手动排课的入口按钮写「自己排」
const BANNED_IN_UI = ['编排', '定制', '推荐方案', '自定义方案', '新建方案', '课表', '课程', '训练卡'];
// 模板的 {{ }} 里出现比较运算就报：=== !== == != < >。运行时支不支持没人验证过，选中与否一律用脚本里算好的开关
const compareInTpl = (src) => {
  const tpl = src.slice(src.indexOf('<page>'), src.indexOf('</page>'));
  return [...tpl.matchAll(/\{\{[^}]*\}\}/g)].map(m => m[0]).filter(e => /[=!]==?|<|>/.test(e.slice(2, -2)));
};
check(compareInTpl('<page><view ink:if="{{item.sel}}"><text>{{item.text}}</text></view></page>').length === 0, '自检：只看开关的模板应被放过');
check(compareInTpl('<page><view ink:if="{{selIdx === index}}"></view></page>').length === 1, '自检：模板里的 === 应被抓到');
check(compareInTpl('<page><text ink:if="{{timer != \'\'}}"></text></page>').length === 1, '自检：模板里的 != 应被抓到');
check(compareInTpl('<page><view>{{a > b ? 1 : 2}}</view></page>').length === 1, '自检：模板里的 > 应被抓到');
// 脚本段必须能被解析。少一个逗号，模拟器里就是「渲染失败」，而下面其它检查都看不出来（票 04 改首页时真漏过一次）
const scriptParses = (js) => {
  try { execFileSync(process.execPath, ['--input-type=module', '--check'], { input: js, stdio: ['pipe', 'ignore', 'pipe'] }); return true; }
  catch (e) { return String(e.stderr).split('\n').filter((l) => /Error/.test(l)).join(' '); }
};
check(scriptParses("import x from 'y.js';\nexport default { a() { return x; }, b() {} }") === true, '自检：正常的脚本应被放过');
check(scriptParses("export default { a() {} b() {} }") !== true, '自检：方法之间漏逗号的脚本应被抓到');

// 骨架文档 §3 的禁令，这里查：页面不直接碰平台功能（存储、语音、语音识别、大模型、全局对象、账号接口），只通过 platform/；
// 规则（rules/ 和 data/ 下的非测试文件）不碰平台功能，也不导入 platform/ 和页面；platform/ 不导入页面。
// 页面跳转（wx.navigateTo / navigateBack）留在页面里，不禁止。
const PLATFORM_IN_PAGE = [/\bwx\.(?:get|set|remove|clear)StorageSync\b/, /\bspeechSynthesis\b/, /\bSpeechSynthesisUtterance\b/, /\bgetApp\s*\(/, /\bcreateOpenAPI\b/, /from\s+['"]open['"]/, /\bSpeechRecognition\b/, /\bLanguageModel\b/];
const PLATFORM_IN_RULES = [/\bwx\./, /\bspeechSynthesis\b/, /\bgetApp\s*\(/, /\bcreateOpenAPI\b/, /\bSpeechRecognition\b/, /\bLanguageModel\b/];
const hits = (src, pats) => pats.filter(p => p.test(src));
// 检查器自检：该抓的要抓到，该放的要放过，否则上面的规则形同虚设
check(hits("wx.setStorageSync('a', 1)", PLATFORM_IN_PAGE).length === 1, '自检：直接写本机存储应被抓到');
check(hits("const v = wx.getStorageSync('a')", PLATFORM_IN_PAGE).length === 1, '自检：直接读本机存储应被抓到');
check(hits("getApp().globalData.plan = p", PLATFORM_IN_PAGE).length === 1, '自检：直接读写全局对象应被抓到');
check(hits("speechSynthesis.cancel()", PLATFORM_IN_PAGE).length === 1, '自检：直接调语音应被抓到');
check(hits("new SpeechRecognition().start()", PLATFORM_IN_PAGE).length === 1, '自检：直接调语音识别应被抓到');
check(hits("await LanguageModel.create({})", PLATFORM_IN_PAGE).length === 1, '自检：直接调大模型应被抓到');
check(hits("import { createOpenAPI } from 'open'", PLATFORM_IN_PAGE).length >= 1, '自检：页面直接导入平台接口应被抓到');
check(hits("wx.navigateTo({ url: '/pages/train/index' }); wx.navigateBack()", PLATFORM_IN_PAGE).length === 0, '自检：页面跳转应被放过');

// ---- 页面目录和路由要对得上（改目录名时最容易漏）----
const root = path.join(__dirname, '..');
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const registered = new Set(appJson.pages.map(p => '/' + p));
for (const pg of fs.readdirSync(dir)) {
  if (fs.statSync(path.join(dir, pg)).isDirectory()) check(registered.has('/pages/' + pg + '/index'), `${pg}: 页面目录没有在 app.json 里注册`);
}
for (const p of appJson.pages) check(fs.existsSync(path.join(root, p + '.ink')), `${p}: 在 app.json 里注册了，但页面文件不存在`);

for (const pg of fs.readdirSync(dir)) {
  const f = path.join(dir, pg, 'index.ink');
  if (!fs.existsSync(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  for (const part of ['<script def>', '<script setup>', '</script>', '<page>', '</page>', '<style>', '</style>']) {
    check(s.includes(part), `${pg}: 缺 ${part}`);
  }
  const open = (s.match(/<script/g) || []).length, close = (s.match(/<\/script>/g) || []).length;
  check(open === close, `${pg}: <script> 开合不匹配 ${open}/${close}`);
  const parsed = scriptParses(setupScript(s));
  check(parsed === true, `${pg}: 脚本段有语法错误，模拟器会渲染失败: ${parsed}`);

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
  // 列表的行上给点按用的序号 data-i 只能写 {{item.i}}（行在整张列表里的序号）。{{index}} 是屏幕上的第几行：
  // 一屏放不下的列表开了窗以后两者不一样，会点错行。页面测试喂的是假事件、不走模板，这种错只有这里能抓
  for (const m of s.matchAll(/data-i="\{\{([^}]*)\}\}"/g)) check(m[1] === 'item.i', `${pg}: 点按用的 data-i 写的是 {{${m[1]}}}，要用 {{item.i}}（列表里的序号，不是屏幕上的行号）`);
  for (const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/display:\s*flex\b/.test(m[2])) {
      check(/flex-direction/.test(m[2]), `${pg}: display: flex 没写 flex-direction: ${m[1].trim().slice(0, 40)}`);
      // 竖排容器必须写 align-items：平台默认把子元素「按内容收缩并水平居中」，不是网页的撑满。
      // 2026-12-02 首页和跟练页整屏内容缩成中间一坨、两栏贴在一起，就是没写它。
      if (/flex-direction:\s*column/.test(m[2])) check(/align-items/.test(m[2]), `${pg}: 竖排容器没写 align-items（平台默认子元素收缩居中，要撑满写 stretch）: ${m[1].trim().split('\n').pop().trim().slice(0, 40)}`);
    }
  }
  for (const p of PLATFORM_IN_PAGE) {
    const hit = s.match(p);
    check(!hit, `${pg}: 页面直接调用了平台功能「${hit && hit[0]}」，应改用 platform/`);
  }
  // 页面里出现的每一个页面地址（跳转的 url，或者「页面名 → 地址」对照表里的）都必须是 app.json 里注册过、而且文件确实存在的页面
  for (const m of s.matchAll(/['"](\/pages\/[^'"?\s]+)['"]/g)) {
    check(registered.has(m[1]) && fs.existsSync(path.join(root, m[1] + '.ink')), `${pg}: 跳转地址 ${m[1]} 没有在 app.json 里注册，或页面文件不存在`);
  }
  // 界面文字不用被弃用的叫法（见 GLOSSARY.md 的 Avoid 和票 05）。看三处：页面标题、模板里的文字、脚本里带中文的字符串（比如首页每一行的名字）；不看注释
  const title = (s.match(/"navigationBarTitleText":\s*"([^"]*)"/) || [])[1] || '';
  const tpl = s.slice(s.indexOf('<page>'), s.indexOf('</page>')).replace(/<!--[^]*?-->/g, '').replace(/\{\{[^]*?\}\}/g, '');
  const literals = [...s.slice(0, s.indexOf('<page>')).replace(/\/\/[^\n]*/g, '').matchAll(/['"`]([^'"`\n]*[\u4e00-\u9fff][^'"`\n]*)['"`]/g)].map(m => m[1]).join('\n');
  for (const word of BANNED_IN_UI) {
    const where = [['标题', title], ['模板', tpl], ['脚本里的文字', literals]].filter(([, t]) => t.includes(word)).map(([k]) => k);
    check(where.length === 0, `${pg}: 界面文字用了被弃用的叫法「${word}」（在${where.join('、')}），见 GLOSSARY.md`);
  }
  // 模板里不做比较：=== !== == != < > 在运行时是否支持没人验证过。选中与否用脚本里算好的开关（ink:if="{{item.sel}}"）
  for (const e of compareInTpl(s)) check(false, `${pg}: 模板里做了比较「${e}」，改成脚本里算好的开关`);
}

// ---- 谁可以导入谁（骨架文档 §3 的禁令一、禁令二）----
// 取出一段源码里导入的模块路径（import ... from 'x' 和 require('x') 两种写法）
const importsOf = (src) => [...src.matchAll(/(?:from\s+|require\()\s*['"]([^'"]+)['"]/g)].map(m => m[1]);
const BAD = { platform: /(^|\/)platform\//, pages: /(^|\/)pages\// };
const badImports = (src, banned) => importsOf(src).filter(spec => banned.test(spec));
// 检查器自检：该抓的要抓到，该放的要放过
check(badImports("import { dirOf } from './input.js';", BAD.platform).length === 0, '自检：规则导入同目录的规则应被放过');
check(badImports("import { loadPlans } from '../platform/storage.js';", BAD.platform).length === 1, '自检：规则导入平台接口应被抓到');
check(badImports("const { speak } = require('../platform/speech.js');", BAD.platform).length === 1, '自检：用 require 导入平台接口也应被抓到');
check(badImports("import x from '../../pages/train/index.ink';", BAD.pages).length === 1, '自检：导入页面应被抓到');
check(badImports("import { MOVES } from '../data/moves.js';", BAD.pages).length === 0, '自检：导入数据应被放过');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const jsFiles = (folder) => fs.readdirSync(path.join(__dirname, '..', folder))
  .filter(name => name.endsWith('.js') && !name.endsWith('.test.js')).map(name => folder + '/' + name);

// 禁令一：规则不碰平台功能，也不导入 platform/ 和页面（它一旦碰了设备，就没法在电脑上测）
for (const rel of [...jsFiles('rules'), ...jsFiles('data')]) {
  const src = read(rel);
  for (const p of hits(src, PLATFORM_IN_RULES)) check(false, `${rel}: 规则调用了平台功能「${p}」`);
  for (const spec of badImports(src, BAD.platform)) check(false, `${rel}: 规则导入了平台接口「${spec}」`);
  for (const spec of badImports(src, BAD.pages)) check(false, `${rel}: 规则导入了页面「${spec}」`);
}
// 禁令二：平台接口不导入页面
for (const rel of jsFiles('platform')) {
  for (const spec of badImports(read(rel), BAD.pages)) check(false, `${rel}: 平台接口导入了页面「${spec}」`);
}

// ---- 动作示意图：带动画的动作都要有裁好的静态图 assets/moves/<sprite>.png ----
const { MOVES } = require('../data/moves.js');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const missingFigures = [];
for (const [slug, m] of Object.entries(MOVES)) {
  if (!m.hasSprite) continue;
  const fig = path.join(root, 'assets', 'moves', `${m.sprite}.png`);
  if (!fs.existsSync(fig) || !fs.readFileSync(fig).subarray(0, 8).equals(PNG_SIG)) missingFigures.push(`${slug}:${m.sprite}`);
}
check(missingFigures.length === 0, `缺少动作示意图（运行 node tools/gen_move_figures.js 生成）: ${missingFigures.slice(0, 5).join(', ')} (共 ${missingFigures.length} 个)`);

console.done(`pages-structure.test.js: ${n} checks`);
