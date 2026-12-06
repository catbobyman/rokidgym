# Rokidgym (fitcoach)

Rokid Spatial Joy 2026 · AI 赛道参赛作品。预设训练方案 + 语音唤起，戴着眼镜跟着练，手不离垫。

## 功能

| 页面 | 内容 | 镜腿操作 |
|---|---|---|
| 首页 | 四层菜单：Rokidgym → 预设方案（系统方案 → 部位 → 难度 / 我的方案）、AI 排课 | 眼镜：滑动选择、单击进入（最后一层是开练）、双击回上一层，第一层双击退出智能体；手机：点哪行进哪行 |
| 跟练 | 动作名 / 组数 / 倒计时 / 要点 / 进度（纯文字行）+ 语音播报；示范小人在暂停时停住 | 单击暂停/继续，双击退出；手机：点顶部的「▶暂停」「◀退出」 |
| AI 排课 | 一页三层：时长 / 部位 / 难度 / 哑铃（下面一个「排课」按钮）→ 选一个值 → 排出来的方案（每行动作和组数，只给人看；下面一个「开练」按钮；放宽了有说明）。排课只按规则算，还没接模型和语音。默认条件取自偏好记忆（练过的时长和部位、手选的难度和哑铃）；训练中跳过的动作下次少出现 | 眼镜：一进页面选中在第一行，滑到最后到按钮；向前滑、向后滑选行，单击进入，双击回上一层，第一层双击回首页。手机：点行进入、点按钮触发 |
| 动作库 | 45 个动作（动画 + 要点），部位标签 + 动作列表（删除重做中，票 03） | 眼镜：滑动切换、单击加入、双击完成；手机：点标签切部位、点列表项加入、点完成返回 |
| 排课 | 已选动作列表，每行三个数值胶囊（删除重做中，票 05） | 眼镜：前后滑选行、左右滑调数值、单击换项、双击保存；手机：点胶囊弹出 −/+、✕ 删行、点保存 |
| 跟练 | 动作名 / 组数 / 倒计时 / 要点 / 进度（纯文字行）+ 语音播报 | 单击暂停/继续，双击退出；手机：点顶部的「▶暂停」「◀退出」 |

语音：动作预告、最后 5 秒读数、组间休息与下一动作预告，走 `platform/speech.js`。
个人方案存在本机，走 `platform/storage.js`。

## 双输入（手机触屏 + 眼镜镜腿）

同一页面同时绑两套操作，谁在用就走谁的路，**不判断设备类型**（眼镜无触屏 → `bindtap` 不触发；手机无镜腿 → `onKeyUp` 不触发）：
- 手机：点哪一行进哪一行；点跟练页顶部的「▶暂停」「◀退出」。每一屏都放得下，不用滚动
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
pages/index/          首页：四层菜单，每一层「标题 + 几行」纯文字，选中行带 ▶
pages/train/          跟练页：三个固定位置（现在的事加操作 / 最大的倒计时 / 进度）
pages/ai-plan/        AI 排课页：一页三层（条件层 → 值层 → 结果层）
pages/fonttest/       字体实验页，临时的，结论出来后删
                      其余屏幕（动作库、排课、同步测试）删除重做中，做完一屏加一屏
rules/menu.js        通用菜单机制：走到哪层、选中怎么移、按键、开窗（一屏 5 行，放了按钮的层 4 行）、列表下面的按钮（首页和 AI 排课页共用）
rules/home.js        首页的规则：四层菜单每一层显示什么、每一行通向哪
rules/ai-plan.js     AI 排课页的规则：三层各显示什么、选了值怎样
rules/memory.js      偏好记忆的规则：六项（常用时长、练过什么、等级、哑铃、排除表、动作好感度），只存规则和计数
rules/planner.js     排课器：排课条件 → 一套方案，只按规则算（放宽顺序、弓步类都在这里）
rules/builtin-plans.js 内置方案的规则：按「部位 × 难度」从动作库派生 15 套，组数和时长按难度定
rules/train-view.js  跟练页的规则：把会话快照翻译成四个状态要显示的字段
rules/library.js     动作库的规则：按部位、难度、哑铃、跳跃、排除项筛动作（findMoves）
rules/session.js      跟练会话，墙钟补算；trainKey 是跟练页的操作 → 动作
rules/plan-edit.js    排课页调值 + 按键决策（planKey）+ 保存/删除
rules/navigation.js   动作库网格导航
rules/input.js        镜腿方向约定（dirOf）
rules/*.test.js       规则的测试，放在被测的规则旁边
platform/storage.js   本机存储：个人方案、提示显示次数
platform/account.js   账号级存储（同步测试页在用，跨设备读取未实测）
platform/speech.js    让眼镜说话、停
platform/appstate.js  页面之间共享的状态：当前方案、草稿
data/moves.js         45 个动作（生成文件）
data/plans.js         部位、难度的名单（全身在前；内置方案不在这里手写，由 rules/builtin-plans.js 派生）
tests/pages-structure.test.js  查页面结构、三条禁令
tests/flow.test.js    查页面之间的跳转流
tests/home-page.test.js  首页的页面测试：把页面的脚本段放到假的平台上真跑（按键、点按、跳转）
tests/ai-plan-page.test.js  AI 排课页的页面测试
tests/train-page.test.js   跟练页的页面测试：定时器只起一个、按键分发、记偏好记忆的三个时机
tests/platform.test.js          查平台接口在假的平台上的行为
tests/page.js          把页面的脚本段抽出来加载，给页面测试用
tests/tap.js          测试兜底：断言失败以非 0 退出
assets/*.png          雪碧图：16 帧单行，200×200/帧，纯黑底绿色小人
assets/fonts/         像素字体 Fusion Pixel 12px（开源 OFL），裁剪到只含界面用到的字，约 60KB
tools/make_sheets.py  源视频 → 雪碧图（MediaPipe 骨架重绘），--only a,b 指定动作
tools/gen_moves.py    moves.json + mapping.json 的标签 → data/moves.js + 页面动画 CSS；标签缺了会报错
tools/subset_font.py  把像素字体裁剪到只含界面用到的字；界面文字变了要重跑
tools/mapping.json    动作元数据（名称/部位/难度/要哑铃/带跳跃）；要哑铃 5 个，带跳跃 9 个
```

全项目只有 `platform/` 调用平台的存储、语音、全局对象和账号接口；页面只通过它，页面跳转留在页面里；`rules` 和 `data` 不碰平台功能，也不导入 `platform/` 和页面。这三条在 `tests/pages-structure.test.js` 里查，违反了测试就报错。
页面里的决策逻辑放进 `rules/*.js` 并在 Node 里测；`tests/flow.test.js` 用的是和页面同一份 `planKey` / `plan-edit` / `platform`，只把平台本身换成假的。
页面本身的接线另有一类「页面测试」（`tests/*-page.test.js`）：用 `tests/page.js` 把页面的脚本段抽出来，放到假的 `wx` / `getApp` 上真跑，把按键、点按、跳转都走到。规则测试测不到这一层，而以前的 bug 多半出在这里（调了不存在的方法、拦了不该拦的键、点了不刷新）。页面长什么样还是只能在模拟器里看。

## 自检

```
npm test
```

十八个测试文件全过、退出码为 0 才算过。UI 改动只在 AIUI Studio 模拟器里验收，浏览器能渲染不代表 AIUI 能渲染。

## 重新生成素材

```
python -I tools/make_sheets.py <源视频目录> assets <model.task> [--only slug1,slug2]
python -I tools/gen_moves.py
```
躺地动作（卷腹、平板、死虫等）骨架不直观，自动判为 `hasSprite:false`，只显示要点文字。

## 自定义字体（实验中）

平台文档写了 `@font-face` 能加载自定义字体，但没给写法，眼镜上是否生效也没有人验证过。实验页 `pages/fonttest/` 用标准写法试：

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
