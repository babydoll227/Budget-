# Generates the Keel app icons from a hand-drawn SVG.
# Run: python3 design/make_icons.py   (needs: pip install cairosvg)
# Mark: an anchor (keel / steady) with two small dollar signs set into the flukes in the background colour.
import math, os
import cairosvg

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public')
STORE = os.environ.get('STORE_ICON', os.path.join(HERE, 'app-store-icon-1024.png'))

TOP, BOT = '#34AAFF', '#4048E2'   # same sky-blue -> indigo gradient as the app's previous icon / accent


def f(v):
    return f'{v:.1f}'


def dollar(cx, cy, h, sw):
    """A $ drawn as strokes, centred on (cx, cy), h tall. Returns SVG for a mask (black = cut)."""
    p = lambda x, y: f'{f(cx + x * h)} {f(cy + y * h)}'
    s = (f'M {p(.23,-.25)} C {p(.17,-.34)} {p(.09,-.37)} {p(0,-.37)} '
         f'C {p(-.14,-.37)} {p(-.23,-.29)} {p(-.23,-.18)} '
         f'C {p(-.23,-.04)} {p(-.10,-.02)} {p(0,0)} '
         f'C {p(.12,.02)} {p(.24,.06)} {p(.24,.19)} '
         f'C {p(.24,.31)} {p(.13,.38)} {p(0,.38)} '
         f'C {p(-.10,.38)} {p(-.20,.34)} {p(-.25,.25)}')
    bars = f'M {p(0,-.52)} L {p(0,-.37)} M {p(0,.38)} L {p(0,.53)}'
    return (f'<path d="{s}" fill="none" stroke="url(#bgu)" stroke-width="{f(sw)}" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="{bars}" fill="none" stroke="url(#bgu)" stroke-width="{f(sw)}" stroke-linecap="round"/>')


def anchor_parts():
    """Anchor geometry on a 1024 canvas (glyph spans roughly y 150..770)."""
    cx = 512
    ring_c, ring_r, ring_w = 214, 54, 50
    stock_y, stock_half, stock_w = 340, 150, 56
    C, R, beta = 420, 300, 20          # arms: arc centre y, radius, tips this many degrees below centre line
    arm_w, shank_w = 56, 60
    b = math.radians(beta)
    lx, ty = cx - R * math.cos(b), C + R * math.sin(b)
    rx = cx + R * math.cos(b)
    bottom = C + R
    shapes = [
        f'<circle cx="{cx}" cy="{ring_c}" r="{ring_r}" fill="none" stroke="#fff" stroke-width="{ring_w}"/>',
        f'<path d="M {cx} {ring_c + ring_r} L {cx} {bottom - 20}" stroke="#fff" stroke-width="{shank_w}"/>',
        f'<path d="M {cx - stock_half} {stock_y} L {cx + stock_half} {stock_y}" stroke="#fff" stroke-width="{stock_w}" stroke-linecap="round"/>',
        f'<path d="M {f(lx)} {f(ty)} A {R} {R} 0 0 0 {f(rx)} {f(ty)}" fill="none" stroke="#fff" stroke-width="{arm_w}"/>',
        f'<circle cx="{cx}" cy="{bottom - 6}" r="44" fill="#fff"/>',
    ]
    cuts = []
    P = lambda q: f'{f(q[0])} {f(q[1])}'
    for side in (-1, 1):
        th = math.pi - b if side < 0 else b
        tx = cx + R * math.cos(th)
        d = (-math.sin(th), math.cos(th)) if side < 0 else (math.sin(th), -math.cos(th))   # onward along the arm, past its tip
        n = (-d[1], d[0])
        L, W, back = 150, 82, 26
        B = (tx - d[0] * back, ty - d[1] * back)
        apex = (B[0] + d[0] * L, B[1] + d[1] * L)
        b1 = (B[0] + n[0] * W - d[0] * 34, B[1] + n[1] * W - d[1] * 34)
        b2 = (B[0] - n[0] * W - d[0] * 34, B[1] - n[1] * W - d[1] * 34)
        notch = (B[0] + d[0] * 18, B[1] + d[1] * 18)
        shapes.append(f'<path d="M {P(apex)} L {P(b1)} Q {P(notch)} {P(b2)} Z" fill="#fff" stroke="#fff" stroke-width="16" stroke-linejoin="round"/>')
        g = (B[0] + d[0] * 50, B[1] + d[1] * 50)
        cuts.append(dollar(g[0], g[1], 58, 11))
    return shapes, cuts


def svg(kind):
    """kind: any (squircle, transparent corners) | full (opaque full-bleed) | maskable (full-bleed, glyph in safe zone)."""
    scale = {'any': .80, 'full': .80, 'maskable': .62}[kind]
    shapes, cuts = anchor_parts()
    bg = '<rect width="1024" height="1024" fill="url(#bg)"/>'
    if kind == 'any':
        bg = '<rect x="20" y="20" width="984" height="984" rx="224" fill="url(#bg)"/>'
    # glyph is drawn in a box ~ y 172..848; shift so its visual centre lands at 512
    inv = lambda X, Y: (512 + (X - 512) / scale, 462 + (Y - 512) / scale)
    t = f'translate(512 512) scale({scale}) translate(-512 -462)'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2=".18" y2="1"><stop offset="0" stop-color="{TOP}"/><stop offset="1" stop-color="{BOT}"/></linearGradient>
<linearGradient id="bgu" gradientUnits="userSpaceOnUse" x1="{f(inv(0,0)[0])}" y1="{f(inv(0,0)[1])}" x2="{f(inv(184,1024)[0])}" y2="{f(inv(184,1024)[1])}"><stop offset="0" stop-color="{TOP}"/><stop offset="1" stop-color="{BOT}"/></linearGradient>
<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>
{bg}
<g transform="{t}">
<g opacity=".28" filter="url(#sh)" transform="translate(0 10)"><g style="fill-opacity:1">{''.join(shapes).replace('#fff', '#1A1F7A')}</g></g>
<g>{''.join(shapes)}</g><g>{''.join(cuts)}</g>
</g>
</svg>
'''


def png(kind, size, path, opaque=False):
    data = svg(kind).encode()
    cairosvg.svg2png(bytestring=data, write_to=path, output_width=size, output_height=size)
    if opaque:
        from PIL import Image
        im = Image.open(path).convert('RGB'); im.save(path)


if __name__ == '__main__':
    for kind in ('any', 'full', 'maskable'):
        open(os.path.join(HERE, f'keel-icon-{kind}.svg'), 'w').write(svg(kind))
    png('any', 192, f'{OUT}/icon-192.png')
    png('any', 512, f'{OUT}/icon-512.png')
    png('maskable', 192, f'{OUT}/icon-maskable-192.png', opaque=True)
    png('maskable', 512, f'{OUT}/icon-maskable-512.png', opaque=True)
    png('full', 180, f'{OUT}/apple-touch-icon.png', opaque=True)
    png('full', 1024, STORE, opaque=True)
    # favicon: rounded tile, no shadow filter (crisper at 16-32 px)
    fav = svg('any').replace(' filter="url(#sh)"', '').replace('opacity=".28"', 'opacity="0"')
    open(f'{OUT}/favicon.svg', 'w').write(fav)
    print('ok')
