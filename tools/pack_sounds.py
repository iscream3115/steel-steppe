"""sounds 폴더의 음원(wav/mp3/ogg)을 게임이 읽는 js/samples.js 로 묶는다.

사용:  python tools/pack_sounds.py [폴더]      (기본값: 프로젝트의 sounds)
파일 이름:  <소리>_<near|mid|far>[번호].<확장자>   예) k98_near1.wav, mg42_far.mp3, boom2_1.ogg, click.wav
소리 이름은 sound_prompts.json 의 key 참고. 빠진 소리는 게임이 합성음으로 채운다.
wav 는 앞뒤 무음을 잘라 내고 22/44.1kHz 모노 16비트로 줄인다."""
import array, base64, json, math, pathlib, re, sys, wave

root = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'sounds'


INFO = {d['key']: d for d in json.loads((root / 'tools' / 'sound_prompts.json').read_text(encoding='utf-8'))}
# small_sounds.py 가 만드는 소리. 이미 다듬은 소리라 포화를 약하게 걸어 첫 충격을 살린다. 손동작과 맞춘 소리(sync)는 앞을 자르지 않는다
MADE = {**{k: dict(drive=.7, sync=1) for k in ('boltop', 'boltcl', 'cock', 'clip', 'drop')}, **{k: dict(drive=.6) for k in ('mor0', 'mor1', 'mor_far', 'boom0', 'bf0_far', 'pop')}, **{k: dict(loop=1) for k in ('air_siren', 'air_jumo', 'air_am38')},
        **{k: dict(drive=.6, sync=1) for k in ('air_pass', 'bombfall')}, **{f'{k}_{l}': dict(drive=.6) for k in ('boom_h', 'vya23', 'rs82') for l in ('near', 'mid', 'far')}}


def trim(p, lim=None, half=False, drive=2.2, sync=0, loop=0):
    with wave.open(str(p), 'rb') as w:
        ch, sw, sr, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    if sw != 2 or loop:                      # 정확히 되풀이되는 반복음은 한 표본도 건드리지 않는다
        return p.read_bytes()
    a = array.array('h', raw)
    m = [sum(a[i:i + ch]) // ch for i in range(0, len(a), ch)]
    pk = max((abs(v) for v in m), default=0)
    if pk < 50:
        raise ValueError('소리가 거의 없다')
    i0 = next(i for i, v in enumerate(m) if abs(v) > pk * .06)
    i1 = len(m) - next(i for i, v in enumerate(reversed(m)) if abs(v) > pk * .004)
    m = m[0 if sync else max(0, i0 - sr // 1000):i1]
    if half:                                 # 먼 소리는 고음이 없으니 22kHz면 충분하다
        m = [(a + b) // 2 for a, b in zip(m[::2], m[1::2])]; sr //= 2
    f = min(len(m), sr // 25)
    if lim and len(m) > lim * sr:            # 연사 총기는 꼬리를 짧게
        m = m[:int(lim * sr)]; f = len(m) // 2
    for i in range(f):                       # 끝을 부드럽게
        m[-1 - i] = m[-1 - i] * i // f
    # 부드러운 포화: 꼭대기는 그대로 두고 몸통을 키워 합성음과 크기를 맞춘다
    out = array.array('h', [int(30000 * math.tanh(drive * v / pk) / math.tanh(drive)) for v in m])
    import io
    b = io.BytesIO()
    with wave.open(b, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(out.tobytes())
    return b.getvalue()


def main():
    if not src.is_dir():
        sys.exit(f'폴더가 없습니다: {src}')
    out = {}
    for p in sorted(src.iterdir()):
        if p.suffix.lower() not in ('.wav', '.mp3', '.ogg'):
            continue
        s = p.stem.lower()
        m = re.fullmatch(r'(.+_(?:near|mid|far))\d*', s) or re.fullmatch(r'(boom\d|mor\d|pop|boltop|boltcl|cock|clip|drop|click|air_siren|air_jumo|air_am38|air_pass|bombfall)(?:_\d+)?', s)
        if not m:
            print('이름을 알 수 없어 건너뜀:', p.name); continue
        if len(out.get(m[1], [])) >= (3 if m[1].endswith('_near') and not re.match(r'g\d|rk', m[1]) or m[1] in ('boom0', 'pop', 'boltop', 'boltcl', 'cock') else 2):
            continue                             # 게임이 쓰는 개수까지만
        try:
            data = trim(p, None if m[1] in MADE else INFO.get(m[1], {}).get('max_s'), m[1].endswith(('_far', '_mid')), **MADE.get(m[1], {})) if p.suffix.lower() == '.wav' else p.read_bytes()
        except Exception as e:
            print('건너뜀:', p.name, e); continue
        out.setdefault(m[1], []).append(base64.b64encode(data).decode())
    f = root / 'js' / 'samples.js'
    f.write_text('// tools/pack_sounds.py 가 만드는 파일. 녹음/AI 음원을 넣으면 합성음 대신 재생된다.\nwindow.SAMPLES = ' + json.dumps(out) + ';\n', encoding='utf-8')
    print(f'{len(out)}종, 파일 {sum(map(len, out.values()))}개 → {f} ({f.stat().st_size / 1e6:.1f} MB)')


main()
