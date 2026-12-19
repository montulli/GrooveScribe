"""Puts a device label in a strip across the top of a PNG, for the pictures shown to Mike
(CLAUDE.md, "Label every picture"):

    python3 scripts/label-png.py in.png out.png "iPhone (sideways)"

Needs Pillow. Uses Inter SemiBold where it is installed, else Pillow's own font.
"""
import glob
import sys

from PIL import Image, ImageDraw, ImageFont


def main(src, dst, text):
    im = Image.open(src).convert('RGB')
    height = max(44, im.width // 28)  # the strip, in step with the picture's size
    fonts = [f for f in glob.glob('/usr/share/fonts/**/Inter*SemiBold*.[ot]tf', recursive=True)
             if 'Italic' not in f]
    size = int(height * 0.5)
    font = ImageFont.truetype(sorted(fonts, key=len)[0], size) if fonts else ImageFont.load_default(size)
    out = Image.new('RGB', (im.width, im.height + height), '#1d1f24')
    out.paste(im, (0, height))
    ImageDraw.Draw(out).text((int(height * 0.45), height // 2), text, fill='#ffffff', font=font, anchor='lm')
    out.save(dst)


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
