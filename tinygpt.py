"""Little Weather: a byte BPE and a tiny decoder-only transformer."""
import argparse
import collections
import json
import math
from pathlib import Path
import random
import re

import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).parent
CTX, WIDTH, LAYERS = 32, 32, 2
SEED = 1122


def parts(s):
    # Keep word boundaries and literal whitespace identical in the JS port.
    return re.findall(r" ?[A-Za-z]+|[^A-Za-z]", s, flags=re.S)


def replace_pair(ids, pair, token):
    out = []
    i = 0
    while i < len(ids):
        if ids[i:i+2] == list(pair):
            out.append(token)
            i += 2
        else:
            out.append(ids[i])
            i += 1
    return out


class ByteBPE:
    def __init__(self, merges=()):
        self.merges = list(merges)
        self.vocab = [bytes([i]) for i in range(256)]
        for a, b in merges:
            self.vocab.append(self.vocab[a] + self.vocab[b])

    @classmethod
    def train(cls, text, limit=512):
        if limit < 256:
            raise ValueError("Byte BPE requires at least 256 tokens")
        counts = collections.Counter(parts(text))
        words = [(list(w.encode()), n) for w, n in counts.items()]
        merges = []
        for token in range(256, limit):
            frequencies = collections.Counter()
            for ids, n in words:
                for a, b in zip(ids, ids[1:]):
                    frequencies[a, b] += n
            if not frequencies:
                break
            pair = max(frequencies, key=frequencies.get)
            merges.append(pair)
            words = [(replace_pair(ids, pair, token), n) for ids, n in words]
        return cls(merges)

    def encode(self, text):
        result = []
        for word in parts(text):
            ids = list(word.encode())
            for token, pair in enumerate(self.merges, 256):
                if len(ids) == 1:
                    break
                ids = replace_pair(ids, pair, token)
            result.extend(ids)
        return result

    def decode(self, ids):
        return b"".join(self.vocab[i] for i in ids).decode(errors="replace")


def normalize(x):
    return x * torch.rsqrt(x.square().mean(-1, keepdim=True) + 1e-5)


class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.qkv = nn.Linear(WIDTH, 3 * WIDTH, bias=False)
        self.out = nn.Linear(WIDTH, WIDTH, bias=False)
        self.expand = nn.Linear(WIDTH, 2 * WIDTH, bias=False)
        self.contract = nn.Linear(2 * WIDTH, WIDTH, bias=False)
        self.register_buffer("mask", torch.ones(CTX, CTX).triu(1).bool(), persistent=False)

    def forward(self, x):
        t = x.shape[1]
        q, k, v = self.qkv(normalize(x)).chunk(3, -1)
        scores = q @ k.transpose(-1, -2) / math.sqrt(WIDTH)
        weights = scores.masked_fill(self.mask[:t, :t], -torch.inf).softmax(-1)
        x = x + self.out(weights @ v)
        return x + self.contract(F.relu(self.expand(normalize(x))))


class GPT(nn.Module):
    def __init__(self, vocab):
        super().__init__()
        self.token = nn.Embedding(vocab, WIDTH)
        self.position = nn.Embedding(CTX, WIDTH)
        self.blocks = nn.Sequential(*[Block() for _ in range(LAYERS)])
        self.head = nn.Linear(WIDTH, vocab, bias=False)

    def forward(self, ids):
        t = ids.shape[1]
        if not 1 <= t <= CTX:
            raise ValueError("Expected 1 to 32 tokens")
        x = self.token(ids) + self.position(torch.arange(t, device=ids.device))
        return self.head(normalize(self.blocks(x)))


def corpus():
    rng = random.Random(SEED)
    subjects = "signal moon wind river light sea city sky machine ocean clock station cloud satellite star current screen rain forest planet".split()
    verbs = "drifts moves flickers falls rises flows trembles fades glows turns wakes waits hangs shimmers floats pulses travels rolls burns spins".split()
    places = ["above the city", "under glass", "in the rain", "behind the moon",
              "through the wires", "between two stars", "in slow motion", "over the water",
              "across the valley", "by the window", "against the sky", "near the coast",
              "inside the machine", "through the fog", "below the surface", "at the horizon"]
    times = ["at dawn", "before sunrise", "at noon", "every winter", "at dusk",
             "after dark", "at midnight", "before the storm"]
    lines = [f"the {s} {v} {p} {times[(i+j+k) % len(times)]}.\n"
             for i, s in enumerate(subjects) for j, v in enumerate(verbs)
             for k, p in enumerate(places)]
    rng.shuffle(lines)
    return lines[:6000], lines[6000:]


def windows(lines, bpe):
    cache = {w: bpe.encode(w) for w in dict.fromkeys(parts("".join(lines)))}
    data = [10] + [i for line in lines for w in parts(line) for i in cache[w]]
    return torch.tensor(data)


@torch.no_grad()
def score(model, data, byte_count):
    # Disjoint prediction targets. Retain the short tail.
    loss = 0
    for i in range(0, len(data)-1, CTX):
        batch = data[i:i+CTX+1]
        logits = model(batch[None, :-1])[0]
        loss += F.cross_entropy(logits, batch[1:], reduction="sum").item()
    return loss / (byte_count * math.log(2))


def train():
    torch.manual_seed(SEED)
    train_lines, valid_lines = corpus()
    bpe = ByteBPE.train("".join(train_lines))
    model = GPT(len(bpe.vocab))
    data, val = [windows(lines, bpe) for lines in (train_lines, valid_lines)]
    optimizer = torch.optim.AdamW(model.parameters(), lr=.004)
    losses = []
    for step in range(1200):
        indices = torch.randint(len(data)-CTX, (32, 1)) + torch.arange(CTX+1)
        batch = data[indices]
        logits = model(batch[:, :-1])
        loss = F.cross_entropy(logits.flatten(0, 1), batch[:, 1:].flatten())
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
        if (step+1) % 100 == 0:
            print(step+1, loss.item(), flush=True)
            losses.append(round(loss.item(), 4))
    bpb = score(model, val, len("".join(valid_lines).encode()))
    meta = dict(width=WIDTH, context=CTX, layers=LAYERS, vocab=len(bpe.vocab),
                parameters=sum(p.numel() for p in model.parameters()), bpb=bpb, losses=losses)
    print(meta)
    weights = {k: v.flatten().tolist() for k, v in model.state_dict().items()}
    (ROOT / "docs/model.json").write_text(json.dumps(
        dict(meta=meta, merges=bpe.merges, weights=weights), separators=(",", ":")))


def load():
    data = json.loads((ROOT / "docs/model.json").read_text())
    bpe = ByteBPE(data["merges"])
    model = GPT(len(bpe.vocab))
    model.load_state_dict({name: torch.tensor(data["weights"][name]).view_as(value)
                           for name, value in model.state_dict().items()})
    return bpe, model.eval()


@torch.no_grad()
def sample(bpe, model, prompt, length=24, temperature=.8):
    if temperature <= 0:
        raise ValueError("Temperature must be positive")
    ids = [10] + bpe.encode(prompt)
    for _ in range(length):
        logits = model(torch.tensor([ids[-CTX:]]))[0, -1]
        ids.append(torch.multinomial((logits/temperature).softmax(0), 1).item())
    return bpe.decode(ids[1:])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["train", "sample", "score"])
    parser.add_argument("--prompt", default="the signal")
    args = parser.parse_args()
    torch.set_num_threads(1)
    if args.action == "train":
        train()
    else:
        tokenizer, gpt = load()
        if args.action == "sample":
            print(sample(tokenizer, gpt, args.prompt))
        else:
            _, valid = corpus()
            print(score(gpt, windows(valid, tokenizer), len("".join(valid).encode())))
