"""Chrome Web Store promo images (the loupe design): the small tile (440x280) and the marquee (1400x560).

Run from apps/website:  python3 docs/brand/store/build.py
It writes c-tile.html and c-marquee.html into docs/brand/store/; render each at its own size:
  chrome --headless=new --hide-scrollbars --window-size=440,280 --screenshot=docs/brand/store/c-tile.png file://$PWD/docs/brand/store/c-tile.html
  chrome --headless=new --hide-scrollbars --window-size=1400,560 --screenshot=docs/brand/store/c-marquee.png file://$PWD/docs/brand/store/c-marquee.html
"""
from pathlib import Path

OUT = Path(__file__).parent
NM = '../../../node_modules'
MEDIA = '../../../public/media'
ICON = '../../../public/icon256.png'

BASE = f'''
@font-face{{font-family:S;font-weight:400 900;src:url({NM}/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2)}}
@font-face{{font-family:M;font-weight:500;src:url({NM}/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2)}}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:var(--w);height:var(--h);overflow:hidden;background:#08090b;color:#f2f3f5;font-family:S,sans-serif;-webkit-font-smoothing:antialiased}}
.stage{{position:relative;width:var(--w);height:var(--h);overflow:hidden}}
.abs{{position:absolute}}
.m{{font-family:M,monospace;font-weight:500;letter-spacing:.12em;text-transform:uppercase}}
.dim{{color:#9096a3}} .cy{{color:#3fd4ff}}
.gr{{background:linear-gradient(90deg,#3fd4ff,#8a5cff 75%);-webkit-background-clip:text;background-clip:text;color:transparent}}
.brand{{display:flex;align-items:center;font-weight:750;letter-spacing:-.03em}}
.brand img{{display:block}}
h1{{font-weight:800;letter-spacing:-.045em;line-height:.98}}
'''

GLOW = {
    'c': 'radial-gradient(520px 520px at 0% 0%,rgba(13,108,143,.45),transparent 70%),radial-gradient(520px 520px at 30% 120%,rgba(75,42,168,.4),transparent 70%)',
}


def page(name, w, h, glow, css, body):
    html = f'''<!doctype html><html><head><meta charset="utf-8"><title>{name}</title>
<style>:root{{--w:{w}px;--h:{h}px}}{BASE}.stage{{background:{GLOW[glow]},#08090b}}{css}</style></head>
<body><div class="stage">{body}</div></body></html>'''
    (OUT / f'{name}.html').write_text(html)


def brand(icon, size, gap=None):
    return f'<div class="brand" style="font-size:{size}px;gap:{gap or round(icon * .28)}px"><img src="{ICON}" width="{icon}" height="{icon}" alt="">LaQta</div>'


# ======================================================================== C: loupe over a real capture
# Orbit Overview, 1920x1000 CSS px. The loupe centres on the revenue peak; inside it is the native 6x tile
# overview-t2, which covers page rect [480, 260, 640, 360].
LOUPE_CSS = '''
.shot{position:absolute;border-radius:16px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.14)}
.shot img{display:block;width:100%}
.shade{position:absolute;inset:0}
.loupe{position:absolute;border-radius:50%;overflow:hidden;background-repeat:no-repeat;
  box-shadow:0 0 0 var(--ring) #f2f3f5,0 0 0 calc(var(--ring) + 2px) rgba(8,9,11,.5),0 24px 60px rgba(0,0,0,.55),0 0 80px rgba(63,212,255,.35)}
.zoomtag{position:absolute;transform:translate(-50%,-50%);font-family:M,monospace;font-weight:500;border-radius:99px;background:#3fd4ff;color:#08090b;white-space:nowrap}
'''


def loupe(base_x, base_y, base_w, cx, cy, R, Z, ring, tfs):
    """Loupe at page point (cx, cy) on a base capture drawn at (base_x, base_y) base_w px wide; Z screen px per page px inside."""
    s = base_w / 1920
    sx, sy = base_x + cx * s, base_y + cy * s
    bx, by = -((cx - 480) * Z - R), -((cy - 260) * Z - R)
    return f'''<div class="loupe" style="left:{sx - R:.1f}px;top:{sy - R:.1f}px;width:{2 * R}px;height:{2 * R}px;--ring:{ring}px;
background-image:url({MEDIA}/hero/overview-t2.webp);background-size:{640 * Z}px {360 * Z}px;background-position:{bx:.1f}px {by:.1f}px"></div>
<div class="zoomtag" style="left:{sx:.1f}px;top:{sy + R + ring:.1f}px;font-size:{tfs}px;padding:{tfs * .4:.0f}px {tfs * .9:.0f}px">7× · sharp</div>'''


PEAK = (805, 438)
page('c-marquee', 1400, 560, 'c', LOUPE_CSS, f'''
<div class="shot" style="left:520px;top:70px;width:1060px"><img src="{MEDIA}/hero/overview-full.webp" alt=""></div>
<div class="shade" style="background:linear-gradient(90deg,#08090b 36%,rgba(8,9,11,.85) 42%,rgba(8,9,11,0) 62%)"></div>
{loupe(520, 70, 1060, *PEAK, 168, 2.8, 5, 14)}
<div class="abs" style="left:80px;top:64px">{brand(54, 32)}</div>
<div class="abs m cy" style="left:82px;top:184px;font-size:14px">Up to 7× resolution</div>
<h1 class="abs" style="left:76px;top:214px;font-size:68px">Zoom in.<br><span class="gr">Still sharp.</span></h1>
<p class="abs dim" style="left:80px;top:384px;font-size:21px;line-height:1.45;width:430px">Captures you can crop, zoom and print. Every pixel made on your device.</p>
''')

page('c-tile', 440, 280, 'c', LOUPE_CSS, f'''
<div class="shot" style="left:80px;top:24px;width:560px;border-radius:10px"><img src="{MEDIA}/hero/overview-full.webp" alt=""></div>
<div class="shade" style="background:linear-gradient(90deg,#08090b 22%,rgba(8,9,11,.82) 38%,rgba(8,9,11,0) 58%)"></div>
{loupe(80, 24, 560, *PEAK, 88, 1.6, 3, 10)}
<div class="abs" style="left:22px;top:20px">{brand(28, 18)}</div>
<h1 class="abs" style="left:21px;top:176px;font-size:32px;line-height:1">Zoom in.<br><span class="gr">Still sharp.</span></h1>
''')
print('ok')
