// 平台接口：模型只挑工具，不执行（docs/adr/0006）。一句话用一个会话，答完、取消或超时就销毁。
const TIMEOUT_MS = 8000;
export const canAsk = () => typeof LanguageModel !== 'undefined';

// result 解析为 { call, text, err }；cancel() 丢弃结果并释放会话。
export function pickCall(system, text, tools, timeoutMs = TIMEOUT_MS) {
  let session, timer, resolve;
  let settled = false, call = null;
  const result = new Promise((done) => { resolve = done; });
  const destroy = () => {
    const old = session;
    session = null;
    if (old) { try { old.destroy(); } catch (_) { /* 宿主可能已销毁会话 */ } }
  };
  const finish = (err, said) => {
    if (settled) return;
    settled = true;
    if (timer !== undefined) clearTimeout(timer);        // Ink 0.20.1 的 clearTimeout 不收 undefined（没有模型时还没设过定时器）
    destroy();
    resolve({ call: err ? null : call, text: err || call || typeof said !== 'string' ? '' : said, err });
  };
  if (!canAsk()) finish('没有模型');
  else {
    timer = setTimeout(() => finish('超时'), timeoutMs);
    (async () => {
      try {
        session = await LanguageModel.create({
          initialPrompts: [{ role: 'system', content: system }],
          tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
        });
        if (settled) { destroy(); return; }
        session.addEventListener('toolcall', (event) => {
          if (settled || call) return;
          let args = event.arguments;
          if (typeof args === 'string') { try { args = JSON.parse(args); } catch (_) { args = {}; } }
          call = { name: event.functionName, args: args && typeof args === 'object' ? args : {} };
        });
        finish('', await session.prompt(text));
      } catch (_) { finish('模型出错'); }
    })();
  }
  return { result, cancel: () => finish('取消') };
}
