"""박격포 발사음, 볼트·노리쇠, 소형 폭발음을 만든다.  tools/ai/venv/Scripts/python tools/ai/small_sounds.py
원음은 AI 로 만들어 tools/ai/small_raw 에 두고(있으면 그대로 쓴다) 잘라 붙이고 겹쳐 sounds 에 쓴다. 끝나면 tools/pack_sounds.py
모델이 다른 폴더에 있으면 환경 변수 STEEL_AI 에 그 폴더(tools/ai)를 적는다."""
import pathlib, wave
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent; RAW = HERE / 'small_raw'; OUT = HERE.parents[1] / 'sounds'; SR = 44100
# 이름: (문장, 길이, 쓰는 시드)
SRC = {
    'mor': ('Mortar firing, deep hollow tube thoonk, sharp punchy blast, close perspective, open field', 2, [3000, 3003, 3006]),
    'drop': ('Metal shell sliding down inside a steel tube, short scrape and clunk, close, dry', 2, [3002, 3005]),
    'bolt': ('Bolt action rifle cycling, bolt pulled back and pushed forward, crisp metal mechanical foley, close, dry', 2, [3001, 3002, 3004, 3000]),
    'cock': ('Machine gun charging handle pulled back and released, heavy metal clack, close, dry foley', 2, [3000, 3004, 3006]),
    'clip': ('Pressing rifle cartridges from stripper clip into magazine, metallic clicks, close, dry foley', 2, [3000, 3003]),
    'gren': ('Hand grenade explosion, close, sharp loud crack, short, open field, debris falling', 3, [3001, 3004, 3005]),
    'pop': ('Small explosive charge detonation, sharp dry bang, short, close, open field', 2, [3001, 3005, 3003]),
}


def raws(SRC=SRC):
    todo = [(k, s) for k, v in SRC.items() for s in v[2] if not (RAW / f'{k}_{s}.wav').exists()]
    if not todo: return
    import os, sa3
    if os.environ.get('STEEL_AI'): sa3.M = pathlib.Path(os.environ['STEEL_AI']) / 'model'
    RAW.mkdir(exist_ok=True); g = sa3.SA3(); g.encode([SRC[k][0] for k, _ in todo])
    for k, s in todo: a = g.make(SRC[k][0], SRC[k][1], s); sa3.save(RAW / f'{k}_{s}.wav', a / np.abs(a).max() * .95); print('원음', k, s, flush=True)


def load(k, i, SRC=SRC):
    with wave.open(str(RAW / f'{k}_{SRC[k][2][i]}.wav')) as w: a = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float).reshape(-1, w.getnchannels()).mean(1)
    return a / abs(a).max()


def band(a, lo, hi):  # 부드러운 경계의 대역 거르기
    n = 2 * len(a); F = np.fft.rfft(a, n); f = np.fft.rfftfreq(n, 1 / SR) + 1e-3; return np.fft.irfft(F / (1 + (lo / f) ** 4) / (1 + (f / hi) ** 4), n)[:len(a)]


def pitch(a, r): return np.interp(np.arange(0, len(a) - 1, r), np.arange(len(a)), a)
def fit(a, n): return np.pad(a, (0, max(0, n - len(a))))[:n]
def onset(a, th=.12): return a[max(0, int(np.argmax(abs(a) > th * abs(a).max())) - 30):]   # 첫 충격부터
def peak(a): return a / (abs(a).max() + 1e-9)
def tail(a, s): n = int(s * SR); a = a.copy(); a[-n:] *= np.linspace(1, 0, n) ** 1.5; return a


def cut(a, t0, t1, at=None, mid=None):
    """[t0, t1] 를 잘라 낸다. mid 구간에서 가장 센 순간이 at 초에 오도록 놓을 자리도 돌려준다."""
    s = a[int(t0 * SR):int(t1 * SR)].copy(); n = int(.006 * SR); s[:n] *= np.linspace(0, 1, n); m = int(.03 * SR); s[-m:] *= np.linspace(1, 0, m); s = peak(s)
    return s, int(at * SR) - int(np.argmax(abs(s)))


def lay(n, *L):
    y = np.zeros(n)
    for (s, o), g in L:
        if o < 0: s, o = s[-o:], 0
        s = s[:n - o]; y[o:o + len(s)] += s * g
    return y


def save(name, a, sr=SR):
    if sr != SR: a = band(a, 1, 9000)[::SR // sr]
    with wave.open(str(OUT / f'{name}.wav'), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((peak(a) * .95 * 32767).astype('<i2').tobytes())


def sweep(n, f0, f1, k, dec, at=300):  # 높은 데서 낮은 데로 떨어지는 압력파
    t = np.arange(n) / SR; return np.sin(np.cumsum(2 * np.pi * (f1 + (f0 - f1) * np.exp(-t * k)) / SR)) * np.exp(-t / dec) * np.minimum(1, t * at)


def rumble(n, lo, hi, dec, rng, rise=8):
    t = np.arange(n) / SR; return peak(band(rng.normal(size=n), lo, hi)) * np.minimum(1, t * rise) * np.exp(-t / dec)


def mortar(i, big):
    """포신이 한쪽 막힌 관처럼 울린다: 기본음과 홀수 배음. 82mm 는 낮고 길게, 50mm 는 높고 짧게."""
    n = int(SR * (1.15 if big else .8)); t = np.arange(n) / SR; rng = np.random.default_rng(70 + i); b = fit(pitch(onset(load('mor', i)), .84 if big else 1.24), n)
    f = (98 if big else 172) * (1 + .03 * (i - 1)); tube = sum(g * np.sin(2 * np.pi * f * h * np.cumsum(1 + .45 * np.exp(-t * 38)) / SR) * np.exp(-t * d) for h, g, d in ((1, 1, 14), (3, .75, 22), (5, .42, 34))) * np.minimum(1, t * 700)
    if not big: tube *= np.exp(-t * 5)
    gas = band(rng.normal(size=n), 500, 3800); gas = peak(gas) * np.minimum(1, t * 90) * np.exp(-t * 17)                       # 포구에서 새는 가스
    y = peak(b) + band(peak(b), 350, 5000) * .5 + peak(tube) * (.5 if big else .4) + sweep(n, 130, 42, 30, .075 if big else .035) * (.36 if big else .12) + gas * .13 + rumble(n, 45, 260, .24, rng) * (.2 if big else .1)
    return tail(np.tanh(peak(y) * 1.25), .25)


def mortar_far(i):
    n = int(SR * 1.5); t = np.arange(n) / SR; m = fit(mortar(i, 1), n); y = band(m, 45, 480); e = np.zeros(n)
    for d, g in ((.13, .3), (.27, .2), (.46, .11)): k = int(d * SR); e[k:] += band(y, 40, 300)[:n - k] * g                       # 숲과 언덕에서 돌아오는 울림
    return tail((y + e) * np.minimum(1, t * 120), .4)


def bolt(i):
    """병사 손동작과 같은 간격. 열기: 손잡이 0.02초, 끝에 걸림 0.20초 / 닫기: 밀어 넣기 0.18초, 잠금 0.32초"""
    a = load('bolt', i); tk = load('bolt', 3); n = int(.46 * SR)
    op = lay(n, (cut(a, .09, .29, .03), .42), (cut(a, .53, .9, .2), 1), (cut(tk, 1.5, 1.6, .235), .16))
    cl = lay(n, (cut(a, 1.27, 1.62, .18), 1), (cut(tk, .2, .3, .32), .5), (cut(a, .09, .2, .335), .2))
    return [tail(y + .5 * band(y, 180, 900), .08) for y in (op, cl)]                                                             # 총몸의 묵직함을 더한다


def boom(i):
    """수류탄과 50mm: 1ms 안에 솟는 파열음, 짧은 가슴 울림, 흩어지는 흙."""
    n = int(SR * 1.5); t = np.arange(n) / SR; rng = np.random.default_rng(90 + i); g = fit(pitch(onset(load('gren', i)), .97), n); c = fit(onset(load('pop', i)), n)
    y = peak(g) * np.exp(-t / .42) + peak(band(c, 700, 15000)) * .85 * np.exp(-t / .08) + band(peak(g), 400, 9000) * .5 * np.exp(-t / .3) + sweep(n, 150, 46, 24, .085) * .42 + rumble(n, 35, 150, .26, rng) * .2
    for _ in range(26):                                                                                                         # 떨어지는 흙덩이와 돌
        o = int((.22 + rng.random() ** 1.4 * .95) * SR); k = min(int(.03 * SR), n - o); q = np.arange(k) / SR; y[o:o + k] += band(rng.normal(size=k), 300, 1500 + 3000 * rng.random()) * np.exp(-q * 170) * .05 * (1 - o / n)
    return tail(np.tanh(peak(y) * 1.5), .4)


def pop(i):
    """20~37mm 유탄: 마르고 날카로운 '탁' 하는 파열."""
    n = int(SR * .75); t = np.arange(n) / SR; c = fit(pitch(onset(load('pop', i)), 1.06), n); g = fit(pitch(onset(load('gren', i)), 1.35), n)
    return tail(np.tanh(peak(peak(c) * np.exp(-t / .16) + peak(g) * .5 * np.exp(-t / .12) + sweep(n, 210, 85, 34, .035) * .45) * 1.4), .25)


def boom_far(i):
    n = int(SR * 1.7); t = np.arange(n) / SR; rng = np.random.default_rng(110 + i); y = peak(band(fit(boom(i), n), 38, 520)) * np.exp(-t / .4); e = np.zeros(n)
    for d, g in ((.16, .26), (.34, .16), (.6, .09)): k = int(d * SR); e[k:] += band(y, 35, 300)[:n - k] * g
    return tail((y + e + rumble(n, 30, 120, .5, rng, 4) * .16) * np.minimum(1, t * 150), .5)


def main():
    raws(); OUT.mkdir(exist_ok=True)
    for i in range(3):
        k = i + 1; op, cl = bolt(i); save(f'boltop_{k}', op); save(f'boltcl_{k}', cl); save(f'boom0_{k}', boom(i)); save(f'pop_{k}', pop(i))
        a = load('cock', i); p = int(np.argmax(abs(a[:int(.8 * SR)]))) / SR; q = .8 + int(np.argmax(abs(a[int(.8 * SR):]))) / SR
        save(f'cock_{k}', tail(lay(int(.42 * SR), (cut(a, p - .1, p + .16, .09), .8), (cut(a, q - .07, q + .2, .23), 1)), .08))     # 당김, 놓음
    for i in range(2):
        k = i + 1; save(f'mor0_{k}', mortar(i, 0)); save(f'mor1_{k}', mortar(i + 1, 1)); save(f'mor_far{k}', mortar_far(i + 1), SR // 2); save(f'bf0_far{k}', boom_far(i), SR // 2)
        save(f'clip_{k}', cut(load('clip', i), .06, .5, 0)[0]); d = load('drop', i); save(f'drop_{k}', tail(band(d[int(.02 * SR):int(.62 * SR)], 250, 9000), .12))


if __name__ == '__main__': main()
