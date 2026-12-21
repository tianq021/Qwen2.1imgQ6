import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.generation_time import estimate_generation_time
from app.main import create_app
from app.storage import Store


class EstimateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.store = Store(self.root)
        self.store.save_settings(self.store.settings() | {
            'diffusion_model': 'models/unet/qwen_image_2.1-Q4_K.gguf', 'resident_weights': True,
        })
        self.index = 0

    def record(self, seconds, *, model='Q4_K', deleted=0, tag='none', private=False,
               width=1920, height=1088, malformed=False, **kwargs):
        self.index += 1
        identity = str(self.index)
        config = {
            'source': 'qwen-studio', 'steps': 28, 'cfg': 1.0, 'sampler': 'euler',
            'scheduler': 'default', 'vae_tiling': True, 'elapsed_seconds': seconds,
            'prompt': 'never disclose me', 'runtime_settings': {'resident_weights': True},
            'models': {'diffusion_model': {'path': f'folder/qwen_image_2.1-{model}.gguf'}},
            **kwargs,
        }
        with self.store.db() as db:
            db.execute('INSERT INTO images(id,path,width,height,created,tag,deleted,config) VALUES(?,?,?,?,?,?,?,?)',
                       (identity, 'file' + identity, width, height, self.index, tag, deleted,
                        'broken' if malformed else json.dumps(config)))
            if private:
                db.execute('INSERT INTO vault_images VALUES(?,?)', (identity, 'hidden'))

    def estimate(self, **options):
        return estimate_generation_time(self.root, 1920, 1080, 28, **options)

    def test_median_alignment_batch_and_no_content(self):
        for t in (250, 270, 1000):
            self.record(t)
        self.record(100, model='Q6_K')
        result = self.estimate(batch_count=3)
        self.assertEqual((result['actual_width'], result['actual_height']), (1920, 1088))
        self.assertEqual(result['method'], 'history')
        self.assertEqual(result['sample_count'], 3)
        self.assertEqual(result['per_image_seconds'], 270)
        self.assertEqual(result['estimated_seconds'], 810)
        self.assertEqual(result['range_seconds'], [762, 2562])
        self.assertNotIn('never disclose', json.dumps(result))
        self.assertNotIn('folder/', json.dumps(result))
        self.assertEqual(self.estimate(model='Q6_K')['estimated_seconds'], 100)
        self.assertEqual(self.estimate()['model'], 'Q4_K')
        self.assertEqual(estimate_generation_time(self.root, 1025, 1032, 20)['actual_width'], 1024)
        self.assertEqual(estimate_generation_time(self.root, 1025, 1032, 20)['actual_height'], 1056)

    def test_filters_and_empty_history(self):
        for bad in [dict(private=True), dict(tag='blocked'), dict(deleted=1),
                    dict(source='imported'), dict(input_id='reference'), dict(input={'id': 'ref'}),
                    dict(task_type='outpaint'), dict(malformed=True), dict(steps=0),
                    dict(cfg='broken')]:
            self.record(1, **bad)
        for bad in (0, -1, None, 'invalid', float('inf')):
            self.record(bad)
        result = self.estimate()
        self.assertEqual(result['method'], 'baseline')
        self.assertEqual(result['sample_count'], 0)
        self.assertIsNone(result['range_seconds'])
        self.record(321)
        result = self.estimate()
        self.assertEqual(result['method'], 'history')
        self.assertEqual(result['estimated_seconds'], 321)
        self.assertIsNone(result['range_seconds'])

    def test_match_settings_and_branches(self):
        self.record(200)
        self.record(250, vae_tiling=False)
        self.record(400, cfg=4)
        self.record(500, output_bit_depth=16)
        self.record(600, scheduler='simple')
        self.record(700, sampler='heun')
        self.record(990, runtime_settings={'resident_weights': False})
        self.assertEqual(self.estimate(vae_tiling=True)['estimated_seconds'], 200)
        self.assertEqual(self.estimate(vae_tiling=False)['estimated_seconds'], 250)
        self.assertEqual(self.estimate(cfg=4)['estimated_seconds'], 400)
        self.assertEqual(self.estimate(output_bit_depth=16)['estimated_seconds'], 500)
        self.assertEqual(self.estimate(scheduler='simple')['estimated_seconds'], 600)
        self.assertEqual(self.estimate(sampler='heun')['estimated_seconds'], 700)

    def test_scaling_distinguishes_heun_and_guidance(self):
        self.record(200)
        cfg2 = self.estimate(cfg=2)
        self.assertEqual(cfg2['method'], 'scaled')
        self.assertGreater(cfg2['estimated_seconds'], 200)
        self.assertEqual(cfg2['estimated_seconds'], self.estimate(cfg=6)['estimated_seconds'])
        self.assertGreater(self.estimate(sampler='heun')['estimated_seconds'], 200)
        large = estimate_generation_time(self.root, 2560, 1440, 30)
        self.assertTrue(any('最大像素' in x for x in large['warnings']))

    def test_invalid_arguments_and_missing_database(self):
        for option in [dict(width=255), dict(height=4097), dict(steps=0), dict(steps=101),
                       dict(cfg=float('nan')), dict(cfg=21), dict(batch_count=9),
                       dict(model='unknown'), dict(sampler='invalid'), dict(output_bit_depth=32)]:
            with self.subTest(option=option), self.assertRaises(ValueError):
                estimate_generation_time(self.root, **({'width':512, 'height':512, 'steps':20} | option))
        absent = self.root / 'no-data'
        self.assertEqual(estimate_generation_time(absent, 512, 512, 20)['estimated_seconds'], 24)
        self.assertFalse(absent.exists())
        with patch('app.generation_time.sqlite3.connect', side_effect=sqlite3.OperationalError):
            self.assertEqual(self.estimate()['method'], 'baseline')

    def test_http_is_read_only_and_updates_after_new_samples(self):
        self.record(250)
        app = create_app(self.root)
        params = dict(width=1920, height=1080, steps=28, vae_tiling='true')
        with TestClient(app) as client, patch.object(app.state.engine, 'submit') as submit:
            response = client.get('/api/estimate', params=params)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), self.estimate(vae_tiling=True))
            self.record(270)
            self.assertEqual(client.get('/api/estimate', params=params).json()['estimated_seconds'], 260)
            self.assertEqual(client.get('/api/estimate', params=params | {'steps': 0}).status_code, 400)
            self.assertEqual(client.get('/api/estimate', params=params | {'model': 'bogus'}).status_code, 422)
            self.assertEqual(client.get('/api/estimate').status_code, 422)
            self.assertIsNone(app.state.engine.process)
            self.assertFalse(app.state.engine.jobs)
            submit.assert_not_called()
