require('../tests/tap.js');
// 休息剩余时间规则自检：node rules/rest-remaining.test.js
const assert = require('assert');
const { restLabel } = require('./rest-remaining.js');

assert.strictEqual(restLabel(65), '1:05');
assert.strictEqual(restLabel(60), '1:00');
assert.strictEqual(restLabel(0), '0:00');
assert.strictEqual(restLabel(9), '0:09');
assert.strictEqual(restLabel(125), '2:05');

console.done('rest-remaining.test.js');
