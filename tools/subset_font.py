"""把像素字体裁剪到只含界面会用到的字。用法：
    python -I subset.py <仓库根目录> <原始字体.ttf> <输出字体.ttf> <输出字表.txt>
只收集会显示到界面上的文件里的文字（页面、规则、数据、平台接口），注释行不算。
"""
import os
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

repo, src, out, chars_out = sys.argv[1:5]

SCAN = ['pages', 'rules', 'data', 'platform']
ALWAYS = ''.join(chr(c) for c in range(0x20, 0x7F)) + '·▶◀−＋✕✓：，。！？「」'


def visible_text(path):
    with open(path, encoding='utf-8') as f:
        lines = f.readlines()
    kept = []
    for line in lines:
        s = line.strip()
        if s.startswith('//') or s.startswith('#') or s.startswith('/*') or s.startswith('*'):
            continue
        kept.append(line.split('//')[0])
    return ''.join(kept)


chars = set(ALWAYS)
files = 0
for folder in SCAN:
    for base, _, names in os.walk(os.path.join(repo, folder)):
        for name in names:
            if not name.endswith(('.ink', '.js')) or name.endswith('.test.js'):
                continue
            files += 1
            chars |= set(visible_text(os.path.join(base, name)))
chars = {c for c in chars if c.isprintable() and c != ' '}
text = ''.join(sorted(chars))
with open(chars_out, 'w', encoding='utf-8') as f:
    f.write(text)

full = TTFont(src)
cmap = full.getBestCmap()
missing = sorted(c for c in text if ord(c) not in cmap)
before = full['maxp'].numGlyphs

options = subset.Options()
options.name_IDs = ['*']
options.name_legacy = True
options.notdef_outline = True
options.recommended_glyphs = True
font = subset.load_font(src, options)
subsetter = subset.Subsetter(options)
subsetter.populate(text=text)
subsetter.subset(font)
os.makedirs(os.path.dirname(out), exist_ok=True)
subset.save_font(font, out, options)
font.close()

after = TTFont(out)['maxp'].numGlyphs
print('scanned files: %d' % files)
print('chars wanted: %d' % len(text))
print('glyphs: %d -> %d' % (before, after))
print('output: %s (%d bytes)' % (out, os.path.getsize(out)))
print('missing in font (%d): %s' % (len(missing), ''.join(missing) or '(none)'))
