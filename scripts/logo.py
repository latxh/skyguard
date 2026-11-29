#!/usr/bin/env python3
"""
SKYGUARD wordmark — chunky bevelled pixel letters with a 3D extrusion, black outline and drop
shadow (Cube World style). Pure standard library: writes PNGs (any scale) and a crisp SVG.

    python3 scripts/logo.py            # → public/brand/
"""
import os
import struct
import zlib

# Hand-drawn glyphs, 13 rows tall: 4 px stems, 2–3 px bars, flared serifs.
GLYPHS = {
    'S': """
..#########.
.###########
####....####
####.....##.
#####.......
.##########.
..##########
.......#####
.##.....####
####....####
############
.##########.
..########..""",
    'K': """
#####...#####
.####..####..
.####.####...
.########....
.#######.....
.######......
.#######.....
.########....
.####.####...
.####..####..
.####...####.
.####....####
#####...#####""",
    'Y': """
#####..#####
.####..####.
.####..####.
..########..
...######...
....####....
....####....
....####....
....####....
....####....
....####....
....####....
..########..""",
    'G': """
..#########.
.###########
####....####
####.....##.
####........
####........
####..######
####..######
####....####
####....####
####....####
.##########.
..########..""",
    'U': """
#####...#####
.####...####.
.####...####.
.####...####.
.####...####.
.####...####.
.####...####.
.####...####.
.####...####.
.####...####.
.###########.
..#########..
...#######...""",
    'A': """
....#####....
...#######...
...#######...
..####.####..
..####.####..
.####...####.
.####...####.
.###########.
.###########.
####.....####
####.....####
####.....####
#####...#####""",
    'R': """
##########...
.##########..
.####...####.
.####...####.
.####...####.
.##########..
.#########...
.####.####...
.####..####..
.####..####..
.####...####.
.####...####.
#####...#####""",
    'D': """
#########....
.##########..
.####...####.
.####....####
.####....####
.####....####
.####....####
.####....####
.####....####
.####....####
.####...####.
.##########..
#########....""",
    # A bigger S with open counters, for the app icon.
    '$': """
....##########..
..##############
.###############
#####......#####
#####.......####
#####...........
######..........
.############...
..##############
...#############
..........######
...........#####
####.......#####
#####......#####
################
.##############.
..############..""",
}
GH = 13


def glyph(ch):
    return [r for r in GLYPHS[ch].strip('\n').split('\n')]


def hexc(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


# Face ramp, top → bottom of a letter (index = row 0..10), plus bevel tones.
FACE = [hexc(c) for c in (
    '#fff3a8', '#ffe46a', '#ffd650', '#ffc843', '#ffb838', '#ffa82f', '#ff9a29',
    '#ff8b23', '#fb7c1e', '#f26d1a', '#e85e16', '#dc5013', '#cc4310')]
EDGE = [hexc(c) for c in ('#d9520f', '#c4400c', '#ad330b')]  # inner bevel (bottom/right)
HILITE = hexc('#fffbe0')
SIDE = [hexc(c) for c in ('#8a1f0a', '#651507', '#4a0e05', '#380a04')]
OUTLINE = hexc('#1a0905')
SHADOW = (12, 4, 20, 120)


def h2(x, y, s=0):
    """Deterministic per-pixel hash in [0, 1)."""
    n = (x * 374761393 + y * 668265263 + s * 2147483647) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65536.0


# The player's ship, side view of models.ts shipModel (nose right) + engine plume.
# w hull, s steel, d dark, r red, c glass, f/F/y flame (outer → hot core).
SHIP = [
    '......rr..................',
    '......wwr.................',
    '......wwww.....ccc........',
    '...ddwwwwwwwwwcccccwww....',
    'Ffddwwwrrrrrrrrrrrrrwwwww.',
    'yFfddwwwwwwwwwwwwwwwwwww..',
    '...dddsssssssssssssss.....',
    '.......ssssr..............',
]
SHIP_COL = {
    'w': hexc('#e9edf5'), 's': hexc('#98a2bb'), 'd': hexc('#454a63'), 'r': hexc('#e5412f'),
    'c': hexc('#59e2ff'), 'f': hexc('#ff9a3a'), 'F': hexc('#ffd24a'), 'y': hexc('#fff6c8'),
}


def build(lines, gap=1, line_gap=4, depth=2, ship=None):
    """lines: [(text, [per-letter dy])]. Returns (w, h, pixels[y][x] RGBA)."""
    letters = []  # (x0, y0, glyph rows)
    widths = []
    for text, dys, *_ in lines:
        widths.append(sum(len(glyph(c)[0]) for c in text) + gap * (len(text) - 1))
    W0 = max(widths)
    y = 0
    for (text, dys, *rest), lw in zip(lines, widths):
        tilts = rest[0] if rest else None
        x = (W0 - lw) // 2
        for i, c in enumerate(text):
            g = glyph(c)
            letters.append((x, y + dys[i], g, tilts[i] if tilts else 0))
            x += len(g[0]) + gap
        y += GH + line_gap + max(dys) + 1

    pad = depth + 6
    W = W0 + pad * 2 + (max(0, ship[0] + len(SHIP[0]) - W0) if ship else 0)
    H = y + pad * 2
    face = {}  # (x, y) -> (letter index, row in glyph)
    for li, (x0, y0, g, tilt) in enumerate(letters):
        w = len(g[0])
        for r, row in enumerate(g):
            for c, ch in enumerate(row):
                if ch == '#':
                    # A tilt shears columns up/down about the letter's centre: a pixel-art lean.
                    dy = round((c - (w - 1) / 2) * tilt)
                    face[(x0 + c + pad, y0 + r + dy + pad)] = (li, round(r * (GH - 1) / (len(g) - 1)))

    sprite = {}
    if ship:
        sx, sy = ship
        for r, row in enumerate(SHIP):
            for c, ch in enumerate(row):
                if ch != '.':
                    sprite[(sx + c + pad, sy + r + pad)] = SHIP_COL[ch]

    # Extrusion: straight down then a step left, darker with depth.
    side = {}
    for d in range(depth, 0, -1):
        dx = -((d - 1) // 2)  # 0, 0, -1 …
        for (x, y) in face:
            p = (x + dx, y + d)
            if p not in face:
                side[p] = d - 1
    solid = set(face) | set(side) | set(sprite)

    # Outline: 8-neighbour dilation, heavier below and to the left.
    outline = set()
    for (x, y) in solid:
        for ox in (-2, -1, 0, 1):
            for oy in (-1, 0, 1, 2):
                if ox == -2 and oy < 1:
                    continue
                p = (x + ox, y + oy)
                if p not in solid:
                    outline.add(p)
    body = solid | outline
    shadow = set()
    for s_ in range(1, 4):
        shadow |= {(x - s_, y + s_) for (x, y) in body}
    shadow -= body

    px = [[(0, 0, 0, 0)] * W for _ in range(H)]
    face_col = build.face = {}
    for (x, y) in shadow:
        px[y][x] = SHADOW
    for (x, y) in outline:
        px[y][x] = OUTLINE
    # Counters (pixels enclosed by a letter) take darker sides so the holes read.
    outside, todo = set(), [(0, 0)]
    while todo:
        q = todo.pop()
        if q in outside or q in face or not (0 <= q[0] < W and 0 <= q[1] < H):
            continue
        outside.add(q)
        todo += [(q[0] + 1, q[1]), (q[0] - 1, q[1]), (q[0], q[1] + 1), (q[0], q[1] - 1)]
    for (x, y), d in side.items():
        if (x, y) not in outside:
            d += 2
        col = SIDE[min(d, len(SIDE) - 1)]
        if h2(x, y, 3) < 0.1:
            col = SIDE[min(d + 1, len(SIDE) - 1)]
        px[y][x] = col
    for (x, y), (li, r) in face.items():
        up = (x, y - 1) in face
        dn = (x, y + 1) in face
        lf = (x - 1, y) in face
        rt = (x + 1, y) in face
        k = r
        n = h2(x, y, li)  # painterly mottling
        if n < 0.1:
            k -= 1
        elif n > 0.92:
            k += 1
        k = max(0, min(len(FACE) - 1, k))
        col = FACE[k]
        if not dn:
            col = EDGE[1] if r > 6 else EDGE[0]
        elif not rt:
            col = EDGE[0] if r > 3 else FACE[min(len(FACE) - 1, k + 3)]
        if not up:
            col = HILITE if r < 7 else FACE[max(0, k - 5)]
        elif not lf:
            col = FACE[max(0, k - 3)]
        px[y][x] = col
        face_col[(x, y)] = col
    for q, col in sprite.items():
        px[q[1]][q[0]] = col
    return W, H, px


def write_png(path, W, H, px, scale=1, bg=None):
    raw = bytearray()
    for y in range(H):
        row = bytearray()
        for x in range(W):
            c = px[y][x]
            if bg and c[3] < 255:
                a = c[3] / 255
                c = tuple(round(c[i] * a + bg[i] * (1 - a)) for i in range(3)) + (255,)
            row += bytes(c) * scale
        for _ in range(scale):
            raw += b'\x00' + row

    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xFFFFFFFF)

    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W * scale, H * scale, 8, 6, 0, 0, 0))
    data += chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(data)


def write_voxel_art(path, face):
    """The letter faces as TS data for the 3D title logo (src/render/logoArt.ts): '.' empty, '#' the
    black backing plate (the outline), 'a'… an index into LOGO_COLOURS."""
    plate = set()
    for (x, y) in face:
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1, 2):
                plate.add((x + ox, y + oy))
    for (x, y) in face:
        plate.add((x - 1, y + 2))
    x0 = min(x for x, _ in plate)
    x1 = max(x for x, _ in plate)
    y0 = min(y for _, y in plate)
    y1 = max(y for _, y in plate)
    cols = []
    rows = []
    for y in range(y0, y1 + 1):
        row = ''
        for x in range(x0, x1 + 1):
            c = face.get((x, y))
            if c:
                hx = '#%02x%02x%02x' % c[:3]
                if hx not in cols:
                    cols.append(hx)
                row += chr(ord('a') + cols.index(hx))
            else:
                row += '#' if (x, y) in plate else '.'
        rows.append(row)
    out = ['// Generated by scripts/logo.py — do not edit.', '',
           '/** Face colours of the SKYGUARD wordmark, indexed by the letters in LOGO_ART. */',
           'export const LOGO_COLOURS = [']
    out += [f"  '{c}'," for c in cols]
    out += ['];', '', "/** Rows top → bottom: '.' empty, '#' backing plate, 'a'… LOGO_COLOURS[i]. */",
            'export const LOGO_ART = [']
    out += [f"  '{r}'," for r in rows]
    out += ['];', '']
    with open(path, 'w') as f:
        f.write('\n'.join(out))


def write_svg(path, W, H, px):
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" shape-rendering="crispEdges">']
    for y in range(H):
        x = 0
        while x < W:
            c = px[y][x]
            if c[3] == 0:
                x += 1
                continue
            x1 = x
            while x1 < W and px[y][x1] == c:
                x1 += 1
            op = '' if c[3] == 255 else f' fill-opacity="{c[3] / 255:.2f}"'
            out.append(f'<rect x="{x}" y="{y}" width="{x1 - x}" height="1" fill="#{c[0]:02x}{c[1]:02x}{c[2]:02x}"{op}/>')
            x = x1
    out.append('</svg>')
    with open(path, 'w') as f:
        f.write('\n'.join(out) + '\n')


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)


def icon(n=32):
    """App icon / favicon: the logo's S on a night-sky tile, a ringed planet peeking in."""
    W, H, px = build([('$', [0], [0])], depth=1)
    xs = [x for y in range(H) for x in range(W) if px[y][x][3]]
    ys = [y for y in range(H) for x in range(W) if px[y][x][3]]
    s = [row[min(xs):max(xs) + 1] for row in px[min(ys):max(ys) + 1]]
    sw, sh = len(s[0]), len(s)
    top, mid, low = hexc('#07031a'), hexc('#2b1352'), hexc('#a8407e')
    img = []
    for y in range(n):
        t = y / (n - 1)
        # Banded sky (no smooth gradient: it's pixel art).
        t = round(t * 6) / 6
        c = lerp(top, mid, t / 0.6) if t < 0.6 else lerp(mid, low, (t - 0.6) / 0.4)
        img.append([c] * n)
    # Stars.
    for (x, y) in ((29, 2), (24, 1), (30, 9), (19, 2), (2, 14)):
        img[y][x] = hexc('#e9e4ff') if (x + y) % 3 else hexc('#9d8fc9')
    # A ringed planet in the top-right corner, like the title sky.
    for y in range(n):
        for x in range(n):
            dx, dy = x - 4.5, y - 4.5
            if dx * dx + dy * dy <= 13:
                img[y][x] = hexc('#c47a4a') if dy < -1 else hexc('#9a5034') if dy < 1.5 else hexc('#6b3324')
    for x in range(0, 11):
        y = round(4.5 + (x - 4.5) * -0.35)
        if 0 <= y < n:
            img[y][x] = hexc('#e8b58a')
    # Purple voxel hills along the bottom.
    hills = [4, 4, 5, 5, 6, 6, 5, 4, 4, 3, 3, 4, 5, 5, 6, 5, 4, 3, 3, 4, 4, 5, 6, 6, 7, 6, 5, 4, 4, 3, 3, 4]
    for x in range(n):
        for y in range(n - hills[x % len(hills)], n):
            img[y][x] = hexc('#3a2470') if y < n - 1 else hexc('#2a1a55')
    ox, oy = (n - sw) // 2 + 2, (n - sh) // 2 + 1
    for y in range(sh):
        for x in range(sw):
            c = s[y][x]
            if c[3] == 0:
                continue
            X, Y = ox + x, oy + y
            if 0 <= X < n and 0 <= Y < n:
                if c[3] < 255:
                    a = c[3] / 255
                    b = img[Y][X]
                    c = tuple(round(c[i] * a + b[i] * (1 - a)) for i in range(3)) + (255,)
                img[Y][X] = c
    return n, n, img


if __name__ == '__main__':
    root = os.path.join(os.path.dirname(__file__), '..', 'public', 'brand')
    os.makedirs(root, exist_ok=True)
    WORDS = [
        ('SKY', [1, 0, 1], [-0.12, 0, 0.12]),
        ('GUARD', [3, 1, 0, 1, 3], [-0.18, -0.08, 0, 0.08, 0.18]),
    ]
    n, _, ic = icon()
    pub = os.path.join(root, '..')
    write_svg(os.path.join(pub, 'icon.svg'), n, n, ic)
    for size in (180, 192, 512):
        sc = size // n
        big = [[ic[y // sc * 0 + min(n - 1, (y - (size - n * sc) // 2) // sc)][min(n - 1, max(0, (x - (size - n * sc) // 2) // sc))] for x in range(size)] for y in range(size)]
        write_png(os.path.join(pub, f'icon-{size}.png'), size, size, big)
    write_png(os.path.join(root, 'icon-preview.png'), n, n, ic, scale=16)
    for name, ship in (('logo', None), ('logo-ship', (50, 0))):
        W, H, px = build(WORDS, ship=ship)
        write_svg(os.path.join(root, f'{name}.svg'), W, H, px)
        write_png(os.path.join(root, f'{name}.png'), W, H, px, scale=8)
        write_png(os.path.join(root, f'{name}-on-dark.png'), W, H, px, scale=8, bg=(7, 3, 26))
        print(name, W, H)
        if name == 'logo':
            # 1× copy cropped to the art, for the title screen (drawn at whole-number scales).
            xs = [x for y in range(H) for x in range(W) if px[y][x][3]]
            ys = [y for y in range(H) for x in range(W) if px[y][x][3]]
            crop = [row[min(xs):max(xs) + 1] for row in px[min(ys):max(ys) + 1]]
            write_png(os.path.join(root, 'logo-1x.png'), len(crop[0]), len(crop), crop)
            write_voxel_art(os.path.join(os.path.dirname(__file__), '..', 'src', 'render', 'logoArt.ts'), build.face)
