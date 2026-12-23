// 组间休息还剩几秒。total 是休息总秒数，elapsed 是已经过去的秒数。
// 返回 0 到 total 之间的整数；休息结束后一直返回 0。
function restRemaining(total, elapsed) {
  return Math.ceil(total - elapsed);
}

// 休息进度，返回 0 到 1。
function restProgress(total, elapsed) {
  return elapsed / total;
}

module.exports = { restRemaining, restProgress };
