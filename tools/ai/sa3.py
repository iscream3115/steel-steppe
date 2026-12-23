"""Stable Audio 3 small-sfx (ONNX) 를 이 PC에서 돌려 효과음을 만든다. 모델은 tools/ai/model 에 있어야 한다."""
import math, pathlib, wave
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

M = pathlib.Path(__file__).resolve().parent / 'model'
SR, HOP = 44100, 4096


def schedule(n):                                   # LogSNR 이동 일정 (공식 구현과 같은 식)
    t = np.linspace(1, 0, n + 1)
    s = 1 / (1 + np.exp(2.0 - t * 8.2))
    s[0], s[-1] = 1, 0
    return s.astype(np.float32)


class SA3:
    def __init__(self, gpu=True):
        self.gpu = gpu
        self.tok = Tokenizer.from_file(str(M / 't5gemma/tokenizer.json'))
        self.cache, self.dit, self.dec = {}, None, None

    def sess(self, f, gpu):
        o = ort.SessionOptions(); o.log_severity_level = 3
        if gpu:
            o.enable_mem_pattern = False
        else:
            o.intra_op_num_threads = 6             # 게임이나 다른 작업이 멈추지 않게 코어를 남긴다
        return ort.InferenceSession(str(M / f), o, providers=['DmlExecutionProvider', 'CPUExecutionProvider'] if gpu else ['CPUExecutionProvider'])

    def encode(self, texts):
        """문장을 한꺼번에 부호화하고 인코더를 내려 메모리를 아낀다."""
        todo = [t for t in dict.fromkeys(texts) if t not in self.cache]
        if not todo:
            return
        enc = self.sess('t5gemma/encoder.onnx', False)
        for t in todo:
            q = self.tok.encode(t, add_special_tokens=False).ids[:256]
            ids, m = np.zeros((1, 256), np.int64), np.zeros((1, 256), np.int64)
            ids[0, :len(q)] = q; m[0, :len(q)] = 1
            self.cache[t] = (enc.run(None, {'input_ids': ids, 'attention_mask': m})[0], m.astype(np.float32))

    def make(self, text, seconds, seed, steps=8, cfg=1.0, neg=''):
        self.encode([text] + ([neg] if cfg != 1 else []))
        if self.dit is None:
            self.dit = self.sess('sa3-sm-sfx/dit.onnx', self.gpu)
            self.dec = self.sess('same-s/dec_dynamic_bf16.onnx', False)
        L = math.ceil(seconds * SR / HOP); L += L % 2
        r = np.random.default_rng(seed)
        x, sg = r.standard_normal((1, 256, L), np.float32), schedule(steps)
        lac = np.zeros((1, 257, L), np.float32)

        def vel(tx, x, t):
            h, m = self.cache[tx]
            return self.dit.run(None, {'x': x, 't': np.array([t], np.float32), 't5_hidden': h, 't5_mask': m, 'seconds_total': np.array([seconds], np.float32), 'local_add_cond': lac})[0]
        for i in range(steps):
            t, n = float(sg[i]), float(sg[i + 1])
            d = x - t * vel(text, x, t)
            if cfg != 1:                           # APG: 조건 방향과 직교한 성분만 키운다
                df = d - (x - t * vel(neg, x, t))
                df = df - d * (df * d).sum() / max(float((d * d).sum()), 1e-9)
                d = d + (cfg - 1) * df
            x = d if i == steps - 1 else (1 - n) * d + n * r.standard_normal(x.shape, np.float32)
        return self.dec.run(None, {'latent': x})[0][0][:, :int(seconds * SR)]


def save(path, a):
    a = np.atleast_2d(a); q = (np.clip(a, -1, 1) * 32767).astype('<i2').T
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(a.shape[0]); w.setsampwidth(2); w.setframerate(SR); w.writeframes(q.tobytes())
