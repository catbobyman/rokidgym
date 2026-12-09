"""把两个开源字体裁剪成界面要用的那一小部分，写进 assets/fonts/。用法：
    python -I tools/gen_fonts.py <Phosphor-Bold.ttf> <CascadiaMono_700Bold.ttf>
  - 图标：Phosphor Bold（MIT）里只留界面用到的 14 个图标，字体名改成 Rokidgym Icons
  - 等宽数字：Cascadia Mono Bold（OFL）里只留空格、数字和 : / . 这些符号，字体名改成 Rokidgym Mono
    （OFL 规定改过的字体不能再用保留名，所以改名）
两个字体在 app.json 的 fonts 里登记，页面里用 font-family 引用；许可证原文在 assets/fonts/LICENSES/。
原始字体不进仓库：从 npm 的 @phosphor-icons/web 2.1.2 和 @expo-google-fonts/cascadia-mono 0.4.1 里取。
图标名 → 字符的对照表由这个脚本写进 data/icons.js，界面代码只写图标名（和 HTML 原型里 row('play', …) 的写法一样）。
要加图标：在 ICONS 里添一行「名字: 码位」（码位在 @phosphor-icons/web 的样式表里查），重跑。
"""
import os
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, "..")
phosphor_src, cascadia_src = sys.argv[1:3]

# 原型用到的 Phosphor Bold 图标：名字 → 码位（图标名就是原型里 row('play', …) 的第一个参数）
ICONS = {
    "play": 0xE3D0, "pause": 0xE39E, "folders": 0xE260, "clock": 0xE19A, "list-bullets": 0xE2F2, "barbell": 0xE0B6,
    "microphone": 0xE326, "pencil-simple": 0xE3B4, "timer": 0xE492, "check": 0xE182, "x": 0xE4F6,
    "arrow-left": 0xE058, "arrow-right": 0xE06C, "skip-forward": 0xE5A6,
}
MONO = list(range(0x20, 0x3B))                    # 空格、数字，以及 ! " # $ % & ' ( ) * + , - . / : ;


def cut(src, out, unicodes, family, style, ps_name, full_name):
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_legacy = True
    options.notdef_outline = True
    options.recommended_glyphs = True
    font = subset.load_font(src, options)
    missing = [hex(c) for c in unicodes if c not in font.getBestCmap()]
    assert not missing, "%s 里没有这些码位: %s" % (os.path.basename(src), missing)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(font)
    before = font["maxp"].numGlyphs
    renames = {1: family, 2: style, 3: ps_name, 4: full_name, 6: ps_name, 16: family, 17: style}
    for record in list(font["name"].names):          # 每一条名字记录都按它原来的平台 / 语言改，漏一条就还叫原名
        if record.nameID in renames:
            font["name"].setName(renames[record.nameID], record.nameID, record.platformID, record.platEncID, record.langID)
    subset.save_font(font, out, options)
    font.close()
    after = TTFont(out)
    assert after["name"].getDebugName(1) == family, "字体名没改成功: %s" % after["name"].getDebugName(1)
    print("%s: %d 个字形 -> %d，%d 字节，字体名 %s" % (os.path.basename(out), before, after["maxp"].numGlyphs, os.path.getsize(out), after["name"].getDebugName(1)))
    after.close()


fonts = os.path.join(root, "assets", "fonts")
cut(phosphor_src, os.path.join(fonts, "rokidgym-icons.ttf"), list(ICONS.values()), "Rokidgym Icons", "Regular", "RokidgymIcons-Regular", "Rokidgym Icons")
cut(cascadia_src, os.path.join(fonts, "rokidgym-mono.ttf"), MONO, "Rokidgym Mono", "Bold", "RokidgymMono-Bold", "Rokidgym Mono Bold")

icons_js = os.path.join(root, "data", "icons.js")
with open(icons_js, "w", encoding="utf-8", newline="\n") as f:
    f.write("// 图标名 -> 字符。由 tools/gen_fonts.py 从 assets/fonts/rokidgym-icons.ttf 生成，别手改。\n")
    f.write("// 页面里用 <text class=\"ic\">{{icon}}</text> 显示；class ic 写了 font-family: 'Rokidgym Icons'。\n")
    f.write("export const ICONS = {\n")
    for name, cp in ICONS.items():
        f.write("  '%s': '\\u%04X',\n" % (name, cp))
    f.write("};\n\n// 没登记的图标名给空串，页面上就不显示图标（不会崩）\nexport const iconOf = (name) => ICONS[name] || '';\n")
print("wrote", os.path.relpath(icons_js, root))
