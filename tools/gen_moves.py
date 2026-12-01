"""assets/moves.json -> lib/moves.js + 跟练页动画 CSS。
用法: python -I tools/gen_moves.py
"""
import json, os

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, "..")
moves = json.load(open(os.path.join(root, "assets", "moves.json"), encoding="utf-8"))
cycles = sorted({m["cycleMs"] for m in moves if m["hasSprite"]})

# 1) lib/moves.js
L = ["// 由 tools/gen_moves.py 生成，勿手改。hasSprite=false 的动作跟练卡只显示文字。", "export const MOVES = {"]
for m in moves:
    L.append("  %s: { name: %s, part: %s, level: %s, cue: %s, hasSprite: %s, cycleMs: %d }," % (
        json.dumps(m["slug"]), json.dumps(m["name"], ensure_ascii=False), json.dumps(m["part"], ensure_ascii=False),
        json.dumps(m["level"], ensure_ascii=False), json.dumps(m["cue"], ensure_ascii=False),
        "true" if m["hasSprite"] else "false", m["cycleMs"]))
L.append("};")
with open(os.path.join(root, "lib", "moves.js"), "w", encoding="utf-8") as f:
    f.write("\n".join(L) + "\n")

# 2) 跟练页 <style> 里标记区间的动画 CSS（运行时不支持 CSS 变量，数值必须写死）
for page, cell in (("train", 160), ("library", 160)):
    css = ["/* SPRITE-CSS-BEGIN */", ".sprite.hidden { display: none; }"]
    for c in cycles:
        css.append(".sprite-%d { width: %dpx; height: %dpx; animation: play-%d %dms steps(16) infinite; }" % (c, cell, cell, c, c))
        css.append("@keyframes play-%d { from { background-position: 0 0; } to { background-position: -%dpx 0; } }" % (c, cell * 16))
    css.append("/* SPRITE-CSS-END */")
    pp = os.path.join(root, "pages", page, "index.ink")
    t = open(pp, encoding="utf-8").read()
    B, E = "/* SPRITE-CSS-BEGIN */", "/* SPRITE-CSS-END */"
    if B in t and E in t:
        a, b = t.index(B), t.index(E) + len(E)
        with open(pp, "w", encoding="utf-8") as f:
            f.write(t[:a] + chr(10).join(css) + t[b:])

print("moves.js: %d 动作, %d 带动画, %d 种周期; 跟练页 CSS 已同步" % (
    len(moves), sum(m["hasSprite"] for m in moves), len(cycles)))
