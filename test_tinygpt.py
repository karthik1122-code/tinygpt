import json
import math
import shutil
import subprocess
import unittest
import torch
from tinygpt import ByteBPE, CTX, GPT, ROOT, corpus, load, replace_pair, sample, score, windows

torch.set_num_threads(1)


class TokenizerTests(unittest.TestCase):
    def test_utf8(self):
        s = '東京🏔️ the moon  café\n!'
        b = ByteBPE.train(s)
        self.assertEqual(b.decode(b.encode(s)), s)

    def test_overlap(self):
        self.assertEqual(replace_pair([1, 1, 1], (1, 1), 256), [256, 1])

    def test_unseen(self):
        b = ByteBPE.train('abc abc')
        self.assertEqual(b.decode(b.encode('🌟')), '🌟')

    def test_vocab(self):
        self.assertEqual(len(ByteBPE.train('abc abc', 257).vocab), 257)
        with self.assertRaises(ValueError):
            ByteBPE.train('a', 255)

    def test_deterministic(self):
        self.assertEqual(ByteBPE.train('banana').merges, ByteBPE.train('banana').merges)


class ModelTests(unittest.TestCase):
    def test_causality(self):
        g = GPT(256)
        left = g(torch.tensor([[9, 5, 1]]))
        right = g(torch.tensor([[9, 5, 11]]))
        torch.testing.assert_close(left[:, :2], right[:, :2])

    def test_context(self):
        with self.assertRaises(ValueError):
            GPT(256)(torch.zeros((1, CTX+1), dtype=torch.long))

    def test_gradients(self):
        g = GPT(256)
        g(torch.tensor([[0, 1, 2]])).mean().backward()
        for p in g.parameters():
            self.assertTrue(torch.isfinite(p.grad).all())

    def test_disjoint(self):
        a, b = corpus()
        self.assertEqual(len(set(a+b)), 6400)

    def test_checkpoint(self):
        b, g = load()
        self.assertTrue(sample(b, g, 'the moon').startswith('the moon'))

    def test_score(self):
        b, g = load()
        _, valid = corpus()
        computed = score(g, windows(valid, b), len(''.join(valid).encode()))
        reference = json.loads((ROOT / 'docs/model.json').read_text())['meta']['bpb']
        self.assertTrue(math.isclose(computed, reference, rel_tol=1e-5))

    @unittest.skipUnless(shutil.which('node'), 'Install Node for runtime parity')
    def test_browser_parity(self):
        b, g = load()
        script = """
        import { GPT } from './docs/gpt.mjs';
        import fs from 'node:fs';
        const g=new GPT(JSON.parse(fs.readFileSync('docs/model.json','utf8')));
        const ids=g.bpe.encode('the moon ☁');
        console.log(JSON.stringify([ids,[...g.predict(ids).logits]]));
        """
        ids, logits = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '-e', script], cwd=ROOT))
        self.assertEqual(ids, b.encode('the moon ☁'))
        torch.testing.assert_close(g(torch.tensor([[10]+ids]))[0,-1],
                                   torch.tensor(logits), atol=1e-4, rtol=1e-5)
