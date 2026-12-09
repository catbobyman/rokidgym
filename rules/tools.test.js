require('../tests/tap.js');
// 工具表的自检：node rules/tools.test.js
// 现在能用哪几个、发来的调用合不合法、交给模型的那一份长什么样。决定见 docs/adr/0006。
const { TOOLS, toolsAt, toolSpecs, instructions, checkCall } = require('./tools.js');

const HOME = { page: 'index' }, TRAIN = { page: 'train', session: { paused: false, done: false } };
const names = (ctx) => toolsAt(ctx).map((t) => t.name).join();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- 按状态给工具：跟练中只有控制跟练那一个 ----
console.assert(names(HOME) === 'plan_make', '首页能排课，不能控制跟练: ' + names(HOME));
console.assert(['library', 'ai-plan', 'plan'].every((page) => names({ page }) === 'plan_make'), '别的页面和首页一样');
console.assert(names(TRAIN) === 'training', '跟练中只有控制跟练: ' + names(TRAIN));

// ---- 交给模型的那一份：名字、说明、参数，都是纯数据 ----
const specs = toolSpecs(HOME);
console.assert(same(Object.keys(specs[0]), ['name', 'description', 'parameters']), '只给名字、说明、参数');
console.assert(same(JSON.parse(JSON.stringify(specs)), specs), '能原样变成 JSON（里面没有函数）');
console.assert(TOOLS.every((t) => t.description && Object.keys(t.parameters.properties).every((k) => t.parameters.properties[k].description)), '每个工具、每项参数都有写给模型看的说明');

// ---- 系统提示跟着状态变 ----
console.assert(/首页/.test(instructions(HOME)) && !/training/.test(instructions(HOME)), '首页的提示说人在首页，不提跟练的工具');
console.assert(/暂停着/.test(instructions({ page: 'train', session: { paused: true } })), '暂停中告诉模型现在暂停着');
console.assert(/练完了/.test(instructions({ page: 'train', session: { done: true } })), '练完了告诉模型');

// ---- 调用合不合法 ----
console.assert(same(checkCall({ name: 'plan_make', args: { minutes: 20, part: '胸' } }, HOME), { name: 'plan_make', args: { minutes: 20, part: '胸' } }), '合法的原样通过');
console.assert(same(checkCall({ name: 'plan_make' }, HOME), { name: 'plan_make', args: {} }), '一项都没填也合法：按默认条件排');
console.assert(checkCall({ name: 'plan_make', args: { part: '胸' } }, TRAIN) === null, '跟练中发来排课：不执行');
console.assert(checkCall({ name: 'training', args: { action: 'pause' } }, HOME) === null, '首页发来暂停：不执行');
console.assert(checkCall({ name: 'delete_everything', args: {} }, HOME) === null, '表里没有的名字：不执行');
console.assert(checkCall(null, HOME) === null && checkCall('plan_make', HOME) === null, '不是一个调用：不执行');

// 可填可不填的参数填错了，只丢那一项
console.assert(same(checkCall({ name: 'plan_make', args: { part: '瑜伽', minutes: 20 } }, HOME).args, { minutes: 20 }), '不认识的部位丢掉，时长照样算数');
console.assert(same(checkCall({ name: 'plan_make', args: { level: '地狱', gear: 'maybe', noJump: 1 } }, HOME).args, {}), '不在名单里的难度、不是真假的器械和跳跃，都丢掉');
console.assert(same(checkCall({ name: 'plan_make', args: { minutes: '30', gear: 'true', noJump: 'false' } }, HOME).args, { minutes: 30, gear: true, noJump: false }), '数字串和 "true" / "false" 照样认');
console.assert(same(checkCall({ name: 'plan_make', args: { minutes: 'abc', secret: 1, part: ['胸'] } }, HOME).args, {}), '不是数字的时长、表里没有的键、不是文字的部位，都丢掉');
console.assert(same(checkCall({ name: 'plan_make', args: [1, 2] }, HOME).args, {}), '参数不是一张表：当成没带参数');

// 必填的参数没填、填错：整个调用不执行
console.assert(same(checkCall({ name: 'training', args: { action: 'skip' } }, TRAIN), { name: 'training', args: { action: 'skip' } }), '合法的跟练指令');
console.assert(checkCall({ name: 'training', args: {} }, TRAIN) === null, '没说做什么：不执行');
console.assert(checkCall({ name: 'training', args: { action: 'explode' } }, TRAIN) === null, '表里没有的指令：不执行');

console.done('tools.test.js');
