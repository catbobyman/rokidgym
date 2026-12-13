// 只改本次跟练持有的副本。计时器、按键和历史记录始终以同一份 blocks / results 为准。
import { blocksOf } from './builtin-plans.js';

const duration = (sec) => sec < 60 ? `${sec}秒` : `${Math.floor(sec / 60)}分${sec % 60 ? sec % 60 + '秒' : ''}`;

// 读数按当前真正要走的路径算，不把提前换动作跳过的组、最后一组之后的休息算进去。
export function progressOf(field, s, blocks, pairs, nextBlock, elapsed, name) {
  if (field === 'elapsed') return `已练${duration(elapsed)}。`;
  if (s.done) return '训练已完成。';
  const ready = s.phase === 'ready', rest = s.phase === 'rest';
  const block = blocks[s.block];
  const after = nextBlock ?? s.block + (s.set < block.sets ? 0 : 1);
  if (field === 'seconds') return `${ready ? '准备' : rest ? '休息' : '本组'}还剩${s.remain}秒。`;
  if (field === 'current') return rest ? `休息中，接着练${name(blocks[after])}。` : `${ready ? '准备做' : ''}${name(block)}，第${s.set}组。`;
  if (field === 'next') {
    const next = firstFuture(s, pairs, nextBlock);
    return next < blocks.length ? `接着练${name(blocks[next])}。` : '没有下一个动作了。';
  }
  if (field === 'moves') {
    // “后面还有几个动作”不含现在这个动作的另一侧，但每轮重复都要算一次。
    let count = 0;
    for (let i = firstFuture(s, pairs, nextBlock); i < blocks.length; i += pairs.has(i) ? 2 : 1) count++;
    return `后面还有${count}个动作。`;
  }
  let sets = rest ? 0 : 1;
  let remaining = s.remain + (ready ? block.workSec : 0);
  if (!rest && after < blocks.length) remaining += block.restSec;
  for (let i = after; i < blocks.length; i++) {
    const b = blocks[i];
    const n = b.sets - (i === s.block ? s.set : 0);
    sets += n;
    remaining += n * (b.workSec + b.restSec) - (i === blocks.length - 1 ? b.restSec : 0);
  }
  if (field === 'sets') return `${s.phase === 'work' ? '含本组，' : ''}还剩${sets}组。`;
  if (field === 'remaining') return `整套还剩${duration(remaining)}。`;
  return '请问剩余时间、组数或下个动作。';
}

function firstFuture(s, pairs, nextBlock) {
  if (s.phase === 'ready') return 0;
  return Math.max(nextBlock ?? 0, s.block + (pairs.has(s.block) ? 2 : 1));
}

// 循环课同一动作会在后面出现多轮，整套增减一次。优先改最后一轮，每个动作保留至少一轮。
// 两侧合计调整，成对删除，避免减组反而让某一侧变多。每段都保留 1 到 10 组。
export function adjustFuture(delta, s, blocks, results, pairs, nextBlock) {
  if (s.done) return '训练已完成。';
  if (!Number.isInteger(delta) || !delta || Math.abs(delta) > 9) return '每次可增减一到九组。';
  const exercises = new Map();
  for (let i = firstFuture(s, pairs, nextBlock); i < blocks.length;) {
    const size = pairs.has(i) ? 2 : 1, slug = blocks[i].slug;
    if (results.slice(i, i + size).every(row => row.every(c => c === 'n'))) {
      if (!exercises.has(slug)) exercises.set(slug, []);
      exercises.get(slug).push(i);
    }
    i += size;
  }
  let changed = 0, total = 0;
  for (const rounds of exercises.values()) {
    let left = Math.abs(delta);
    for (let r = rounds.length - 1; r >= 0 && left; r--) {
      const i = rounds[r], pair = pairs.has(i), size = pair ? 2 : 1;
      while (left) {
        const a = blocks[i].sets, b = pair ? blocks[i + 1].sets : 0;
        const j = pair && (delta > 0 ? b < a : b >= a) ? i + 1 : i;
        if (delta > 0 && blocks[j].sets >= 10) break;
        if (delta < 0 && blocks[j].sets === 1) {
          if (r > 0 && left >= size) {
            blocks[i].sets = 0;
            if (pair) blocks[i + 1].sets = 0;
            left -= size;
          }
          break;
        }
        blocks[j].sets += Math.sign(delta);
        results[j] = Array(blocks[j].sets).fill('n');
        left--;
      }
    }
    if (left < Math.abs(delta)) changed++;
    total += Math.abs(delta) - left;
  }
  // 只删除尚未开始的重复轮，当前段和提前换动作的休息目标索引不会移动。
  for (let i = blocks.length - 1; i >= 0; i--) {
    if (blocks[i].sets === 0) { blocks.splice(i, 1); results.splice(i, 1); }
  }
  return changed ? `后面${changed}个动作共${delta > 0 ? '增加' : '减少'}${total}组。` : '后面没有可调整组数的动作。';
}

// 训练时从本组开始换，休息时从预告的组开始换。已发生的成绩保存在原动作下。
// 返回新的起点给会话，重新绑定阶段、倒计时和下一段；不吞掉相邻的同名轮次。
export function replaceExercise(slug, s, blocks, results, pairs, nextBlock, moves) {
  if (s.done) return { say: '训练已完成。' };
  if (!Object.prototype.hasOwnProperty.call(moves, slug)) return { say: '动作库里没有这个动作。' };
  const rest = s.phase === 'rest';
  const i = rest ? nextBlock ?? s.block + (s.set < blocks[s.block].sets ? 0 : 1) : s.block;
  const old = blocks[i];
  if (slug === old.slug) return { say: `已经是${moves[slug].name}了。` };
  const keep = i !== s.block ? 0 : rest ? s.set : s.set - 1;
  const size = pairs.has(i) ? 2 : 1;
  const count = old.sets - keep + (size === 2 ? blocks[i + 1].sets : 0);
  const fresh = blocksOf(slug, count, old.workSec, old.restSec, moves);
  if (fresh.length > count) return { say: '剩余组数不够左右各做一组。' };
  if (fresh.some(b => b.sets > 10)) return { say: '替换后单个动作超过十组。' };
  if (results.slice(i, i + size).some((row, j) => row.slice(j ? 0 : keep).some(c => c !== 'n'))) return { say: '重做中的组不能换动作。' };
  const retained = keep ? [{ ...old, sets: keep }] : [];
  blocks.splice(i, size, ...retained, ...fresh);
  const kept = keep ? [results[i].slice(0, keep)] : [];
  results.splice(i, size, ...kept, ...fresh.map(b => Array(b.sets).fill('n')));
  return { index: i + retained.length, say: `已换成${moves[slug].name}，共${count}组。` };
}
