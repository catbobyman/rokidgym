// 在电脑上跑评测句表：node tools/agent-eval/run.mjs [模型名，默认 haiku] [只跑含这几个字的句子]
// 把系统提示（rules/tools.js 的 instructions）、现在能用的工具、用户的一句话交给本机的 claude 命令行，让它挑一个调用，和期望的比。
// 这是代理模型：它回答的是「工具的说明和参数写得清不清楚」，不是「眼镜上的模型听不听得懂」。后一个问题要在模拟器里用探测页（tools/agent-probe）问。
// 命令行没有「自定义工具」这个口子，所以让模型把调用写成一行 JSON；平台上是真的 toolcall 事件，形式不同，挑哪个、填什么是一回事。
// 失败的句子用来改工具的说明文字（rules/tools.js 的 description），不往代码里加认话的规则。
import { execFile } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { instructions, toolSpecs, checkCall } from '../../rules/tools.js';
import { CASES, CTX, REPLY, passes } from './cases.js';

const MODEL = process.argv[2] || 'haiku';
const ONLY = process.argv[3] || '';
const PARALLEL = 6;
const cwd = mkdtempSync(join(tmpdir(), 'agent-eval-'));            // 换个空目录跑：不让它读到这个仓库的工程约定

const FORMAT = [
  '',
  '可用的工具（JSON）：',
  '%TOOLS%',
  '',
  '输出格式：只输出一行 JSON，不要别的字、不要代码块。',
  '调用工具写 {"name":"工具名","args":{…}}；不调用工具、用文字回答写 {"name":null,"text":"你回的那句话"}。',
].join('\n');

function ask(c) {
  const ctx = CTX[c.at];
  const system = instructions(ctx) + FORMAT.replace('%TOOLS%', JSON.stringify(toolSpecs(ctx)));
  return new Promise((resolve) => {
    const started = Date.now();
    const child = execFile('claude', ['-p', '--model', MODEL, '--tools', '', '--setting-sources', '', '--system-prompt', system],
      { cwd, timeout: 90000, maxBuffer: 1 << 20 }, (err, stdout) => resolve({ text: String(stdout || '').trim(), err: err ? String(err.message).split('\n')[0] : '', ms: Date.now() - started }));
    child.stdin.end(c.say);
  });
}

// 模型写的那一行 → 调用。没写出一行认得的 JSON 算坏掉（bad），和「它决定不调用」不是一回事
function parse(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return { bad: true };
  try {
    const v = JSON.parse(m[0]);
    return { call: v && typeof v.name === 'string' ? { name: v.name, args: v.args && typeof v.args === 'object' ? v.args : {} } : null, said: v && typeof v.text === 'string' ? v.text : '' };
  } catch (e) { return { bad: true }; }
}

const show = (call) => (call === REPLY ? '文字回答' : call ? `${call.name}${JSON.stringify(call.args || {})}` : '不调用');
const wantText = (want) => (Array.isArray(want) ? want.map(show).join(' 或 ') : show(want));

const todo = CASES.filter((c) => c.say.indexOf(ONLY) >= 0);
const results = new Array(todo.length);
let next = 0;
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  while (next < todo.length) {
    const i = next++, c = todo[i];
    const r = await ask(c), p = parse(r.text);
    // 两个都记：模型原样给的对不对（raw），过了软件的校验以后对不对（checked）。后一个才是用户实际碰到的
    const checked = p.bad ? null : checkCall(p.call, CTX[c.at]);
    results[i] = { c, r, bad: !!p.bad, raw: p.bad ? null : p.call, checked, said: p.said || '', rawOk: !p.bad && passes(p.call, c.want, p.said), ok: !p.bad && passes(checked, c.want, p.said) };
    process.stdout.write(results[i].ok ? '.' : 'x');
  }
}));

console.log('\n');
const failed = results.filter((x) => !x.ok);
for (const x of failed) {
  console.log(`✗ [${x.c.at}] 「${x.c.say}」`);
  console.log(`    期望 ${wantText(x.c.want)}`);
  console.log(`    实际 ${x.bad ? '没写出 JSON：' + (x.r.text.slice(0, 120) || x.r.err) : show(x.raw) + (x.said ? ' 回「' + x.said + '」' : '')}${!x.bad && show(x.raw) !== show(x.checked) ? '  → 校验后 ' + show(x.checked) : ''}`);
}
const saved = results.filter((x) => x.ok && !x.rawOk);
for (const x of saved) console.log(`△ [${x.c.at}] 「${x.c.say}」 模型给的 ${show(x.raw)} 不对，被软件的校验纠成了 ${show(x.checked)}`);

const group = (name, list) => `${name} ${list.filter((x) => x.ok).length}/${list.length}`;
const ms = results.map((x) => x.r.ms).sort((a, b) => a - b);
const first = (x) => [].concat(x.c.want)[0];
const talk = results.filter((x) => !x.bad && !x.raw && x.said);
console.log('\n文字回答的 ' + talk.length + ' 句：');
for (const x of talk) console.log(`  [${x.c.at}] 「${x.c.say}」 → 「${x.said}」`);
console.log(`模型 ${MODEL}：通过 ${results.length - failed.length}/${results.length}`);
const named = (n) => results.filter((x) => first(x) && first(x) !== REPLY && first(x).name === n);
console.log([group('该调 plan_make', named('plan_make')), group('该调 training', named('training')), group('该调 plan_start', named('plan_start')),
  group('该用文字回答', results.filter((x) => first(x) === REPLY)), group('不办也不回', results.filter((x) => first(x) === null))].join('，'));
console.log(`每句用时（含命令行启动，不代表眼镜上的速度）：中位数 ${ms[Math.floor(ms.length / 2)]} 毫秒`);
process.exitCode = failed.length ? 1 : 0;
