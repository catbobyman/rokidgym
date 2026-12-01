"""把 .ink 页面渲染成静态 HTML 用于浏览器预览（模拟 480x352 单色绿屏）。
用法: python -I tools/preview.py <输出目录>
"""
import os, re, sys, json

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
out = sys.argv[1]
os.makedirs(out, exist_ok=True)

# 从 lib/moves.js 取几个动作做样例
mv = open(os.path.join(root, "lib", "moves.js"), encoding="utf-8").read()
moves = {}
for m in re.finditer(r'"([a-z-]+)": \{ name: "([^"]+)", part: "([^"]+)", level: "([^"]+)", cue: "([^"]+)", hasSprite: (\w+), cycleMs: (\d+)', mv):
    moves[m.group(1)] = dict(name=m.group(2), part=m.group(3), level=m.group(4), cue=m.group(5), hasSprite=m.group(6) == "true", cycleMs=int(m.group(7)))
slugs = list(moves)
jj, squat, sprint, crunch = "cardio-jumping-jacks", "bodyweight-squat", "cardio-sprint-in-place", "crunches"


def render(page, body_html, style):
    return f"""<!doctype html><meta charset=utf-8><style>body{{margin:0;background:#222;display:flex;flex-wrap:wrap;gap:16px;padding:16px}}
    .dev{{width:480px;height:352px;background:#000;position:relative;overflow:hidden;color:#40FF5E;font-family:"Microsoft YaHei",sans-serif}}
    .lbl{{color:#888;font-size:12px;width:100%}}{style}</style>{body_html}"""


pages = {}

# ---- 首页 ----
rows = [("全身入门 · 10 分钟", "10 分钟 · 10 组", True, "开合跳 · 徒手深蹲 · 上斜俯卧撑 · 原地高抬腿 · 卷腹"),
        ("核心中等 · 8 分钟", "8 分钟 · 10 组", False, ""),
        ("我的方案 12/1", "6 分钟 · 4 组", False, ""),
        ("+ 新建方案", "", False, "")]
items = "".join(f'<div class="{"row on" if on else "row"}"><div class="t2"><span class="t">{n}</span><span class="s">{m}</span></div>{"<span class=s>" + d + "</span>" if on and d else ""}</div>' for n, m, on, d in rows)
idx_st = open(os.path.join(root, "pages/index/index.ink"), encoding="utf-8").read()
pages["index"] = (f'<div class="root"><div class="hdr"><span>跟练教练</span><span class="r">4 个方案</span></div><div class="list">{items}</div><span class="tip">滑动选择 · 单击开始</span></div>',
                  re.search(r"<style>(.*?)</style>", idx_st, re.S).group(1))

# ---- 跟练页：训练中 / 最后5秒 / 休息 ----
tr_st = open(os.path.join(root, "pages/train/index.ink"), encoding="utf-8").read()
tr_css = re.search(r"<style>(.*?)</style>", tr_st, re.S).group(1)
def train(root_cls, phase, set_, name, bar, rem, slug, cue):
    sp = moves[slug]
    sprite = f'<div class="sprite sprite-{sp["cycleMs"]}" style="background-image:url(assets/{slug}.png)"></div>' if sp["hasSprite"] else ""
    return f'<div class="root {root_cls}"><div class="hdr"><span>{phase}</span><span class="r">{set_}</span></div><div class="main"><span class="nm">{name}</span><span class="bar">{bar}</span><div class="warn"></div><span class="rem">{rem}</span><div class="warn"></div><div class="stage">{sprite}</div><span class="cue">{cue}</span></div><div class="flash"></div><span class="tip">单击 暂停/继续 · 双击 退出</span></div>'
bar = lambda left: "━" * left + "─" * (20 - left)
pages["train_work"] = (train("warn-off", "训练中", "1/10 组", "开合跳", bar(12), "18", jj, "落地轻，手臂过头"), tr_css)
pages["train_warn"] = (train("warn-on", "训练中", "2/10 组", "原地高抬腿", bar(3), "4", sprint, "膝盖冲髋高，前脚掌落地"), tr_css)
pages["train_rest"] = (train("rest warn-off", "休息", "2/10 组", "原地高抬腿", bar(14), "12", sprint, "膝盖冲髋高，前脚掌落地"), tr_css)
pages["train_text"] = (train("warn-off", "训练中", "9/10 组", "卷腹", bar(20), "30", crunch, "下背贴地，卷起肩胛"), tr_css)

# ---- 动作库 ----
lib_st = open(os.path.join(root, "pages/library/index.ink"), encoding="utf-8").read()
lib_css = re.search(r"<style>(.*?)</style>", lib_st, re.S).group(1)
pages["library"] = (f'<div class="root"><div class="hdr"><span>动作库</span><span class="r">腿 · 入门 · 已选 2</span></div><div class="main"><span class="nm">徒手深蹲</span><div class="stage"><div class="sprite sprite-{moves[squat]["cycleMs"]}" style="background-image:url(assets/{squat}.png)"></div></div><span class="cue">膝盖与脚尖同向，起身夹臀</span><div class="pk on"><span>✓ 已加入 · 单击移出</span></div></div><span class="tip">滑动切换 · 到边切难度/部位 · 单击加入 · 双击完成</span></div>', lib_css)

# ---- 编排页 ----
bd_st = open(os.path.join(root, "pages/builder/index.ink"), encoding="utf-8").read()
bd_css = re.search(r"<style>(.*?)</style>", bd_st, re.S).group(1)
brows = [("开合跳", "[2组] · 30秒 · 15秒", True), ("徒手深蹲", "3组 · 30秒 · [20秒]", False), ("卷腹", "2组 · 30秒 · 15秒", False)]
bi = "".join(f'<div class="{"row on" if on else "row"}"><div class="t2"><span class="t">{n}</span><span class="v">{v}</span></div></div>' for n, v, on in brows)
pages["builder"] = (f'<div class="root"><div class="hdr"><span>编排方案</span><span class="r">共 7 分钟 · 7 组</span></div><span class="fld">调整 组数</span><div class="list">{bi}</div><span class="tip">上下选动作 · 左右调数值 · 单击换项 · 双击保存</span></div>', bd_css)

for k, (body, css) in pages.items():
    html = f"""<!doctype html><meta charset=utf-8><style>
body{{margin:0;background:#000}} .dev{{width:480px;height:352px;background:#000;position:relative;overflow:hidden;color:#40FF5E;font-family:"Microsoft YaHei",sans-serif}}
{css.replace("100vh", "100%")} span{{display:block}} </style><div class="dev">{body}</div>"""
    open(os.path.join(out, k + ".html"), "w", encoding="utf-8").write(html)
open(os.path.join(out, "preview.html"), "w", encoding="utf-8").write(
    "<!doctype html><meta charset=utf-8><style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(3,480px);gap:18px;padding:18px}iframe{width:480px;height:352px;border:0}p{color:#999;font:12px sans-serif;margin:0 0 4px}</style>"
    + "".join(f"<div><p>{k}</p><iframe src='{k}.html'></iframe></div>" for k in pages))
print("preview pages ->", out)
