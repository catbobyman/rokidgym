# 编码规范

`/code-review` 的 Standards 轴以本文件为准。每条都对应一个已经踩过的坑。

## 结构

- 业务逻辑放 `lib/*.js`，写成不碰界面、语音、存储的纯函数；页面（`pages/*/index.ink`）只做调用、显示和输入分发。新逻辑先问「能不能在 Node 里直接测」，测不了说明接缝放错了。
- 页面里的决策逻辑（例如某个键该干什么）也要进 `lib`，页面和测试用同一份，不在页面里抄第二遍。
- 滑动方向只由 `lib/keys.js` 的 `dirOf()` 决定：向前滑是下一项。页面里不要直接比较 `ArrowUp` / `ArrowDown` 来决定方向。
- 不做设备类型判断：同一页面同时绑 `bindtap` 和 `onKeyUp`，两条输入路径共用一个处理函数。
- 触控入口的方法名以 `tap` 开头（`tapXxx`）。定义了的触控入口必须在模板里绑定，模板里绑定的方法必须定义过，两个方向都有自检。镜腿键和点按共用的操作提示可以直接做成点按目标（如跟练页的「▶暂停 ◀退出」），不要为手机另加一行重复的按钮。
- 不引第三方运行时依赖，不引测试框架。测试用 Node 自带断言，一个模块一个 `lib/<name>.test.js`，第一行 `require('./tap.js')`。

## .ink 页面

- `display: flex` 默认是 column，横排必须显式写 `flex-direction: row`；竖排也显式写 `column`。
- `<text>` 是行内元素，要 `text-align` 生效需 `display: block`，或写在父级 `<view>` 上。
- `ink:for` 的列表项元素 class 必须是固定字符串。选中态用两个子元素分别 `ink:if`，边框和亮度放在子元素上。
- 不用 `font-variant-numeric`、`word-break`、`position: sticky`、CSS 自定义属性 `var()`、带变量的 `calc()`。
- `calc()` 只支持两个操作数加减，且两侧有空格。
- 弹性区写 `flex: 1; min-height: 0;`，一屏只留一个弹性带，其余写死高度。
- 眼镜画布 480×352，只用 `#40FF5E` 的亮度阶梯加纯黑底。层级靠亮度、线宽、留白表达，不靠颜色。
- 眼镜端是执行显示器：纯文字、无边框、每屏四到五行；完整信息放手机端。
- `onKeyUp` 里只对自己处理的键调 `event.preventDefault()`。双击（`Backspace`）不处理就不要拦，否则退不出智能体。读 `event.code`，不读 `event.key`。
- 生命周期：`onHide` 清定时器并 `speechSynthesis.cancel()`，`onShow` 先清再设，定时器只在一个地方启动。

## 命名

- 代码、测试名、票标题都用 `GLOSSARY.md` 里的词：方案、预设方案、内置方案、个人方案、排课、AI 排课、手动排课、语音调参、偏好记忆。不用「编排」「定制」「推荐方案」。

## 提交前

- `for t in inkcheck session pages editor navflow; do node lib/$t.test.js || break; done` 全过，退出码可信。
- `inkcheck.test.js` 覆盖的结构规则不要绕过：要改规则就改检查本身，不要删检查。
- UI 改动只在 AIUI Studio 模拟器里验收。浏览器能渲染不代表 AIUI 能渲染。
