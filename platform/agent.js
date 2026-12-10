// 平台接口：对话这条路的接线（docs/adr/0006）。被叫醒 → 听一句 → 模型挑一个调用 → 软件校验、执行 → 效果落地。
// 这里只把几样平台能力（听、问模型、说、存）和规则（rules/tools.js、rules/commands.js）串起来，不做判断：
// 能调哪些工具、调用合不合法、该不该做、说什么，都是规则定的。
// 效果里存偏好记忆、放草稿、念那句话在这里做；去哪一页、对跟练会话做什么，交回给页面（跳转留在页面里，会话在跟练页手上）。
import { listenOnce } from './listen.js';
import { pickCall } from './model.js';
import { speak } from './speech.js';
import { loadMemory, loadRecords, saveMemory } from './storage.js';
import { currentDraft, setCurrentDraft } from './appstate.js';
import { instructions, toolSpecs, checkCall } from '../rules/tools.js';
import { run, replyOf, SAY } from '../rules/commands.js';

let busy = false;                                        // 一次只办一句；上一句还没办完时再叫醒，不理

// 页面的 onVoiceWakeup 里调。
//   event  叫醒事件。拦下宿主的默认动作：这句话是说给本智能体的
//   where  () => { page, session }：现在在哪一页；跟练页另给会话的状态。执行前会再问一次，因为等模型的那两秒里状态可能变了
//   apply  (effect) => {}：页面落地 goto 和 session 这两种效果
//   listening  可选：跟练提示在收音开始和结束时让出声音
export function hear(event, where, apply, listening) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
  if (busy) return;
  busy = true;
  let muted = !!listening;
  if (muted) listening(true);
  const unmute = () => { if (muted) { muted = false; listening(false); } };
  const done = (say) => { unmute(); busy = false; if (say) speak(say); };
  const ctx = () => Object.assign({ memory: loadMemory(), records: loadRecords(), now: Date.now(), draft: currentDraft() }, where());
  const started = listenOnce(async (text) => {
    unmute();
    console.log('对话 听到：' + text);
    const asked = ctx();
    const { call, text: said, err } = await pickCall(instructions(asked), text, toolSpecs(asked));
    if (err) { console.log('对话 模型出错：' + err); done(SAY.offline); return; }
    if (!call && replyOf(said)) { console.log('对话 回答：' + replyOf(said)); done(replyOf(said)); return; }   // 没调用工具、回了一句话：他在闲聊，念给他
    const now = ctx();
    const checked = checkCall(call, now);
    console.log('对话 调用：' + JSON.stringify(call) + '　校验后：' + JSON.stringify(checked));
    if (!checked) { done(SAY.unheard); return; }
    const res = run(checked, now);
    console.log('对话 结果：' + JSON.stringify({ ok: res.ok, say: res.say, effects: res.effects.map((e) => e.type) }));
    for (const e of res.effects) {
      if (e.type === 'saveMemory') saveMemory(e.memory);
      else if (e.type === 'setDraft') setCurrentDraft(e.draft);
      else { try { apply(e); } catch (error) { console.log('对话 落地出错：' + String((error && error.message) || error)); } }
    }
    done(res.ok ? res.say : res.say || SAY.cannot);
  }, (why) => { console.log('对话 没听到：' + why); done(''); });
  if (!started) { console.log('对话 开不了语音识别'); done(''); }
}
