"""폭발음을 묵직하게 겹쳐 만든다.  tools/ai/venv/Scripts/python tools/ai/heavy_booms.py
boom_raw/crack_* (또렷한 폭발음)는 높이를 낮춰 몸통으로, deep_* (AI 초저음)는 밑바닥으로 쓴다.
작은 스피커에서도 무게가 느껴지도록 저음을 살짝 포화시켜 90~250Hz 배음을 더한다. 끝나면 tools/pack_sounds.py"""
import pathlib, wave
import numpy as np

RAW = pathlib.Path(__file__).parent / 'boom_raw'; OUT = pathlib.Path(__file__).resolve().parents[2] / 'sounds'; SR = 44100


def load(p):
    with wave.open(str(p)) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float).reshape(-1, w.getnchannels()).mean(1) / 32768; sr = w.getframerate()
    a = a / (abs(a).max() + 1e-9); i = int(np.argmax(abs(a) > .12)); a = a[max(0, i - 40):]
    return np.interp(np.arange(0, len(a), sr / SR), np.arange(len(a)), a)


def band(a, lo, hi):  # 부드러운 경계의 대역 거르기
    n = 2 * len(a); F = np.fft.rfft(a, n); f = np.fft.rfftfreq(n, 1 / SR) + 1e-3; g = 1 / (1 + (lo / f) ** 4) / (1 + (f / hi) ** 4)
    return np.fft.irfft(F * g, n)[:len(a)]


def fit(a, n): return np.pad(a, (0, max(0, n - len(a))))[:n]
def pitch(a, r): return np.interp(np.arange(0, len(a) - 1, r), np.arange(len(a)), a)
def rms(a, t=.45): return np.sqrt((a[:int(SR * t)] ** 2).mean()) + 1e-9


def make(body, deep, k, far, seed):
    n = int(SR * ([1.9, 2.5, 3.1, 3.7][k] + .3 * far)); t = np.arange(n) / SR; rng = np.random.default_rng(seed)
    b = fit(pitch(body, [.86, .8, .74, .68][k]), n); d = fit(deep, n)
    # 땅이 울리는 첫 충격: 90Hz 에서 30Hz 로 떨어지는 압력파
    f0, f1 = [(105, 46), (92, 38), (80, 32), (70, 27)][k]; ph = np.cumsum(2 * np.pi * (f1 + (f0 - f1) * np.exp(-t * 9)) / SR)
    thump = np.sin(ph) * np.exp(-t / [.16, .22, .3, .4][k]) * np.minimum(1, t * 400)
    w = np.cumsum(rng.normal(size=n)); w = band(w - w.mean(), 26, 95); roll = w / rms(w, 2) * np.minimum(1, t * 5) * np.exp(-t / [.35, .55, .8, 1.1][k])  # 뒤에 구르는 울림
    low = 1.0 * thump + .34 * band(d, 24, 170) / rms(band(d, 24, 170)) + .22 * roll
    mid = band(b, 70, 900) / rms(band(b, 70, 900)); hi = band(b, 900, 9000); hi = hi / rms(hi, .12) * (.0 if far else 1)
    sat = np.tanh(low * 2.4); harm = band(sat, 85, 300)                       # 배음
    y = low * .8 + harm * [.55, .6, .65, .65][k] + mid * [.45, .5, .42, .4][k] * (.55 if far else 1) + hi * [.24, .3, .2, .16][k]
    if far: y = band(y, 24, 420) * np.minimum(1, t * 30)
    y = np.tanh(y / abs(y).max() * 1.9); y *= np.minimum(1, (n - np.arange(n)) / (SR * .5)); return y / abs(y).max() * .95


def save(p, a, sr):
    if sr != SR: a = band(a, 1, 9000)[::SR // sr]
    with wave.open(str(p), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((a * 32767).astype('<i2').tobytes())


for k in range(1, 4):  # 가장 작은 폭발(boom0, bf0)은 small_sounds.py 가 만든다
    for v in (1, 2):
        deep = load(RAW / f'deep_boom{k}_{v}.wav')
        save(OUT / f'boom{k}_{v}.wav', make(load(RAW / f'crack_boom{k}_{v}.wav'), deep, k, 0, k * 10 + v), SR if k < 2 else SR // 2)
        save(OUT / f'bf{k}_far{v}.wav', make(load(RAW / f'bf{k}_far{v}.wav'), deep, k, 1, 50 + k * 10 + v), SR // 2)
