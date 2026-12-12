require('../tests/tap.js');
// 工具表的自检：node rules/tools.test.js
// 现在能用哪几个、发来的调用合不合法、交给模型的那一份长什么样。决定见 docs/adr/0006。
const { TOOLS, toolsAt, toolSpecs, instructions, checkCall } = require('./tools.js');

const HOME = { page: 'index' }, TRAIN = { page: 'train', session: { paused: false, done: false } };
const names = (ctx) => toolsAt(ctx).map((t) => t.name).join();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- 给哪些工具：不按页面锁死，只有根本没东西可操作的才不给 ----
console.assert(names(HOME) === 'records_query,record_review,plan_make,open_screen,none', '首页能查询历史和排课: ' + names(HOME));
console.assert(['library', 'ai-plan', 'history'].every((page) => names({ page }) === 'records_query,record_review,plan_make,open_screen,none'), '历史工具在各页面可用');
console.assert(names({ page: 'plan' }) === 'records_query,record_review,plan_make,plan_start,open_screen,none', '排课页多一个开练: ' + names({ page: 'plan' }));
console.assert(names(TRAIN) === 'records_query,record_review,plan_make,training,none', '跟练中可查历史并控制跟练: ' + names(TRAIN));
console.assert(['index', 'library', 'ai-plan', 'plan', 'train'].every((page) => names({ page }).split(',').pop() === 'none'), '哪一页都有 none：模型总有「这句话不用办」可选');

// ---- 交给模型的那一份：名字、说明、参数，都是纯数据 ----
const specs = toolSpecs(HOME);
console.assert(same(Object.keys(specs[0]), ['name', 'description', 'parameters']), '只给名字、说明、参数');
console.assert(same(JSON.parse(JSON.stringify(specs)), specs), '能原样变成 JSON（里面没有函数）');
console.assert(TOOLS.every((t) => t.description && Object.keys(t.parameters.properties).every((k) => t.parameters.properties[k].description)), '每个工具、每项参数都有写给模型看的说明');

// ---- 系统提示跟着状态变 ----
console.assert(/首页/.test(instructions(HOME)) && /首页/.test(instructions({ page: 'home' })) && !/training/.test(instructions(HOME)), '首页的提示说人在首页，不提跟练的工具');
console.assert(/腿入门，10 分钟/.test(instructions({ page: 'train', session: {}, plan: { part: '腿', level: '入门', minutes: 10 } })), '跟练中告诉模型正在练的是哪一套');
console.assert(/plan_make/.test(instructions(TRAIN)), '跟练中告诉模型想换一套就调 plan_make');
console.assert(/腿入门，10 分钟/.test(instructions({ page: 'plan', draft: { part: '腿', level: '入门', minutes: 10, blocks: [{}] } })), '工作台上摆着的是哪一套也告诉模型');
console.assert(/暂停着/.test(instructions({ page: 'train', session: { paused: true } })), '暂停中告诉模型现在暂停着');
console.assert(/练完了/.test(instructions({ page: 'train', session: { done: true } })), '练完了告诉模型');
console.assert(/plan_start/.test(instructions({ page: 'plan', draft: { blocks: [{}] } })), '工作台上摆着方案：告诉模型说开始就开练');
console.assert(!/plan_start/.test(instructions({ page: 'plan', draft: { blocks: [] } })) && !/plan_start/.test(instructions({ page: 'plan' })), '工作台是空的：不提开练');
console.assert(/none/.test(instructions(HOME)) && /none/.test(instructions(TRAIN)), '哪种状态都告诉模型办不了、不是对它说的就调 none');
console.assert(/不要调用任何工具，直接用一句话回答/.test(instructions(HOME)) && /不要调用任何工具，直接用一句话回答/.test(instructions(TRAIN)), '哪种状态都告诉模型：闲聊不调用工具，回一句话');

// ---- 调用合不合法 ----
console.assert(same(checkCall({ name: 'plan_make', args: { minutes: 20, part: '胸' } }, HOME), { name: 'plan_make', args: { minutes: 20, part: '胸' } }), '合法的原样通过');
console.assert(same(checkCall({ name: 'plan_make' }, HOME), { name: 'plan_make', args: {} }), '一项都没填也合法：按默认条件排');
console.assert(same(checkCall({ name: 'plan_make', args: { part: '胸' } }, TRAIN), { name: 'plan_make', args: { part: '胸' } }), '跟练中发来排课：合法（换一套练）');
console.assert(same(checkCall({ name: 'plan_make', args: { change: 'easier' } }, TRAIN).args, { change: 'easier' }) && same(checkCall({ name: 'plan_make', args: { change: 'softer' } }, TRAIN).args, {}), '轻松一点 / 难一点是参数，名单外的丢掉');
console.assert(checkCall({ name: 'training', args: { action: 'pause' } }, HOME) === null, '首页发来暂停：不执行');
console.assert(checkCall({ name: 'plan_start', args: {} }, HOME) === null && checkCall({ name: 'plan_start' }, TRAIN) === null, '不在排课页发来开练：不执行');
console.assert(same(checkCall({ name: 'plan_start', args: { now: true } }, { page: 'plan' }), { name: 'plan_start', args: {} }), '开练不带参数，多填的丢掉');
console.assert(same(checkCall({ name: 'none' }, TRAIN), { name: 'none', args: {} }), 'none 什么时候都合法');
console.assert(same(checkCall({ name: 'none', args: { reason: 'cannot' } }, HOME).args, { reason: 'cannot' }) && same(checkCall({ name: 'none', args: { reason: 'bored' } }, HOME).args, {}), 'none 的原因只认那两种');
console.assert(checkCall({ name: 'delete_everything', args: {} }, HOME) === null, '表里没有的名字：不执行');
console.assert(checkCall(null, HOME) === null && checkCall('plan_make', HOME) === null, '不是一个调用：不执行');

// 可填可不填的参数填错了，只丢那一项
console.assert(same(checkCall({ name: 'plan_make', args: { part: '瑜伽', minutes: 20 } }, HOME).args, { minutes: 20 }), '不认识的部位丢掉，时长照样算数');
console.assert(same(checkCall({ name: 'plan_make', args: { level: '地狱', gear: 'maybe', noJump: 1 } }, HOME).args, {}), '不在名单里的难度、不是真假的器械和跳跃，都丢掉');
console.assert(same(checkCall({ name: 'plan_make', args: { minutes: '30', gear: 'true', noJump: 'false' } }, HOME).args, { minutes: 30, gear: true, noJump: false }), '数字串和 "true" / "false" 照样认');
console.assert(same(checkCall({ name: 'plan_make', args: { minutes: 'abc', secret: 1, part: ['胸'] } }, HOME).args, {}), '不是数字的时长、表里没有的键、不是文字的部位，都丢掉');
console.assert(same(checkCall({ name: 'plan_make', args: [1, 2] }, HOME).args, {}), '参数不是一张表：当成没带参数');

// 填错了格子的挪回去
console.assert(same(checkCall({ name: 'plan_make', args: { level: '拉伸', minutes: 15 } }, HOME).args, { minutes: 15, part: '拉伸' }), '部位填进了难度那一格：挪到部位');
console.assert(same(checkCall({ name: 'plan_make', args: { level: '拉伸', part: '胸' } }, HOME).args, { part: '胸' }), '部位那一格已经有了：不挪，丢掉');
console.assert(same(checkCall({ name: 'plan_make', args: { part: '进阶' } }, HOME).args, { level: '进阶' }), '难度填进了部位那一格：挪到难度');

// 必填的参数没填、填错：整个调用不执行
console.assert(same(checkCall({ name: 'training', args: { action: 'skip' } }, TRAIN), { name: 'training', args: { action: 'skip' } }), '合法的跟练指令');
console.assert(checkCall({ name: 'training', args: {} }, TRAIN) === null, '没说做什么：不执行');
console.assert(checkCall({ name: 'training', args: { action: 'explode' } }, TRAIN) === null, '表里没有的指令：不执行');

console.done('tools.test.js');
