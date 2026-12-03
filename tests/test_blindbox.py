import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from app.main import create_app


class BlindboxTests(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.app = create_app(Path(directory))
        self.client = self.enterContext(TestClient(self.app))
        self.store = self.app.state.store
        self.token = {'X-Studio-Token': self.client.get('/api/session').json()['token']}
        png = io.BytesIO()
        Image.new('RGB', (32, 32), '#986ce3').save(png, 'PNG')
        self.png = png.getvalue()

    def test_page_and_spin_share_studio_queue_and_gallery(self):
        page = self.client.get('/')
        self.assertIn('id="blindbox-spin"', page.text)
        self.assertNotIn('17861', page.headers['Content-Security-Policy'])
        with patch.object(self.app.state.engine, 'submit', return_value={'id': 'sample'}) as submit:
            self.assertEqual(self.client.post('/api/blindbox/spin', json={}).status_code, 403)
            response = self.client.post('/api/blindbox/spin', json={'quality': 'hd'}, headers=self.token)
            self.assertEqual(response.status_code, 202, response.text)
            config, = submit.call_args.args
        self.assertEqual((config['width'], config['height'], config['steps']), (768, 768, 28))
        self.assertEqual(config['blindbox_rarity'], response.json()['rarity'])

        image_id = self.store.save_output(self.png, config)
        self.store.save_job({'id': 'sample', 'status': 'completed', 'created': 1,
                             'config': config, 'image_ids': [image_id]})
        result = self.client.get('/api/blindbox/spin/sample').json()['entry']
        self.assertEqual(result['image_id'], image_id)
        self.assertEqual(self.client.get(result['thumbnail']).status_code, 200)
        self.assertEqual(self.client.get('/api/blindbox/album').json()['entries'], [result])

        self.store.archive_private(image_id, 'vault-record')
        self.assertEqual(self.client.get('/api/blindbox/album').json()['entries'], [])
        self.assertEqual(self.client.get('/api/blindbox/spin/sample').status_code, 404)

    def test_legacy_collection_is_available_from_same_origin(self):
        root = self.store.data / 'blindbox'
        root.mkdir()
        filename = 'original.png'
        (root / filename).write_bytes(self.png)
        (root / 'orphan.png').write_bytes(self.png)
        (root / 'album.json').write_text(json.dumps({'entries': [
            {'id': 'legacy-job', 'image_id': 'legacy-image', 'file': filename, 'url': '/api/album/original.png'}
        ]}), encoding='utf-8')

        entry, = self.client.get('/api/blindbox/album').json()['entries']
        self.assertEqual(entry['url'], '/api/blindbox/legacy/original.png')
        self.assertEqual(self.client.get(entry['url']).content, self.png)
        self.assertEqual(self.client.get('/api/blindbox/legacy/orphan.png').status_code, 404)
        self.store.archive_private('legacy-image', 'vault-record')
        self.assertEqual(self.client.get(entry['url']).status_code, 404)
