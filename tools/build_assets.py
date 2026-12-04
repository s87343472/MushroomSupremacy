"""把原始高清素材缩小成手机友好的尺寸。
用法：python3 tools/build_assets.py <原始素材目录> 
原始目录结构：sprites/*.png、backgrounds/mossy_floor.png、fonts/*.ttf、audio/*.mp3
"""
import json, shutil, sys
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / 'assets'
out.mkdir(exist_ok=True)
meta = {}

def trim(im):
    bb = im.getbbox()
    return im.crop(bb) if bb else im

def fit(im, size):
    w, h = im.size
    s = size / max(w, h)
    return im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)

# 静态图：裁掉透明边后缩到指定最大边
STATIC = {
    'animal_carcass': 96, 'beetle': 96, 'berry': 72, 'crystal_shard': 80, 'dense_bush': 112,
    'fern': 72, 'forest_guardian': 192, 'imp': 96, 'mana_ore': 80, 'moss_rock': 96,
    'moss_stump': 104, 'mushroom_player': 96, 'potion': 72, 'rotting_plant': 96, 'scroll': 72, 'slime': 96,
}
for name, size in STATIC.items():
    im = fit(trim(Image.open(src / 'sprites' / f'{name}.png').convert('RGBA')), size)
    im.save(out / f'{name}.png', optimize=True)
    meta[name] = {'w': im.width, 'h': im.height}

# 动画：8x4 帧表，取前 12 帧，按所有帧的并集裁边，拼成一行
SHEETS = {'mushroom_walk_8x4': ('mushroom_anim', 512, 96), 'imp_walk_8x4': ('imp_anim', 256, 80),
          'beetle_walk_8x4': ('beetle_anim', 256, 88), 'slime_move_8x4': ('slime_anim', 512, 88)}
for fname, (name, fw, size) in SHEETS.items():
    sheet = Image.open(src / 'sprites' / f'{fname}.png').convert('RGBA')
    frames = [sheet.crop(((i % 8) * fw, (i // 8) * fw, (i % 8 + 1) * fw, (i // 8 + 1) * fw)) for i in range(12)]
    box = None
    for f in frames:
        bb = f.getbbox()
        if bb:
            box = bb if box is None else (min(box[0], bb[0]), min(box[1], bb[1]), max(box[2], bb[2]), max(box[3], bb[3]))
    frames = [fit(f.crop(box), size) for f in frames]
    w, h = frames[0].size
    strip = Image.new('RGBA', (w * len(frames), h))
    for i, f in enumerate(frames):
        strip.paste(f, (i * w, 0))
    strip.save(out / f'{name}.png', optimize=True)
    meta[name] = {'w': w, 'h': h, 'frames': len(frames)}

bg = Image.open(src / 'backgrounds' / 'mossy_floor.png').convert('RGB').resize((512, 512), Image.LANCZOS)
bg.save(out / 'mossy_floor.jpg', quality=85)

for f in ['Silkscreen-Regular.ttf', 'Silkscreen-Bold.ttf', 'OFL.txt']:
    shutil.copy(src / 'fonts' / f, out / f)
shutil.copy(src / 'audio' / 'bgm_forest.mp3', out / 'bgm_forest.mp3')

(out / 'meta.json').write_text(json.dumps(meta, indent=1))
print(json.dumps(meta))
