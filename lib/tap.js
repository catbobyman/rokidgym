// 测试兜底：console.assert 失败时不改变退出码，会把「全过」变成假绿。
// 每个测试文件第一行 require('./tap.js')，有断言失败就以非 0 退出。
let failed = 0;
const orig = console.assert;
console.assert = (cond, msg) => { if (!cond) failed++; orig(cond, msg); };
process.on('exit', () => { if (failed) { console.error(`✗ ${failed} 条断言失败`); process.exitCode = 1; } });
