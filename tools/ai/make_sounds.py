"""sound_prompts.json 의 문장으로 효과음 후보를 여러 개 만들고, 좋은 것만 sounds 폴더에 남긴다.
사용:  tools/ai/venv/Scripts/python tools/ai/make_sounds.py k98 mg42 [--n 10] [--keep 3]
끝나면 python tools/pack_sounds.py 로 게임에 넣는다. 모델은 2초 길이에서 가장 안정적이다."""
import argparse, json
from sa3 import *

ROOT = M.parent.parent.parent


def score(a, dec, cen):
    """단발인지, 앞이 조용한지, 감쇠와 밝기가 목표에 맞는지. 낮을수록 좋다."""
    m = a.mean(0); pk = abs(m).max() + 1e-9; e = np.abs(m[:len(m) // 44 * 44]).reshape(-1, 44).max(1) / pk
    i0 = int(np.argmax(e > .25)); b = np.sqrt(np.convolve(e ** 2, np.ones(20) / 20, 'same')); r = b[i0:i0 + 80].max()
    d = next((i for i in range(i0 + 20, len(b)) if b[i:i + 30].max() < r * .1), len(b)) - i0
    late = b[min(len(b) - 1, i0 + max(dec[1], 150) + 60):].max() / r if i0 + dec[1] + 210 < len(b) else 1
    s = m[i0 * 44:i0 * 44 + 8820]; F = np.abs(np.fft.rfft(s, 8820)) ** 2; f = np.fft.rfftfreq(8820, 1 / SR); c = (F * f).sum() / F.sum()
    p = 0 if i0 < 15 else float(np.sqrt((m[:i0 * 44 - 300] ** 2).mean()) / pk)
    multi = sum(b[i] > r * .25 and b[i] > 2 * b[i - 40:i].min() for i in range(i0 + 70, len(b)))   # 두 번째 발
    q = (5 if multi else 0) + 4 * late + 6 * p + 2 * abs(np.log2(c / cen)) + max(0, dec[0] - d, d - dec[1]) / 60 + (3 if i0 > 1200 else 0)
    return float(q), dict(시작ms=i0, 감쇠ms=d, 밝기Hz=int(c), 뒤소리=round(float(late), 2), 점수=round(float(q), 2))


def main():
    p = argparse.ArgumentParser(); p.add_argument('names', nargs='+'); p.add_argument('--n', type=int, default=10); p.add_argument('--keep', type=int, default=3); o = p.parse_args()
    L = [d for d in json.loads((ROOT / 'tools/sound_prompts.json').read_text(encoding='utf-8')) if d['key'].rsplit('_', 1)[0] in o.names or d['key'] in o.names]
    out = ROOT / 'sounds'; out.mkdir(exist_ok=True); s = SA3(); s.encode([d['text'] for d in L])
    for d in L:
        R = []
        for seed in range(d.get('seed', 0), d.get('seed', 0) + o.n):
            a = s.make(d['text'], max(2, d['duration_seconds']), seed)
            if np.isfinite(a).all():
                q, i = score(a, d.get('decay_ms', [80, 900]), d.get('bright_hz', 800)); R.append((q, seed, i, a))
        R.sort(key=lambda r: r[0])
        for n, (q, seed, i, a) in enumerate(R[:o.keep], 1):
            save(out / f"{d['key']}{'' if d['key'][-3:] in ('ear', 'mid', 'far') else '_'}{n}.wav", a / np.abs(a).max() * .95); print(d['key'], n, 'seed', seed, i, flush=True)


main()
