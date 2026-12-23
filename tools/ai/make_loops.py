"""엔진음과 배경음 재료를 만든다. 고른 구간만 잘라 고르게 다듬은 wav 를 [폴더]에 남긴다.
사용:  tools/ai/venv/Scripts/python tools/ai/make_loops.py <폴더>
이어서 node tools/pack_loops.js <폴더> 가 opus 로 줄여 js/loops.js 로 묶는다."""
import pathlib, sys
from sa3 import *

# 이름: (문장, 씨앗, 만들 길이, 쓸 길이, 저역 차단 Hz, 종류 0 배경 1 엔진 2 궤도 3 불 4 먼 전투)
P = {
    'di_idle': ('Old army tank diesel engine idling, close perspective, steady low rumble, continuous, outdoors', 0, 10, 8, 28, 1),
    'di_run': ('Old army tank diesel engine running at constant medium rpm, deep rough growl, loud exhaust, close perspective, steady, continuous', 8, 10, 7.5, 35, 1),
    'ga_idle': ('Large petrol V12 engine idling, tank engine, lumpy exhaust, close perspective, steady, continuous, outdoors', 2, 10, 8, 32, 1),
    'ga_run': ('Large V12 petrol engine running at constant medium rpm, deep steady growl, tank engine, close perspective, continuous', 0, 10, 8, 35, 1),
    'ca_idle': ('Old army truck petrol engine idling, close perspective, steady, continuous, outdoors', 0, 10, 8, 40, 1),
    'ca_run': ('Old army truck petrol engine driving at constant speed, close perspective, steady, continuous', 1, 10, 6, 45, 1),
    'track': ('Excavator crawler tracks moving, steel links clattering rhythmically, squeaking, steady speed, close perspective, continuous', 1, 10, 7, 110, 2),
    'clank': ('Tank tracks rolling, metal track links clanking and squeaking continuously, constant speed, close perspective, no engine', 1, 10, 6.6, 300, 2),
    'field': ('Quiet summer meadow ambience, crickets and grasshoppers, light breeze in tall grass, few skylarks, stereo field recording', 1, 24, 21, 110, 0),
    'forest': ('Forest ambience, birds singing, leaves rustling softly, stereo field recording', 0, 24, 21, 130, 0),
    'wind': ('Soft steady breeze over an open grass field, stereo field recording, continuous', 3, 24, 22, 90, 0),
    'winter': ('Cold winter wind blowing across an open snowy field, soft howling, calm, stereo field recording', 0, 24, 22, 80, 0),
    'night': ('Quiet countryside at night, crickets, very light wind, distant owl, stereo field recording', 0, 24, 22, 130, 0),
    'rain': ('Steady rain falling on grass and mud, outdoors, stereo field recording, continuous', 1, 24, 21, 120, 0),
    'fire': ('Large wood fire burning outdoors, crackling and roaring flames, close perspective, continuous', 3, 24, 16, 60, 3),
    'war1': ('Distant battle ambience, far away artillery rumbling and faint machine gun bursts, very distant explosions, wide open countryside, low rumble', 1, 24, 0, 30, 4),
    'war2': ('Distant battle ambience, far away artillery rumbling and faint machine gun bursts, very distant explosions, wide open countryside, low rumble', 3, 24, 0, 30, 4),
    'war3': ('Distant thunder-like artillery barrage far away on the horizon, continuous low rumbling, outdoors at a distance', 1, 24, 0, 30, 4),
}


def hp(a, fc):
    F = np.fft.rfft(a, axis=1); f = np.fft.rfftfreq(a.shape[1], 1 / SR); return np.fft.irfft(F / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** 6), a.shape[1], axis=1)


def env(a, w):
    k = np.hanning(int(w * SR) | 1); k /= k.sum(); p = len(k) // 2; m = np.pad((a ** 2).mean(0), p, mode='reflect'); n = len(m) + len(k)
    return np.sqrt(np.maximum(np.fft.irfft(np.fft.rfft(m, n) * np.fft.rfft(k, n), n)[2 * p:2 * p + a.shape[1]], 1e-12))


def window(a, sec):
    """크기와 밝기가 가장 고르고, 처음과 끝이 가장 닮은 구간"""
    H = SR // 10; m = a.mean(0); B = [m[i:i + H] for i in range(0, len(m) - H, H)]; r = np.log(np.array([np.sqrt((b * b).mean()) + 1e-6 for b in B]))
    c = np.log(np.array([(np.abs(np.fft.rfft(b)) * np.arange(H // 2 + 1)).sum() / (np.abs(np.fft.rfft(b)).sum() + 1e-9) + 1 for b in B])); n = int(sec * 10); best = None
    for i in range(2, len(B) - n - 1):
        R, C = r[i:i + n], c[i:i + n]; s = R.std() + C.std() + abs(R[:10].mean() - R[-10:].mean()) + abs(C[:10].mean() - C[-10:].mean()) + max(0, R.mean() - R.min() - .7)
        if best is None or s < best[0]:
            best = (s, i)
    return a[:, best[1] * H:(best[1] + n) * H], best


def main():
    out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); names = sys.argv[2:] or list(P)
    s = SA3(); s.encode([P[k][0] for k in names])
    for k in names:
        text, seed, gen, use, fc, kind = P[k]; a = hp(s.make(text, gen, seed).astype(np.float64), fc); b = (0, 0)
        if kind in (1, 2, 3):
            a = a.mean(0, keepdims=True)
        if use:
            a, b = window(a, use)
        if kind == 1:                              # 엔진은 크기를 고르게: 반복 이음매가 들리지 않는다
            e = env(a, .5); a = a * (e.mean() / e)
        elif kind != 4:
            e = env(a, 1.5); a = a * (np.median(e) / e) ** .55
        rms = np.sqrt((a ** 2).mean()); a = a * ((.3 if kind == 4 else .12) / rms) if kind != 4 else a / np.abs(a).max() * .85
        if kind != 4:
            a = np.tanh(a / .75) * .75             # 튀는 소리만 누른다
        save(out / f'{k}.wav', a); print(k, '구간 %.1fs' % (b[1] / 10), '고르기 %.2f' % b[0], a.shape, 'rms %.3f 최대 %.2f' % (np.sqrt((a ** 2).mean()), np.abs(a).max()), flush=True)


main()
