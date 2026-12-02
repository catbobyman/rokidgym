# 编码规范

`/code-review` 的 Standards 轴以本文件为准。每条都对应一个已经踩过的坑。目录和调用规矩的完整说明见 `docs/skeleton.md`。

## 结构

- 按性质分：`pages/` 是界面，`rules/` 是规则，`platform/` 是平台接口，`data/` 是数据。新东西先按这四类问自己放哪。
- 规则放 `rules/*.js`，写成不碰界面、语音、存储的纯函数；内容放 `data/*.js`；页面（`pages/*/index.ink`）只做调用、显示和输入分发。新逻辑先问「能不能在 Node 里直接测」，测不了说明接缝放错了。
- 页面里的决策逻辑（例如某个键该干什么）也要进 `rules`，页面和测试用同一份，不在页面里抄第二遍。
- 三条禁令，`tests/pages-structure.test.js` 会查：`rules` 和 `data` 不碰平台功能，也不导入 `platform/` 和页面；`platform/` 不导入页面；页面不直接调用平台的存储、语音、全局对象和账号接口，只通过 `platform/`。页面跳转留在页面里。
- 滑动方向只由 `rules/input.js` 的 `dirOf()` 决定：向前滑是下一项。页面里不要直接比较 `ArrowUp` / `ArrowDown` 来决定方向。
- 不做设备类型判断：同一页面同时绑 `bindtap` 和 `onKeyUp`，两条输入路径共用一个处理函数。
- 触控入口的方法名以 `tap` 开头（`tapXxx`）。定义了的触控入口必须在模板里绑定，模板里绑定的方法必须定义过，两个方向都有自检。镜腿键和点按共用的操作提示可以直接做成点按目标（如跟练页的「▶暂停 ◀退出」），不要为手机另加一行重复的按钮。
- 不引第三方运行时依赖，不引测试框架。测试用 Node 自带断言：规则的测试放在规则旁边（`rules/<name>.test.js`，第一行 `require('../tests/tap.js')`）；跨页面、查结构、测平台接口的放 `tests/`（第一行 `require('./tap.js')`）。最后一行用 `console.done('文件名')`，有失败时它不会再说「全过」。
- 每个页面配一个页面测试 `tests/<页面>-page.test.js`：用 `tests/page.js` 的 `loadPage('页面目录名')` 把页面的脚本段放到假的 `wx` / `getApp` 上真跑，把按键、点按、跳转都走到。规则测试测不到页面本身的接线，而以前的 bug 多半出在这里。新测试要登记进 `package.json` 的 `npm test`。

## .ink 页面

- `display: flex` 默认是 column，横排必须显式写 `flex-direction: row`；竖排也显式写 `column`。
- **竖排容器必须显式写 `align-items`**：平台默认把子元素「按内容收缩、水平居中」，不是网页的撑满。要占满一行就写 `stretch`，并给该元素 `width: 100%`；一行分几栏时每栏宽度写死。自检会查。
- 定时器只在 `onLoad` 里启动一次，一直跑到页面卸载；`onHide` 只停语音，不碰定时器；第一个 `setInterval` 之前不要调 `clearInterval`。这是模拟器里实测能动的写法。只在 `onShow` 里启动、或「先清再设」并在 `onHide` 里清掉的两版，都在模拟器里停在第一秒。
- `<text>` 是行内元素，要 `text-align` 生效需 `display: block`，或写在父级 `<view>` 上。
- `ink:for` 的列表项元素 class 必须是固定字符串。选中态用两个子元素分别 `ink:if`，边框和亮度放在子元素上。
- 不用 `font-variant-numeric`、`word-break`、`position: sticky`、CSS 自定义属性 `var()`、带变量的 `calc()`。
- `calc()` 只支持两个操作数加减，且两侧有空格。
- 弹性区写 `flex: 1; min-height: 0;`，一屏只留一个弹性带，其余写死高度。
- 眼镜画布 480×352，只用 `#40FF5E` 的亮度阶梯加纯黑底。层级靠亮度、线宽、留白表达，不靠颜色。
- 横向尺寸用 rpx（平台文档：屏幕宽 = 480rpx，单色绿眼镜上 1rpx 就是 1px，全彩眼镜 448 宽时自动缩小）；字号和纵向尺寸用 px。例外：雪碧图元素必须等于一帧的 200px。
- 眼镜端的视觉语言，所有页面通用，不要各页自己发明：三档亮度（当前内容全亮，次要内容六成，提示和其余内容三成五）；字号按角色定：最大的数 48 粗体，状态标题 24 粗体，主要内容 22 到 24，次要内容 20，提示 14；行高 50；左右留白 24；没有框，没有线。
- 写了会被平台静默忽略、不报错的样式，不要用：`letter-spacing`（做不了字距）；单侧的 `border-top` 这类（要分隔线就用一个 1px 高的 `<view>`）；`background-color` 的过渡和动画（不会渐变，只有 `opacity`、`color`、`border-color`、`transform` 会）；`text-shadow`（没人确认过）。模拟器不一定能复现这种「静默忽略」，所以别因为模拟器里看着生效就留下。
- 眼镜端是执行显示器：纯文字、无边框、每屏四到五行；完整信息放手机端。
- `onKeyUp` 里只对自己处理的键调 `event.preventDefault()`。双击（`Backspace`）不处理就不要拦，否则退不出智能体。读 `event.code`，不读 `event.key`。
- 生命周期：`onHide` 只停语音（调 `platform/speech.js` 的 `stop()`），不碰定时器；`onShow` 恢复语音。定时器只在 `onLoad` 启动一次，见上面定时器那条。（2026-12-02 之前这一条写的是「`onHide` 清定时器、`onShow` 先清再设」，那正是让倒计时停在第一秒的写法。）

## 命名

- 代码、测试名、票标题都用 `GLOSSARY.md` 里的词：方案、预设方案、内置方案、个人方案、排课、AI 排课、手动排课、语音调参、偏好记忆。不用「编排」「定制」「推荐方案」。
- 界面文字同理：页面标题、模板里的文字、脚本里带中文的字符串都不许出现词汇表里弃用的叫法，`tests/pages-structure.test.js` 会拦。手动排课的入口按钮写「自己排」。

## 提交前

- `npm test` 全过，退出码为 0。
- `tests/pages-structure.test.js` 覆盖的结构规则不要绕过：要改规则就改检查本身，不要删检查。
- UI 改动只在 AIUI Studio 模拟器里验收。浏览器能渲染不代表 AIUI 能渲染。
