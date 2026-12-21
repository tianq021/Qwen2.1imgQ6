"""Verify pre-generation classification without starting inference or touching a real gallery."""
import base64
import io
import json
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from app.main import create_app


class GenerationLabelTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.app = create_app(self.root)
        self.client = self.enterContext(TestClient(self.app))
        self.engine = self.app.state.engine
        self.store = self.app.state.store
        self.headers = {'X-Studio-Token': self.client.get('/api/session').json()['token']}
        self.sample = {'prompt': '银发猫耳女仆在窗前读信', 'content_confirmed': True, 'category': 'A',
                       'category_source': 'ai', 'seed': 42, 'steps': 2}
        taxonomy = {'classes': {c: {'label': c} for c in 'ABCD'},
                    'dimensions': [{'key': 'outfit', 'label': '服装',
                                    'tags': [['女仆装', 2, 'B'], ['猫耳兽耳', 1, None],
                                             ['猫娘', 1, 'B'], ['泳装', 3, 'B']]}]}
        keywords = {'女仆装': ['女仆'], '猫耳兽耳': ['猫耳'], '猫娘': ['猫娘'], '泳装': ['泳装']}
        for f, data in [('taxonomy', taxonomy), ('tag_keywords', keywords)]:
            (self.store.data / (f + '.json')).write_text(json.dumps(data), encoding='utf-8')
        buf = io.BytesIO()
        Image.new('RGB', (32, 48), 'teal').save(buf, 'PNG')
        self.raw = buf.getvalue()

    def post(self, data):
        return self.client.post('/api/jobs', headers=self.headers, json=data)

    def test_before_submit_and_invalid_input(self):
        labels = self.client.get('/api/generation/labels').json()
        self.assertEqual(list(labels['categories']), list('ABCD'))
        self.assertIn('女仆装', labels['dimensions'][0]['tags'])
        with patch.object(self.engine, 'submit', side_effect=lambda cfg: cfg) as capture:
            for bad in [{'category': 'Z'}, {'category': None}, {'tags': ['不存在']},
                        {'tags': '女仆装'}, {'category_source': 'other'}, {'content_confirmed': False}]:
                self.assertIn(self.post(self.sample | bad).status_code, (400, 422))
            capture.assert_not_called()
            for kind in 'ABCD':
                config = self.post(self.sample | {'category': kind, 'tags': ['女仆装', '女仆装']}).json()
                self.assertEqual((config['category'], config['tags']), (kind, ['女仆装']))
            self.assertEqual(self.post(self.sample | {'tags': []}).json()['tags'], [])
            config = self.post({'prompt': '猫娘女仆', 'content_confirmed': True}).json()
            self.assertEqual((config['category'], config['category_source']), ('A', 'keywords'))
            self.assertEqual(self.post({'prompt': '泳装', 'content_confirmed': True}).json()['category'], 'B')
            config = self.post({'prompt': '泳装', 'category': 'A', 'content_confirmed': True}).json()
            self.assertEqual((config['category'], config['category_source']), ('A', 'manual'))

    def test_worker_batch_png_sidecar_rescan_and_manual_override(self):
        raw = base64.b64encode(self.raw).decode()
        calls = []
        def request(method, path, **kwargs):
            if method == 'POST':
                calls.append(kwargs['json'])
                return {'id': 'mock'}
            return {'status': 'completed', 'started': 1000, 'completed': 2000,
                    'result': {'images': [{'b64_json': raw}]}}
        with patch('app.engine.model_status', return_value={'blockers': []}), \
             patch.object(self.engine, '_load'), patch.object(self.engine, '_stop_process'), \
             patch.object(self.engine, 'model_hashes', return_value={}), \
             patch.object(self.engine, 'environment_record', return_value={}), \
             patch.object(self.engine, 'request', side_effect=request):
            response = self.post(self.sample | {'batch_count': 2})
            self.assertEqual(response.status_code, 202, response.text)
            config = response.json()['config']
            self.assertEqual(config['category'], 'A')
            self.assertEqual(config['tags'], ['女仆装', '猫耳兽耳'])
            job = self.engine.jobs[response.json()['id']]
            deadline = time.monotonic() + 8
            while job['status'] in ('queued', 'running') and time.monotonic() < deadline:
                time.sleep(0.02)
            self.assertEqual(job['status'], 'completed', job.get('error'))
        self.assertEqual(len(calls), 2)
        for call in calls:
            self.assertFalse(set(call) & {'category', 'category_source', 'tags'})
        ids = job['image_ids']
        self.assertEqual(len(ids), 2)
        for identity in ids:
            item = self.store.image(identity)
            self.assertEqual((item['category'], item['taxonomy_locked']), ('A', 1))
            path = self.store.file(identity)
            with Image.open(path) as png:
                master = json.loads(png.info['qwen_studio'])
            sidecar = json.loads(path.with_suffix('.json').read_text(encoding='utf-8'))
            for key in ('category', 'tags', 'category_source'):
                self.assertEqual(master[key], config[key])
                self.assertEqual(sidecar[key], config[key])
        self.assertEqual(self.store.relabel_all()['total'], 0)
        self.assertEqual(len(self.store.images(category='A', tags='女仆装')), 2)
        tags = self.store.taxonomy_counts()['dimensions'][0]['tags']
        self.assertEqual(tags[0]['other_categories']['A'], 2)
        self.store.set_taxonomy(ids[0], 'B', ['泳装'])
        with self.store.db() as db:
            db.execute('UPDATE images SET size=-1')
        for identity in ids:
            self.store.register(self.store.file(identity))
        row = self.store.image(ids[0])
        self.assertEqual((row['category'], json.loads(row['tags'])), ('B', ['泳装']))
        self.assertEqual(row['config']['category'], 'A')
        self.assertEqual(self.store.image(ids[1])['category'], 'A')


if __name__ == '__main__':
    unittest.main()
