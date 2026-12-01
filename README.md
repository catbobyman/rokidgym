# 跟练教练 (fitcoach)

Rokid Spatial Joy 2026 · AI 赛道参赛作品。预设训练方案 + 语音唤起，戴着眼镜跟着练，手不离垫。

## 功能

| 页面 | 内容 | 镜腿操作 |
|---|---|---|
| 首页 | 我的方案 + 预设方案 + 新建入口 | 前后滑动选择，单击开始；我的方案单击进编排页修改 |
| 动作库 | 45 个动作，一屏一个（动画 + 要点），5 部位 × 3 难度 | 滑动切换，到边切难度/部位，单击加入/移出，双击完成 |
| 编排 | 已选动作列表，调组数/时长/休息 | 上下选动作，左右调数值，单击切换调哪项，双击保存并返回；清空后双击 = 删除该方案；空列表按任意键去动作库 |
| 跟练 | 动作名 / 倒计时 / 组进度 / 要点 / 雪碧图动画 + 语音播报 | 单击暂停/继续，双击退出 |

语音：动作预告、最后 5 秒读数、组间休息与下一动作预告（`speechSynthesis`）。
个人方案存 `wx.setStorageSync('myPlans')`，仅本机。

## 结构

```
lib/data.js          预设方案 + 部位/难度常量
lib/moves.js         45 个动作（生成文件）
lib/session.js       跟练状态机，墙钟补算
lib/gridnav.js       动作库网格导航
lib/editor.js        编排页调值 + 保存/删除逻辑
lib/navflow.test.js 页面跳转流自检（死循环/返回键/保存删除）
lib/*.test.js        for t in session pages editor navflow; do node lib/$t.test.js; done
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
