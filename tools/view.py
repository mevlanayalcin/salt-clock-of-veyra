#!/usr/bin/env python3
"""Text "viewer" for screenshots, used because the authoring model cannot see images.

usage: view.py IMAGE [x y w h] [cols]
Prints one grid of 2-character cells: a luminance ramp character plus a hue letter.
  ramp:  ' .:-=+*#%@'  (dark -> bright)
  hue:   W white  A amber  O ochre  R red  T teal  C cyan  I indigo  B blue  S stone/grey  K near-black
Also prints region statistics and, with --thumb N, a second grid from an N-pixel-wide downscale.
"""
import sys
from PIL import Image

RAMP = ' .:-=+*#%@'


def hue(r, g, b, lum):
    mx, mn = max(r, g, b), min(r, g, b)
    sat = mx - mn
    if lum < 22:
        return 'K'
    if sat < 22:
        return 'W' if lum > 200 else 'S'
    if r >= g >= b:
        if r - b > 90 and lum > 150:
            return 'A'
        if g - b < 40 and r - g > 35:
            return 'R'
        return 'O'
    if b >= g:
        if g - r > 30 and lum > 120:
            return 'C'
        if b - r > 70 and lum < 90:
            return 'I'
        return 'B'
    if g - r > 30:
        return 'T' if b - r > 45 else 'C'
    return 'S'


def grid(im, cols):
    w, h = im.size
    cw = w / cols
    rows = max(1, int(round(h / (cw * 2.1))))
    ch = h / rows
    out = []
    for j in range(rows):
        line = []
        for i in range(cols):
            px = im.crop((int(i * cw), int(j * ch), max(int(i * cw) + 1, int((i + 1) * cw)), max(int(j * ch) + 1, int((j + 1) * ch))))
            r, g, b = px.resize((1, 1), Image.BOX).getpixel((0, 0))
            lum = 0.3 * r + 0.59 * g + 0.11 * b
            line.append(RAMP[min(len(RAMP) - 1, int(lum / 256 * len(RAMP)))] + hue(r, g, b, lum))
        out.append(''.join(line))
    return '\n'.join(out)


def stats(im, name):
    px = im.resize((1, 1), Image.BOX).getpixel((0, 0))
    lum = 0.3 * px[0] + 0.59 * px[1] + 0.11 * px[2]
    return f'{name}: rgb{tuple(px)} luma {lum:.0f}'


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    thumb = next((int(a[7:]) for a in sys.argv[1:] if a.startswith('--thumb=')), 0)
    im = Image.open(args[0]).convert('RGB')
    if len(args) >= 5:
        x, y, w, h = map(int, args[1:5])
        im = im.crop((x, y, x + w, y + h))
    cols = int(args[5]) if len(args) >= 6 else 100
    print(stats(im, 'region'), 'size', im.size)
    print(grid(im, cols))
    if thumb:
        t = im.resize((thumb, int(im.size[1] * thumb / im.size[0])), Image.LANCZOS)
        print(f'--- thumbnail {t.size[0]}x{t.size[1]} ---')
        print(grid(t, min(cols, 80)))


if __name__ == '__main__':
    main()
