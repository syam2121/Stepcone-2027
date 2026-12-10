"""Builds src/classic.css: the dark "classic" skin for every public page.

It reads the light stylesheets, and for every rule that uses one of the light-theme colours it writes the same rule
again under  html[data-theme="classic"]  with the dark equivalent colour. Run it again whenever a page stylesheet changes:

    python tools/make_classic_css.py
"""
import glob
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.join(SRC, 'styles', 'classic.css')
BASE = os.path.join(ROOT, 'tools', 'classic_base.css')
PREFIX = 'html[data-theme="classic"]'

SKIP = ('bootstrap-lite', 'index.css', 'themeEffects',
        'modern.css', 'StartingPage', 'PosterPage', 'FlagshipLoop', 'SiteFooter', 'LoadingAnimation', 'PaymentLoading',
        'classic', 'Classic', 'light.css', 'old/', 'pages/admin/', 'AboutStories')

BG = {'f8fafc': '#06151c', 'f8f9fa': '#06151c', 'ffffff': '#0b1f29', 'f1f5f9': '#112a36', 'eff5e6': '#112a36', 'f7f9f4': '#0b1f29',
      'e2e8f0': '#14303d', 'cbd5e1': '#2b434d', '636b2f': '#6fdc7a', '4f5625': '#5ccb69'}
TEXT = {'0f172a': '#e9f3f1', '334155': '#c5dad9', '475569': '#a3bcbd', '64748b': '#7b979c', '94a3b8': '#7b979c',
        '4f5625': '#8fe3a0', '636b2f': '#8fe3a0', '2563eb': '#5cc0ff', '1d4ed8': '#5cc0ff', 'b7791f': '#f2c14e'}
BORDER = {'e2e8f0': 'rgba(214, 238, 236, .14)', 'cbd5e1': 'rgba(214, 238, 236, .28)', 'cbd4a8': 'rgba(111, 220, 122, .35)',
          '636b2f': '#6fdc7a', '4f5625': '#8fe3a0', 'f1f5f9': 'rgba(214, 238, 236, .1)', 'ffffff': 'rgba(214, 238, 236, .2)'}

COLOR = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b')
GREEN_BG = re.compile(r'#636b2f|var\(--t-(?:olive|green)\)|var\(--m-accent\)', re.I)


def norm_hex(tok):
    h = tok.lstrip('#').lower()
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return h[:6]


def kind_of(prop):
    p = prop.strip().lower()
    if p.startswith('background'):
        return 'bg'
    if p.startswith('border') or p.startswith('outline') or p in ('column-rule',):
        return 'border'
    if 'shadow' in p or p == 'filter':
        return 'shadow'
    return 'text'


def rgba_parts(tok):
    m = re.match(r'rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+))?\s*\)', tok)
    if not m:
        return None
    r, g, b = int(float(m.group(1))), int(float(m.group(2))), int(float(m.group(3)))
    a = float(m.group(4)) if m.group(4) is not None else 1.0
    return r, g, b, a


def by_lightness(h, kind, tok):
    """Colours not in the tables: light backgrounds become dark surfaces, dark text becomes light text."""
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    sat = max(r, g, b) - min(r, g, b)
    if kind == 'bg':
        if lum > 0.94: return '#06151c'
        if lum > 0.88 and sat < 40: return '#0b1f29'
        if lum > 0.8 and sat < 40: return '#112a36'
    elif kind == 'border':
        if lum > 0.78 and sat < 40: return 'rgba(214, 238, 236, .2)'
    elif kind == 'text':
        if lum < 0.2 and sat < 60: return '#e9f3f1'
        if lum < 0.42 and sat < 50: return '#a3bcbd'
    return tok


def map_color(tok, kind):
    if tok.lower() == 'white':
        tok = '#ffffff'
    if tok.startswith('#'):
        h = norm_hex(tok)
        table = BG if kind == 'bg' else BORDER if kind == 'border' else TEXT
        if kind == 'shadow':
            return tok
        if kind == 'text' and h == 'ffffff':
            return tok
        if h in table:
            return table[h]
        return by_lightness(h, kind, tok)
    parts = rgba_parts(tok)
    if not parts:
        return tok
    r, g, b, a = parts
    if (r, g, b) == (255, 255, 255):
        if kind == 'bg':
            return 'rgba(11, 31, 41, %s)' % ('%g' % a)
        return tok
    if (r, g, b) == (15, 23, 42):
        if kind == 'shadow':
            return 'rgba(0, 0, 0, %s)' % ('%g' % min(a * 3.5, .6))
        return 'rgba(214, 238, 236, %s)' % ('%g' % a)
    if (r, g, b) == (99, 107, 47):
        return 'rgba(111, 220, 122, %s)' % ('%g' % a)
    return tok


def split_top(text, sep):
    out, depth, cur, quote = [], 0, '', ''
    for ch in text:
        if quote:
            cur += ch
            if ch == quote:
                quote = ''
            continue
        if ch in '"\'':
            quote = ch
            cur += ch
            continue
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        if ch == sep and depth == 0:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    if cur.strip():
        out.append(cur)
    return out


def convert_block(body):
    """Return the converted declarations that changed, or ''."""
    decls = []
    for d in split_top(body, ';'):
        if ':' not in d:
            continue
        prop, val = d.split(':', 1)
        decls.append([prop.strip(), val.strip()])
    green_bg = any(p.lower().startswith('background') and GREEN_BG.search(v) for p, v in decls)
    out = []
    for prop, val in decls:
        kind = kind_of(prop)
        important = ''
        v = val
        m = re.search(r'\s*!important\s*$', v)
        if m:
            important = ' !important'
            v = v[:m.start()]
        new = COLOR.sub(lambda mm: map_color(mm.group(0), kind), v)
        if green_bg and prop.lower() == 'color' and re.fullmatch(r'\s*(#fff(?:fff)?|white)\s*', new, re.I):
            new = '#04130c'
        if new != v:
            out.append('%s: %s%s' % (prop, new, important))
    return ';\n  '.join(out)


def prefix_selector(sel):
    sel = sel.strip()
    if not sel:
        return ''
    if sel.startswith(':root'):
        return PREFIX + sel[len(':root'):]
    if sel == 'html' or sel.startswith('html ') or sel.startswith('html.') or sel.startswith('html:'):
        return PREFIX + sel[len('html'):]
    return PREFIX + ' ' + sel


def parse_rules(css):
    """Yield (header, body) for each top-level block in css."""
    i, n = 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j == -1:
            break
        header = css[i:j].strip()
        depth, k, quote = 1, j + 1, ''
        while k < n and depth:
            ch = css[k]
            if quote:
                if ch == quote:
                    quote = ''
            elif ch in '"\'':
                quote = ch
            elif ch == '{':
                depth += 1
            elif ch == '}':
                depth -= 1
            k += 1
        yield header, css[j + 1:k - 1]
        i = k


def convert(css):
    out = []
    for header, body in parse_rules(css):
        if header.startswith('@media') or header.startswith('@supports'):
            inner = convert(body)
            if inner.strip():
                out.append('%s {\n%s\n}' % (header, inner))
            continue
        if header.startswith('@'):
            continue
        if '{' in body:          # a rule with nested rules: leave to the hand-written base
            continue
        conv = convert_block(body)
        if not conv:
            continue
        sels = [prefix_selector(s) for s in split_top(header, ',')]
        sels = [s for s in sels if s]
        if sels:
            out.append('%s {\n  %s;\n}' % (',\n'.join(sels), conv))
    return '\n'.join(out)


def main():
    files = []
    for p in glob.glob(os.path.join(SRC, '**', '*.css'), recursive=True):
        rel = os.path.relpath(p, SRC).replace('\\', '/')
        if any(k in rel for k in SKIP):
            continue
        files.append(p)
    files.sort()
    parts = ['/* GENERATED by tools/make_classic_css.py from the light stylesheets. Do not edit by hand: edit tools/classic_base.css or the page stylesheet, then run the script again. */']
    parts.append(open(BASE, encoding='utf-8').read())
    total = 0
    for p in files:
        css = re.sub(r'/\*.*?\*/', '', open(p, encoding='utf-8').read(), flags=re.S)
        conv = convert(css)
        if conv.strip():
            parts.append('/* %s */\n%s' % (os.path.relpath(p, SRC).replace('\\', '/'), conv))
            total += conv.count('{')
    open(OUT, 'w', encoding='utf-8').write('\n\n'.join(parts) + '\n')
    print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB from', len(files), 'files,', total, 'rules')


if __name__ == '__main__':
    main()
