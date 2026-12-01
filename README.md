# 跟练教练 (fitcoach)

Rokid Spatial Joy 2026 · AI 赛道参赛作品。预设训练方案 + 语音唤起，戴着眼镜跟着练，手不离垫。

## 第一版范围

- **首页**：预设方案列表（2 套），镜腿前后滑动选择、单击开始
- **跟练页**：动作名 / 倒计时 / 组进度 / 发力要点 / 动作循环动画（单色绿雪碧图）
- **语音**：动作预告、最后 5 秒读数、组间休息与下一动作预告（`speechSynthesis`）
- **镜腿**：单击暂停/继续，双击退出（`onKeyUp` 接管默认行为）
- **状态机**：纯逻辑 `lib/session.js`，墙钟补算——页面被切走再回来自动追上进度

不在第一版：动作库浏览、个人方案、AI 对话调参、视频拆解、后端与持久化。

## 结构

```
app.json / app.js / AGENTS.md
lib/data.js        动作库(10) + 预设方案(2)，硬编码
lib/session.js     跟练状态机（可独立测试）
lib/session.test.js  node lib/session.test.js
pages/index/       方案列表
pages/train/       跟练页
assets/*.png       雪碧图：16 帧单行，200×200/帧，纯黑底绿色小人
tools/             雪碧图生成脚本（Python + MediaPipe）
```

## 导入 AIUI Studio

GitHub 导入：`kissie-77/rokid-fitcoach`（公开）。或在 Studio 新建项目后拷入全部文件。

## 本地验证

```
node lib/session.test.js
```

## 素材说明

动作骨架来自公开演示视频的姿态提取后程序重绘，不含原始影像；动作要点为中文整理。
