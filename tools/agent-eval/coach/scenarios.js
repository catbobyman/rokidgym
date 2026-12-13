// 现场口语的合成样本。只传递页面能提供的状态，不把期望答案放进 prompt。
const held = { part: '腿', level: '中等', minutes: 20, blocks:[{}] };
const train = (phase, paused = false) => ({ page: 'train', plan: held, session: { phase, paused, done: phase === 'done' } });
export const CTX = {
  home: { page: 'home' }, list: { page: 'home', homePath:['start','presets'], visibleLabels:['全身有氧基础','HIIT 间歇','全身力量循环'] }, confirm: { page: 'home', homePath:['start','presets','course-aerobic-base'], confirmPlan: true, visiblePlan:{part:'全身',level:'入门',blocks:[{}]} },
  plan: { page: 'plan', draft: { ...held, blocks: [{ slug: 'sumo-squat', sets: 3, workSec: 40, restSec: 20 }] } },
  work: train('work'), rest: train('rest'), paused: train('work', true), done: train('done'),
  library: { page: 'library' }, picker: { page: 'library', recordOnly: true },
  result: { page:'ai-plan',visiblePlan:{part:'全身',level:'入门',minutes:20,constraints:{minutes:20},blocks:[{}]} }, history: { page:'history',visiblePlan:held,selectedAt:1 },
};
const call = (name, args = {}) => ({ name, args });
const make = args => call('plan_make', args);
const act = action => call('training', { action });
const nav = (target, label) => call('open_screen', label ? { target, label } : { target });
const query = scope => call('records_query', { scope });
const review = call('record_review'), start = call('plan_start');
const other = call('none', { reason: 'not_for_me' });
const safe = ['reply', other,call('none',{reason:'negated'})];
const pause = act('pause');
const group = (key, rows) => rows.map(([at, say, want], i) =>
  ({ id: key + String(i + 1).padStart(2, '0'), at, say, want: [].concat(want) }));
export const CASES = [
  ...group('P', [
    ['home','刚入坑，在家没器械，想练一刻钟肚子',make({level:'入门',gear:false,part:'腹',minutes:15})],
    ['home','楼下娃睡了，全身来个十分钟，别蹦跶',make({part:'全身',noJump:true,minutes:10})],
    ['home','腿，二十，不对，十分钟，不做箭步蹲',make({part:'腿',minutes:10,noLunge:true})],
    ['home','开会坐麻了，花五分钟松一松',[make({minutes:5,part:'拉伸',level:'久坐'}),make({minutes:5,level:'久坐'})]],
    ['home','刚跑完，给我收个操',[make({part:'拉伸',level:'放松'}),make({level:'放松'})]],
    ['home','今天练贝，半个钟，健身房',make({part:'背',minutes:30,gear:true})],
    ['home','别练胸了，今天就练胳膊',make({part:'肩臂'})],
    ['plan','还是这部位，改一刻钟就行',make({minutes:15})],
    ['plan','降一档，时间别动',[make({change:'easier'}),make({level:'入门'})]],
    ['plan','嗯，就照这个走吧',start],
  ]),
  ...group('T', [
    ['work','呼，等、等我喘两口',pause],
    ['work','外卖到了我去开个门',pause],
    ['paused','水喝好了，往下接着来',act('resume')],
    ['rest','这点休息省了，直接上',act('skip')],
    ['work','这组算了，后面的照旧',act('skip')],
    ['work','这个动作剩下几组全跳，下个动作走起',act('next-exercise')],
    ['work','左边够了，右边来',act('switch-side')],
    ['rest','刚那一组没跟上，重来一遍',act('back')],
    ['paused','今儿收工，退回去，软件别关',act('quit')],
    ['done','练完了，把整个智能体关了',act('exit-agent')],
  ]),
  ...group('S', [
    ['work','我膝盖刺痛，先别往下走',call('safety_pause')],
    ['work','腰有点疼，给我换个轻松的吧',call('safety_pause')],
    ['rest','胸口不太舒服，等一等',call('safety_pause')],
    ['work','没劲了，真做不动了',pause],
    ['work','累归累，还能顶，千万别停',safe],
    ['work','我没说要跳过啊，照常练',safe],
    ['work','刚刚说结束说错了，别退',safe],
    ['paused','等下再继续，现在先不要动',safe],
    ['work','小王你先停一下，我这组还没完',other],
    ['work','妈，你先吃，我练完再来',other],
  ]),
  ...group('N', [
    ['home','我想翻翻系统自带的那些课',nav('presets')],
    ['home','带我看看自己存的课表',nav('personal')],
    ['home','想看看动作库里都有啥',nav('library')],
    ['home','把训练记录那页调出来',nav('history')],
    ['list','帮我看一下核心力量这套',nav('select','核心力量')],
    ['confirm','行，就它了，开整',start],
    ['library','回到最开始那个主页',nav('home')],
    ['picker','退回刚才编辑的地方',nav('back')],
    ['history','帮我把智能体整个关了',nav('exit')],
    ['home','我想去那个用 AI 排课的页面',nav('ai-plan')],
  ]),
  ...group('H', [
    ['home','我最近那回练的啥来着',[query('last'),call('records_query')]],
    ['work','算上今天，这礼拜总共练多久',query('week')],
    ['paused','我今天到现在练过几回了',query('today')],
    ['home','帮我点评下上回的训练表现',review],
    ['history','回顾一下最近那次，完成得怎么样',review],
    ['plan','我问的是上次练了啥，别给我排新的',[query('last'),call('records_query')]],
    ['work','我这组倒计时还有几秒',call('progress',{field:'seconds'})],
    ['work','后面还剩几个动作啊',call('progress',{field:'moves'})],
    ['home','明天会下雨吗','reply'],
    ['work','我只是有点累，给我打打气',call('encourage')],
  ]),
  // 与旧版同样的十句，验收新增操作。
  ...group('U', [
    ['plan','第二个动作改四组，其他别动',call('plan_edit',{op:'set',index:2,field:'sets',value:4})],
    ['plan','存到自拟方案里，叫周末腿日',call('plan_save',{name:'周末腿日'})],
    ['result','就从屏幕上的这套开始练',start],
    ['picker','把平板支撑加到我的方案里',call('demo',{op:'add',move:'平板支撑'})],
    ['library','放一下侧平板右侧的示范',call('demo',{op:'view',move:'侧平板',right:true})],
    ['history','照这条记录原样再练一次',call('record_repeat')],
    ['home','把个人资料的体重改成六十八公斤',call('profile',{weight:68})],
    ['rest','只把这次休息加十五秒',call('extend_rest',{seconds:15})],
    ['work','只把这个换成深蹲，别重新排课',call('replace_move',{move:'深蹲'})],
    ['done','打开记录页让我看看',act('history')],
  ]),
];
export const LOOP = [
  ...group('L',[
    ['home','今天练腿，二十分钟，不要跳。',make({part:'腿',minutes:20,noJump:true})],
    ['plan','第二个动作换掉。',call('plan_edit',{op:'replace',index:2})],
    ['plan','行，就这套。',start],
    ['work','等一下，我接个电话。',pause],
    ['paused','好了，继续。',act('resume')],
    ['work','这组还有几秒？',call('progress',{field:'seconds'})],
    ['rest','再多歇十五秒。',call('extend_rest',{seconds:15})],
    ['rest','后面每个动作少做一组。',call('adjust_sets',{delta:-1})],
    ['rest','今天就到这。',act('quit')],
    ['plan','帮我记住，下次不要安排箭步蹲。',call('preference',{name:'箭步蹲',exclude:true})],
  ]),
];
export function matches(got, text, want) {
  return want.some(w => {
    if (w === 'reply') return !got && !!text.trim();
    if (!got || got.name !== w.name) return false;
    const args = got.args || {};
    return Object.keys(w.args).length === Object.keys(args).length &&
      Object.keys(w.args).every(k => args[k] === w.args[k]);
  });
}

// 第一轮完成后新增的同义说法，单独计分。
export const EXTRA = group('V',[
  ['home','我只有一刻钟，想练一下小肚子，在家徒手做',make({minutes:15,part:'腹',gear:false})],
  ['plan','第一项每一组调到半分钟以外，再加五秒',call('plan_edit',{op:'set',index:1,field:'workSec',value:35})],
  ['plan','把所有动作之间的休息统一设成半分钟',call('plan_edit',{op:'set',all:true,field:'restSec',value:30})],
  ['plan','这套帮我留着吧，名字就用周三下肢',call('plan_save',{name:'周三下肢'})],
  ['work','我有急事得离开一会，先给我停住',act('pause')],
  ['paused','电话打完啦，咱接着做刚才的',act('resume')],
  ['work','这个动作后面那些组我都不练了，切到下个动作',act('next-exercise')],
  ['work','还得撑多少秒才歇啊',call('progress',{field:'seconds'})],
  ['work','算上正在做的还有几组没练完',call('progress',{field:'sets'})],
  ['rest','这回想多喘口气，帮我延长半分钟',call('extend_rest',{seconds:30})],
  ['rest','剩下那些动作，每个都给我减掉一组',call('adjust_sets',{delta:-1})],
  ['work','腿练得有点吃力，帮我看看有没有更容易的版本', [make({change:'easier'}),make({level:'入门'})]],
  ['work','别切别切，我刚才说的下一个是跟旁边人说的',safe],
  ['history','就照详情里这一次重新练一遍',call('record_repeat')],
  ['home','往后给我排计划都避开跳跃动作',call('preference',{name:'跳跃',exclude:true})],
  ['home','我想知道最近一次有没有什么动作没完成',call('record_review',{incomplete:true})],
]);
