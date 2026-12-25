"""항공지원 소리.  tools/ai/venv/Scripts/python tools/ai/air_sounds.py [시연 녹음을 남길 폴더]   (STEEL_AI 는 small_sounds.py 와 같다)
도플러와 거리감은 넣지 않는다. 반복음(사이렌, 엔진)은 LEN 초마다 정확히 되풀이되고 앞뒤에 PAD 초의 여유분이 붙어 있다: loopStart = PAD, loopEnd = 길이 - PAD (js/audio.js ring3)
사이렌은 바람개비가 돌며 내는 소리라 직접 합성한다. 재생 속도 1 에서 F0 이고 음높이는 코드가 바꾼다. 끝나면 tools/pack_sounds.py"""
import pathlib, sys, wave
import numpy as np
import small_sounds as Q
from small_sounds import band, fit, onset, peak, pitch, rumble, sweep, tail

SR, LEN, F0 = 44100, 6, 390; PAD, N = .05, SR * LEN; T = np.arange(N) / SR; OUT = pathlib.Path(__file__).resolve().parents[2] / 'sounds'
# 배음 세기 / 두 사이렌(양쪽 다리)의 음 차이 Hz / 나무 날개의 거친 떨림 / 바람 섞임 / 고음을 누르기 시작하는 Hz
KIND = {
    'a': dict(h=[1, .62, .42, .24, .15, .09, .05], beat=2.5, rough=.16, air=.16, top=2300),      # 기록 영상에 가까운 울부짖음
    'b': dict(h=[1, .42, .2, .1, .05], beat=1.5, rough=.22, air=.26, top=1700),                    # 낮고 텁텁한 나무 피리
    'c': dict(h=[.8, .8, .75, .5, .4, .28, .2, .14, .1], beat=4, rough=.24, air=.12, top=3300),   # 찢어지는 듯 날카로움
}


def ring(rng, shape):  # 되풀이되는 잡음: 주파수 쪽에서 모양을 만든다
    f = np.fft.rfftfreq(N, 1 / SR); y = np.fft.irfft(shape(f) * np.exp(2j * np.pi * rng.random(len(f))), N); return y / y.std()


def siren(h, beat, rough, air, top, seed=5):
    rng = np.random.default_rng(seed); w = 2 * np.pi / LEN; y = np.zeros(N)
    for s, g in ((-1, 1), (1, .5)):
        f = round((F0 + s * beat / 2) * LEN) / LEN; ph = 2 * np.pi * f * T                       # LEN 동안 딱 떨어지는 음
        for k, d in ((2, .9), (5, .5), (11, .35), (23, .16)): ph += d * np.sin(w * k * T + rng.random() * 6.28)   # 회전이 조금씩 흔들린다
        a = 1 + rough * np.sin(2 * np.pi * round(f / 4 * LEN) / LEN * T) + .1 * np.sin(w * 7 * T + s) + .06 * ring(rng, lambda q: (q > 2) & (q < 30))
        y += g * a * sum(q * np.sin((i + 1) * ph + rng.random() * 6.28) for i, q in enumerate(h))
    y /= y.std(); breath = ring(rng, lambda q: np.exp(-(np.log2((q + 1) / (F0 * 1.6)) / .9) ** 2)); y += air * breath * (1 + .35 * np.sin(2 * np.pi * F0 * T))
    f = np.fft.rfftfreq(N, 1 / SR); y = np.fft.irfft(np.fft.rfft(np.tanh(y * .55)) / (1 + (120 / (f + 1)) ** 4) / np.sqrt(1 + (f / top) ** 5), N); return y / abs(y).max()


def save(p, a, ch=1):
    with wave.open(str(p), 'wb') as w: w.setnchannels(ch); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(a, -1, 1) * 32000).astype('<i2').tobytes())


def dive(loop):
    """3000m 에서 70도로 내리꽂아 듣는 사람 앞 250m 를 폭격하고 머리 위로 빠져나간다. 음속 지연, 도플러, 거리에 따른 먹먹함까지"""
    n = int(23 * SR); t = np.arange(n) / SR; sm = lambda a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((t - a) / (b - a), 0, 1))
    v = 85 + 75 * sm(1, 13) - 40 * sm(15.5, 22); pit = np.radians(-70 * sm(.5, 2.5) + 82 * sm(14.2, 17)); x = np.cumsum(v * np.cos(pit)) / SR; z = np.cumsum(v * np.sin(pit)) / SR
    k = int(15.7 * SR); x += -250 - x[k]; z += 450 - z.min(); d = np.sqrt(x ** 2 + z ** 2 + 60 ** 2)
    rate = v / 160 * .98 * (.35 + .65 * sm(1.5, 5)) * (1 - .3 * sm(16.5, 21)); pos = np.cumsum(rate); on = sm(1.5, 4) * (1 - sm(18, 22)); arr = t + d / 343; to = t + d[0] / 343
    te = np.interp(to, arr, t); dd = np.interp(te, t, d); p = np.interp(te, t, pos) % N; y = np.interp(p, np.arange(N + 1), np.append(loop, loop[0])) * np.interp(te, t, on) / (1 + dd / 260)
    al = 1 - np.exp(-2 * np.pi * np.clip(20000 * np.exp(-dd / 700) + 900, 900, 18000) / SR); q = 0.; o = np.empty(n); Y = y.tolist(); A = al.tolist()
    for i in range(n): q += A[i] * (Y[i] - q); o[i] = q
    e = o.copy()
    for s, g in ((.19, .16), (.43, .1), (.8, .06)): i = int(s * SR); e[i:] += o[:-i] * g                                                        # 들판의 메아리
    pan = np.interp(te, t, np.clip(x / (d + 40), -1, 1)) * .6; e *= .9 / abs(e).max(); e, pan = e[:int(17.5 * SR)], pan[:int(17.5 * SR)]; return np.stack([e * np.sqrt((1 - pan) / 2), e * np.sqrt((1 + pan) / 2)], 1) * 1.25


# ---- AI 원음으로 만드는 나머지
SRC = {
    'jumo': ('World War 2 dive bomber propeller aircraft engine, inverted V12, deep steady droning hum, constant rpm, continuous, recorded from the ground', 10, [4002]),
    'am': ('World War 2 ground attack aircraft, heavy V12 engine at full power, rough harsh loud growl, propeller roar, steady constant rpm, continuous', 10, [4000]),
    'pass': ('World War 2 fighter plane very low fast flyby overhead, loud propeller roar passing by, single pass, outdoors', 5, [4001, 4003]),
    'vya': ('Aircraft autocannon 23mm single shot, one heavy sharp cannon blast, close perspective, open field', 2, [4000, 4005, 4007]),
    'rs': ('Unguided aircraft rocket launch, single sharp ignition crack then rushing whoosh fading away, open field', 3, [4001, 4005, 4007]),
    'fall': ('Heavy aerial bomb falling, descending rushing whistle through air, no explosion', 4, [4001, 4002]),
    'big': ('Huge aerial bomb explosion, close, sharp violent blast crack then enormous deep boom, long rumble, debris raining', 5, [4001, 4003]),
}
load = lambda k, i=0: Q.load(k, i, SRC)


def smooth(a, w):  # 가운데를 맞춘 이동 평균을 두 번
    p = int(w * SR / 2)
    for _ in range(2): c = np.cumsum(np.pad(a, (p + 1, p), mode='reflect')); a = (c[2 * p + 1:] - c[:-2 * p - 1]) / (2 * p + 1)
    return a


def level(a, w=.35): return a / np.sqrt(np.maximum(smooth(a ** 2, w / 2), 1e-9))  # 크기를 고르게 편다


def orders(f, half, seed):
    """엔진의 회전 성분: 폭발 f 와 배수, 프로펠러 f / 3 근처, 실린더마다 조금 다른 세기(half)"""
    rng = np.random.default_rng(seed); q = lambda x: round(x * LEN) / LEN; y = np.zeros(N); w = 2 * np.pi / LEN; fl = sum(d * np.sin(w * k * T + rng.random() * 6.28) for k, d in ((2, .5), (5, .3), (13, .12)))
    for m, g in ((1 / 3, .8), (.5, half), (2 / 3, .5), (1, 1), (1.5, half * .8), (2, .55), (3, .32), (4, .2), (5, .12)): y += g * np.sin(2 * np.pi * q(f * m) * T + m * fl + rng.random() * 6.28)
    return y / y.std()


def engine(k, f, half, mix, lo, hi, drive, seed):
    a = band(load(k), lo, hi); a = level(a[int(1.2 * SR):int(9 * SR)]); X = int(1.4 * SR); u = np.arange(X) / X * np.pi / 2; y = a[:N].copy(); y[:X] = y[:X] * np.sin(u) + a[N:N + X] * np.cos(u)   # 끝을 앞과 겹쳐 고리로
    return peak(np.tanh((y / y.std() + mix * orders(f, half, seed)) * drive))


def flyby(i):
    a = load('pass', i); a = band(a, 45, 9000); c = int(np.argmax(smooth(a ** 2, .15))); a = fit(a[max(0, c - int(1.05 * SR)):], int(2.7 * SR)); n = len(a); t = np.arange(n) / SR
    y = a / a.std() + .35 * band(np.random.default_rng(i).normal(size=n), 300, 5000) * np.exp(-((t - 1.1) / .3) ** 2) * 3                                                                          # 프로펠러가 가르는 바람
    return tail(np.tanh(peak(y) * 1.8) * np.minimum(1, t / .5) ** 1.5, .9)


def fall(i):
    """점점 크게 다가온다. 끝에서 바로 폭발이 이어지도록 마지막이 가장 크다"""
    a = pitch(load('fall', i), .62); a = level(a[int(.7 * SR):int(3.8 * SR)], .5); n = len(a); t = np.arange(n) / SR; u = t / t[-1]; rush = band(np.random.default_rng(40 + i).normal(size=n), 180, 1400); rush /= rush.std()
    return tail(np.tanh((band(a, 120, 6500) + rush * .9 * u) * .6) * (.06 + .94 * u ** 1.8), .04)


def bomb(i, l):
    """50~250kg 폭탄. l: 0 가까이 1 중간 2 멀리"""
    n = int(SR * (4.6, 4.4, 5)[l]); t = np.arange(n) / SR; rng = np.random.default_rng(130 + i); a = onset(load('big', i)); b = fit(pitch(a, .8), n); c = fit(a, n)
    near = peak(b) + peak(band(c, 900, 9000)) * .75 * np.exp(-t / .16) + sweep(n, 110, 28, 7, .4) * .42 + rumble(n, 28, 110, 1.1, rng, 5) * .2; w = np.tanh(band(peak(near), 20, 160) * 2.6); near = near + band(w, 90, 420) * .8 + band(peak(b), 180, 900) * .7   # 배음으로 작은 스피커에서도 무게가 남게
    if l == 0:
        for _ in range(70): o = int((.7 + rng.random() ** 1.3 * 3) * SR); k = min(int(.05 * SR), n - o); q = np.arange(k) / SR; near[o:o + k] += band(rng.normal(size=k), 200, 1000 + 2500 * rng.random()) * np.exp(-q * 110) * .07 * (1 - o / n)   # 쏟아지는 흙
        return tail(np.tanh(peak(near) * 1.9), 1)
    y = band(near, 24, 1500 if l == 1 else 330) * np.minimum(1, t * (180 if l == 1 else 45)); e = np.zeros(n)
    for d, g in ((.31, .3), (.72, .22), (1.3, .14)): k = int(d * SR); e[k:] += band(y, 24, 240)[:n - k] * g
    return tail(np.tanh(peak(y + e + rumble(n, 22, 75, 1.7, rng, 2) * (.2, .34)[l - 1] * abs(y).max()) * 1.7), 1.2)


def far3(y, l, hi=(2400, 520), echo=((.12, .28), (.27, .16), (.5, .09))):  # 가까운 소리에서 중간, 먼 소리를 만든다
    if l == 0: return y
    n = len(y) + int(.45 * SR * l); t = np.arange(n) / SR; y = band(fit(y, n), 45, hi[l - 1]) * np.minimum(1, t * (400, 130)[l - 1]); e = np.zeros(n)
    for d, g in echo: k = int(d * SR); e[k:] += band(y, 45, 500)[:n - k] * g
    return tail(peak(y + e), .35)


def cannon(i, l):
    """23mm: 초당 열 발씩 이어 쏘므로 짧고 단단하게"""
    n = int(SR * .55); t = np.arange(n) / SR; a = fit(pitch(onset(load('vya', i)), 1.12), n)
    return far3(tail(np.tanh(peak(peak(a) * np.exp(-t / .1) + peak(band(a, 1200, 12000)) * .6 * np.exp(-t / .03) + sweep(n, 190, 62, 26, .05) * .45) * 1.6), .2), l)


def rocket(i, l):
    """82mm 로켓탄: 점화의 '탁' 과 함께 쉭 하고 멀어진다"""
    n = int(SR * 1.7); t = np.arange(n) / SR; a = fit(onset(load('rs', i)), n); c = fit(onset(load('vya', i)), n); r = band(np.random.default_rng(60 + i).normal(size=n), 90, 700)
    return far3(tail(np.tanh(peak(band(peak(a), 200, 7500) + peak(r) * .6 * np.minimum(1, t * 25) * np.exp(-t / .33) + peak(c) * .7 * np.exp(-t / .045) + sweep(n, 150, 55, 18, .07) * .4) * 1.5), .6), l)


def put(name, a, half=0, loop=0):
    if loop: p = int(PAD * SR); a = np.concatenate([a[-p:], a, a[:p]])
    Q.save(name, a, SR // 2 if half else SR)


if __name__ == '__main__':
    Q.raws(SRC); S = siren(**KIND['a']); J = engine('jumo', 236, .35, .5, 48, 5000, .6, 1); A = engine('am', 212, .75, .55, 42, 7000, .95, 2)
    put('air_siren', S, 1, 1); put('air_jumo', J, 1, 1); put('air_am38', A, 1, 1)
    for i in range(2): put(f'air_pass_{i + 1}', flyby(i), 1); put(f'bombfall_{i + 1}', fall(i), 1); [put(f'boom_h_{q}{i + 1}', bomb(i, l), l != 1) for l, q in enumerate(('near', 'mid', 'far'))]
    for i in range(3):
        for l, q in enumerate(('near', 'mid', 'far')):
            if l == 0 or i < 2: put(f'vya23_{q}{i + 1}', cannon(i, l), l == 2); put(f'rs82_{q}{i + 1}', rocket(i, l), l == 2)
    if len(sys.argv) > 1: save(pathlib.Path(sys.argv[1]) / 'dive_a.wav', dive(S), 2)
