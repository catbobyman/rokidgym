# Rokidgym (fitcoach)

Rokid Spatial Joy 2026 · AI 赛道参赛作品。预设训练方案 + 语音唤起，戴着眼镜跟着练，手不离垫。

## 功能

| 页面 | 内容 | 镜腿操作 |
|---|---|---|
| 首页 | 菜单：Rokidgym → 预设方案（系统方案 → 部位 → 难度，拉伸是场景 / 我的方案）、动作库、AI 排课、自己排 | 眼镜：滑动选择、单击进入（最后一层是开练）、双击回上一层，第一层双击退出智能体；手机：点哪行进哪行 |
| 跟练 | 动作名 / 组数 / 倒计时 / 要点 / 进度（纯文字行）+ 语音播报；示范小人在暂停时停住；休息时第一行分三种写法：换动作「下一个：…」、同一个动作再来一组「下一组：…」、单侧动作换边「换边：…」；单侧的动作左边、右边各做一段，口令提示换边，小人换镜像图 | 单击暂停/继续，双击退出；手机：点顶部的「▶暂停」「◀退出」 |
| AI 排课 | 一页三层：时长 / 部位 / 难度（拉伸是场景）/ 器械（下面一个「排课」按钮）→ 选一个值 → 排出来的方案（每行动作和组数，只给人看；下面一个「开练」按钮；放宽了有说明）。排课只按规则算，还没接模型和语音。默认条件取自偏好记忆（练过的时长和部位、手选的难度和器械）；训练中跳过的动作下次少出现 | 眼镜：一进页面选中在第一行，滑到最后到按钮；向前滑、向后滑选行，单击进入，双击回上一层，第一层双击回首页。手机：点行进入、点按钮触发 |
| 动作库 | 94 个动作（都有动画）：类别 → 动作 → 详情（小人加名字）；单侧的动作左边、右边各一行，右边是镜像图 | 眼镜：滑动选行、单击进入；详情里向前滑下一个、向后滑上一个，单击暂停 / 继续，双击回上一层。手机：点哪行进哪行；详情里点「上一个」「下一个」「暂停」「返回」，点小人也暂停 |
| 自己排 | 选动作 → 看总组数和时长 → 调组数／单组时长／组间休息 → 开练或保存到「我的方案」 | 选动作时单击加入或移除；调值时前后滑加减、单击确认、双击取消；保存要单独选「保存」 |

语音：动作预告、最后 5 秒读数、组间休息与下一动作预告，走 `platform/speech.js`。
出厂自带的「全身入门」有 3 个动作、共 6 组，约 5 分钟；「肩臂进阶」有 1 个动作，约 3 分钟。系统方案仍有 21 套。
个人方案存在本机，走 `platform/storage.js`。读取时略过已从动作库移除的动作，不显示没有剩余动作的方案；训练记录保留开练时的动作信息。

## 双输入（手机触屏 + 眼镜镜腿）

同一页面同时绑两套操作，谁在用就走谁的路，**不判断设备类型**（眼镜无触屏 → `bindtap` 不触发；手机无镜腿 → `onKeyUp` 不触发）：
- 手机：点哪一行进哪一行；点跟练页顶部的「▶暂停」「◀退出」。列表不用滚动，长了靠「‹ ›」翻页
- 眼镜：向前滑 = 下一项，向后滑 = 上一项，单击确认，双击返回；首页第一层的双击不拦，就是退出智能体。方向只由 `rules/input.js` 的 `dirOf()` 决定，要反过来只改那一个文件
- 手机没有滑动：列表比一屏长（超过 5 行）时，右上角有「‹ ›」，点一下翻一屏；眼镜用滑动就行。不判断设备
- 布局用 flex 自适应，眼镜 480×352 和手机尺寸都能正常显示

## AIUI CSS 注意（已踩的坑）

- `display: flex` **默认方向是 column**（与 Web 相反），横排必须显式写 `flex-direction: row`
- `<text>` 是行内元素，要 `text-align` 生效需 `display: block` 或写在父级 `<view>` 上
- `ink:for` 的列表项 **class 必须是固定字符串**（Studio 静态校验报 `LIST_ITEM_DYNAMIC_CLASS`）。选中态写成子元素：`<view class="row"><view class="row-inner" ink:if="{{sel === index}}">…</view><view class="row-dim" ink:if="{{sel !== index}}">…</view></view>`，边框和亮度都放在子元素上
- `font-variant-numeric`、`word-break`、`position: sticky` 不支持
- `calc()` 只支持两操作数 ± 且两侧有空格，不能混百分比和长度
- 弹性区写 `flex: 1; min-height: 0;`，一屏只留一个弹性带，其余写死高度
- CSS 自定义属性 `var()` 和带变量的 `calc()` 运行时不生效，动画数值写死

## 结构

完整的目录和调用规矩见 `docs/skeleton.md`。一句话：按性质分，`pages` 是界面，`rules` 是规则，`platform` 是平台接口，`data` 是数据。

```
pages/index/          首页：菜单的每一层「标题 + 几行」纯文字，选中行带 ▶
pages/train/          跟练页：三个固定位置（现在的事加操作 / 最大的倒计时 / 进度）
pages/ai-plan/        AI 排课页：一页三层（条件层 → 值层 → 结果层）
pages/plan/           手动排课页：草稿 → 动作参数 → 调值
pages/library/        动作库页：两层列表（类别 → 动作），进了动作是详情（小人加名字）；只放已经做好动画的动作
rules/menu.js        通用菜单机制：走到哪层、选中怎么移、按键、开窗（一屏 5 行，放了按钮的层 4 行）、列表下面的按钮、手机翻页（首页、动作库页和 AI 排课页共用）
rules/home.js        首页的规则：菜单每一层显示什么、每一行通向哪
rules/ai-plan.js     AI 排课页的规则：三层各显示什么、选了值怎样
rules/memory.js      偏好记忆的规则：六项（常用时长、练过什么、等级、器械、排除表、动作好感度），只存规则和计数
rules/planner.js     排课器：排课条件 → 一套方案，只按规则算（放宽顺序、弓步类都在这里）
rules/builtin-plans.js 内置方案的规则：按「部位 × 档位」从动作库派生 21 套（7 类 × 3 档，拉伸的三档是场景），组数和时长按档位定
rules/train-view.js  跟练页的规则：把会话快照翻译成四个状态要显示的字段
rules/library.js     动作库的规则：按部位、档位、器械、跳跃、排除项筛动作（findMoves）；动作库页每一层显示什么、详情显示什么（catalog / libraryLevel / libraryDetail）
rules/session.js      跟练会话，墙钟补算；trainKey 是跟练页的操作 → 动作
rules/plan-edit.js    手动排课草稿、调值、按键决策和保存/删除
rules/navigation.js   动作库网格导航
rules/input.js        镜腿方向约定（dirOf）
rules/*.test.js       规则的测试，放在被测的规则旁边
platform/storage.js   本机存储：个人方案、提示显示次数
platform/account.js   账号级存储（同步测试页在用，跨设备读取未实测）
platform/listen.js    听一句话（语音识别）
platform/model.js     把一句话交给大模型，让它从工具里挑一个调用
platform/agent.js     对话这条路的接线：被叫醒 → 听 → 模型挑调用 → 校验执行 → 效果落地（docs/adr/0006）
rules/tools.js        给模型的工具表：有哪些工具、什么状态下给哪些、调用怎么校验
rules/commands.js     一个调用怎么变成软件要做的事（返回要说的话和效果，不动手）
tools/agent-eval/     评测句表，和拿本机模型跑它的脚本（node tools/agent-eval/run.mjs）
tools/agent-probe/    单独导入 Studio 的探测工程：拿平台真的模型跑句表、测循环、测语音怎么进页面
platform/speech.js    让眼镜说话、停
platform/appstate.js  页面之间共享的状态：当前方案、草稿
data/moves.js         94 个动作（生成文件）：名称、部位、档位、发力要点、器械和跳跃两个标签；全部有动画（图名、一轮多长，单侧的另有右边的镜像图）
data/plans.js         部位、难度、场景的名单（全身在前；内置方案不在这里手写，由 rules/builtin-plans.js 派生）
tests/pages-structure.test.js  查页面结构、三条禁令
tests/flow.test.js    查页面之间的跳转流
tests/home-page.test.js  首页的页面测试：把页面的脚本段放到假的平台上真跑（按键、点按、跳转）
tests/ai-plan-page.test.js  AI 排课页的页面测试
tests/train-page.test.js   跟练页的页面测试：定时器只起一个、按键分发、记偏好记忆的三个时机
tests/library-page.test.js 动作库页的页面测试：按键、点按、上一个 / 下一个、暂停、手机翻页；外加核对数据和图对得上
tests/platform.test.js          查平台接口在假的平台上的行为
tests/page.js          把页面的脚本段抽出来加载，给页面测试用
tests/tap.js          测试兜底：断言失败以非 0 退出
assets/*.png          雪碧图，200×200/帧、透明底、32 帧单行（6400×200）：Mixamo 人物渲的，文件名 kf-*.png 和 mixamo-back-squat.png，和 data/moves.js 里的图名一一对应
assets/fonts/         像素字体 Fusion Pixel 12px（开源 OFL），裁剪到只含界面用到的字，约 60KB
tools/moves-final.json  动作清单（源文件，手改）：94 个动作的标识、名称、部位、档位、发力要点、器械、跳跃，已经做好动画的带图名和周期
tools/gen_moves.py    tools/moves-final.json → data/moves.js + 页面动画 CSS；图不在或不是 32 帧单行会报错
tools/sprite-render.html  Mixamo 人物的渲染工具（浏览器打开）：拖进 FBX 出雪碧图，带地址参数可以批量出
tools/subset_font.py  把像素字体裁剪到只含界面用到的字；界面文字变了要重跑
```

全项目只有 `platform/` 调用平台的存储、语音、全局对象和账号接口；页面只通过它，页面跳转留在页面里；`rules` 和 `data` 不碰平台功能，也不导入 `platform/` 和页面。这三条在 `tests/pages-structure.test.js` 里查，违反了测试就报错。
页面里的决策逻辑放进 `rules/*.js` 并在 Node 里测；`tests/flow.test.js` 运行真实页面脚本，验证镜腿选动作、调值、保存和开练，只把平台本身换成假的。
页面本身的接线另有一类「页面测试」（`tests/*-page.test.js`）：用 `tests/page.js` 把页面的脚本段抽出来，放到假的 `wx` / `getApp` 上真跑，把按键、点按、跳转都走到。规则测试测不到这一层，而以前的 bug 多半出在这里（调了不存在的方法、拦了不该拦的键、点了不刷新）。页面长什么样还是只能在模拟器里看。

## 自检

```
npm test
```

十八个测试文件全过、退出码为 0 才算过。UI 改动只在 AIUI Studio 模拟器里验收，浏览器能渲染不代表 AIUI 能渲染。

## 重新生成素材

动作图用 `tools/sprite-render.html` 出（浏览器里打开，把 Mixamo 的 FBX 拖进去），存到 `assets/`，在 `tools/moves-final.json` 里给这个动作填上图名和周期，然后：

```
python -I tools/gen_moves.py
```

它生成 `data/moves.js` 和页面里的动画样式（跟练页、动作库页），图不在或不是 32 帧单行会报错。当前清单的 94 个动作都有动画，共 106 张雪碧图（含 12 张右侧镜像图）。

## 自定义字体（实验中）

平台文档写了 `@font-face` 能加载自定义字体，但没给写法，眼镜上是否生效也没有人验证过。试它的字体实验页已经删掉，字体文件和当时的标准写法留在这里备用：

```
@font-face { font-family: 'FusionPixel'; src: url('/assets/fonts/fusion-pixel-12px.ttf'); }
```

字体是 Fusion Pixel 12px（开源，OFL 许可，许可证在 `assets/fonts/`）。它是按 12 像素设计的，所以界面上的 24 像素是它的 2 倍、48 像素是 4 倍，整数倍才锐利。字体文件只保留了界面会用到的 385 个字，约 60KB。界面文字变了之后要重新裁剪：

```
python -I -X utf8 tools/subset_font.py <仓库根目录> <原始字体.ttf> assets/fonts/fusion-pixel-12px.ttf <输出的字表.txt>
```

结论出来之前，正式页面不用这个字体。

## 导入 AIUI Studio

- 本地导入：直接导入整个项目文件夹（`.git` 不用带）
- GitHub 导入：`kissie-77/rokid-fitcoach`（公开），导入会限流，优先用本地导入
