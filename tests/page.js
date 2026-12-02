// 把页面的脚本段拿出来跑（给 tests/ 里的测试用）。
// .ink 文件 Node 导入不了，所以抽出 <script setup> 那一段；里面的相对导入改成指向真实文件的地址，再整体当成一个模块加载。
// 用它能在电脑上验页面的接线（按键、点按、跳转接得对不对）；页面长什么样还是只能在模拟器里看。
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const pagesDir = path.join(__dirname, '..', 'pages');

// 页面文件里 <script setup> 和 </script> 之间的代码
const setupScript = (ink) => ink.slice(ink.indexOf('<script setup>') + '<script setup>'.length, ink.indexOf('</script>', ink.indexOf('<script setup>')));

// 加载一个页面（比如 'index'），返回它的页面对象（export default）。调用前先把假的 wx / getApp 挂到 global 上。
const loadPage = (name) => {
  const file = path.join(pagesDir, name, 'index.ink');
  const code = setupScript(fs.readFileSync(file, 'utf8')).replace(/from\s+(['"])(\.[^'"]+)\1/g, (m, q, rel) => `from ${q}${pathToFileURL(path.resolve(path.dirname(file), rel)).href}${q}`);
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64')).then((m) => m.default);
};

module.exports = { setupScript, loadPage };
