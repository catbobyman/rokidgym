// 平台接口：把一句话交给大模型，让它从给的工具里挑一个调用。全项目只有 platform/ 下的文件调用大模型。
// 模型只挑，不执行：平台只发 toolcall 事件（functionName、arguments），做不做、怎么做是软件的事（docs/adr/0006）。
// 2026-12-09 在 Studio 模拟器里实测：LanguageModel 是全局对象；一句话约 2 秒；这里的用法一次只发一个调用。
// 平台没有超时，这里自己加。一句话一个会话，问完就销毁，不留上下文。
const TIMEOUT_MS = 8000;

export const canAsk = () => typeof LanguageModel !== 'undefined';

// system 系统提示；text 用户的话；tools 工具表（name / description / parameters）。
// 返回 { call, text, err }：call 是模型挑的第一个调用 { name, args }，没挑就是 null；text 是它没调用工具时回的那句话（调了工具时是空的）；
// err 是出了什么事（没有模型、出错、超时），没事是空串
export async function pickCall(system, text, tools, timeoutMs = TIMEOUT_MS) {
  if (!canAsk()) return { call: null, err: '没有模型' };
  const calls = [];
  let session = null, timer = null, err = '', said = '';
  const work = (async () => {
    session = await LanguageModel.create({
      initialPrompts: [{ role: 'system', content: system }],
      tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
    });
    session.addEventListener('toolcall', (event) => {
      let args = event.arguments;
      if (typeof args === 'string') { try { args = JSON.parse(args); } catch (e) { args = {}; } }
      calls.push({ name: event.functionName, args: args && typeof args === 'object' ? args : {} });
    });
    said = await session.prompt(text);
  })().catch((e) => { err = String((e && e.message) || e); });
  await Promise.race([work, new Promise((resolve) => { timer = setTimeout(() => { err = err || '超时'; resolve(); }, timeoutMs); })]);
  clearTimeout(timer);
  try { if (session) session.destroy(); } catch (e) { /* 已经销毁过 */ }
  const call = err ? null : calls[0] || null;
  return { call, text: err || call || typeof said !== 'string' ? '' : said, err };
}
