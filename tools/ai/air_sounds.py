"""항공지원 소리. 지금은 슈투카 사이렌만 있다.  python tools/ai/air_sounds.py [시연 녹음을 남길 폴더]
사이렌은 바람개비가 돌며 내는 소리라 직접 합성한다. 모든 성분이 LEN 초마다 정확히 되풀이되므로 겹치기 없이 loop 로 이어진다.
sounds/air_siren.wav 는 도플러와 거리감이 없는 고른 음(재생 속도 1 에서 F0)이고, 음높이는 코드가 재생 속도로 바꾼다."""
import pathlib, sys, wave
import numpy as np

SR, LEN, F0 = 44100, 6, 440; N = SR * LEN; T = np.arange(N) / SR; OUT = pathlib.Path(__file__).resolve().parents[2] / 'sounds'
# 배음 세기 / 두 사이렌(양쪽 다리)의 음 차이 Hz / 나무 날개의 거친 떨림 / 바람 섞임 / 고음을 누르기 시작하는 Hz
KIND = {
    'a': dict(h=[1, .62, .42, .24, .15, .09, .05], beat=2.5, rough=.16, air=.16, top=2600),      # 기록 영상에 가까운 울부짖음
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


if __name__ == '__main__':
    S = {k: siren(**v) for k, v in KIND.items()}; save(OUT / 'air_siren.wav', S['a'])
    if len(sys.argv) > 1:
        for k, y in S.items(): save(pathlib.Path(sys.argv[1]) / f'siren_{k}.wav', y); save(pathlib.Path(sys.argv[1]) / f'dive_{k}.wav', dive(y), 2)
