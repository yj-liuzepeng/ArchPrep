"""Run the quantized BGE Chinese sentence encoder fully offline, using stdin only."""
import json
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

folder = Path("data/models/bge")
tok = Tokenizer.from_file(str(folder / "tokenizer.json"))
tok.enable_truncation(max_length=180)
tok.enable_padding(pad_id=0, pad_token="[PAD]")
config = ort.SessionOptions()
config.intra_op_num_threads = 3
session = ort.InferenceSession(str(folder / "model_quantized.onnx"), config, providers=["CPUExecutionProvider"])


def embed(lines):
    vectors = []
    for start in range(0, len(lines), 8):
        batch = tok.encode_batch(lines[start:start + 8])
        arrays = {
            "input_ids": [e.ids for e in batch],
            "token_type_ids": [e.type_ids for e in batch],
            "attention_mask": [e.attention_mask for e in batch],
        }
        feed = {i.name: np.asarray(arrays[i.name], dtype=np.int64) for i in session.get_inputs()}
        result = session.run(None, feed)[0]
        cls = result[:, 0] if result.ndim == 3 else result
        vectors.extend(cls / np.maximum(1e-8, np.linalg.norm(cls, axis=-1, keepdims=True)))
    return np.stack(vectors)


request = json.load(sys.stdin)
query, passages, points, replies = (request[k] for k in ("query", "passages", "points", "replies"))
vectors = embed([query] + passages + points + replies)
i = 1 + len(passages)
j = i + len(points)
ranking = (vectors[1:i] @ vectors[0]).argsort()[::-1][:3]
matches = []
if replies and points:
    scores = vectors[i:j] @ vectors[j:].T
    for row in scores:
        matches.append([int(row.argmax()), float(row.max())])
json.dump({"ranking": ranking.tolist(), "matches": matches}, sys.stdout)
