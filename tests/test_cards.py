import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from app.main import create_app


class CardAlbumTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.app = create_app(self.root)
        self.store = self.app.state.store
        self.client = self.enterContext(TestClient(self.app))
        self.submit = self.enterContext(patch.object(self.app.state.engine, 'submit',
                                                    side_effect=AssertionError('no generation')))
        self.headers = {'X-Studio-Token': self.client.get('/api/session').json()['token']}
        png = io.BytesIO()
        Image.new('RGB', (48, 64), '#222240').save(png, 'PNG')
        self.image = self.store.save_output(png.getvalue(), {'prompt': 'not part of the card'})
        self.source = self.store.file(self.image)
        self.orig = self.source.read_bytes()
        self.data = {'image_id': self.image, 'image_sha256': self.store.image(self.image)['sha256'],
                     'title': '听雨', 'frame': 'lace', 'caption': '雨声', 'x': 15, 'zoom': 1.25}

    def tearDown(self):
        self.submit.assert_not_called()
        self.assertEqual(self.store.jobs(), [])

    def album(self):
        res = self.client.get('/api/cards')
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()

    def add(self):
        res = self.client.post('/api/cards', headers=self.headers, json=self.data)
        self.assertEqual(res.status_code, 201, res.text)
        return res.json()['id']

    def test_manual_only(self):
        self.client.post('/api/gallery/scan', headers=self.headers)
        self.store.tag(self.image, 'favorite')
        self.client.get('/api/images')
        self.client.get('/api/cards/source/' + self.image, params={'digest': self.data['image_sha256']})
        self.assertEqual(self.album(), [])
        self.assertEqual(self.client.post('/api/cards', json=self.data).status_code, 403)
        for invalid in ({}, self.data | {'prompt': 'foo'}, self.data | {'frame': 'random'},
                        self.data | {'x': 101}, self.data | {'title': 'x'*17},
                        self.data | {'caption': 'a\n'*6+'a'}):
            self.assertEqual(self.client.post('/api/cards', headers=self.headers, json=invalid).status_code, 422)
        self.assertEqual(self.album(), [])
        key = self.add()
        item, = self.album()
        self.assertEqual(item['image_id'], self.image)
        self.assertNotIn('prompt', item)
        with TestClient(create_app(self.root)) as reopened:
            self.assertEqual(reopened.get('/api/cards').json(), [item])
        path = '/api/cards/' + str(key)
        change = self.data | {'title': '新标题', 'caption': '新寄语', 'frame': 'gold', 'foil': False}
        self.assertEqual(self.client.put(path, json=change, headers=self.headers).status_code, 200)
        item, = self.album()
        self.assertEqual(item['title'], '新标题')
        self.assertFalse(item['foil'])
        self.assertEqual(self.client.delete(path, headers=self.headers).status_code, 200)
        self.assertEqual(self.album(), [])
        self.assertEqual(self.source.read_bytes(), self.orig)

    def test_style_options_and_legacy_layout(self):
        key = self.add()
        # A real pre-upgrade card has no new keys. Reading it must not rewrite its layout.
        with self.store.db() as db:
            db.execute("UPDATE atelier_cards SET layout=? WHERE id=?", ('{"frame":"night","foil":false}', key))
        self.assertEqual(self.album()[0]['frame'], 'night')
        self.assertNotIn('pattern', self.album()[0])
        path = '/api/cards/' + str(key)
        for choices in (
            dict(frame='tide', pattern='whale', palette='jade', effect='silk', intensity=149),
            dict(frame='prism', pattern='aurora', palette='midnight', effect='rain', intensity=0, foil=False),
        ):
            res = self.client.put(path, json=self.data | choices, headers=self.headers)
            self.assertEqual(res.status_code, 200, res.text)
            item, = self.album()
            self.assertEqual({k: item[k] for k in choices}, choices)
        for invalid in (dict(pattern='unknown'), dict(palette='#fff'), dict(effect='x'), dict(intensity=-1),
                        dict(intensity=151), dict(intensity=0.5)):
            res = self.client.put(path, json=self.data | invalid, headers=self.headers)
            self.assertEqual(res.status_code, 422)
        self.assertEqual(self.album(), [item])
        self.assertEqual(self.source.read_bytes(), self.orig)

    def test_new_frames_and_palettes(self):
        key = self.add()
        for i, frame in enumerate(('bow', 'plume', 'ivy', 'catbell', 'glass', 'curtain',
                                   'postage', 'circuit', 'gear', 'lattice', 'shell', 'arch',
                                   'hairline', 'porcelain', 'obsidian', 'filmstrip',
                                   'focus', 'ticket', 'edgeglow', 'bevel',
                                   'royal', 'gothic', 'pearls', 'plumage',
                                   'ruyi', 'love', 'pendant', 'laurel')):
            palette = ('honey', 'mint', 'dawn', 'neon')[i % 4]
            with self.subTest(frame=frame, palette=palette):
                layout = self.data | dict(frame=frame, palette=palette, pattern='stag', effect='wand')
                result = self.client.put(f'/api/cards/{key}', json=layout, headers=self.headers)
                self.assertEqual(result.status_code, 200, result.text)
                saved, = self.album()
                response = self.client.post('/api/cards/restore', json=layout, headers=self.headers)
                self.assertEqual(response.status_code, 200, response.text)
                for field in ('frame', 'palette', 'pattern', 'effect'):
                    self.assertEqual(saved[field], layout[field])
                    self.assertEqual(response.json()[field], layout[field])
        self.assertEqual(self.source.read_bytes(), self.orig)

    def test_motion_effects_round_trip(self):
        key = self.add()
        effects = (
                   'opal', 'vinyl', 'chrome', 'titanium', 'moire', 'sunray',
                   'laser', 'brocade', 'scales', 'facets', 'dotfoil', 'mosaic',
                   'ribbon', 'caustic', 'quartz', 'eclipse', 'kaleido', 'velvet',
                   'blossom', 'snow', 'firefly', 'bubble', 'maple', 'wings',
                   'nebula', 'orbit', 'zodiac', 'prism', 'ripple', 'fireworks',
                   'paws', 'koi', 'jelly', 'cranes', 'feather', 'rabbit',
                   'hearts', 'roses', 'lanterns', 'music', 'letters', 'chimes',
                   'sigil', 'thunder', 'clockwork', 'aurora', 'flames', 'surf',
                   'teatime', 'potion', 'swans', 'planes', 'spores', 'bells',
                   'seeds', 'confetti', 'balloons', 'train', 'clouds', 'shoal',
                   'pulse', 'dunes', 'warp', 'skyline', 'wand', 'peek')
        for effect in effects:
            with self.subTest(effect=effect):
                data = self.data | dict(effect=effect, show_front_title=False, intensity=118)
                result = self.client.put(f'/api/cards/{key}', json=data, headers=self.headers)
                self.assertEqual(result.status_code, 200, result.text)
                self.assertEqual(self.album()[0]['effect'], effect)
                result = self.client.post('/api/cards/restore', json=data, headers=self.headers)
                self.assertEqual(result.json()['effect'], effect)
        exported = self.export({'front': self.face(), 'back': self.face()}, data)
        snapshot = Path(exported.json()['path']) / '参数.json'
        self.assertEqual(json.loads(snapshot.read_text(encoding='utf8'))['layout']['effect'], effect)
        self.assertEqual(len(self.album()), 1)
        self.assertEqual(self.source.read_bytes(), self.orig)

    def test_privacy_and_recycle(self):
        key = self.add()
        self.store.tag(self.image, 'blocked')
        self.assertEqual(self.album(), [])
        self.assertEqual(self.client.post('/api/cards', headers=self.headers, json=self.data).status_code, 404)
        self.store.tag(self.image, 'none')
        self.client.delete('/api/images/' + self.image, headers=self.headers)
        self.assertEqual(self.album(), [])
        self.client.post('/api/images/' + self.image + '/restore', headers=self.headers)
        self.assertEqual(self.album()[0]['id'], key)
        self.store.archive_private(self.image, 'fixture')
        self.assertEqual(self.album(), [])
        self.assertEqual(self.client.post('/api/cards', headers=self.headers, json=self.data).status_code, 404)
        self.assertEqual(self.client.put('/api/cards/' + str(key), headers=self.headers, json=self.data).status_code, 404)

    def test_extra_back_patterns(self):
        key = self.add()
        for pattern in ('cat', 'fox', 'rabbit', 'paw', 'jelly', 'pearl', 'sail', 'beacon',
                        'castle', 'umbrella', 'book', 'hourglass', 'lantern', 'music', 'key', 'planet',
                        'teapot', 'elixir', 'swan', 'postcard', 'stag', 'luckycat', 'greenhouse', 'mask',
                        'bot', 'balloon', 'locomotive', 'pagoda', 'seahorse', 'oasis', 'rocket', 'city'):
            with self.subTest(pattern=pattern):
                layout = self.data | {'pattern': pattern, 'show_front_title': False}
                response = self.client.put(f'/api/cards/{key}', headers=self.headers, json=layout)
                self.assertEqual(response.status_code, 200, response.text)
                item, = self.album()
                self.assertEqual(item['pattern'], pattern)
                self.assertFalse(item['show_front_title'])
                restored = self.client.post('/api/cards/restore', headers=self.headers, json=layout)
                self.assertEqual(restored.json()['pattern'], pattern)
        self.assertEqual(self.orig, self.source.read_bytes())

    def test_source_identity(self):
        self.add()
        self.source.write_bytes(self.orig + b'different')
        self.assertEqual(self.client.post('/api/cards', headers=self.headers, json=self.data).status_code, 409)
        self.store.register(self.source)
        self.assertEqual(self.album(), [])

    @staticmethod
    def face():
        buf = io.BytesIO()
        Image.new('RGB', (1024, 1536), '#394555').save(buf, 'PNG')
        return ('ignored.png', buf.getvalue(), 'image/png')

    def export(self, files, data=None):
        return self.client.post('/api/cards/export', headers=self.headers,
                                data={'layout': json.dumps(data or self.data)}, files=files)

    def test_front_title_and_legacy_snapshots(self):
        restored = self.client.post('/api/cards/restore', headers=self.headers, json=self.data)
        self.assertTrue(restored.json()['show_front_title'])
        hidden = self.data | {'show_front_title': False}
        key = self.client.post('/api/cards', headers=self.headers, json=hidden).json()['id']
        self.assertFalse(self.album()[0]['show_front_title'])
        self.assertEqual(self.album()[0]['title'], self.data['title'])
        path = '/api/cards/' + str(key)
        res = self.client.put(path, headers=self.headers, json=self.data | {'show_front_title': 'false'})
        self.assertEqual(res.status_code, 422)
        self.assertFalse(self.album()[0]['show_front_title'])
        self.client.put(path, headers=self.headers, json=self.data | {'show_front_title': True})
        self.assertTrue(self.album()[0]['show_front_title'])

    def test_export_pair_and_restore(self):
        layout = self.data | {'frame': 'prism', 'pattern': 'whale', 'fit': 'cover', 'y': 32, 'show_front_title': False,
                              'palette': 'ice', 'intensity': 134, 'effect': 'rain', 'foil': True}
        res = self.export({'front': self.face(), 'back': self.face()}, layout)
        self.assertEqual(res.status_code, 201, res.text)
        folder = Path(res.json()['path'])
        self.assertEqual(folder.parent, self.root.resolve() / '幻彩卡片')
        self.assertEqual({p.name for p in folder.iterdir()}, {'卡面.png', '卡背.png', '参数.json'})
        params = json.loads((folder / '参数.json').read_text(encoding='utf8'))
        self.assertEqual(params['generation'], self.store.image(self.image)['config'])
        self.assertEqual(params['layout'], layout)
        for file in params['files']:
            with Image.open(folder / file) as png:
                self.assertEqual(png.size, (1024, 1536))
                self.assertNotIn('qwen_studio', png.info)
        restored = self.client.post('/api/cards/restore', headers=self.headers, json=params['layout'])
        self.assertEqual(restored.json(), layout)
        self.assertEqual(self.album(), [])
        self.assertEqual(self.store.scan()['count'], 1)
        self.assertEqual(len(self.store.images()), 1)
        self.assertEqual(self.source.read_bytes(), self.orig)

    def test_export_single_and_isolation(self):
        for face in ['front', 'back']:
            data = self.data | {'title': '../<test>\\:*?'}
            res = self.export({face: self.face()}, data)
            self.assertEqual(res.status_code, 201, res.text)
            folder = Path(res.json()['path'])
            self.assertEqual(folder.parent, self.root.resolve() / '幻彩卡片')
            self.assertEqual(res.json()['files'], ['卡面.png' if face == 'front' else '卡背.png'])
        self.assertEqual(len(list((self.root / '幻彩卡片').iterdir())), 2)

    def test_export_validation(self):
        self.assertEqual(self.client.post('/api/cards/export').status_code, 403)
        self.assertEqual(self.export({'front': self.face()}, self.data | {'x': 150}).status_code, 400)
        self.assertEqual(self.export({'front': self.face(), 'back': ('bad.png', b'bad')}).status_code, 400)
        self.assertEqual(self.export({'front': ('small.png', self.orig)}).status_code, 400)
        self.assertEqual(list((self.root / '幻彩卡片').iterdir()), [])
        self.store.tag(self.image, 'blocked')
        self.assertEqual(self.export({'front': self.face()}).status_code, 404)
        self.assertEqual(self.client.post('/api/cards/restore', headers=self.headers,
                                         json=self.data).status_code, 404)
        self.store.tag(self.image, 'none')
        self.source.write_bytes(self.orig + b'different')
        self.assertEqual(self.export({'front': self.face()}).status_code, 409)
        self.assertEqual(list((self.root / '幻彩卡片').iterdir()), [])

    def test_purge_cleanup(self):
        self.add()
        self.client.delete('/api/images/' + self.image, headers=self.headers)
        self.store.purge(self.image)
        with self.store.db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM atelier_cards').fetchone()[0], 0)
