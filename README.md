# TinyGPT · Little Weather

[Run the browser experiment](https://karthikuppari.vercel.app/labs/tinygpt/)

Pick the next word from what the model offers, or let it finish the line, and the sky follows the words. The page also draws all 50,176 weights as one 224 × 224 picture, writes 100 lines and counts how many fall outside the data, and shows how any text is cut into tokens. The dots under a line show final-layer attention. Everything runs locally in plain JavaScript. The page sends nothing to a server.

**Included checkpoint** — 50,176 parameters, 512 byte-BPE vocabulary entries, 0.3550 bits per byte on the 400 held-out synthetic lines. Twelve tests include a PyTorch / JavaScript logits comparison, and `node --test site.test.mjs` covers the page's own helpers.

## Reproduce

Use Python 3.9–3.12 on CPU. Node 18 or newer enables the JavaScript parity test.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python tinygpt.py sample --prompt "the moon"
python tinygpt.py score
python -m unittest -v
python -m http.server 8000 --directory docs
```

Open [localhost](http://localhost:8000/). The included checkpoint is a JSON file containing only numeric weights, byte-pair merges and training metadata. Run `python tinygpt.py train` to retrain and overwrite it, then reload the page. Results can vary across platforms.

## Architecture

- `tinygpt.py` builds a byte vocabulary and merges adjacent pairs by frequency inside word boundaries. The tokenizer learns on training text only. A leading space can merge with the following word.
- Two decoder blocks each use single-head masked attention, pre-RMS normalization, residual connections and a 32 → 64 → 32 ReLU feed-forward network. Learned positions support 32 tokens.
- `docs/gpt.mjs` implements the same forward pass with typed arrays. For each step it recomputes the last 32 positions. The attention display shows the last query in the final block. Attention mass alone cannot explain a prediction.
- `test_tinygpt.py` checks training and validation separation, causal masking, UTF-8 round trips, gradients, checkpoint scoring and parity between PyTorch and JavaScript logits.

## Experiment

The deterministic generator produces 6,400 different short lines. Each combines a subject, verb, location and time. A seeded shuffle reserves 400 lines before fitting the tokenizer or model. AdamW trains on randomly sampled 32-token windows for 1,200 steps with batches of 32 and a learning rate of 0.004.

The score is total held-out negative log likelihood divided by the number of UTF-8 bytes and by ln(2). Scoring starts with a newline marker and counts every held-out target once, resetting context every 32 positions. The loss plot shows individual training batches, not validation scores.

This checkpoint measures a small synthetic grammar. The validation examples share words and syntax with training data. The score should not be compared with general-language benchmarks or earlier unrelated runs. Arbitrary byte prompts can generate unusual characters.

## Hosting

Serve the entire `docs/` directory over HTTP, including `model.json`. Page motion is [Motion](https://motion.dev) (MIT, bundled). The page uses only relative asset paths and works on GitHub Pages in the repository subdirectory.
