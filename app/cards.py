"""Manually saved card layouts. The album holds no copy of gallery pixels or prompts."""
import io
import json
import os
import re
import tempfile
import time
import uuid
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Form, HTTPException, UploadFile
from PIL import Image
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from .storage import sha256


class CardLayout(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)

    image_id: str = Field(pattern='^[a-f0-9]{32}$')
    image_sha256: str = Field(pattern='^[a-f0-9]{64}$')
    title: str = Field(default='', max_length=16)
    # Layouts exported before the front-title switch always drew the name.
    show_front_title: bool = Field(default=True, strict=True)
    caption: str = Field(default='', max_length=80)
    frame: Literal['lace', 'gold', 'night', 'plain', 'petal', 'deco', 'frost', 'tide',
                   'bamboo', 'thorn', 'orbit', 'prism',
                   'bow', 'plume', 'ivy', 'catbell', 'glass', 'curtain',
                   'postage', 'circuit', 'gear', 'lattice', 'shell', 'arch',
                   'hairline', 'porcelain', 'obsidian', 'filmstrip',
                   'focus', 'ticket', 'edgeglow', 'bevel',
                   'royal', 'gothic', 'pearls', 'plumage',
                   'ruyi', 'love', 'pendant', 'laurel'] = 'lace'
    pattern: Literal['butterfly', 'astro', 'whale', 'sakura', 'rose', 'crane', 'lotus', 'aurora',
                     'cat', 'fox', 'rabbit', 'paw', 'jelly', 'pearl', 'sail', 'beacon', 'castle',
                     'umbrella', 'book', 'hourglass', 'lantern', 'music', 'key', 'planet',
                     'teapot', 'elixir', 'swan', 'postcard', 'stag',
                     'luckycat', 'greenhouse', 'mask', 'bot', 'balloon',
                     'locomotive', 'pagoda', 'seahorse', 'oasis', 'rocket',
                     'city'] = 'butterfly'
    palette: Literal['auto', 'midnight', 'ice', 'plum', 'cherry', 'jade', 'tide', 'amber', 'wine', 'violet',
                     'honey', 'mint', 'dawn', 'neon'] = 'auto'
    effect: Literal['rainbow', 'silk', 'diamond', 'gilt', 'rain', 'halo',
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
                    'pulse', 'dunes', 'warp', 'skyline', 'wand', 'peek'] = 'rainbow'
    intensity: int = Field(default=100, ge=0, le=150)
    foil: bool = True
    fit: Literal['contain', 'cover'] = 'contain'
    zoom: float = Field(default=1, ge=1, le=3)
    x: int = Field(default=50, ge=0, le=100)
    y: int = Field(default=50, ge=0, le=100)

    @field_validator('caption')
    @classmethod
    def check_caption(cls, value):
        if len(value.splitlines()) > 6:
            raise ValueError('寄语最多 6 行')
        return value


def _export_root(store):
    path = store.root / '幻彩卡片'
    if store.within(path) != path:
        raise ValueError('请使用项目内独立的幻彩卡片目录')
    path.mkdir(exist_ok=True)
    return path


def _save_face(upload, target):
    raw = upload.file.read(8 * 1024**2 + 1)
    if len(raw) > 8 * 1024**2:
        raise ValueError('单面图片不能超过 8 MB')
    try:
        with Image.open(io.BytesIO(raw), formats=['PNG']) as image:
            if image.size != (1024, 1536) or image.is_animated:
                raise ValueError('卡片应为 1024 × 1536 的静态 PNG')
            pixels = image.convert('RGBA')
    except (OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise ValueError('卡片 PNG 无法读取') from exc
    # Private generation details stay in the local settings file only.
    pixels.info.clear()
    pixels.save(target, compress_level=3)


def card_routes(store):
    router = APIRouter(prefix='/api/cards')
    with store.db() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS atelier_cards (
              id INTEGER PRIMARY KEY AUTOINCREMENT, image_id TEXT NOT NULL,
              image_sha256 TEXT NOT NULL, layout TEXT NOT NULL, created REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS cards_source ON atelier_cards(image_id);
            CREATE TRIGGER IF NOT EXISTS cards_on_image_purge AFTER DELETE ON images
            BEGIN
                DELETE FROM atelier_cards WHERE image_id=OLD.id;
            END;
        """)

    # Use the gallery's visibility policy even when a previously selected image changes state.
    visible, args = store._gallery_scope('all')
    source_sql = f'SELECT id,path,name,sha256 FROM images WHERE {visible}'

    def require_source(db, image_id, digest):
        row = db.execute(source_sql + ' AND id=?', (*args, image_id)).fetchone()
        if not row or not store.within(row['path']).is_file():
            raise HTTPException(404, '原图已不可用，请从我的图库重新选择')
        if row['sha256'] != digest:
            raise HTTPException(409, '原图已更换，请重新选图')
        return row

    @router.get('')
    def album():
        sql = f"""SELECT c.*, i.name, i.path FROM atelier_cards c
                  JOIN ({source_sql}) i ON i.id=c.image_id AND i.sha256=c.image_sha256
                  ORDER BY c.id DESC"""
        with store.db() as db:
            return [dict(id=r['id'], name=r['name'], image_id=r['image_id'],
                         image_sha256=r['image_sha256'], created=r['created'], **json.loads(r['layout']))
                    for r in db.execute(sql, args) if store.within(r['path']).is_file()]

    @router.get('/source/{image_id}')
    def source(image_id: str, digest: str):
        with store.db() as db:
            row = require_source(db, image_id, digest)
        if sha256(store.within(row['path'])) != digest:
            raise HTTPException(409, '原图已改变，请刷新图库')
        return {'name': row['name']}

    @router.post('/restore')
    def restore(layout: CardLayout):
        # Validate a local snapshot before replacing a user's unsaved preview.
        source(layout.image_id, layout.image_sha256)
        return layout.model_dump()

    @router.post('/folder')
    def open_folder():
        path = _export_root(store)
        if not hasattr(os, 'startfile'):
            raise HTTPException(400, f'请在文件管理器中打开 {path}')
        os.startfile(str(path))
        return {'path': str(path)}

    @router.post('/export', status_code=201)
    def export(layout: str = Form(..., max_length=8192),
               front: UploadFile | None = None, back: UploadFile | None = None):
        if not front and not back:
            raise ValueError('请至少选择一面')
        try:
            card = CardLayout.model_validate_json(layout)
        except ValidationError as exc:
            raise ValueError('卡片参数无效，请重新检查') from exc
        source(card.image_id, card.image_sha256)
        root = _export_root(store)
        title = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', card.title).strip(' .') or '未题名'
        folder = root / f'{time.strftime("%Y%m%d_%H%M%S")}_{title}_{uuid.uuid4().hex[:8]}'
        faces = {'卡面.png': front, '卡背.png': back}
        # Publish the directory only after every file has been written successfully.
        try:
            with tempfile.TemporaryDirectory(dir=root, prefix='.writing-') as temp:
                for name, upload in faces.items():
                    if upload:
                        _save_face(upload, Path(temp) / name)
                with store.db() as db:
                    db.execute('BEGIN IMMEDIATE')
                    row = require_source(db, card.image_id, card.image_sha256)
                    if sha256(store.within(row['path'])) != card.image_sha256:
                        raise HTTPException(409, '原图已改变，请刷新图库')
                    info = db.execute('SELECT width,height,config FROM images WHERE id=?',
                                      (card.image_id,)).fetchone()
                    snapshot = dict(format='qwen-atelier-card-v1', layout=card.model_dump(),
                                    source=dict(name=row['name'], width=info['width'], height=info['height']),
                                    generation=json.loads(info['config'] or '{}'),
                                    files=[name for name in faces if faces[name]])
                    (Path(temp) / '参数.json').write_text(
                        json.dumps(snapshot, ensure_ascii=False, indent=2), encoding='utf-8')
                    Path(temp).rename(folder)
        except OSError as exc:
            raise HTTPException(500, '写入幻彩卡片目录失败，请检查空间和权限') from exc
        return {'folder': folder.name, 'path': str(folder), 'files': snapshot['files']}

    def save(layout, card_id=None):
        # Only POST/PUT call this function. Importing, listing and previewing are read-only.
        data = json.dumps(layout.model_dump(exclude={'image_id', 'image_sha256'}), ensure_ascii=False)
        source(layout.image_id, layout.image_sha256)
        with store.db() as db:
            db.execute('BEGIN IMMEDIATE')
            require_source(db, layout.image_id, layout.image_sha256)
            if card_id is None:
                cursor = db.execute(
                    'INSERT INTO atelier_cards (image_id,image_sha256,layout,created) VALUES (?,?,?,?)',
                    (layout.image_id, layout.image_sha256, data, time.time()))
                card_id = cursor.lastrowid
            else:
                cursor = db.execute(
                    'UPDATE atelier_cards SET layout=? WHERE id=? AND image_id=? AND image_sha256=?',
                    (data, card_id, layout.image_id, layout.image_sha256))
                if cursor.rowcount != 1:
                    raise HTTPException(404, '卡片不存在或与原图不匹配')
        return {'id': card_id}

    @router.post('', status_code=201)
    def create(layout: CardLayout):
        return save(layout)

    @router.put('/{card_id}')
    def update(card_id: int, layout: CardLayout):
        return save(layout, card_id)

    @router.delete('/{card_id}')
    def remove(card_id: int):
        with store.db() as db:
            cursor = db.execute(
                f'DELETE FROM atelier_cards WHERE id=? AND image_id IN (SELECT id FROM ({source_sql}))',
                (card_id, *args))
            if cursor.rowcount != 1:
                raise HTTPException(404, '卡片不存在')
        return {'removed': card_id}

    return router
