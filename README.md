# 跟练教练 (fitcoach)

Rokid Spatial Joy 2026 · AI 赛道参赛作品。预设训练方案 + 语音唤起，戴着眼镜跟着练，手不离垫。

## 功能

| 页面 | 内容 | 镜腿操作 |
|---|---|---|
| 首页 | 我的方案 + 预设方案 + 新建入口 | 眼镜：滑动选择、单击开始；手机：点哪项直接开始 |
| 动作库 | 45 个动作（动画 + 要点），部位标签 + 动作列表 | 眼镜：滑动切换、单击加入、双击完成；手机：点标签切部位、点列表项加入、点完成返回 |
| 编排 | 已选动作列表，每行三个数值胶囊 | 眼镜：上下选行、左右调数值、单击换项、双击保存；手机：点胶囊弹出 −/+、✕ 删行、点保存 |
| 跟练 | 动作名 / 倒计时 / 组进度 / 要点 / 雪碧图动画 + 语音播报 | 单击暂停/继续，双击退出 |

语音：动作预告、最后 5 秒读数、组间休息与下一动作预告（`speechSynthesis`）。
个人方案存 `wx.setStorageSync('myPlans')`，仅本机。

## 双输入（手机触屏 + 眼镜镜腿）

同一页面同时绑两套操作，谁在用就走谁的路，**不判断设备类型**（眼镜无触屏 → `bindtap` 不触发；手机无镜腿 → `onKeyUp` 不触发）：
- 手机：点列表项选择、点胶囊弹出 −/+、点按钮保存；列表用 `scroll-view` 滚动
- 眼镜：前后滑动选择、单击确认、双击返回（逻辑不变）
- 布局用 flex 自适应，眼镜 480×352 和手机尺寸都能正常显示

## AIUI CSS 注意（已踩的坑）

- `display: flex` **默认方向是 column**（与 Web 相反），横排必须显式写 `flex-direction: row`
- `<text>` 是行内元素，要 `text-align` 生效需 `display: block` 或写在父级 `<view>` 上
- `font-variant-numeric`、`word-break`、`position: sticky` 不支持
- `calc()` 只支持两操作数 ± 且两侧有空格，不能混百分比和长度
- 弹性区写 `flex: 1; min-height: 0;`，一屏只留一个弹性带，其余写死高度

## 结构

```
lib/data.js          预设方案 + 部位/难度常量
lib/moves.js         45 个动作（生成文件）
lib/session.js       跟练状态机，墙钟补算
lib/gridnav.js       动作库网格导航
lib/editor.js        编排页调值 + 保存/删除逻辑
lib/navflow.test.js 页面跳转流自检（死循环/返回键/保存删除）
lib/*.test.js        for t in inkcheck session pages editor navflow; do node lib/$t.test.js; done
pages/index|library|builder|train/
assets/*.png         雪碧图：16 帧单行，200×200/帧，纯黑底绿色小人
tools/make_sheets.py 源视频 → 雪碧图（MediaPipe 骨架重绘），--only a,b 指定动作
tools/gen_moves.py   moves.json → lib/moves.js + 跟练页动画 CSS
tools/mapping.json   动作元数据（名称/部位/难度/要点）
```

## 重新生成素材

```
python -I tools/make_sheets.py <源视频目录> assets <model.task> [--only slug1,slug2]
python -I tools/gen_moves.py
```
躺地动作（卷腹、平板、死虫等）骨架不直观，自动判为 `hasSprite:false`，跟练时只显示要点文字。

## 导入 AIUI Studio

GitHub 导入 `kissie-77/rokid-fitcoach`（公开）。
