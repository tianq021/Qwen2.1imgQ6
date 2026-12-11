import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import gen_guard


class GuardTests(unittest.TestCase):
    def test_budget_credits_only_engine_memory_and_respects_configured_limit(self):
        mib = 2 ** 20
        gpu = {'total': 8192 * mib, 'free': 3200 * mib, 'process_used': None}
        status = {'engine': {'pid': 5}, 'gpu': gpu, 'models': {'components': [
            {'residency': {'device_buffer_bytes': 2000 * mib}}, {'residency': None}]}}
        with patch.object(gen_guard, 'http', return_value=status):
            budget = gen_guard.memory_budget({'max_vram': 8})
            self.assertEqual(budget['budget_mb'], 5200)
            gpu['process_used'] = 3000 * mib
            self.assertEqual(gen_guard.memory_budget({'max_vram': 6})['budget_mb'], 6144)
            status['engine']['pid'] = None
            self.assertEqual(gen_guard.memory_budget({'max_vram': 8})['budget_mb'], 3200)

    def test_offline_preflight_uses_free_memory(self):
        with patch.object(gen_guard, 'http', side_effect=ConnectionRefusedError), \
             patch.object(gen_guard, 'gpu_memory', return_value=(8192, 3000)):
            self.assertEqual(gen_guard.memory_budget({'max_vram': 8})['budget_mb'], 3000)

    def test_auto_respects_configured_quant_and_falls_back_within_family(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            q4, q6 = root / 'fixture-Q4_K.gguf', root / 'fixture-Q6_K.gguf'
            for path, mb in ((q4, 1), (q6, 3), (root / 'unrelated-Q5_K.gguf', 1)):
                with path.open('wb') as stream:
                    stream.truncate(mb * 2**20)
            settings = {'diffusion_model': str(q6), 'vae_cpu': True, 'text_encoder_cpu': True}
            self.assertEqual(gen_guard.pick_model(settings, 602, 'auto')[0], q4)
            self.assertEqual(gen_guard.pick_model(settings, 604, 'auto')[0], q6)
            with self.assertRaises(SystemExit):
                gen_guard.pick_model(settings, 602, 'q6')
            with self.assertRaises(SystemExit):
                gen_guard.pick_model(settings, 600, 'auto')
            settings['diffusion_model'] = str(q4)
            self.assertEqual(gen_guard.pick_model(settings, 604, 'auto')[0], q4)
