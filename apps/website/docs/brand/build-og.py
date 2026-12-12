"""Builds the 1200x630 social card (docs/brand/og.svg; fonts and icon embedded, so the file stands alone).

Run from apps/website:  python3 docs/brand/build-og.py . docs/brand
Then render public/og.png at 1200x630, e.g. with headless Chrome:
  chrome --headless=new --hide-scrollbars --window-size=1200,630 --screenshot=public/og.png file://$PWD/docs/brand/og.svg
"""
import base64, math, sys
from pathlib import Path

WEB = Path(sys.argv[1])  # apps/website
OUT = Path(sys.argv[2])
NM = WEB / 'node_modules'


def b64(p):
    return base64.b64encode(Path(p).read_bytes()).decode()


SANS = b64(NM / '@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2')
MONO = b64(NM / '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2')
ICON = b64(WEB / 'public/icon256.png')

HEAD = f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
<style>
@font-face{{font-family:"Schibsted Grotesk";font-weight:400 900;src:url(data:font/woff2;base64,{SANS}) format("woff2")}}
@font-face{{font-family:"JetBrains Mono";font-weight:500;src:url(data:font/woff2;base64,{MONO}) format("woff2")}}
.s{{font-family:"Schibsted Grotesk",sans-serif}}
.m{{font-family:"JetBrains Mono",monospace;font-weight:500}}
</style>'''

ICON_IMG = lambda x, y, s: f'<image x="{x}" y="{y}" width="{s}" height="{s}" href="data:image/png;base64,{ICON}"/>'

GRAD = '''<linearGradient id="gr" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#3fd4ff"/><stop offset=".75" stop-color="#8a5cff"/></linearGradient>'''

# typical vs LaQta split; the divider halves the headline number
CX0, CY0, CW, CH = 664, 64, 472, 502  # card
DIV = CX0 + CW // 2  # divider x: card centre, splitting the number
CHX0, CHX1, CHY0, CHY1 = CX0 + 24, CX0 + CW - 24, 334, 544  # chart box


def f(x):
    """Revenue curve (y in px) over the chart box."""
    u = (x - CHX0) / (CHX1 - CHX0)
    v = 0.22 + 0.42 * u + 0.16 * math.sin(u * 8.2 + 0.9) + 0.05 * math.sin(u * 23 + 1.3) + 0.025 * math.sin(u * 41)
    return CHY1 - 20 - v * (CHY1 - CHY0 - 40)


pts = [(x, f(x)) for x in [CHX0 + i * 2 for i in range(int((CHX1 - CHX0) / 2) + 1)]]
line = 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in pts)
area = line + f' L{CHX1},{CHY1} L{CHX0},{CHY1} Z'

# blocky version: what a 1x capture looks like zoomed in
C = 17
blocks = []
x = CHX0
while x < CHX1:
    yc = f(x + C / 2)
    row = math.floor((yc - CHY0) / C)
    y = CHY0 + row * C
    blocks.append(f'<rect x="{x}" y="{y}" width="{C}" height="{C}" fill="#5b7fd6"/>')
    frac = (yc - y) / C
    if frac < 0.4:
        blocks.append(f'<rect x="{x}" y="{y - C}" width="{C}" height="{C}" fill="#2c3550"/>')
    elif frac > 0.6:
        blocks.append(f'<rect x="{x}" y="{y + C}" width="{C}" height="{C}" fill="#2c3550"/>')
    yy = y + C * (2 if frac > 0.6 else 1)
    while yy < CHY1:
        a = max(0.05, 0.22 - 0.17 * (yy - y) / (CHY1 - y))
        blocks.append(f'<rect x="{x}" y="{yy}" width="{C}" height="{C}" fill="#3a4f9a" fill-opacity="{a:.2f}"/>')
        yy += C
    x += C
blocks = '\n'.join(blocks)

px = 1030  # tooltip point on the crisp side
py = f(px)


def scene(sharp: bool):
    blur = '' if sharp else ' filter="url(#soft)"'
    grid = ''.join(
        f'<line x1="{CHX0}" x2="{CHX1}" y1="{CHY0 + i * 60}" y2="{CHY0 + i * 60}" stroke="#fff" stroke-opacity=".06"/>'
        for i in range(5)
    )
    if sharp:
        chart = f'''<path d="{area}" fill="url(#ar)"/>
<path d="{line}" fill="none" stroke="url(#gr)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<line x1="{px}" x2="{px}" y1="{py}" y2="{CHY1}" stroke="#fff" stroke-opacity=".25" stroke-dasharray="3 4"/>
<circle cx="{px}" cy="{py}" r="6" fill="#08090b" stroke="#fff" stroke-width="2.5"/>
<g transform="translate({px - 66},{py - 58})"><rect width="132" height="38" rx="9" fill="#1a1d24" stroke="#fff" stroke-opacity=".14"/>
<text x="12" y="16" class="m" font-size="10" fill="#9096a3">NOV 18</text><text x="12" y="31" class="s" font-size="14" font-weight="700" fill="#f2f3f5">$2,140</text>
<text x="120" y="31" text-anchor="end" class="m" font-size="10" fill="#4ade80">+8.1%</text></g>'''
    else:
        chart = blocks
    return f'''{grid}
<g{blur}>
<text x="{DIV}" y="166" text-anchor="middle" class="s" font-size="17" fill="#9096a3">Revenue · last 30 days</text>
<text x="{DIV}" y="256" text-anchor="middle" class="s" font-size="92" font-weight="800" letter-spacing="-4" fill="#f2f3f5">$48,210</text>
<g transform="translate({DIV - 39},280)"><rect width="78" height="30" rx="15" fill="#4ade80" fill-opacity=".14"/>
<text x="39" y="20" text-anchor="middle" class="s" font-size="15" font-weight="650" fill="#4ade80">↑ 12.4%</text></g>
</g>
{chart}'''


A = f'''{HEAD}
<defs>
{GRAD}
<radialGradient id="g1" cx="980" cy="40" r="560" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0d6c8f" stop-opacity=".55"/><stop offset="1" stop-color="#0d6c8f" stop-opacity="0"/></radialGradient>
<radialGradient id="g2" cx="1160" cy="640" r="520" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#4b2aa8" stop-opacity=".5"/><stop offset="1" stop-color="#4b2aa8" stop-opacity="0"/></radialGradient>
<radialGradient id="g3" cx="40" cy="660" r="420" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0d6c8f" stop-opacity=".22"/><stop offset="1" stop-color="#0d6c8f" stop-opacity="0"/></radialGradient>
<linearGradient id="ar" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5b8cff" stop-opacity=".32"/><stop offset="1" stop-color="#5b8cff" stop-opacity="0"/></linearGradient>
<filter id="soft" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
<clipPath id="card"><rect x="{CX0}" y="{CY0}" width="{CW}" height="{CH}" rx="22"/></clipPath>
<clipPath id="L"><rect x="{CX0}" y="{CY0}" width="{DIV - CX0}" height="{CH}"/></clipPath>
<clipPath id="R"><rect x="{DIV}" y="{CY0}" width="{CX0 + CW - DIV}" height="{CH}"/></clipPath>
<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="28"/></filter>
</defs>
<rect width="1200" height="630" fill="#08090b"/>
<rect width="1200" height="630" fill="url(#g1)"/><rect width="1200" height="630" fill="url(#g2)"/><rect width="1200" height="630" fill="url(#g3)"/>

{ICON_IMG(72, 62, 52)}
<text x="136" y="99" class="s" font-size="30" font-weight="750" letter-spacing="-.8" fill="#f2f3f5">LaQta</text>

<text x="74" y="222" class="m" font-size="13" letter-spacing="1.6" fill="#3fd4ff">FREE CHROME EXTENSION · OPEN SOURCE</text>
<text class="s" font-size="64" font-weight="800" letter-spacing="-2.9" fill="#f2f3f5"><tspan x="70" y="298">Screenshots</tspan><tspan x="70" y="364">that survive</tspan><tspan x="70" y="430" fill="url(#gr)">the zoom.</tspan></text>
<text class="s" font-size="20" fill="#9096a3"><tspan x="73" y="486">Up to 7× the resolution of a normal capture.</tspan><tspan x="73" y="514">Nothing leaves your browser.</tspan></text>
<text x="74" y="568" class="m" font-size="13" letter-spacing=".5" fill="#6b707b">laqta.org</text>

<rect x="{CX0 + 30}" y="{CY0 + 50}" width="{CW - 60}" height="{CH - 40}" rx="22" fill="#000" opacity=".7" filter="url(#sh)"/>
<rect x="{CX0}" y="{CY0}" width="{CW}" height="{CH}" rx="22" fill="#0e1013"/>
<g clip-path="url(#card)">
<g clip-path="url(#L)">{scene(False)}</g>
<g clip-path="url(#R)">{scene(True)}</g>
<rect x="{CX0}" y="{CY0}" width="{CW}" height="62" fill="#0e1013" fill-opacity=".9"/>
<line x1="{CX0}" x2="{CX0 + CW}" y1="{CY0 + 62}" y2="{CY0 + 62}" stroke="#fff" stroke-opacity=".08"/>
<text x="{CX0 + 26}" y="{CY0 + 37}" class="m" font-size="12" letter-spacing="1.2" fill="#9096a3">TYPICAL · 1×</text>
<text x="{CX0 + CW - 26}" y="{CY0 + 37}" text-anchor="end" class="m" font-size="12" letter-spacing="1.2" fill="#3fd4ff">LAQTA · 7×</text>
<line x1="{DIV}" x2="{DIV}" y1="{CY0}" y2="{CY0 + CH}" stroke="#fff" stroke-opacity=".85" stroke-width="2"/>
</g>
<rect x="{CX0 + .5}" y="{CY0 + .5}" width="{CW - 1}" height="{CH - 1}" rx="21.5" fill="none" stroke="#fff" stroke-opacity=".12"/>
<g transform="translate({DIV},{CY0 + 31})"><circle r="17" fill="#f2f3f5"/>
<path d="M-4 -5 L-9 0 L-4 5 M4 -5 L9 0 L4 5" fill="none" stroke="#08090b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>
</svg>'''

(OUT / 'og.svg').write_text(A)
print('ok')
