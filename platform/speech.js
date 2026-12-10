// 平台接口：让眼镜说话、停。全项目只有 platform/ 下的文件调用语音合成。
// immediate 为真时插到队首先播（读数用），否则排在队尾（预告用）。
// 环境里没有语音合成（比如某些模拟器）时什么都不做：语音是增强，不能让它一抛错就把倒计时卡住。
const available = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

export function speak(text, immediate) {
  if (!available()) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  u.rate = 1.3;
  speechSynthesis.speak(u, immediate ? 'immediate' : 'enqueue');
}

export function stop() {
  if (available() && typeof speechSynthesis.cancel === 'function') speechSynthesis.cancel();
}

const CLIPS = { 3: 'three', 2: 'two', 1: 'one', '开始': 'start' };
const quietly = (fn) => { try { fn(); } catch (_) { /* 音频失败时画面继续计时 */ } };

// 跟练不使用助手的共享播报队列。新段落进来时，旧音频、迟到的合成结果都作废。
export function createTrainingSpeech() {
  let current = null;
  function clear() {
    const previous = current;
    current = null;
    if (!previous) return;
    quietly(() => previous.task?.abort());
    quietly(() => previous.player?.stop());
    quietly(() => previous.player?.destroy());
  }

  function play(events) {
    clear();
    const started = Date.now();
    const next = (i) => {
      const e = events[i];
      if (!e || !e.text) return;
      const clip = (e.type === 'count' || e.type === 'start') && CLIPS[e.text];
      const request = { player: null, task: null };
      const fresh = () => current === request && Date.now() - started < (clip ? 650 : 2200);
      const end = () => {
        if (current !== request) return;
        clear();
        next(i + 1);
      };
      current = request;
      if (clip && typeof AudioPlayer === 'function') {
        try {
          const p = request.player = new AudioPlayer();
          p.onCanplay(() => { if (fresh()) quietly(() => p.play()); else end(); });
          p.onEnded(end);
          p.onError(end);
          p.src = `/assets/training-voice/${clip}.ogg`;
        } catch (_) { end(); }
        return;
      }
      if (!available() || typeof speechSynthesis.synthesize !== 'function' || typeof SpeechAudioPlayer !== 'function') { end(); return; }
      (async () => {
        const u = new SpeechSynthesisUtterance(e.text);
        u.lang = 'zh-CN';
        u.rate = 1.3;
        const task = await speechSynthesis.synthesize(u);
        request.task = task;
        if (!fresh()) { quietly(() => task.abort()); end(); return; }
        const p = request.player = new SpeechAudioPlayer(task);
        p.audioPlayer.onEnded(end);
        p.audioPlayer.onError(end);
        p.play();
      })().catch(end);
    };
    next(0);
  }
  return { play, stop: clear };
}
