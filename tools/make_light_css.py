"""Builds src/light.css: the LIGHT mode of the site, designed from the dark (classic) design.

The dark skin is the real design. Light mode keeps the same layout, effects and accent colours, but turns the
dark teal surfaces into soft white / pale-teal ones and the light text into dark teal ink.
It reads src/classic.css and src/old/*.css and writes the same rules again under  html[data-mode="light"]  with mapped colours.

    python tools/make_classic_css.py
    python tools/make_light_css.py
"""
import colorsys
import glob
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_classic_css import parse_rules, split_top, kind_of, COLOR, rgba_parts, norm_hex  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.join(SRC, 'light.css')
BASE = os.path.join(ROOT, 'tools', 'light_base.css')
OVERRIDES = os.path.join(ROOT, 'tools', 'light_overrides.css')
MODE = 'html[data-mode="light"]'
CLASSIC = 'html[data-theme="classic"]'
CLASSIC_LIGHT = 'html[data-theme="classic"][data-mode="light"]'


def fmt(a):
    return '%g' % round(a, 3)


def rgb_of(h, l, s):
    return [round(x * 255) for x in colorsys.hls_to_rgb(h, max(0, min(1, l)), max(0, min(1, s)))]


def hexc(h, l, s):
    r, g, b = rgb_of(h, l, s)
    return '#%02x%02x%02x' % (r, g, b)


def with_alpha(h, l, s, a):
    r, g, b = rgb_of(h, l, s)
    return 'rgba(%d, %d, %d, %s)' % (r, g, b, fmt(a))


def map_rgb(r, g, b, a, kind):
    """A colour token for the light mode, or None to leave the colour alone."""
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    accent = s > 0.35 and 0.45 < l < 0.85
    if kind == 'bg':
        if accent:
            nl = 0.45 if 0.5 < h < 0.75 else 0.28   # blues stay brighter than greens so buttons keep their punch
            return hexc(h, nl, min(s, 0.7)) if a >= 0.5 else with_alpha(h, nl, min(s, 0.7), a * 0.55)
        if l < 0.42:
            # one consistent set of light surfaces, in the order of the dark ones:
            # the darkest (page) -> pale page tint, cards -> white, raised/hover -> soft teal tint
            if l < 0.09:
                tok = (243, 248, 248)
            elif l < 0.16:
                tok = (255, 255, 255)
            else:
                tok = (234, 243, 242)
            if a >= 1:
                return '#%02x%02x%02x' % tok
            return 'rgba(%d, %d, %d, %s)' % (tok[0], tok[1], tok[2], fmt(a))
        return None
    if kind == 'border':
        if l > 0.8 and s < 0.35:
            return 'rgba(6, 21, 28, %s)' % fmt(min(1, a * 0.95))
        if accent:
            return with_alpha(h, 0.34, min(s, 0.62), min(1, a * 1.1))
        return None
    if kind == 'shadow':
        if r < 30 and g < 30 and b < 30:
            return 'rgba(15, 40, 50, %s)' % fmt(min(0.28, a * 0.4))
        if accent:
            return with_alpha(h, 0.36, min(s, 0.62), a * 0.6)
        return None
    if kind == 'fill':                                  # SVG shapes: dark fills are surfaces, light fills are ink
        if l < 0.42 and not accent:
            return map_rgb(r, g, b, a, 'bg')
        return map_rgb(r, g, b, a, 'text')
    # text
    if l > 0.5:
        if s < 0.35:
            nl = 0.1 + (0.95 - l) * 0.78
        else:
            nl = min(0.36, 0.16 + (0.95 - l) * 0.6)   # coloured text: deep enough to read on white
        nl = max(0.08, min(0.46, nl))
        ns = s * 0.85
        return hexc(h, nl, ns) if a >= 1 else with_alpha(h, nl, ns, a)
    return None


def map_color(tok, kind):
    t = tok.lower()
    if t == 'white':
        t = '#ffffff'
    if t.startswith('#'):
        hx = norm_hex(t)
        r, g, b = int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16)
        a = 1.0
    else:
        p = rgba_parts(t)
        if not p:
            return tok
        r, g, b, a = p
    if (r, g, b) == (255, 255, 255):
        if kind == 'fill':
            return tok
        if kind == 'text':
            return '#0b1f29'
        if kind == 'bg' and a < 0.5:
            return 'rgba(6, 21, 28, %s)' % fmt(a * 0.7)
        return tok
    out = map_rgb(r, g, b, a, kind)
    return out if out else tok


GREEN_BG = re.compile(r'#6fdc7a|#5ccb69|#8de896|var\(--t-(?:olive|green)\)|var\(--m-accent\)', re.I)
DARK_TEXT = re.compile(r'\s*(#04130c|#06151c|#0b1f29|#000|#000000)\s*', re.I)


def has_accent(value):
    for tok in COLOR.findall(value):
        t = tok.lower()
        if t.startswith('#'):
            hx = norm_hex(t)
            r, g, b = int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16)
        else:
            p = rgba_parts(t)
            if not p or p[3] < 0.5:
                continue
            r, g, b = p[0], p[1], p[2]
        h, l, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if sat > 0.35 and 0.45 < l < 0.85:
            return True
    return False


def convert_block(body):
    decls = []
    for d in split_top(body, ';'):
        if ':' not in d:
            continue
        prop, val = d.split(':', 1)
        decls.append([prop.strip(), val.strip()])
    green_bg = any(p.lower().startswith('background') and (GREEN_BG.search(v) or has_accent(v)) for p, v in decls)
    out = []
    for prop, val in decls:
        if prop.startswith('--'):
            continue
        kind = 'fill' if prop.strip().lower() == 'fill' else kind_of(prop)
        important = ''
        v = val
        m = re.search(r'\s*!important\s*$', v)
        if m:
            important = ' !important'
            v = v[:m.start()]
        new = COLOR.sub(lambda mm: map_color(mm.group(0), kind), v)
        if green_bg and prop.lower() == 'color' and (DARK_TEXT.fullmatch(v) or re.fullmatch(r'\s*(#fff(?:fff)?|white)\s*', v, re.I)):
            new = '#ffffff'
        if new != v:
            out.append('%s: %s%s' % (prop, new, important))
    return ';\n  '.join(out)


def sel_light(sel):
    sel = sel.strip()
    if sel.startswith(CLASSIC):
        return CLASSIC_LIGHT + sel[len(CLASSIC):]
    if sel == 'html' or sel.startswith('html ') or sel.startswith('html.') or sel.startswith('html:'):
        return MODE + sel[len('html'):]
    if sel.startswith(':root'):
        return MODE + sel[len(':root'):]
    return MODE + ' ' + sel


def convert(css):
    out = []
    for header, body in parse_rules(css):
        if header.startswith('@media') or header.startswith('@supports'):
            inner = convert(body)
            if inner.strip():
                out.append('%s {\n%s\n}' % (header, inner))
            continue
        if header.startswith('@') or '{' in body:
            continue
        conv = convert_block(body)
        if not conv:
            continue
        sels = [sel_light(s) for s in split_top(header, ',') if s.strip()]
        out.append('%s {\n  %s;\n}' % (',\n'.join(sels), conv))
    return '\n'.join(out)


def main():
    parts = ['/* GENERATED by tools/make_light_css.py. Do not edit by hand: edit tools/light_base.css or tools/light_overrides.css, then run the script again. */']
    parts.append(open(BASE, encoding='utf-8').read())
    files = [os.path.join(SRC, 'classic.css')] + sorted(glob.glob(os.path.join(SRC, 'old', '*.css')))
    total = 0
    for p in files:
        css = re.sub(r'/\*.*?\*/', '', open(p, encoding='utf-8').read(), flags=re.S)
        conv = convert(css)
        if conv.strip():
            parts.append('/* %s */\n%s' % (os.path.relpath(p, SRC).replace('\\', '/'), conv))
            total += conv.count('{')
    parts.append(open(OVERRIDES, encoding='utf-8').read())   # hand-tuned rules last, so they win
    open(OUT, 'w', encoding='utf-8').write('\n\n'.join(parts) + '\n')
    print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB,', total, 'rules')


if __name__ == '__main__':
    main()
