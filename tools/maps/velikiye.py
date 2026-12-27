"""벨리키예루키 작전의 지형(js/op_velikiye_map.js)을 만든다:  python tools/maps/velikiye.py <osm.json> <고도 타일 폴더> [확인용 그림]
osm.json: Overpass 의 way(도로, 철도, 물길; out tags geom). 고도: AWS Terrain Tiles 의 terrarium 13단계 <x>-<y>.png
강, 철도, 큰길은 오늘날의 OpenStreetMap(ODbL)이다. 서북 시가지의 거리는 1942년 도시 계획도 두 장을 보고 손으로 적은 좌표다.
집 한 채 한 채의 자리는 거리 양옆에 규칙으로 세운 추정이다. 계획도의 그림은 옮기지 않았다."""
import base64, json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw
LA, LO = 56.3424, 30.5279; KX, KY = 111.32 * math.cos(math.radians(LA)), 111.2
W, H, C = 24, 16, .512; X0, Y0 = -6.1, 4.0          # 작전 지도의 왼쪽 위 (원점에서 km, 북쪽이 +)
km = lambda la, lo: ((lo - LO) * KX - X0, Y0 - (la - LA) * KY)   # 왼쪽 위에서 잰 km
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'js', 'op_velikiye_map.js')
osm = [e for e in json.load(open(sys.argv[1], encoding='utf8'))['elements'] if 'geometry' in e]

# ---- 손으로 적은 거리. 단위는 작업용 눈금(0.0128 / 0.0132km)이고 g 는 독일군 계획도, s 는 소련군 계획도, o 는 오늘날의 거리에서 읽었다
T = np.array([[6.42617905e-03, 3.13168661e-04], [1.19799407e-04, -6.60363106e-03], [-4.83191292, 2.89078488]])
def o(p): a, b = (p[0] / 2.5 + 800) / 2, (p[1] / 2.5 + 350) / 2; x, y = np.array([a, b, 1]) @ T; return (x - X0, Y0 - y)
PAIR = [((640, 770), (650, 818)), ((1085, 1130), (1110, 1130)), ((865, 560), (850, 580)), ((745, 870), (740, 905)), ((840, 935), (835, 968)), ((935, 1010), (942, 1030)), ((1030, 740), (1040, 745)), ((510, 895), (500, 950)), ((800, 1130), (845, 1195)), ((400, 1000), (405, 1055)), ((490, 1115), (510, 1155)), ((20, 1360), (20, 1365)), ((640, 270), (680, 320))]
Q = np.linalg.lstsq(np.array([[*a, 1] for a, _ in PAIR], float), np.array([b for _, b in PAIR], float), rcond=None)[0]
g = lambda p: o(np.array([*p, 1]) @ Q)
s = lambda p: g((640 + .841 * (p[0] - 860) - .0617 * (p[1] - 600), 270 + .262 * (p[0] - 860) + .897 * (p[1] - 600)))
# (이름, 눈금, 점, 집이 선 정도, 벽돌집의 몫, 포장)
STREET = [
    ('돌가야', g, [(865, 560), (640, 770), (510, 895), (400, 1000), (20, 1340)], .8, .12, 1),
    ('바라놉스카야', g, [(945, 680), (745, 870), (620, 980), (490, 1115)], .8, .15, 0),
    ('예고리옙스카야', g, [(1030, 745), (840, 935), (700, 1080), (650, 1140)], .8, .15, 0),
    ('', g, [(1080, 895), (935, 1010), (800, 1130)], .7, .3, 0),
    ('크루글라야', g, [(510, 660), (640, 770), (745, 870), (840, 935), (935, 1010), (1085, 1130)], .75, .2, 1),
    ('', g, [(510, 895), (620, 980), (700, 1080), (800, 1130)], .75, .2, 0),
    ('', g, [(290, 910), (400, 1000), (490, 1115), (650, 1140)], .7, .15, 0),
    ('드보리츠카야', g, [(175, 965), (310, 1080), (420, 1165)], .7, .1, 0),
    ('볼니치나야', g, [(845, 590), (945, 680), (1030, 745)], .7, .1, 0),
    ('퍄트니츠카야', o, [(555, 495), (760, 650), (940, 780), (1160, 920)], .85, .1, 0),
    ('', g, [(640, 270), (580, 330), (545, 500), (500, 640), (470, 780), (450, 860)], .85, .05, 0),
    ('', s, [(840, 605), (690, 830), (600, 920)], .85, .05, 0),
    ('', s, [(625, 620), (615, 800), (560, 920)], .75, .03, 0),
    ('', s, [(690, 590), (780, 680), (840, 605)], .6, .05, 0),
    ('', s, [(730, 420), (860, 600)], .5, .05, 0),
    ('', s, [(860, 600), (1025, 720), (1145, 840)], .6, .05, 0),
    ('', s, [(860, 600), (1000, 575), (1120, 530)], .6, .05, 0),
    ('', s, [(900, 350), (1040, 540), (1090, 700), (1160, 850)], .7, .08, 0),
    ('', g, [(490, 1115), (420, 1190), (330, 1310), (290, 1380)], .5, .3, 0),
    ('', g, [(200, 1215), (330, 1310)], .6, .1, 0),
    ('', g, [(20, 1340), (270, 1395), (370, 1370), (385, 1590)], .35, .1, 0),
    ('', g, [(600, 1140), (480, 1230), (370, 1350)], .4, .2, 0),
    ('', g, [(1130, 1000), (1060, 1110), (985, 1180), (845, 1185)], .5, .3, 0),
    ('네벨 가도', g, [(-160, 330), (0, 490), (110, 640), (215, 790), (450, 860), (510, 895)], .12, .1, 1),
    ('', g, [(-160, 815), (0, 810), (215, 790)], .1, .05, 0),
]
# 시가 구역 번호: 1942년 소련군 도시 계획도에서 읽은 것만 (소련군 기록이 이 번호를 쓴다)
# 16, 31, 57, 58은 두 지도의 강이 조금 어긋나 강 위에 놓이므로 계획도와 같은 기슭으로 0.1km쯤 옮겼다
BLOCK = [(1, 540, 1185), (2, 528, 832), (3, 675, 803), (4, 718, 700), (5, 792, 575), (6, 848, 503), (7, 760, 920), (8, 838, 732), (10, 553, 1440), (11, 685, 1365), (12, 780, 1247), (13, 890, 1022), (14, 985, 803), (15, 1038, 658), (16, 1092, 665), (17, 1070, 475), (22, 913, 1302), (23, 998, 1157), (24, 1138, 992), (28, 1015, 1370), (29, 1135, 1208), (30, 1243, 1082), (31, 1335, 905), (38, 1340, 1182), (56, 1766, 1248), (57, 1432, 590), (58, 1290, 560)]
# 눈에 띄는 큰 건물: 가운데, 폭 x 길이(m), 층, 북쪽에서 시계 방향으로 돌린 정도는 쓰지 않는다
BIG = [(g, (1045, 830), 24, 24, 3), (g, (790, 1185), 16, 24, 3), (g, (760, 90), 16, 24, 3), (g, (1185, 1195), 16, 24, 3),
       (g, (1080, 100), 24, 64, 3), (g, (1150, 210), 64, 24, 3), (g, (1200, 330), 24, 56, 3), (g, (1130, 300), 48, 16, 2), (g, (1240, 430), 56, 24, 3),
       (g, (620, 1400), 40, 16, 2), (g, (720, 1490), 16, 24, 3), (g, (800, 1410), 32, 16, 2), (g, (560, 1470), 16, 40, 2), (g, (1000, 250), 24, 40, 2), (g, (960, 200), 16, 32, 2)]

# ---- 오늘날의 선 ----
def way(k, v, name=None): return [[km(q['lat'], q['lon']) for q in e['geometry']] for e in osm if e['tags'].get(k) in v and (name is None or name in e['tags'].get('name', ''))]
def join(L):
    L = [l[:] for l in L]; go = True
    while go:
        go = False
        for i in range(len(L)):
            for j in range(len(L)):
                if i != j and math.dist(L[i][-1], L[j][0]) < .004: L[i] += L[j][1:]; del L[j]; go = True; break
            if go: break
    return L
def thin(p, e=.012):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; L = math.dist(a, b) or 1e-9; d = [abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L if L > 1e-6 else math.dist(a, q) for q in p]; i = max(range(len(p)), key=lambda i: d[i])
    return thin(p[:i + 1], e)[:-1] + thin(p[i:], e) if d[i] > e else [a, b]
def clip(p, m=.4):   # 구역 밖으로 멀리 나간 점은 버리고 이어진 조각만 남긴다
    out, run = [], []
    for q in p:
        if -m < q[0] < W * C + m and -m < q[1] < H * C + m: run.append(q)
        else:
            if len(run) > 1: out.append(run)
            run = []
    return out + ([run] if len(run) > 1 else [])
size = lambda p: sum(math.dist(a, b) for a, b in zip(p, p[1:]))
lovat = [c for l in join(way('waterway', ['river'], 'Ловать')) for c in clip(l)]
brook = [c for l in join(way('waterway', ['river', 'stream'])) for c in clip(l) if size(c) > 1.2 and not any(math.dist(c[len(c) // 2], q) < .02 for r in lovat for q in r)]
rail = [c for l in join([w for w, e in zip(way('railway', ['rail']), [e for e in osm if e['tags'].get('railway') == 'rail']) if not e['tags'].get('service')]) for c in clip(l) if size(c) > .8]
main = [c for l in join(way('highway', ['trunk', 'primary', 'secondary', 'tertiary'])) for c in clip(l)]
hand = [[f(p) for p in P] for _, f, P, *_ in STREET]; pave = [P[5] for P in STREET]
nw = [o((-40, 200)), o((1100, 200)), o((1100, 1250)), o((-40, 1420))]; box = (min(p[0] for p in nw), max(p[0] for p in nw), min(p[1] for p in nw), max(p[1] for p in nw))
inbox = lambda q: box[0] < q[0] < box[1] and box[2] < q[1] < box[3]
def outside(l):   # 손으로 적은 구역 안에서는 오늘날의 길을 쓰지 않는다
    out, run = [], []
    for q in l:
        if inbox(q):
            if len(run) > 1: out.append(run)
            run = []
        else: run.append(q)
    return out + ([run] if len(run) > 1 else [])
def cross(a, b, c, d):
    q = lambda p, r, t: (r[0] - p[0]) * (t[1] - p[1]) - (r[1] - p[1]) * (t[0] - p[0]); return q(a, b, c) * q(a, b, d) < 0 and q(c, d, a) * q(c, d, b) < 0
def snap(l):   # 손으로 적은 구역의 가장자리에서 잘린 길을 가까운 손 길의 끝에 잇는다
    l = l[:]; ends = [q for h in hand + [bridge] for q in (h[0], h[-1])]
    for i in (0, -1):
        q = min(ends, key=lambda e: math.dist(e, l[i])); rim = (min(max(l[i][0], box[0]), box[1]), min(max(l[i][1], box[2]), box[3]))
        if .01 < math.dist(q, l[i]) < .35 and math.dist(l[i], rim) < .15 and not any(cross(q, l[i], c, d) for r in lovat for c, d in zip(r, r[1:])): l.insert(0, q) if i == 0 else l.append(q)
    return l
bridge = [o((1085, 1112)), o((1250, 1200)), o((1420, 1330))]
CITY = [(5.3, 3.75), (6.0, 3.2), (7.15, 3.9), (7.1, 4.65), (6.3, 4.75), (5.2, 5.1), (4.75, 4.75)]   # 강 동쪽 도심의 테두리. 그 밖의 오늘날 주택가는 대부분 전쟁 뒤에 생겼다
def inside(P, x, y):
    c = False
    for i in range(len(P)):
        a, b = P[i], P[i - 1]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]: c = not c
    return c
east = [c for l in join(way('highway', ['residential', 'unclassified'])) for c in outside(l) if size(c) > .25 and inside(CITY, *c[len(c) // 2])]
road = [thin(l) for l in hand + [bridge] + [snap(c) for l in main for c in outside(l) if size(c) > .3] + east]
paved = pave + [1] + [0] * (len(road) - len(hand) - 1)

# ---- 건물: 거리 양옆에 세운다. 단위는 왼쪽 위에서 잰 m ----
R = random.Random(1942); bld = []; near = lambda L, q: min((math.hypot(q[0] - a[0] - (b[0] - a[0]) * t, q[1] - a[1] - (b[1] - a[1]) * t) for a, b in zip(L, L[1:]) for t in [max(0, min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + 1e-12)))]), default=9)
def put(x, y, w, h, fl, k, gap=5):
    if any(abs(x - b[0]) < (w + b[2]) / 2 + gap and abs(y - b[1]) < (h + b[3]) / 2 + gap for b in bld): return
    q = (x / 1000, y / 1000)
    if min(near(l, q) for l in lovat) * 1000 < 26 + max(w, h) / 2 or min(near(l, q) for l in road) * 1000 < 4 + min(w, h) / 2 or min(near(l, q) for l in rail) * 1000 < 12: return
    bld.append([round(x), round(y), w, h, fl, k])
for f, p, w, h, fl in BIG: x, y = f(p); put(x * 1000, y * 1000, w, h, fl, 1)
def line(l, dens, brick):
    for a, b in zip(l, l[1:]):
        L = math.dist(a, b) * 1000; ux, uy = (b[0] - a[0]) * 1000 / (L or 1), (b[1] - a[1]) * 1000 / (L or 1); flat = abs(ux) > abs(uy)
        for side in (1, -1):
            t = R.uniform(8, 18)
            while t < L - 6:
                k = R.random() < brick; long = R.random() < (.7 if k else .3); w, h = (16, 8) if long else (8, 8)
                if k and R.random() < .5: w, h = 16, 16
                if not flat: w, h = h, w
                off = 7 + max(w, h) / 2 + R.uniform(0, 4)
                if R.random() < dens: put(a[0] * 1000 + ux * t - uy * off * side, a[1] * 1000 + uy * t + ux * off * side, w, h, R.choice([2, 2, 3]) if k else 1, int(k))
                t += R.uniform(22, 32)
for (_, _, _, dn, br, _), l in zip(STREET, hand): line(l, dn, br)
for l in east + [[q for q in c if inside(CITY, *q)] for l in main for c in outside(l)]:
    if len(l) > 1: line(l, .8, .4)

# ---- 칸 ----
def cells(L):
    S = set()
    for l in L:
        for a, b in zip(l, l[1:]):
            n = max(1, int(math.dist(a, b) / .02))
            for i in range(n + 1): x, y = int((a[0] + (b[0] - a[0]) * i / n) / C), int((a[1] + (b[1] - a[1]) * i / n) / C); S.add((x, y))
    return S
cnt = {}
for b in bld: k = (int(b[0] / 512), int(b[1] / 512)); cnt[k] = cnt.get(k, 0) + 1
rc, tc, wc = cells(road), cells(rail), cells(brook + lovat)
G = [''.join('c' if cnt.get((x, y), 0) >= 12 else '.' for x in range(W)) for y in range(H)]
F = [''.join(str(((x, y) in rc) + 2 * ((x, y) in tc) + 4 * ((x, y) in wc)) for x in range(W)) for y in range(H)]
# 강을 사이에 둔 칸: 두 칸의 가운데를 이은 선이 로바티강을 건너는가. 길이 강을 건너면 다리(2)
hit = lambda a, b: sum(cross(a, b, c, d) for l in lovat for c, d in zip(l, l[1:])) % 2
span = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for l in road for a, b in zip(l, l[1:]) if any(cross(a, b, c, d) for r in lovat for c, d in zip(r, r[1:]))]
mid = lambda x, y: ((x + .5) * C, (y + .5) * C); riv = []
for y in range(H):
    for x in range(W):
        for dx, dy in ((1, 0), (0, 1)):
            if x + dx < W and y + dy < H and hit(mid(x, y), mid(x + dx, y + dy)):
                e = ((x + dx / 2 + .5) * C, (y + dy / 2 + .5) * C); riv.append([x, y, x + dx, y + dy, 2 if any(math.dist(e, p) < .33 for p in span) else 1])
# ---- 고도 ----
def tile(la, lo): n = 8192; return (lo + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n
TX, TY = range(4788, 4794), range(2535, 2539); D = np.concatenate([np.concatenate([np.asarray(Image.open(os.path.join(sys.argv[2], f'{x}-{y}.png')).convert('RGB')).astype(float) for x in TX], 1) for y in TY], 0); D = D[..., 0] * 256 + D[..., 1] + D[..., 2] / 256 - 32768
EW, EH, BASE = W * 6, H * 6, 80; E = np.zeros((EH, EW))
for j in range(EH):
    for i in range(EW):
        x, y = (i + .5) / 6 * C, (j + .5) / 6 * C; u, v = tile(LA + (Y0 - y) / KY, LO + (X0 + x) / KX); a, b = int((u - TX[0]) * 256), int((v - TY[0]) * 256); E[j, i] = D[b - 3:b + 4, a - 4:a + 5].mean()
print('고도', E.min().round(), E.max().round(), '건물', len(bld), '벽돌', sum(b[5] for b in bld), '한 칸 최대', max(cnt.values()), '길', len(road), '강을 사이에 둔 칸', len(riv), '다리', sum(r[4] == 2 for r in riv))
e = base64.b64encode(bytes(int(max(0, min(255, round((v - BASE) * 3)))) for v in E.flat)).decode()
r3 = lambda L: [[round(v, 3) for q in l for v in q] for l in L]
js = lambda v: json.dumps(v, separators=(',', ':'))
open(OUT, 'w', encoding='utf8', newline='\n').write(f"""'use strict';
// 벨리키예루키 작전 지형 (24x16칸, 한 칸 512m). tools/maps/velikiye.py 가 만들었다. 부대와 거점은 js/op_velikiye.js
// 강, 철도, 큰길: (c) OpenStreetMap contributors, ODbL. 고도: AWS Terrain Tiles. 모두 오늘날의 지형이다. 서북 시가지의 거리는 1942년 도시 계획도를 보고 새로 그렸다.
// g: 시가지 c, f: 1 도로 + 2 철도 + 4 물길, riv: 로바티강을 사이에 둔 두 칸 [x, y, x, y, 1 다리 없음 · 2 다리], e: 고도(바이트 = (m - base) * 3)
// lines: 왼쪽 위에서 잰 km. paved: 포장한 길. bld: 건물 [x, y, 폭, 길이 (m), 층, 벽돌] 을 이어 붙인 것. 집 한 채 한 채의 자리는 거리를 따라 세운 추정이다
// blocks: 시가 구역 번호 [번호, x, y (km)]
OPMAP.velikiye = {{
  base: {BASE}, ew: {EW}, eh: {EH},
  g: {js(G)},
  f: {js(F)},
  riv: {js(riv)},
  lines: {{ wood: [], water: {js(r3([thin(l) for l in lovat + brook]))},
    rail: {js(r3([thin(l) for l in rail]))},
    road: {js(r3(road))} }}, deep: {len(lovat)}, paved: {js(paved)},
  blocks: {js([[n, *(round(v, 2) for v in s((x, y)))] for n, x, y in BLOCK])},
  bld: {js([v for b in bld for v in b])},
  e: '{e}'
}};
""")
if len(sys.argv) > 3:
    k = 130; im = Image.new('RGB', (int(W * C * k), int(H * C * k)), (240, 236, 222)); d = ImageDraw.Draw(im); P = lambda l: [(q[0] * k, q[1] * k) for q in l]
    for y in range(H):
        for x in range(W):
            if G[y][x] == 'c': d.rectangle([x * C * k, y * C * k, (x + 1) * C * k, (y + 1) * C * k], fill=(228, 214, 190))
    for x in range(W): d.line([(x * C * k, 0), (x * C * k, im.height)], fill=(205, 200, 185)); d.text((x * C * k + 3, 2), str(x), fill=(90, 90, 90))
    for y in range(H): d.line([(0, y * C * k), (im.width, y * C * k)], fill=(205, 200, 185)); d.text((3, y * C * k + 2), str(y), fill=(90, 90, 90))
    for l in lovat: d.line(P(l), fill=(90, 140, 190), width=6)
    for l in brook: d.line(P(l), fill=(140, 180, 205), width=2)
    for l in rail: d.line(P(l), fill=(60, 60, 60), width=3)
    for l in road: d.line(P(l), fill=(190, 150, 90), width=1)
    for b in bld: d.rectangle([(b[0] - b[2] / 2) / 1000 * k, (b[1] - b[3] / 2) / 1000 * k, (b[0] + b[2] / 2) / 1000 * k, (b[1] + b[3] / 2) / 1000 * k], fill=(150, 50, 40) if b[5] else (60, 60, 60))
    for r in riv: a, b = mid(r[0], r[1]), mid(r[2], r[3]); m = ((a[0] + b[0]) / 2 * k, (a[1] + b[1]) / 2 * k); d.ellipse([m[0] - 4, m[1] - 4, m[0] + 4, m[1] + 4], fill=(0, 160, 60) if r[4] == 2 else (0, 60, 220))
    for n, x, y in BLOCK: q = s((x, y)); d.text((q[0] * k, q[1] * k), str(n), fill=(200, 0, 160))
    im.save(sys.argv[3])
