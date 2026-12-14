"""tools/moves-final.json -> data/moves.js + 页面里的动画 CSS。
用法: python -I tools/gen_moves.py

moves-final.json 是动作清单（7 类：胸、背、肩臂、腿、腹、全身、拉伸）。每个动作：
  name / part / level（拉伸写的是场景：热身 / 放松 / 久坐，页面上当成「档位」用）/ cue 发力要点 / type 计次还是计时
  sprite   图名（assets/<sprite>.png）；有它 = 已经做好动画
  spriteR  单侧的动作右边的镜像图名（有它 = 这个动作左边、右边各看一次）
  cycleMs  动画一轮多长      unilateral 是不是单侧
  gear     要什么器械：dumbbell / barbell / machine；没有就是徒手
  jump     带不带跳跃
  presetOnly  不进入 AI 排课候选；动作库和手动排课仍可用
生成之前核对：带 sprite 的动作图都在、都是 32 帧单行 6400×200。核对不过直接报错，不生成。
"""
import json, os, struct
from collections import Counter

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, "..")
moves = json.load(open(os.path.join(here, "moves-final.json"), encoding="utf-8"))


def png_size(path):
    """PNG 的第 16–24 字节是宽、高。不引图像库：这里只需要知道尺寸"""
    with open(path, "rb") as f:
        head = f.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit("%s 不是 PNG" % path)
    return struct.unpack(">II", head[16:24])


CELL = 160                                                                # 进包雪碧图一帧的像素（由 tools/shrink_images.js 压缩）
DISPLAY = 200                                                             # 原始尺寸动画类的显示宽高
SMALL = 110                                                               # 动作库的动作详情里的小人这么大（一屏放不下 200）
FRAMES = 16                                                               # 图都是 16 帧单行
for m in moves:
    for k in ("name", "part", "level", "cue", "type"):
        if not m.get(k):
            raise SystemExit("%s 没写 %s" % (m.get("slug"), k))
    if not isinstance(m.get("jump"), bool):
        raise SystemExit("%s 的 jump 不是 true/false" % m["slug"])
    if m.get("sprite"):
        if bool(m.get("unilateral")) != bool(m.get("spriteR")):
            raise SystemExit("%s：有 spriteR 就该标 unilateral（或反过来）" % m["slug"])
        for key in filter(None, (m["sprite"], m.get("spriteR"))):
            path = os.path.join(root, "assets", key + ".png")
            if not os.path.exists(path):
                raise SystemExit("%s 的图不在: assets/%s.png" % (m["name"], key))
            if png_size(path) != (CELL * FRAMES, CELL):
                raise SystemExit("%s 的图不是 %d 帧单行 %d×%d: assets/%s.png 是 %s" % (m["name"], FRAMES, CELL * FRAMES, CELL, key, png_size(path)))
        if not m.get("cycleMs"):
            raise SystemExit("%s 没写 cycleMs（动画一轮多长）" % m["name"])

# 1) data/moves.js
q = lambda v: json.dumps(v, ensure_ascii=False)
L = ["// 由 tools/gen_moves.py 生成，勿手改。数据来自 tools/moves-final.json。",
     "// hasSprite=false 的动作还没有动画，只显示文字。有动画的：sprite 是图名（assets/<sprite>.png，都是 %d 帧单行），cycleMs 是一轮多长，" % FRAMES,
     "// spriteR 是单侧动作右边的镜像图名。level 是难度；拉伸不分难度，写的是场景（热身 / 放松 / 久坐）。gear / jump 是筛选用的标签。",
     "export const MOVES = {"]
for m in moves:
    fields = ["name: %s" % q(m["name"]), "part: %s" % q(m["part"]), "level: %s" % q(m["level"]), "cue: %s" % q(m["cue"])]
    if m.get("sprite"):
        fields.append("hasSprite: true, sprite: %s, cycleMs: %d" % (q(m["sprite"]), m["cycleMs"]))
        if m.get("spriteR"):
            fields.append("spriteR: %s" % q(m["spriteR"]))
    else:
        fields.append("hasSprite: false")
    fields.append("gear: %s, jump: %s" % (q(m.get("gear")), "true" if m["jump"] else "false"))
    if m.get("explicitSides"):
        fields.append("explicitSides: true")
    if m.get("presetOnly"):
        fields.append("presetOnly: true")
    L.append("  %s: { %s }," % (q(m["slug"]), ", ".join(fields)))
L.append("};")
with open(os.path.join(root, "data", "moves.js"), "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(L) + "\n")

# 2) 页面 <style> 里标记区间的动画 CSS（运行时不支持 CSS 变量，数值必须写死）。跟练页和动作库页都要这段。
#    动画只靠 background-position 逐帧挪：元素多大，就把整张雪碧图连帧一起缩到多大（background-size 写在页面自己的 .sprite 里），
#    每一步正好挪一个帧宽，所以不会错位。sprite-<周期> 是原始尺寸 200 的；sprite-<代号>-<周期> 是各页缩小版的。
#    跟练页的小人 190（原型里是 200 的 0.95）；动作库的动作详情 110（一屏放不下 200，照原型窄屏时的数）。
SIZES = {"train": ("m", 190), "library": ("s", SMALL)}
cycles = sorted({m["cycleMs"] for m in moves if m.get("sprite")})
css_done = []
for page in ("train", "library"):
    tag, size = SIZES[page]
    css = ["/* SPRITE-CSS-BEGIN */", ".sprite.hidden { display: none; }"]
    for c in cycles:
        css.append(".sprite-%d { width: %dpx; height: %dpx; animation: play-%d %dms steps(%d) infinite; }" % (c, DISPLAY, DISPLAY, c, c, FRAMES))
        css.append("@keyframes play-%d { from { background-position: 0 0; } to { background-position: -%dpx 0; } }" % (c, DISPLAY * FRAMES))
        css.append(".sprite-%s-%d { animation: play-%s-%d %dms steps(%d) infinite; }" % (tag, c, tag, c, c, FRAMES))
        css.append("@keyframes play-%s-%d { from { background-position: 0 0; } to { background-position: -%dpx 0; } }" % (tag, c, size * FRAMES))
    css.append("/* SPRITE-CSS-END */")
    pp = os.path.join(root, "pages", page, "index.ink")
    B, E = "/* SPRITE-CSS-BEGIN */", "/* SPRITE-CSS-END */"
    if not os.path.exists(pp):
        print("提示：pages/%s/index.ink 不存在，跳过动画 CSS 注入" % page)
        continue
    t = open(pp, encoding="utf-8").read()
    if B not in t or E not in t:
        raise SystemExit("pages/%s/index.ink 里没有 SPRITE-CSS 标记区间" % page)
    a, b = t.index(B), t.index(E) + len(E)
    with open(pp, "w", encoding="utf-8", newline="\n") as f:
        f.write(t[:a] + "\n".join(css) + t[b:])
    css_done.append(page)

print("moves.js: %d 动作, %d 带动画, %d 要器械, %d 带跳跃; 周期 %s; 动画 CSS 已注入: %s" % (
    len(moves), sum(1 for m in moves if m.get("sprite")), sum(1 for m in moves if m.get("gear")), sum(m["jump"] for m in moves),
    "/".join(str(c) for c in cycles), ", ".join(css_done)))
print("按类别: " + "、".join("%s %d" % kv for kv in Counter(m["part"] for m in moves).items()))
