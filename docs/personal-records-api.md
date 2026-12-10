# 个人训练记录接口与验收

本版基于 main 的既有 Agent 链路合并。只新增历史查询、单次复盘；记录写入、热量估算、历史页面的列表和“再练一次”沿用现有实现。旧副本的 `executeAgentAction('records'/'review')`、独立语音测试页和关键词识别不用于本版。

## 1. 给谁调用

所有页面在收到 `onVoiceWakeup` 后使用 `platform/agent.js` 的 `hear`。模型从 `rules/tools.js` 选择工具，软件通过 `rules/commands.js` 的 `run` 校验并执行。历史数字与播报由本地规则生成，不经过模型自由编写。

历史工具在首页、AI 排课、方案页、跟练、动作库、训练记录页均可用。在选动作模式下只开放历史只读工具和 `none`，避免替换正在编辑的草稿。查询只播报、不跳页、不暂停训练。跟练中的提示音与历史播报在真机上的听感需要设备验证。

## 2. 页面或其他应用内调用方

```js
import { executePersonalRecordAction } from '../../platform/personal-records.js';

const week = executePersonalRecordAction('records_query', { scope: 'week' });
const latest = executePersonalRecordAction('record_review');
const chosen = executePersonalRecordAction('record_review', { at: 1796864400000 });
if (week.status === 'success') {
  console.log(week.data.count, week.data.seconds);
} else {
  console.log(week.message);
}
```

这是同步 JavaScript 函数，无需 await；只在应用内使用，不是 HTTP API。入口读取当前本机 `records`，没有远端账号同步。底层纯函数为 `rules/personal-records.js` 的 `executeRecordAction(action, input, { records, now })`，便于在其他调用层注入记录和当前时间。页面不要自行再算一套统计口径。

返回 `{ status: 'success', data }`，或 `{ status: 'unavailable' | 'error', message }`。`unavailable` 表示无有效记录，`error` 表示参数非法。缺省查询范围为 `last`；显式传入非法范围会报错。

## 3. Agent 工具参数

| 工具 | 参数 | 示例话术 |
| --- | --- | --- |
| `records_query` | `scope?: 'last' \| 'today' \| 'week'`，缺省 last | 上次练了什么／今天练了几次／本周练了多久 |
| `record_review` | `at?: number`，不传取最近一次 | 复盘上次训练／回顾最近一次训练 |

Agent 使用 `{ name, args }`，例如 `run({ name: 'records_query', args: { scope: 'week' } }, ctx)`。`ctx.records` 由既有 `platform/agent.js` 读取，`ctx.now` 为当前 Unix 毫秒。成功返回 `{ ok: true, say, effects: [], data }`，失败返回 `{ ok: false, say, effects: [] }`。`data` 与应用内接口成功返回的 data 相同。当前平台只把 `say` 播报；调用方要显示详情可以读取结构化 data。

`at` 从查询结果 `records[].at` 取得，是开练时刻的 Unix 毫秒，不是日期文本或数组序号。指定时间不存在时说明找不到，不替换成最新一条。当前语音没有“上一条／下一条”的多轮选记录流程；界面同学可将选中的记录时间直接传给接口。

## 4. 查询返回字段

```js
{
  scope: 'week',
  count: 2,
  seconds: 180,
  finished: 1,
  parts: { '胸': 5 },
  kcal: 8,
  kcalKnownCount: 1,
  records: [/* 匹配的记录快照，按开练时间升序 */]
}
```

`count` 包含未练到最后的有效训练记录；`seconds` 为实际用时；`finished` 为走到最后一组的记录数，不代表全部组都做满。`parts` 只累计做满组，不按方案名称判断部位。

`kcal` 只合计记录中已有的有效热量值，全部缺失时为 null；`kcalKnownCount` 是具有热量值的记录数。小于 count 时表示部分记录缺失，不能把这个小计称为全部消耗。旧记录不按今天的体重或 MET 重新估算。记录中如有 `profile`、`met`、`equipment` 等快照字段会保留。

`today` 按设备本地时区当天 00:00 至当前；`week` 按本地日历周一 00:00 至当前，包含夏令时边界处理；按开练时间归属，不把跨午夜训练拆分。最多保留最近 50 条，因此不是无限期的历史账本。未来时间和结构损坏的记录被过滤。返回 records 为副本，调用方修改不会改变存储。

## 5. 复盘返回字段

```js
{
  at: 1796864400000,
  planName: '胸部训练',
  seconds: 90,
  finished: true,
  kcal: 8, // 旧记录未知时为 null
  sets: { full: 3, total: 3 },
  incomplete: [],
  notDone: [],
  comparison: {
    previousAt: 1796778000000,
    fullSetsDelta: 1,
    secondsDelta: 0
  }
}
```

`incomplete` 是包含未做满组（p）的动作名，`notDone` 是包含未做组（n）的动作名；它们不等同于主动跳过。`comparison` 为同方案 ID 的上一条有效记录，没有则为 null。差值是本次减上次，仅描述事实；同 ID 方案可能编辑过，不能将差值解释为体能提升或下降。

## 6. 数据写入责任

跟练页通过 `makeRecord` 和 `saveRecord` 写入事实：`{ at, seconds, finished, plan, results, profile?, kcal? }`。plan 保存方案与动作快照，results 与动作段一一对应，每组一字：f 做满、p 未做满、n 未做。一组都未结束不会生成记录；同一开练时刻的更新覆盖原记录，不增加次数。现有跟练过程可能持续保存进行中的记录，因此查询表示“已保存的训练”，不保证每次均已结束。

Agent 历史接口没有新增、修改或删除记录的能力。个人资料修改、长期偏好、排课和训练控制属于其他模块。

## 7. 自动测试与人工验收

运行 `npm test`。新增规则测试覆盖今天／本周／夏令时、未来和损坏数据、旧记录缺热量、指定记录、同方案比较；平台测试验证读取本机数据；Agent 链路测试使用实际会话产生的记录，验证各页面到固定播报的链路与无副作用。模型调用由测试桩提供，不能代替真实模型识别和设备音频验证。

AIUI Studio 本地导入本仓库整个目录，使用已有语音助手／唤醒测试入口，依次验证：

1. 尚无记录时说“今天练了几次”，应说明没有训练记录，不编数字。
2. 完成一次训练，或至少结束一组后退出，打开训练记录确认生成一条。说“上次练了什么”，名称、用时、做满组数应与记录一致。
3. 说“今天练了几次”“本周练了多久”，核对次数和累计用时。
4. 说“复盘上次训练”，核对做满组、计划总组和用时；有热量值才播报；有前次同方案记录时播报组数差。
5. 在首页、方案页、动作库、训练记录页问同一个历史问题，数据应一致。选动作时也可查询，草稿不能改变。
6. 训练中查询历史后，计时、暂停状态、当前方案应继续保持原状。历史查询不会暂停；留意真机上训练口令与查询播报的听感。
7. 关闭再打开项目后重查，已保存记录仍在。若 Studio 重导入清掉本机存储，需要在同一次安装中重新生成记录。

本轮已完成自动测试；上述真实模型、模拟器与真机验收由设备测试完成后记录结果。
