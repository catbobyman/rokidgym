require('./tap.js');
const { executePersonalRecordAction } = require('../platform/personal-records.js');
let writes = 0;
global.wx = { getStorageSync: () => [{ at: Date.now() - 1000, seconds: 30, finished: true, plan: { id: 'p', name: '胸部训练', blocks: [{ name: '俯卧撑', part: '胸', sets: 1 }] }, results: ['f'] }], setStorageSync: () => { writes++; } };
const result = executePersonalRecordAction('records_query', { scope: 'last' });
console.assert(result.status === 'success' && result.data.count === 1 && result.data.parts['胸'] === 1, '平台入口读取本机真实记录');
console.assert(executePersonalRecordAction('record_review').data.planName === '胸部训练' && writes === 0, '复盘和查询均不写存储');
console.done('personal-records-platform.test.js');
