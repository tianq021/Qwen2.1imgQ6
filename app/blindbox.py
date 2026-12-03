from __future__ import annotations

import json
import random
import re
from typing import Literal

from fastapi import APIRouter
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .storage import ROOT


PROMPTS = json.loads((ROOT / 'configs/blindbox-prompts.json').read_text(encoding='utf-8'))
QUALITIES = {'fast': (512, 20), 'hd': (768, 28)}
RARITIES = {name for name, _, _ in PROMPTS['rarities']}
LEGACY_PNG = re.compile(r'[0-9a-zA-Z_.-]+\.png')


class Spin(BaseModel):
    quality: Literal['fast', 'hd'] = 'fast'


def draw(quality):
    size, steps = QUALITIES[quality]
    rarity, _, bonus = random.choices(
        PROMPTS['rarities'], weights=[weight for _, weight, _ in PROMPTS['rarities']])[0]
    prompt = '，'.join(random.choice(PROMPTS[key])
                     for key in ('subjects', 'actions', 'scenes', 'styles', 'lights')) + bonus
    return {'prompt': prompt, 'negative_prompt': PROMPTS['negative'],
            'width': size, 'height': size, 'steps': steps,
            'seed': random.randint(1, 2**31 - 1), 'content_confirmed': True}, rarity


def gallery_entry(item):
    config = item['config']
    fields = ('prompt', 'width', 'height', 'steps', 'seed')
    return {key: config.get(key) for key in fields} | {
        'id': item['id'], 'image_id': item['id'], 'created': item['created'],
        'rarity': config['blindbox_rarity'], 'seconds': config.get('elapsed_seconds'),
        'url': f"/api/images/{item['id']}/file",
        'thumbnail': f"/api/images/{item['id']}/file?thumb=true",
    }


def blindbox_routes(store, engine, submit):
    router = APIRouter(prefix='/api/blindbox')
    legacy = store.data / 'blindbox'

    def legacy_entries():
        manifest = legacy / 'album.json'
        if not manifest.is_file():
            return []
        data = json.loads(manifest.read_text(encoding='utf-8'))
        private_ids = store.private_ids()
        entries = []
        for entry in data.get('entries', []):
            filename = entry.get('file', '')
            if (entry.get('image_id') in private_ids or not LEGACY_PNG.fullmatch(filename)
                    or not (legacy / filename).is_file()):
                continue
            url = f'/api/blindbox/legacy/{filename}'
            entries.append(entry | {'url': url, 'thumbnail': url})
        return entries

    @router.get('/album')
    def album():
        entries = [gallery_entry(item) for item in store.images(query='"blindbox_rarity"')
                   if item['config'].get('blindbox_rarity') in RARITIES]
        return {'entries': entries + legacy_entries()}

    @router.get('/legacy/{filename}')
    def legacy_image(filename: str):
        if not any(entry['file'] == filename for entry in legacy_entries()):
            raise KeyError('盲盒藏品不存在')
        return FileResponse(store.within(legacy / filename), media_type='image/png')

    @router.post('/spin', status_code=202)
    def spin(value: Spin):
        config, rarity = draw(value.quality)
        job = submit(config, rarity)
        return {'job_id': job['id'], 'rarity': rarity}

    @router.get('/spin/{job_id}')
    def spin_state(job_id: str):
        job = next((item for item in engine.list_jobs() if item['id'] == job_id), None)
        if not job or job.get('config', {}).get('blindbox_rarity') not in RARITIES:
            raise KeyError('盲盒任务不存在')
        fields = ('status', 'stage', 'progress', 'step', 'total_steps', 'error')
        result = {key: job.get(key) for key in fields}
        if job['status'] == 'completed' and job.get('image_ids'):
            item = store.image(job['image_ids'][0])
            if item['deleted'] or item['tag'] == 'blocked':
                raise KeyError('盲盒成图不可用')
            result['entry'] = gallery_entry(item)
        return result

    return router
