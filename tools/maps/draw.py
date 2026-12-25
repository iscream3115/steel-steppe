"""메뉴의 작전 지도 9장을 그린다:  python -P tools/maps/draw.py <Natural Earth 폴더> [지도 번호 …]
바탕(지형, 해안, 강, 호수, 철길)은 Natural Earth(퍼블릭 도메인)이고, 전선과 화살표는 fronts.py 에 직접 적은 좌표다.
Natural Earth 폴더에 있어야 하는 것: HYP_50M_SR.tif, ne_10m_{land,lakes,rivers_lake_centerlines,rivers_europe,railroads}.geojson
전쟁 뒤에 생긴 저수지는 그리지 않는다. 다 그리면 시나리오 핀의 그림 위 좌표를 찍어 준다 (js/paper.js 의 AT)."""
import json, math, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from fronts import SHEETS, CITIES, SCEN
Image.MAX_IMAGE_PIXELS = None
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'maps')
W, H, Q = 2100, 1623, 2            # 그림 크기, 확대해서 그리는 배수
BLUE, RED, INK, WATER = (42, 82, 140), (176, 38, 32), (44, 40, 32), (92, 132, 146)
FD = os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts')
def font(n, s): return ImageFont.truetype(os.path.join(FD, n), round(s * Q))

class Proj:
    """람베르트 정각원추도법. km 은 그림 높이"""
    def __init__(s, lon, lat, km):
        r = math.radians; s.l0, s.p0 = r(lon), r(lat); a, b = r(lat - 3), r(lat + 3); t = lambda p: math.tan(math.pi / 4 + p / 2)
        s.n = math.log(math.cos(a) / math.cos(b)) / math.log(t(b) / t(a)); s.F = math.cos(a) * t(a) ** s.n / s.n; s.r0 = s.F / t(s.p0) ** s.n; s.k = H / km * 6371
    def __call__(s, lon, lat):
        lon, lat = np.radians(np.asarray(lon, float)), np.radians(np.asarray(lat, float)); r = s.F / np.tan(math.pi / 4 + lat / 2) ** s.n; th = s.n * (lon - s.l0)
        return W / 2 + s.k * r * np.sin(th), H / 2 - s.k * (s.r0 - r * np.cos(th))
    def inv(s, x, y):
        x, y = (x - W / 2) / s.k, s.r0 - (H / 2 - y) / s.k; r, th = np.hypot(x, y), np.arctan2(x, y)
        return np.degrees(s.l0 + th / s.n), np.degrees(2 * np.arctan((s.F / r) ** (1 / s.n)) - math.pi / 2)

def lines(f, box, keep=lambda p: True):
    for q in json.load(open(os.path.join(SRC, f + '.geojson'), encoding='utf-8'))['features']:
        g = q['geometry']
        if not g or not keep(q['properties']): continue
        c = g['coordinates']; P = {'LineString': [c], 'Polygon': c}.get(g['type']) or ([r for p in c for r in p] if g['type'] == 'MultiPolygon' else c)
        for i, l in enumerate(P):
            a = np.array([v[:2] for v in l], float)
            if a[:, 0].max() < box[0] or a[:, 0].min() > box[2] or a[:, 1].max() < box[1] or a[:, 1].min() > box[3]: continue
            yield a, {**q['properties'], 'hole': g['type'] == 'Polygon' and i > 0 or g['type'] == 'MultiPolygon' and any(l is r for p in c for r in p[1:])}

def curve(P, step=5):
    """점들을 지나는 부드러운 곡선"""
    P = np.asarray(P, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); o = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        n = max(2, int(np.hypot(*(c - b)) / step)); t = np.linspace(0, 1, n, endpoint=False)[:, None]
        o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack(o + [P[-2:-1]])

def one(key):
    S = SHEETS[key]; pr = Proj(*S['view']); rng = np.random.default_rng(int(key))
    ex, ey = pr.inv(np.array([0, W, 0, W, W / 2, W / 2.]), np.array([0, 0, H, H, 0, H.__float__()])); box = (ex.min() - 1, ey.min() - 1, ex.max() + 1, ey.max() + 1)
    X = lambda l: np.stack(pr(*np.asarray(l, float).T), 1) * Q
    # 지형: 고도색과 음영을 종이색으로 가라앉힌다
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64); lon, lat = pr.inv(xx + .5, yy + .5); T = Image.open(os.path.join(SRC, 'HYP_50M_SR.tif')).convert('RGB')
    u, v = (lon + 180) * 30 - .5, (90 - lat) * 30 - .5; x0, y0 = int(u.min()) - 2, int(v.min()) - 2; A = np.asarray(T.crop((x0, y0, int(u.max()) + 4, int(v.max()) + 4))).astype(np.float32); u, v = u - x0, v - y0
    i, j = u.astype(int), v.astype(int); fx, fy = (u - i)[..., None], (v - j)[..., None]; g = (A[j, i] * (1 - fx) + A[j, i + 1] * fx) * (1 - fy) + (A[j + 1, i] * (1 - fx) + A[j + 1, i + 1] * fx) * fy
    L = g.mean(-1, keepdims=True); lo, hi = np.percentile(L, 2), np.percentile(L, 98); d = (L - (lo + hi) / 2) / max(30, hi - lo); g = L + (g - L) * .3
    base = np.array([231, 216, 181], np.float32) * (1 + .22 * d) * (g / L) ** .6
    land = Image.new('L', (W * Q, H * Q)); D = ImageDraw.Draw(land)
    for a, p in sorted(lines('ne_10m_land', box), key=lambda q: q[1]['hole']): D.polygon([tuple(v) for v in X(a)], fill=0 if p['hole'] else 255)
    sea = np.asarray(land.resize((W, H), Image.LANCZOS)).astype(np.float32)[..., None] / 255
    im = Image.fromarray((base * sea + np.array([176, 192, 184], np.float32) * (1 - sea)).clip(0, 255).astype(np.uint8)).resize((W * Q, H * Q), Image.BICUBIC); d = ImageDraw.Draw(im)
    def poly(p, c, w): d.line([tuple(q) for q in p], fill=c, width=max(1, round(w * Q)), joint='curve')
    def dash(p, c, w, on, off, dot=None):
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); t = 0; on *= Q; off *= Q
        f = lambda t: np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], -1)
        while t < s[-1]:
            poly(f(np.linspace(t, min(t + on, s[-1]), 6)), c, w)
            if dot: m = f(t + on + off / 2); r = dot * Q; d.ellipse([m[0] - r, m[1] - r, m[0] + r, m[1] + r], fill=c)
            t += on + off
    # 바닷가 물결선, 물, 강
    for k in (13, 8, 4):
        e = land.resize((W, H)).filter(ImageFilter.MaxFilter(2 * k + 1)).filter(ImageFilter.GaussianBlur(2)); ed = ImageDraw  # 바깥으로 번진 해안선
        m = np.asarray(e).astype(np.float32); q = np.clip(1 - np.abs(m - 128) / 60, 0, 1) * (np.asarray(land.resize((W, H))) < 20) * .35; M = Image.fromarray((q * 255).astype(np.uint8)).resize(im.size); im.paste(WATER, (0, 0), M)
    d = ImageDraw.Draw(im)
    for a, _ in lines('ne_10m_land', box): poly(X(a), (74, 104, 112), 1.3)
    big = S.get('big', 0)
    for f in ('ne_10m_rivers_europe', 'ne_10m_rivers_lake_centerlines'):
        for a, p in lines(f, box, lambda p: p.get('featurecla') not in ('Canal', 'Lake Centerline (Intermittent)')):
            r = p.get('scalerank') or 9; r = 10 if f.endswith('europe') else r; poly(X(a), WATER, 3.4 if r <= 4 else 2.3 if r <= 6 else 1.5 if r <= 8 else .9)
    for a, p in lines('ne_10m_lakes', box, lambda p: p.get('featurecla') != 'Reservoir'):
        if not p.get('name') and any(abs(a[0, 0] - x) < .15 and abs(a[0, 1] - y) < .15 for x, y in ((31.4, 49.8), (28.5, 59.3), (27.6, 49.5))): continue   # 이름 없이 들어 있는 전후 저수지
        q = [tuple(v) for v in X(a)]; d.polygon(q, fill=(176, 192, 184)); poly(X(a), WATER, 1.1)
    # 늪: 짧은 가로줄 묶음
    for m in S.get('marsh', []):
        c = X([m[:2]])[0]; e = X([[m[0] + m[2], m[1]], [m[0], m[1] + m[3]]]); rx, ry = abs(e[0, 0] - c[0]), abs(e[1, 1] - c[1])
        for _ in range(int(rx * ry / (Q * Q) / 260)):
            t, r = rng.uniform(0, 6.283), rng.uniform(0, 1) ** .5; x, y = c[0] + rx * r * math.cos(t), c[1] + ry * r * math.sin(t); s = rng.uniform(5, 9) * Q
            for o, z in ((0, 1), (3.4, .6)): d.line([x - s * z, y + o * Q, x + s * z, y + o * Q], fill=(110, 134, 120), width=Q)
    # 철길: 굵은 선에 가로 눈금
    for a, p in lines('ne_10m_railroads', box, lambda p: p.get('scalerank', 9) <= S.get('rail', 8)):
        q = X(a); poly(q, (112, 102, 82), .9); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
        for t in np.arange(7 * Q, s[-1], 15 * Q):
            k = min(np.searchsorted(s, t), len(q) - 1); v = q[k] - q[k - 1]; n = np.hypot(*v) or 1; m = q[k - 1] + v * (t - s[k - 1]) / n; v = np.array([-v[1], v[0]]) / n * 3 * Q; poly([m - v, m + v], (112, 102, 82), .9)
    # 경위선
    for o in range(math.ceil(box[0] / 2) * 2, int(box[2]) + 1, 2): poly(X([[o, t] for t in np.arange(box[1], box[3], .25)]), (132, 120, 94), .7)
    for o in range(math.ceil(box[1]), int(box[3]) + 1): poly(X([[t, o] for t in np.arange(box[0], box[2], .25)]), (132, 120, 94), .7)
    for b in S.get('border', []): dash(curve(X(b)), (88, 78, 60), 2.2, 11, 9, 1.4)
    busy = []      # 이미 글이나 기호가 놓인 자리
    def free(b, pad=2):
        b = (b[0] - pad * Q, b[1] - pad * Q, b[2] + pad * Q, b[3] + pad * Q)
        m = 40 * Q
        if b[0] < m or b[1] < m or b[2] > W * Q - m or b[3] > H * Q - m: return False
        return all(b[2] < o[0] or b[0] > o[2] or b[3] < o[1] or b[1] > o[3] for o in busy)
    def word(x, y, s, f, c, gap=0, halo=(226, 214, 180), hw=2.2):
        for ch in ([s] if not gap else s): d.text((x, y), ch, font=f, fill=c, stroke_width=round(hw * Q) if halo else 0, stroke_fill=halo); x += f.getlength(ch) + gap * Q
    # 나라와 바다 이름: 넓게 벌린 옅은 글자
    for s, lo_, la, z, water in S.get('land', []):
        f = font('timesi.ttf' if water else 'times.ttf', z); g_ = z * (.25 if water else .9); n = sum(f.getlength(c) + g_ * Q for c in s); c = X([[lo_, la]])[0]; word(c[0] - n / 2, c[1] - z * Q / 2, s, f, (84, 118, 132) if water else (138, 124, 96), g_, None)
    # 전선
    for fr in S['fronts']:
        c = {'g': BLUE, 's': RED}[fr['c']]; p = curve(X(fr['p']))
        if fr.get('fill'): lay = Image.new('L', im.size); ImageDraw.Draw(lay).polygon([tuple(v) for v in p], fill=56); im.paste(c, (0, 0), lay); d = ImageDraw.Draw(im)
        (dash(p, c, 4, 15, 9) if fr.get('dash') else poly(p, c, 5.5))
        if fr.get('n'):
            m = X([fr['at']])[0] if 'at' in fr else p[len(p) // 2]; f = font('timesbd.ttf', 17); n = f.getlength(fr['n']); b = (m[0] - n / 2 - 6 * Q, m[1] - 12 * Q, m[0] + n / 2 + 6 * Q, m[1] + 12 * Q); d.rectangle(b, fill=(234, 224, 194), outline=c, width=round(1.6 * Q)); d.text((m[0], m[1]), fr['n'], font=f, fill=c, anchor='mm'); busy.append(b)
    # 화살표: 끝으로 갈수록 넓어지는 띠
    for a in S['arrows']:
        c = {'g': BLUE, 's': RED}[a[0]]; z = a[2] if len(a) > 2 else 1; p = curve(X(a[1]), 3); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); hl = 30 * z * Q; k = np.searchsorted(s, s[-1] - hl * .8)
        t = np.gradient(p, axis=0); t /= np.hypot(*t.T)[:, None] + 1e-9; nn = np.stack([-t[:, 1], t[:, 0]], 1); w = (3 + 6 * s / s[-1])[:, None] * z * Q; body = np.vstack([(p + nn * w)[:k], (p - nn * w)[:k][::-1]]); tip = p[-1]; m = p[k]; u_ = (tip - m) / (np.hypot(*(tip - m)) + 1e-9); v_ = np.array([-u_[1], u_[0]]); head = [tip, tip - u_ * hl + v_ * hl * .62, tip - u_ * hl * .8, tip - u_ * hl - v_ * hl * .62]
        lay = Image.new('L', im.size); q = ImageDraw.Draw(lay); q.polygon([tuple(v) for v in body], fill=215); q.polygon([tuple(v) for v in head], fill=235); im.paste(c, (0, 0), lay); d = ImageDraw.Draw(im)
    # 부대 상자. 기갑은 타원을 넣고, 위에 × 로 규모를 적는다
    for a in S['units']:
        side, s, lo_, la, sz = a[:5]; boss = a[5] if len(a) > 5 else ''; arm = len(a) > 6 and a[6]; c = {'g': BLUE, 's': RED}[side]; m = X([[lo_, la]])[0]; f = font('timesbd.ttf', 21 if sz > 4 else 18); n = max(f.getlength(s) / 2 + 9 * Q, 25 * Q) + (8 * Q if arm else 0); h = (15 if sz > 4 else 13) * Q
        b = (m[0] - n, m[1] - h, m[0] + n, m[1] + h); d.rectangle(b, fill=(234, 224, 194), outline=c, width=round(2.4 * Q))
        if arm: d.rounded_rectangle([b[0] + 4 * Q, b[1] + 4 * Q, b[2] - 4 * Q, b[3] - 4 * Q], radius=h, outline=c, width=round(1.6 * Q))
        d.text((m[0], m[1]), s, font=f, fill=c, anchor='mm')
        for i in range(sz): x, y, r = m[0] + (i - (sz - 1) / 2) * 11 * Q, b[1] - 9 * Q, 3.6 * Q; poly([(x - r, y - r), (x + r, y + r)], c, 1.8); poly([(x - r, y + r), (x + r, y - r)], c, 1.8)
        if boss: d.text((m[0], b[3] + 3 * Q), boss, font=font('timesbd.ttf', 17), fill=c, anchor='ma', stroke_width=round(2.2 * Q), stroke_fill=(228, 217, 184))
        busy.append((b[0], b[1] - 16 * Q, b[2], b[3] + (22 * Q if boss else 0)))
    km = 50 if S['view'][2] < 700 else 100; u = H / S['view'][2] * km * Q; busy.append((0, (H - 108) * Q, 3 * u + 122 * Q, H * Q))
    # 도시: 큰 곳부터, 빈 쪽에 이름을 놓는다
    P = [(r, n, X([[lo_, la]])[0]) for n, lo_, la, r in CITIES if r <= S.get('rank', 3)]; P = [q for q in P if 48 * Q < q[2][0] < (W - 48) * Q and 48 * Q < q[2][1] < (H - 48) * Q]
    P = [q for q in P if q[0] == 1 or not any(b[0] < q[2][0] < b[2] and b[1] < q[2][1] < b[3] for b in busy)]
    for r, n, c in P: z = {1: 7, 2: 5, 3: 3.6}[r] * Q; busy.append((c[0] - z, c[1] - z, c[0] + z, c[1] + z))
    for r, n, c in sorted(P, key=lambda q: q[0]):
        z = {1: 7, 2: 5, 3: 3.6}[r] * Q; d.ellipse([c[0] - z, c[1] - z, c[0] + z, c[1] + z], fill=INK if r == 1 else (234, 224, 194), outline=INK, width=round(1.8 * Q)); f = font('arialbd.ttf' if r == 1 else 'arial.ttf', {1: 23, 2: 18, 3: 15}[r]); w, h = f.getlength(n), f.size
        for x, y in ((c[0] + z + 4 * Q, c[1] - h * .62), (c[0] - z - 4 * Q - w, c[1] - h * .62), (c[0] - w / 2, c[1] - z - h * 1.15), (c[0] - w / 2, c[1] + z + 1 * Q), (c[0] + z, c[1] - h * 1.2), (c[0] + z, c[1] + 2 * Q), (c[0] - z - w, c[1] - h * 1.2), (c[0] - z - w, c[1] + 2 * Q)):
            b = (x, y + h * .1, x + w, y + h * 1.05)
            if free(b, 1): word(x, y, n, f, INK); busy.append(b); break
    # 테두리와 눈금 글자, 축척
    fr = 34 * Q; d.rectangle([0, 0, W * Q, H * Q], outline=(222, 211, 178), width=fr); d.rectangle([fr, fr, W * Q - fr, H * Q - fr], outline=INK, width=2 * Q); d.rectangle([fr - 7 * Q, fr - 7 * Q, W * Q - fr + 7 * Q, H * Q - fr + 7 * Q], outline=INK, width=Q); f = font('times.ttf', 17)
    tx = np.linspace(40, W - 40, 900)
    for y, yt in ((36, 14), (H - 36, H - 14)):
        lo_, _ = pr.inv(tx, np.full_like(tx, y))
        for o in range(math.ceil(lo_[0] / 2) * 2, int(lo_[-1]) + 1, 2): d.text((np.interp(o, lo_, tx) * Q, yt * Q), f'{o}°', font=f, fill=INK, anchor='mm')
    ty = np.linspace(H - 40, 40, 900)
    for x, xt in ((36, 14), (W - 36, W - 14)):
        _, la = pr.inv(np.full_like(ty, x), ty)
        for o in range(math.ceil(la[0]), int(la[-1]) + 1): d.text((xt * Q, np.interp(o, la, ty) * Q), f'{o}°', font=f, fill=INK, anchor='mm')
    km = 50 if S['view'][2] < 700 else 100; u = H / S['view'][2] * km * Q; x, y = 74 * Q, (H - 74) * Q; d.rectangle([x - 14 * Q, y - 30 * Q, x + 3 * u + 44 * Q, y + 20 * Q], fill=(234, 224, 194), outline=INK, width=round(1.4 * Q))
    for i in range(3): d.rectangle([x + i * u, y, x + (i + 1) * u, y + 7 * Q], fill=INK if i % 2 == 0 else (234, 224, 194), outline=INK, width=Q)
    for i in range(4): d.text((x + i * u, y - 13 * Q), f'{i * km}' + (' km' if i == 3 else ''), font=f, fill=INK, anchor='mm')
    im = im.resize((W, H), Image.LANCZOS); f = os.path.join(OUT, key + '.webp'); im.save(f, quality=66, method=5)
    pins = {k: [int(key), *(round(float(v)) for v in pr(lo_, la))] for k, (s, lo_, la) in SCEN.items() if s == key}
    return f'{key} {os.path.getsize(f) // 1024}KB', pins

SRC = sys.argv[1]
if __name__ == '__main__':
    A = {}
    with ProcessPoolExecutor(5) as ex:
        for s, p in ex.map(one, sys.argv[2:] or list(SHEETS)): print(s); A.update(p)
    print('const AT = { ' + ', '.join(f'{k}: {v}' for k, v in A.items()) + ' };')
