"""Prism Engine frames for the finale: one gem leaves Vera's ship each time a pilot hands back
their power (Ember, Bloom, Tide, Drift, Rime, Umbral), and the hull cracks out from each empty
socket. Built from the painted prism-idle, prism-attack and prism-hurt frames (320 x 320).

  python3 scripts/prism-stages.py            -> assets/bosses/prism<k>-<frame>.webp
  python3 scripts/prism-stages.py --preview  -> also a contact sheet in /tmp

Needs Pillow. The game picks a frame with prismArtKey in src/game/bossArt.ts.
"""
import math
import os
import random
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOSSES = os.path.join(ROOT, 'assets', 'bosses')
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'

IDLE = Image.open(os.path.join(BOSSES, 'prism-idle.webp')).convert('RGBA')
HURT = Image.open(os.path.join(BOSSES, 'prism-hurt.webp')).convert('RGBA')
W, H = IDLE.size
CORE = (160, 149)

# In the order pilots hand them back: (name, centre, colour, beam angle in the attack art, hue range).
GEMS = [
    ('Ember', (140, 117), (255, 140, 40), -128, (18, 48)),
    ('Bloom', (181, 118), (255, 80, 200), -53, (288, 332)),
    ('Tide', (120, 148), (40, 190, 255), 177, (172, 206)),
    ('Drift', (197, 148), (60, 225, 150), 7, (118, 168)),
    ('Rime', (141, 182), (225, 240, 255), 127, None),
    ('Umbral', (180, 179), (255, 40, 40), 56, (344, 376)),
]
UPGRADES = ['Fire rate', 'Shield', 'Torpedoes', 'Side streams', 'Laser', 'Red Nova']


# ---------------------------------------------------------------- helpers

def convex_hull(points):
    pts = sorted(set(points))
    if len(pts) <= 2:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def crystal_outline(gem):
    """The crystal's outline in the idle art: the hull of its coloured pixels."""
    import colorsys

    name, (cx, cy), _, _, hue = gem
    px = IDLE.load()
    pts = []
    for y in range(cy - 20, cy + 21):
        for x in range(cx - 20, cx + 21):
            if math.hypot(x - cx, y - cy) > 18:
                continue
            r, g, b, a = px[x, y]
            if a < 200:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            hd = h * 360
            if hue is None:
                ok = v > 0.78 and s < 0.2 and math.hypot(x - cx, y - cy) < 15
            else:
                lo, hi = hue
                hh = hd if hd >= lo - 1 else hd + 360
                ok = lo <= hh <= hi and s > 0.35 and v > 0.3
            if ok:
                pts.append((x, y))
    hull = convex_hull(pts)
    # Grow it a touch so no lit edge pixels survive.
    out = []
    for (x, y) in hull:
        dx, dy = x - cx, y - cy
        d = math.hypot(dx, dy) or 1
        out.append((x + dx / d * 1.2, y + dy / d * 1.2))
    return out


OUTLINES = [crystal_outline(g) for g in GEMS]


def poly_mask(poly):
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return m


def alpha_mask(img, grow=0):
    a = img.split()[3].point(lambda v: 255 if v > 120 else 0)
    if grow > 0:
        a = a.filter(ImageFilter.MaxFilter(grow * 2 + 1))
    return a


def masked(layer, mask):
    out = layer.copy()
    out.putalpha(ImageChops.multiply(layer.split()[3], mask))
    return out


def radial(center, radius, color, alpha, blur=0.12):
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    steps = 18
    for i in range(steps, 0, -1):
        r = radius * i / steps
        a = int(alpha * (1 - i / steps) ** 1.6 + alpha * 0.04)
        d.ellipse([center[0] - r, center[1] - r, center[0] + r, center[1] + r], fill=tuple(color) + (min(255, a),))
    return layer.filter(ImageFilter.GaussianBlur(max(0.5, radius * blur)))


def _seg(d, a, b, w, fill):
    d.line([a, b], fill=fill, width=max(1, int(round(w))))
    r = w / 2
    d.ellipse([b[0] - r, b[1] - r, b[0] + r, b[1] + r], fill=fill)


# ---------------------------------------------------------------- cracks

def grow_crack(rng, mask, x, y, angle, steps, branch=0.14, depth=0):
    segs = []
    for i in range(steps):
        angle += rng.gauss(0, 0.24)
        step = rng.uniform(4.5, 7.5)
        nx, ny = x + math.cos(angle) * step, y + math.sin(angle) * step
        if not (0 <= nx < W and 0 <= ny < H) or mask.getpixel((int(nx), int(ny))) == 0:
            break
        segs.append(((x, y), (nx, ny), (i + 1) / steps, depth))
        x, y = nx, ny
        if depth < 1 and rng.random() < branch:
            turn = rng.choice([-1, 1]) * rng.uniform(0.5, 0.95)
            for (a, b, t, dep) in grow_crack(rng, mask, x, y, angle + turn, max(2, steps // 2), branch * 0.5, depth + 1):
                segs.append((a, b, (i + 1) / steps + t * (1 - (i + 1) / steps), dep))
    return segs


SHIP = alpha_mask(IDLE)


def socket_cracks(i):
    """Cracks that run out from socket i into the hull, away from the core."""
    name, (cx, cy), _, _, _ = GEMS[i]
    rng = random.Random(100 + i)
    out_angle = math.atan2(cy - CORE[1], cx - CORE[0])
    cracks = []
    for j, spread in enumerate((-0.75, 0.05, 0.8)):
        a = out_angle + spread + rng.gauss(0, 0.12)
        sx, sy = cx + math.cos(a) * 15, cy + math.sin(a) * 15
        segs = grow_crack(rng, SHIP, sx, sy, a, rng.randint(9, 14))
        if segs:
            cracks.append(segs)
    return cracks


SOCKET_CRACKS = [socket_cracks(i) for i in range(6)]


def hull_cracks():
    rng = random.Random(77)
    cracks = []
    while len(cracks) < 10:
        a = rng.uniform(-math.pi, math.pi)
        r = rng.uniform(58, 100)
        x, y = 160 + math.cos(a) * r, 158 + math.sin(a) * r
        if SHIP.getpixel((int(x), int(y))) == 0:
            continue
        segs = grow_crack(rng, SHIP, x, y, a + rng.gauss(0, 0.6), rng.randint(6, 11))
        if len(segs) >= 3:
            cracks.append(segs)
    return cracks


HULL_CRACKS = hull_cracks()


def draw_cracks(img, cracks_with_amount, glow=(170, 90, 255), glow_a=170, width=2.6):
    if not cracks_with_amount:
        return img
    mask = alpha_mask(img)
    dark = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    lit = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    hot = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    dd, ld, hd = ImageDraw.Draw(dark), ImageDraw.Draw(lit), ImageDraw.Draw(hot)
    for segs, amount in cracks_with_amount:
        for (a, b, t, depth) in segs:
            if t > amount:
                continue
            w = max(1.0, (width - depth * 0.8) * (1.15 - 0.55 * t))
            _seg(dd, a, b, w + 3, (16, 6, 30, 220))
            _seg(ld, a, b, max(3, 9 - depth * 3), glow + (glow_a,))
            _seg(hd, a, b, w, (248, 232, 255, 255))
    out = img.copy()
    out.alpha_composite(masked(dark.filter(ImageFilter.GaussianBlur(0.8)), mask))
    out.alpha_composite(masked(lit.filter(ImageFilter.GaussianBlur(3)), alpha_mask(img, 2)))
    out.alpha_composite(masked(hot, mask))
    return out


# ---------------------------------------------------------------- sockets

def empty_socket(img, i, fresh):
    """Gem i is gone: a hollow socket with a last glow of its colour."""
    name, c, col, _, _ = GEMS[i]
    poly = OUTLINES[i]
    m = poly_mask(poly)
    hollow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(hollow)
    # Hollow: dark in the middle, a little lighter at the cut edge.
    for s in range(10, 0, -1):
        f = s / 10
        shade = (int(14 + 34 * f), int(8 + 22 * f), int(26 + 46 * f), 255)
        scaled = [(c[0] + (x - c[0]) * f, c[1] + (y - c[1]) * f) for (x, y) in poly]
        d.polygon(scaled, fill=shade)
    out = img.copy()
    out.paste(hollow, (0, 0), m)
    edge = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(edge).line(poly + [poly[0]], fill=(150, 120, 200, 200), width=1)
    out.alpha_composite(edge)
    # The last of its light, stronger right after it is taken.
    out.alpha_composite(masked(radial(c, 12, col, 120 if fresh else 70), m))
    rng = random.Random(300 + i)
    sd = ImageDraw.Draw(out)
    for _ in range(4 if fresh else 2):
        x = c[0] + rng.uniform(-5, 5)
        y = c[1] + rng.uniform(-5, 5)
        r = rng.uniform(0.7, 1.3)
        sd.ellipse([x - r, y - r, x + r, y + r], fill=col + (220,))
    return out


def stage_frame(base, k, hurt=False):
    """k gems taken (in hand-back order): empty sockets, cracks from each, a straining core."""
    cracks = []
    for i in range(k):
        age = k - (i + 1)
        amount = min(1.0, 0.42 + 0.2 * age) if not hurt else 0.5
        cracks += [(segs, amount) for segs in SOCKET_CRACKS[i]]
    if k >= 3 and not hurt:
        n = {3: 2, 4: 4, 5: 7}[k]
        cracks += [(segs, 0.55 + 0.1 * (k - 3)) for segs in HULL_CRACKS[:n]]
    img = draw_cracks(base, cracks, glow_a=110 if hurt else 150 + 10 * k, width=1.8 if hurt else 2.6)
    for i in range(k):
        img = empty_socket(img, i, fresh=(i == k - 1))
    if not hurt and k > 0:
        img.alpha_composite(radial(CORE, 22 + 3 * k, (215, 170, 255), 30 + 24 * k))
        img.alpha_composite(radial(CORE, 7 + k, (255, 255, 255), 40 + 20 * k))
    return img


def beam(img, i):
    """Vera wrings the last of gem i's power out of its empty socket."""
    name, (cx, cy), col, angle, _ = GEMS[i]
    a = math.radians(angle)
    ux, uy = math.cos(a), math.sin(a)
    nx, ny = -uy, ux
    start = 8
    reach = 320
    poly = [
        (cx + ux * start + nx * 4, cy + uy * start + ny * 4),
        (cx + ux * reach + nx * 15, cy + uy * reach + ny * 15),
        (cx + ux * reach - nx * 15, cy + uy * reach - ny * 15),
        (cx + ux * start - nx * 4, cy + uy * start - ny * 4),
    ]
    core = [
        (cx + ux * start + nx * 1.5, cy + uy * start + ny * 1.5),
        (cx + ux * reach + nx * 4, cy + uy * reach + ny * 4),
        (cx + ux * reach - nx * 4, cy + uy * reach - ny * 4),
        (cx + ux * start - nx * 1.5, cy + uy * start - ny * 1.5),
    ]
    out = img.copy()
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).polygon(poly, fill=col + (150,))
    out.alpha_composite(glow.filter(ImageFilter.GaussianBlur(6)))
    mid = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(mid).polygon(poly, fill=col + (210,))
    out.alpha_composite(mid.filter(ImageFilter.GaussianBlur(2)))
    hot = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(hot).polygon(core, fill=(255, 255, 255, 240))
    out.alpha_composite(hot.filter(ImageFilter.GaussianBlur(0.8)))
    rng = random.Random(500 + i)
    d = ImageDraw.Draw(out)
    for _ in range(16):
        t = rng.uniform(20, 300)
        off = rng.gauss(0, 7)
        x, y = cx + ux * t + nx * off, cy + uy * t + ny * off
        r = rng.uniform(0.6, 1.6)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, rng.randint(150, 255)))
    out.alpha_composite(radial((cx, cy), 26, col, 230))
    out.alpha_composite(radial((cx, cy), 9, (255, 255, 255), 230))
    return out


# ---------------------------------------------------------------- build

def build():
    frames = {}
    for k in range(1, 6):
        idle = stage_frame(IDLE, k)
        frames[f'prism{k}-idle'] = idle
        frames[f'prism{k}-attack'] = beam(idle, k - 1)
    frames['prism5-hurt'] = stage_frame(HURT, 5, hurt=True)
    frames['prism6-hurt'] = stage_frame(HURT, 6, hurt=True)
    for key, img in frames.items():
        img.save(os.path.join(BOSSES, key + '.webp'), 'WEBP', quality=88, method=6)
    return frames


def starfield(w, h, seed=5):
    rng = random.Random(seed)
    bg = Image.new('RGBA', (w, h), (11, 13, 22, 255))
    d = ImageDraw.Draw(bg)
    for _ in range(int(w * h / 2600)):
        x, y = rng.uniform(0, w), rng.uniform(0, h)
        r = rng.choice([0.6, 0.8, 1.0, 1.3])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(220, 230, 255, rng.randint(60, 200)))
    return bg


def sheet(title, subtitle, cells, path, cols=2, cell=300):
    gap, top, label = 16, 104, 62
    rows = math.ceil(len(cells) / cols)
    w = cols * cell + (cols + 1) * gap
    h = top + rows * (cell + label) + (rows + 1) * gap
    img = starfield(w, h)
    d = ImageDraw.Draw(img)
    f_title = ImageFont.truetype(FONT, 28)
    f_sub = ImageFont.truetype(FONT_REG, 18)
    f_lab = ImageFont.truetype(FONT, 19)
    f_note = ImageFont.truetype(FONT_REG, 16)
    d.text((gap + 4, 18), title, font=f_title, fill=(245, 238, 255, 255))
    d.text((gap + 4, 60), subtitle, font=f_sub, fill=(190, 182, 214, 255))
    for n, (head, note, frame, dot) in enumerate(cells):
        x = gap + (n % cols) * (cell + gap)
        y = top + gap + (n // cols) * (cell + label + gap)
        d.rounded_rectangle([x, y, x + cell, y + cell + label], radius=14, fill=(20, 22, 36, 210), outline=(60, 54, 92, 255), width=1)
        img.alpha_composite(frame.resize((cell - 20, cell - 20), Image.LANCZOS), (x + 10, y + 8))
        ty = y + cell - 6
        if dot:
            d.ellipse([x + 14, ty + 5, x + 28, ty + 19], fill=dot + (255,))
        d.text((x + (34 if dot else 14), ty), head, font=f_lab, fill=(245, 238, 255, 255))
        d.text((x + 14, ty + 28), note, font=f_note, fill=(175, 166, 205, 255))
    img.convert('RGB').save(path, quality=92)
    print('wrote', path, img.size)


if __name__ == '__main__':
    f = build()
    if '--preview' not in sys.argv:
        sys.exit(0)
    cells = [('Stage 1', 'all six gems', IDLE, None)]
    for k in range(1, 6):
        name, _, col, _, _ = GEMS[k - 1]
        cells.append((f'Stage {k + 1}: {name} out', f'you get {UPGRADES[k - 1]}', f[f'prism{k}-idle'], col))
    cells.append(('Stage 7: Umbral out', 'you get Red Nova; lights out', f['prism6-hurt'], GEMS[5][2]))
    cells.append(('Stage 4 attack', 'she burns the last of Tide', f['prism3-attack'], GEMS[2][2]))
    sheet("Vera's ship, stage by stage", 'Each gem leaves her ship as its pilot hands you the power.', cells, '/tmp/prism-stages-preview.jpg')
