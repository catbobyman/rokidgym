"""assets/moves.json -> data/moves.js + 动作库页动画 CSS。
用法: python -I tools/gen_moves.py
"""
import json, os

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, "..")
moves = json.load(open(os.path.join(root, "assets", "moves.json"), encoding="utf-8"))
cycles = sorted({m["cycleMs"] for m in moves if m["hasSprite"]})

# 每个动作的两个标签：dumbbell（要哑铃）、jump（带跳跃）。源在 tools/mapping.json，按 slug 对到 moves.json 的条目上。
# 这两个标签决定 AI 排课和动作库怎么筛动作，缺了或不是 true/false 就直接报错，不能悄悄生成一份缺标签的数据。
tags = {t["slug"]: t for t in json.load(open(os.path.join(here, "mapping.json"), encoding="utf-8"))}
for m in moves:
    t = tags.get(m["slug"])
    if t is None:
        raise SystemExit("mapping.json 里没有动作 %s，补上它的 dumbbell / jump 标签再生成" % m["slug"])
    for k in ("dumbbell", "jump"):
        if not isinstance(t.get(k), bool):
            raise SystemExit("mapping.json 里 %s 的 %s 不是 true/false" % (m["slug"], k))
        m[k] = t[k]

# 1) data/moves.js
L = ["// 由 tools/gen_moves.py 生成，勿手改。hasSprite=false 的动作没有动画，只显示文字。dumbbell / jump 是筛选用的标签。",
     "export const MOVES = {"]
for m in moves:
    L.append("  %s: { name: %s, part: %s, level: %s, cue: %s, hasSprite: %s, cycleMs: %d, dumbbell: %s, jump: %s }," % (
        json.dumps(m["slug"]), json.dumps(m["name"], ensure_ascii=False), json.dumps(m["part"], ensure_ascii=False),
        json.dumps(m["level"], ensure_ascii=False), json.dumps(m["cue"], ensure_ascii=False),
        "true" if m["hasSprite"] else "false", m["cycleMs"], "true" if m["dumbbell"] else "false", "true" if m["jump"] else "false"))
L.append("};")
with open(os.path.join(root, "data", "moves.js"), "w", encoding="utf-8") as f:
    f.write("\n".join(L) + "\n")
print("moves.js: %d 动作, 要哑铃 %d, 带跳跃 %d" % (
    len(moves), sum(m["dumbbell"] for m in moves), sum(m["jump"] for m in moves)))

# 2) 页面 <style> 里标记区间的动画 CSS（运行时不支持 CSS 变量，数值必须写死）。
#    跟练页和动作库页都要这段。页面还没做、或页里没放标记区间时，只跳过并提示，不报错——重做页面期间会用到。
#    元素尺寸必须等于素材里一帧的原始尺寸（200）：这里只用 background-position 逐帧挪，
#    元素比帧小的话每一步会错位 40 像素，画面会抖（2026-12-02 发现之前动作库页的 160 就是这么错的）。要缩小显示就用 transform: scale()。
FRAME = 200
css_done = []
for page in ("train", "library"):
    cell = FRAME
    css = ["/* SPRITE-CSS-BEGIN */", ".sprite.hidden { display: none; }"]
    for c in cycles:
        css.append(".sprite-%d { width: %dpx; height: %dpx; animation: play-%d %dms steps(16) infinite; }" % (c, cell, cell, c, c))
        css.append("@keyframes play-%d { from { background-position: 0 0; } to { background-position: -%dpx 0; } }" % (c, cell * 16))
    css.append("/* SPRITE-CSS-END */")
    pp = os.path.join(root, "pages", page, "index.ink")
    B, E = "/* SPRITE-CSS-BEGIN */", "/* SPRITE-CSS-END */"
    if not os.path.exists(pp):
        print("提示：pages/%s/index.ink 不存在，跳过动画 CSS 注入" % page)
        continue
    t = open(pp, encoding="utf-8").read()
    if B in t and E in t:
        a, b = t.index(B), t.index(E) + len(E)
        with open(pp, "w", encoding="utf-8") as f:
            f.write(t[:a] + chr(10).join(css) + t[b:])
        css_done.append(page)
    else:
        print("提示：pages/%s/index.ink 里没有 SPRITE-CSS 标记区间，跳过动画 CSS 注入" % page)

print("moves.js: %d 动作, %d 带动画, %d 种周期; 动画 CSS 已注入: %s" % (
    len(moves), sum(m["hasSprite"] for m in moves), len(cycles), ", ".join(css_done) or "无"))
