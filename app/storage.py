from __future__ import annotations

import hashlib
from contextlib import contextmanager
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import threading
import time
import uuid

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
from PIL import Image, ImageOps, PngImagePlugin

from .png16 import insert_text, read_header

ROOT = Path(__file__).resolve().parents[1]
Image.MAX_IMAGE_PIXELS = 80_000_000


def sha256(path, cancelled=None):
    with Path(path).open('rb') as stream:
        if cancelled is None:
            return hashlib.file_digest(stream, 'sha256').hexdigest()
        digest = hashlib.sha256()
        while block := stream.read(4 * 1024 * 1024):
            if cancelled():
                raise InterruptedError('已停止模型校验')
            digest.update(block)
        return digest.hexdigest()


def atomic_json(path, value):
    path = Path(path)
    temp = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')
    os.replace(temp, path)


def extract_config(info, size):
    if 'qwen_studio' in info:
        try:
            return json.loads(info['qwen_studio'])
        except (ValueError, TypeError):
            pass
    config = {'width': size[0], 'height': size[1], 'source': 'imported',
              'reproducibility': '历史图片可能缺少模型哈希、软件版本或原始输入，无法保证逐像素复现。'}
    try:
        graph = json.loads(info.get('prompt', '{}'))
        # Follow the active sampler's model and conditioning links, not the last unused node.
        sampler = next((v for v in graph.values() if v.get('class_type') == 'KSampler'), None)
        if sampler:
            inputs = sampler['inputs']
            for key in ('seed', 'steps', 'cfg', 'sampler_name', 'scheduler', 'denoise'):
                if key in inputs:
                    config[key] = inputs[key]
            for field, target in [('model', 'model'), ('positive', 'prompt'), ('negative', 'negative_prompt')]:
                link = inputs.get(field)
                node = graph.get(str(link[0]), {}) if isinstance(link, list) else {}
                values = node.get('inputs', {})
                names = ('negative_prompt', 'text') if target == 'negative_prompt' else ('prompt', 'text', 'unet_name')
                config[target] = next((values[k] for k in names if isinstance(values.get(k), str)), '')
        for node in graph.values():
            values = node.get('inputs', {})
            if node.get('class_type') == 'VAELoader':
                config['vae'] = values.get('vae_name')
            if node.get('class_type') == 'CLIPLoader':
                config['text_encoder'] = values.get('clip_name')
    except (ValueError, TypeError, KeyError, AttributeError):
        pass
    return config


def category_code(key):
    """Existing databases and taxonomy files use X for the fourth gallery class."""
    return 'D' if key == 'X' else key


class Store:
    def __init__(self, root=ROOT):
        self.root = Path(root).resolve()
        self.data = self.root / 'data'
        for name in ('', 'thumbs', 'previews', 'trash', 'vault', 'inputs', 'logs'):
            (self.data / name).mkdir(parents=True, exist_ok=True)
        (self.root / 'outputs').mkdir(exist_ok=True)
        self.lock = threading.RLock()
        self.db_path = self.data / 'studio.sqlite3'
        with self.db() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS images (
                  id TEXT PRIMARY KEY, path TEXT UNIQUE NOT NULL, name TEXT, width INTEGER,
                  height INTEGER, size INTEGER, created REAL, sha256 TEXT, metadata TEXT,
                  config TEXT, tag TEXT DEFAULT 'none', deleted INTEGER DEFAULT 0);
                CREATE TABLE IF NOT EXISTS presets (id TEXT PRIMARY KEY, name TEXT, config TEXT, created REAL);
                CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, payload TEXT);
                CREATE TABLE IF NOT EXISTS vault_images (image_id TEXT PRIMARY KEY, vault_id TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS vault_secure (vault_id TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS private_jobs (job_id TEXT PRIMARY KEY);
            ''')
            # 字母标签（用于快速诊断）：grade A-E 为内容分级，quality='F' 表示质量差。
            # 2026-12-09 新增标签体系：category 为大类（A/B/C/X），tags 为 JSON 小标签数组。
            for ddl in (
                "ALTER TABLE images ADD COLUMN grade TEXT DEFAULT ''",
                "ALTER TABLE images ADD COLUMN grade_reason TEXT DEFAULT ''",
                "ALTER TABLE images ADD COLUMN quality TEXT DEFAULT ''",
                "ALTER TABLE images ADD COLUMN quality_reason TEXT DEFAULT ''",
                "ALTER TABLE images ADD COLUMN category TEXT DEFAULT ''",
                "ALTER TABLE images ADD COLUMN tags TEXT DEFAULT '[]'",
                "ALTER TABLE images ADD COLUMN taxonomy_locked INTEGER DEFAULT 0",
            ):
                try:
                    db.execute(ddl)
                except sqlite3.OperationalError:
                    pass
        self.settings_path = self.data / 'settings.json'
        # 默认使用项目内 models/ 的相对位置，不写死任何本机路径；可由设置页或环境变量覆盖。
        models = ROOT / 'models'
        diffusion = models / 'unet/qwen_image_2.1-Q6_K.gguf'
        vae = models / 'vae/qwen_image_2.1_vae_bf16.safetensors'
        self.defaults = dict(
            diffusion_model=os.environ.get('QWEN_DIFFUSION_MODEL', str(diffusion if diffusion.is_file() else models / diffusion.name)),
            text_encoder=os.environ.get('QWEN_TEXT_ENCODER', str(ROOT / 'models/Qwen3VL-8B-Instruct-Q4_K_M.gguf')),
            vae=os.environ.get('QWEN_VAE', str(vae if vae.is_file() else models / vae.name)),
            vision=os.environ.get('QWEN_VISION_MODEL', str(ROOT / 'models/mmproj-Qwen3VL-8B-Instruct-F16.gguf')),
            max_vram=6.0, text_encoder_cpu=True, vae_cpu=False, offload_to_cpu=False, resident_weights=False,
            keep_loaded=True, eager_load=False, battery_protection=True, output_directory='outputs',
            port=int(os.environ.get('QWEN_PORT', '17860')),
            extra_args='',
            assistant_url='https://api.deepseek.com', assistant_model='deepseek-flash')

    # ---------------------------------------------------------------- 字母标签
    # 主人 2026-12-08 定的分级：A 完全性器官露出/完全性暗示/猎奇；B 性行为；
    # C 正常性暗示但不做爱不大露；D 内衣/少量露出；E 普通画面；F（quality）质量差。
    GRADE_A = ('性器官', '性器', '露出性器', '全裸', '裸体', '赤裸',
               '猎奇', '血腥', '血泊', '断肢', '伤口特写')
    GRADE_B = ('做爱', '性交', '性行为', '口交', '自慰', '舔舐', '舔弄', '插入', '抽插',
               '射精', '高潮', '喷水', '私处', '下体', '交合', '性爱')
    GRADE_D = ('内衣', '蕾丝', '吊带', '丝袜', '高跟', '泳装', '浴巾', '浴衣', '睡袍',
               '透明', '露肩', '露背', '露腰', '短裙', '紧身', '大腿',
               '露点', '露胸', '乳房', '乳头')
    GRADE_C = ('性感', '诱惑', '猫娘', '女仆', '床', '写真', '姿势', '氛围', '撩',
               '半裸', '湿身', '浴')

    def content_grade(self, prompt):
        # 先剔除否定式（「无露点」「不露点」「无裸露」），避免把暗示向误判成 A。
        p = (prompt or '')
        for neg in ('无露点', '不露点', '无裸露', '不裸露', '没有露点'):
            p = p.replace(neg, '')
        for key in self.GRADE_A:
            if key in p:
                return 'A', '含「%s」' % key
        for key in self.GRADE_B:
            if key in p:
                return 'B', '含「%s」' % key
        for key in self.GRADE_D:
            if key in p:
                return 'D', '含「%s」' % key
        for key in self.GRADE_C:
            if key in p:
                return 'C', '含「%s」' % key
        return 'E', '普通画面'

    def quality_grade(self, width, height, size):
        short = min(width or 0, height or 0)
        if short and short < 512:
            return 'F', '短边 %d < 512' % short
        if size and size < 60 * 1024:
            return 'F', '文件过小，疑似生成失败'
        return '', ''

    def grade_counts(self):
        with self.db() as db:
            rows = db.execute('SELECT grade, COUNT(*) AS n FROM images WHERE deleted=0 GROUP BY grade').fetchall()
            quality = db.execute("SELECT COUNT(*) FROM images WHERE deleted=0 AND quality='F'").fetchone()[0]
        counts = {row['grade'] or 'E': row['n'] for row in rows}
        counts['F'] = quality
        return {'counts': counts, 'total': sum(counts.values())}

    def regrade_all(self):
        counts = {}
        with self.lock, self.db() as db:
            rows = db.execute('SELECT id, path, width, height, size, config FROM images').fetchall()
            for row in rows:
                try:
                    prompt = (json.loads(row['config'] or '{}') or {}).get('prompt', '')
                except (ValueError, TypeError):
                    prompt = ''
                grade, grade_reason = self.content_grade(prompt)
                quality, quality_reason = self.quality_grade(row['width'], row['height'], row['size'])
                db.execute('UPDATE images SET grade=?, grade_reason=?, quality=?, quality_reason=? WHERE id=?',
                           (grade, grade_reason, quality, quality_reason, row['id']))
                counts[grade] = counts.get(grade, 0) + 1
        return {'counts': counts, 'total': sum(counts.values())}

    def set_grade(self, identity, grade):
        grade = str(grade or '').strip().upper()
        if grade not in ('A', 'B', 'C', 'D', 'E'):
            raise ValueError('等级只能是 A/B/C/D/E')
        with self.lock, self.db() as db:
            row = db.execute('SELECT id FROM images WHERE id=?', (identity,)).fetchone()
            if not row:
                raise KeyError(identity)
            db.execute('UPDATE images SET grade=?, grade_reason=? WHERE id=?',
                       (grade, '手动标注', identity))
        return {'id': identity, 'grade': grade}

    # ---------------------------------------------------------------- 标签体系
    # 2026-12-09：标签是事实源；大类由标签的 hint/weight 按权重动态推导（层级法）。
    # 大标签 = 维度（露出/服饰/癖好…），小标签 = 维度下的值；画质是独立维度。
    def taxonomy(self):
        try:
            return json.loads((self.data / 'taxonomy.json').read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return {'classes': {}, 'dimensions': [], 'quality': {'tags': []},
                    'display': {}, 'class_priority': ['X', 'C', 'B', 'A']}

    def taxonomy_map(self):
        tx = self.taxonomy()
        dims, tags = {}, {}
        for dim in tx.get('dimensions', []):
            key = dim.get('key') or 'misc'
            dims[key] = {'label': dim.get('label') or key, 'order': dim.get('order', 99),
                         'names': [item[0] for item in dim.get('tags', [])]}
            for item in dim.get('tags', []):
                name, weight, hint = (list(item) + [None, None])[:3]
                # The browsing hierarchy is independent of the automatic scoring rules.
                parent = 'D' if key in ('guro', 'extreme') else category_code(hint) or 'A'
                tags[name] = {'dimension': key, 'weight': weight or 1, 'hint': hint, 'parent': parent}
        return tx, dims, tags

    def tag_keywords(self):
        try:
            return json.loads((self.data / 'tag_keywords.json').read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return {}

    def auto_tags(self, prompt):
        text = (prompt or '').lower()
        # 先剔除否定式（「无露点」「no nudity」…），避免把暗示向误判成露出/违规。
        for neg in ('无露点', '不露点', '无裸露', '不裸露', '没有露点', '无露胸', '不露胸',
                    '无露臀', '不露臀', '不露下体', '无下体', '不露腿', '无血腥',
                    'no nudity', 'non-nude', 'not nude', 'no nsfw', 'no explicit', 'no gore', 'no nipples', 'nipples not visible'):
            text = text.replace(neg.lower(), '')
        rules = self.tag_keywords()
        _, _, tags = self.taxonomy_map()
        found = []
        for name, keywords in rules.items():
            if name not in tags or not isinstance(keywords, list):
                continue
            for keyword in keywords:
                if not keyword:
                    continue
                word = keyword.lower()
                if word.isascii() and any(ch.isalnum() for ch in word):
                    # 英文关键词按整词匹配，避免 sex 命中 sexy、abs 命中 abstract。
                    if re.search(r'(?<![a-z0-9])' + re.escape(word) + r'(?![a-z0-9])', text):
                        found.append(name)
                        break
                elif word in text:
                    found.append(name)
                    break
        return self.order_tags(found)

    def order_tags(self, names):
        _, dims, tags = self.taxonomy_map()
        unique = list(dict.fromkeys(names))
        def sort_key(name):
            info = tags.get(name)
            if not info:
                return (99, 0, name)
            return (dims.get(info['dimension'], {}).get('order', 99), -(info['weight'] or 1), name)
        return sorted(unique, key=sort_key)

    def generation_options(self):
        _, dims, _ = self.taxonomy_map()
        return {'categories': {'A': '正常', 'B': '轻度', 'C': '性相关', 'D': '极端'},
                'dimensions': [{'label': dim['label'], 'tags': dim['names']}
                               for dim in sorted(dims.values(), key=lambda d: d['order'])]}

    def generation_labels(self, prompt, category=None, names=None, source=None):
        """Resolve labels before queuing. A supplied category wins over every tag hint."""
        if category is None and source in ('ai', 'manual'):
            raise ValueError('请先选择大标签 A、B、C 或 D')
        if category is not None and source == 'keywords':
            # Keep a supplied category when a caller reuses a previously automatic job.
            source = 'manual'
        if names is None:
            names = self.auto_tags(prompt)
        else:
            _, _, valid = self.taxonomy_map()
            names = list(dict.fromkeys(name.strip() for name in names))
            unknown = [name for name in names if name not in valid]
            if unknown:
                raise ValueError('请使用图库已有小标签，无法识别：' + '、'.join(unknown[:5])[:160])
            names = self.order_tags(names)
        if category is None:
            category = self.derive_class(names)
            source = 'keywords'
        return {'category': category, 'tags': names, 'category_source': source or 'manual'}

    def derive_class(self, names):
        tx, _, tags = self.taxonomy_map()
        priority = tx.get('class_priority') or ['X', 'C', 'B', 'A']
        scores = {}
        for name in names:
            info = tags.get(name)
            # 衣着与角色设定本身不决定大类。仍保留小标签和原有的词表分组。
            if not info or not info['hint'] or name in ('女仆装', '猫娘'):
                continue
            scores[info['hint']] = scores.get(info['hint'], 0) + (info['weight'] or 1)
        if not scores:
            return 'A'
        best = max(scores.values())
        return category_code(next((key for key in priority if scores.get(key) == best), 'A'))

    @staticmethod
    def _row_tags(row):
        try:
            value = json.loads(row['tags'] or '[]')
        except (ValueError, TypeError):
            return []
        return [str(item) for item in value] if isinstance(value, list) else []

    @staticmethod
    def _gallery_scope(tag):
        clause = 'deleted=? AND id NOT IN (SELECT image_id FROM vault_images)'
        params = [int(tag == 'trash')]
        if tag == 'all':
            clause += " AND tag IS NOT 'blocked'"
        elif tag != 'trash':
            clause += ' AND tag=?'
            params.append(tag)
        return clause, params

    def taxonomy_counts(self, tag='all'):
        tx, dims, tags = self.taxonomy_map()
        scope, params = self._gallery_scope(tag)
        with self.db() as db:
            rows = db.execute("""SELECT category, tags,
                              CASE WHEN json_valid(config) THEN json_extract(config,'$.category_source') END AS assigned
                              FROM images WHERE """ + scope, params).fetchall()
        total = len(rows)
        classes = {category_code(key): value for key, value in tx.get('classes', {}).items()}
        class_counts = {key: 0 for key in classes}
        tag_counts = {name: 0 for name in tags}
        scoped_counts = {name: 0 for name in tags}
        assigned_counts = {name: {} for name in tags}
        for row in rows:
            names = self._row_tags(row)
            category = category_code(row['category']) or self.derive_class(names)
            class_counts[category] = class_counts.get(category, 0) + 1
            for name in names:
                if name in tag_counts:
                    tag_counts[name] += 1
                    if tags[name]['parent'] == category:
                        scoped_counts[name] += 1
                    elif row['assigned'] in ('ai', 'manual', 'keywords'):
                        # Explicitly classified images can have tags from other vocabulary groups.
                        counts = assigned_counts[name]
                        counts[category] = counts.get(category, 0) + 1
        ratio = (tx.get('display') or {}).get('popular_ratio', 0.05)
        popular = [name for name, count in sorted(tag_counts.items(), key=lambda item: (-item[1], item[0]))
                   if total and count >= max(1, round(total * ratio))]
        dimensions = [{'key': key, 'label': info['label'], 'order': info['order'],
                       'tags': [{'name': name, 'count': tag_counts[name], 'category': tags[name]['parent'],
                                 'category_count': scoped_counts[name],
                                 'other_categories': assigned_counts[name]} for name in info['names']]}
                      for key, info in sorted(dims.items(), key=lambda item: item[1]['order'])]
        return {'classes': [{'key': key, 'label': value.get('label'), 'count': class_counts.get(key, 0)}
                            for key, value in sorted(classes.items())],
                'dimensions': dimensions, 'popular': popular, 'total': total,
                'quality': (tx.get('quality') or {}).get('tags', [])}

    def relabel_all(self):
        counts = {}
        with self.lock, self.db() as db:
            rows = db.execute('SELECT id, config FROM images WHERE taxonomy_locked=0').fetchall()
            for row in rows:
                try:
                    prompt = (json.loads(row['config'] or '{}') or {}).get('prompt', '')
                except (ValueError, TypeError):
                    prompt = ''
                names = self.auto_tags(prompt)
                category = self.derive_class(names)
                db.execute('UPDATE images SET category=?, tags=? WHERE id=?',
                           (category, json.dumps(names, ensure_ascii=False), row['id']))
                counts[category] = counts.get(category, 0) + 1
        return {'counts': counts, 'total': sum(counts.values())}

    def set_taxonomy(self, identity, category=None, names=None):
        tx, _, valid = self.taxonomy_map()
        classes = {category_code(key) for key in tx.get('classes', {})}
        with self.lock, self.db() as db:
            row = db.execute('SELECT id, category, tags FROM images WHERE id=?', (identity,)).fetchone()
            if not row:
                raise KeyError(identity)
            if names is None:
                names = self._row_tags(row)
            else:
                names = self.order_tags([str(name) for name in names if str(name) in valid])
            if category is None or category == '':
                category = row['category'] or self.derive_class(names)
            category = category_code(str(category).strip().upper())
            if category not in classes:
                raise ValueError('大类只能是 ' + '/'.join(sorted(classes)))
            db.execute('UPDATE images SET category=?, tags=?, taxonomy_locked=1 WHERE id=?',
                       (category, json.dumps(names, ensure_ascii=False), identity))
        return {'id': identity, 'category': category, 'tags': names}

    @contextmanager
    def db(self):
        conn = sqlite3.connect(self.db_path, timeout=30)
        conn.execute('PRAGMA secure_delete=ON')
        conn.row_factory = sqlite3.Row
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def settings(self):
        if self.settings_path.exists():
            return self.defaults | json.loads(self.settings_path.read_text(encoding='utf-8'))
        return self.defaults.copy()

    def save_settings(self, settings):
        with self.lock:
            atomic_json(self.settings_path, settings)

    def within(self, path):
        path = Path(path).resolve()
        if not path.is_relative_to(self.root):
            raise ValueError('文件必须位于项目目录内')
        return path

    def profiles(self):
        path = self.data / 'profiles.json'
        if not path.is_file():
            return []
        try:
            items = json.loads(path.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return []
        return [item for item in items if isinstance(item, dict) and item.get('id')]

    def add_profile(self, name, settings):
        with self.lock:
            items = self.profiles()
            identity = uuid.uuid4().hex
            items.append({'id': identity, 'name': name.strip(), 'created': time.time(), 'settings': settings})
            atomic_json(self.data / 'profiles.json', items)
            return {'id': identity, 'name': name.strip(), 'created': items[-1]['created'], 'settings': settings}

    def delete_profile(self, identity):
        with self.lock:
            items = [item for item in self.profiles() if item['id'] != identity]
            atomic_json(self.data / 'profiles.json', items)
            return {'deleted': True}

    def scan(self):
        folders = {self.root / '图片', self.within(self.root / self.settings()['output_directory'])}
        count, errors = 0, []
        for folder in folders:
            if not folder.exists():
                continue
            # Top level only: never traverse private or unrelated subfolders.
            for path in folder.iterdir():
                if path.is_file() and path.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp'):
                    try:
                        self.register(path)
                        count += 1
                    except Exception as exc:
                        errors.append(f'{path.name}: {exc}')
        return {'count': count, 'errors': errors}

    def register(self, path):
        path = self.within(path)
        with self.lock, self.db() as db:
            old = db.execute('SELECT * FROM images WHERE path=?', (str(path),)).fetchone()
            stat = path.stat()
            if (old and old['size'] == stat.st_size and old['created'] == stat.st_mtime
                    and json.loads(old['config']).get('extractor_version') == 2 and old['grade']):
                return old['id']
            identity = old['id'] if old else uuid.uuid4().hex
            with Image.open(path) as im:
                im.load()
                info = {k: v for k, v in im.info.items() if isinstance(v, (str, int, float, bool))}
                width, height = im.size
                config = extract_config(info, im.size)
                config['extractor_version'] = 2
                thumb = ImageOps.exif_transpose(im).convert('RGB')
                thumb.thumbnail((480, 480))
                thumb.save(self.data / 'thumbs' / f'{identity}.webp', 'WEBP', quality=82)
            prompt = (config or {}).get('prompt', '') if isinstance(config, dict) else ''
            grade, grade_reason = self.content_grade(prompt)
            quality, quality_reason = self.quality_grade(width, height, stat.st_size)
            source = config.get('category_source') if isinstance(config, dict) else None
            supplied = config.get('category') if source in ('ai', 'manual', 'keywords') else None
            labels = config.get('tags') if supplied else None
            if (supplied in ('A', 'B', 'C', 'D') and isinstance(labels, list)
                    and all(isinstance(name, str) for name in labels)):
                category, names = supplied, labels
                locked = int(source in ('ai', 'manual'))
            else:
                names = self.auto_tags(prompt)
                category, locked = self.derive_class(names), 0
            db.execute('''INSERT INTO images(id,path,name,width,height,size,created,sha256,metadata,config,grade,grade_reason,quality,quality_reason,category,tags,taxonomy_locked) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                       ON CONFLICT(id) DO UPDATE SET name=excluded.name,width=excluded.width,height=excluded.height,
                       size=excluded.size,created=excluded.created,sha256=excluded.sha256,metadata=excluded.metadata,config=excluded.config,
                       grade=excluded.grade,grade_reason=excluded.grade_reason,quality=excluded.quality,quality_reason=excluded.quality_reason,
                       taxonomy_locked=CASE WHEN images.taxonomy_locked=1 THEN 1 ELSE excluded.taxonomy_locked END,
                       category=CASE WHEN images.taxonomy_locked=1 THEN images.category ELSE excluded.category END,
                       tags=CASE WHEN images.taxonomy_locked=1 THEN images.tags ELSE excluded.tags END''',
                       (identity, str(path), path.name, width, height, stat.st_size, stat.st_mtime,
                        sha256(path), json.dumps(info, ensure_ascii=False), json.dumps(config, ensure_ascii=False),
                        grade, grade_reason, quality, quality_reason, category, json.dumps(names, ensure_ascii=False), locked))
            return identity

    def _bit_depth(self, path):
        path = Path(path)
        if path.suffix.lower() != '.png':
            return None
        try:
            with path.open('rb') as stream:
                return read_header(stream.read(33))['bit_depth']
        except (OSError, ValueError):
            return None

    def images(self, tag='all', query='', grade='', category='', tags=''):
        scope, params = self._gallery_scope(tag)
        sql = '''SELECT id, path, name, width, height, size, created, sha256, config, tag, deleted,
                        grade, grade_reason, quality, quality_reason, category, tags
                 FROM images WHERE ''' + scope
        if grade and grade != 'all':
            if grade == 'F':
                sql += " AND quality='F'"
            else:
                sql += ' AND grade=?'
                params.append(grade)
        selected_class = category_code(str(category).upper()) if category and category != 'all' else None
        if selected_class:
            # Empty legacy categories are derived below. D also accepts old X records.
            sql += " AND (category IN (?,?) OR COALESCE(category,'')='')"
            params.extend([selected_class, 'X' if selected_class == 'D' else selected_class])
        wanted = [item.strip() for item in (tags.split(',') if isinstance(tags, str) else (tags or []))]
        wanted = [item for item in wanted if item]
        with self.db() as db:
            rows = db.execute(sql + ' ORDER BY created DESC', params).fetchall()
        search = query.casefold()
        result = []
        for row in rows:
            row = dict(row)
            if search and search not in (row['name'] + row['config']).casefold():
                continue
            names = self._row_tags(row)
            if wanted and not all(item in names for item in wanted):
                continue
            row['tags'] = names
            row['category'] = category_code(row['category']) or self.derive_class(names)
            if selected_class and row['category'] != selected_class:
                continue
            row['config'] = json.loads(row['config'])
            row['bit_depth'] = self._bit_depth(row.pop('path'))
            result.append(row)
        return result

    def _image_row(self, identity, *, file_only=False):
        columns = 'images.id, images.path, images.deleted' if file_only else 'images.*'
        with self.db() as db:
            row = db.execute(f'''SELECT {columns}, vault_images.image_id AS private_id
                                 FROM (SELECT ? AS image_id) AS requested
                                 LEFT JOIN vault_images ON vault_images.image_id = requested.image_id
                                 LEFT JOIN images ON images.id = requested.image_id
                                                 AND vault_images.image_id IS NULL''', (identity,)).fetchone()
        if row['private_id'] is not None:
            raise KeyError('图片已归入私密库，请在私密库解锁')
        if row['id'] is None:
            raise KeyError('图片不存在')
        return row

    def image(self, identity):
        item = dict(self._image_row(identity))
        item.pop('private_id')
        item['config'] = json.loads(item['config'])
        item['metadata'] = json.loads(item['metadata'])
        item['category'] = category_code(item['category']) or self.derive_class(self._row_tags(item))
        item['bit_depth'] = self._bit_depth(item['path'])
        return item

    def file(self, identity, thumb=False):
        item = self._image_row(identity, file_only=True)
        if item['deleted']:
            raise KeyError('图片已移入回收站')
        return self.within(self.data / 'thumbs' / f'{identity}.webp' if thumb else item['path'])

    def tag(self, identity, tag):
        self.image(identity)
        with self.db() as db:
            db.execute('UPDATE images SET tag=? WHERE id=?', (tag, identity))

    def trash(self, identity, restore=False):
        with self.lock:
            item = self.image(identity)
            original = self.within(item['path'])
            archived = self.data / 'trash' / f'{identity}{original.suffix}'
            if restore:
                if not item['deleted']:
                    return
                if original.exists():
                    raise ValueError('原路径已有文件，不能覆盖')
                os.replace(archived, original)
            else:
                if item['deleted']:
                    return
                os.replace(original, archived)
            with self.db() as db:
                db.execute('UPDATE images SET deleted=? WHERE id=?', (int(not restore), identity))

    def purge(self, identity):
        """Permanently delete one image that already sits in the recycle bin."""
        with self.lock:
            item = self.image(identity)
            if not item['deleted']:
                raise ValueError('请先把图片移入回收站，再彻底删除')
            original = Path(item['path'])
            targets = [self.data / 'trash' / f'{identity}{original.suffix}',
                       self.data / 'thumbs' / f'{identity}.webp',
                       self.data / 'previews' / f'{identity}.png']
            # The PNG sidecar stays next to the original path; camera copies may live
            # outside this project, so the root guard stays in charge.
            try:
                targets.append(self.within(original.with_suffix('.json')))
            except ValueError:
                pass
            freed = 0
            for path in targets:
                try:
                    if path.is_file():
                        freed += path.stat().st_size
                        path.unlink()
                except OSError:
                    pass
            with self.db() as db:
                db.execute('DELETE FROM images WHERE id=?', (identity,))
            return {'id': identity, 'freed_bytes': freed}

    def purge_trash(self):
        """Empty the recycle bin: deleted rows plus any orphaned files left behind."""
        with self.lock:
            with self.db() as db:
                rows = [dict(r) for r in db.execute('SELECT id FROM images WHERE deleted=1')]
            purged, failed = [], []
            for row in rows:
                try:
                    purged.append(self.purge(row['id']))
                except (KeyError, ValueError, OSError) as error:
                    failed.append({'id': row['id'], 'error': str(error)})
            known = {row['id'] for row in rows}
            orphans = 0
            for path in (self.data / 'trash').glob('*'):
                if not path.is_file() or path.stem in known:
                    continue
                try:
                    path.unlink()
                    orphans += 1
                except OSError:
                    pass
            return {'purged': len(purged), 'orphans': orphans, 'failed': failed}

    def save_output(self, raw, config):
        directory = self.within(self.root / self.settings()['output_directory'])
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / f'qwen_{time.strftime("%Y%m%d_%H%M%S")}_{uuid.uuid4().hex[:8]}.png'
        metadata = PngImagePlugin.PngInfo()
        metadata.add_text('qwen_studio', json.dumps(config, ensure_ascii=False))
        with Image.open(io.BytesIO(raw)) as im:
            im.save(path, pnginfo=metadata)
        # Image hash is outside the image to avoid a self-referential hash.
        atomic_json(path.with_suffix('.json'), config | {'image_sha256': sha256(path)})
        return self.register(path)

    def save_output16(self, raw, config):
        """Store a true 16-bit PNG without re-encoding its pixel data.

        Only text chunks are touched; IHDR/IDAT and every other chunk are copied
        byte for byte. A derived 8-bit preview is written under data/previews.
        """
        header = read_header(raw[:33])
        if header['bit_depth'] != 16 or header['color_type'] not in (2, 6):
            raise ValueError('引擎返回的不是真正的 16 位 PNG，已拒绝保存')
        config = dict(config)
        # The file header is authoritative; do not trust the caller's claim.
        config['bit_depth_file'] = header['bit_depth']
        directory = self.within(self.root / self.settings()['output_directory'])
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / f'qwen_{time.strftime("%Y%m%d_%H%M%S")}_{uuid.uuid4().hex[:8]}_16b.png'
        payload = insert_text(raw, 'qwen_studio', json.dumps(config, ensure_ascii=False))
        temp = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
        temp.write_bytes(payload)
        os.replace(temp, path)
        # Image hash is outside the image to avoid a self-referential hash.
        atomic_json(path.with_suffix('.json'), config | {'image_sha256': sha256(path)})
        identity = self.register(path)
        self._write_preview(identity, path)
        return identity

    def _write_preview(self, identity, master):
        target = self.data / 'previews' / f'{identity}.png'
        temp = target.with_name(target.name + '.' + uuid.uuid4().hex + '.tmp')
        with Image.open(master) as im:
            # Pillow loads 16-bit RGB as mode RGB (high byte); this is an 8-bit
            # preview only and never replaces the master file.
            im.convert('RGB').save(temp, 'PNG')
        header = read_header(temp.read_bytes()[:33])
        if header['bit_depth'] != 8:
            temp.unlink(missing_ok=True)
            raise RuntimeError('8 位预览生成失败：输出不是 8 bit')
        os.replace(temp, target)

    def preview_file(self, identity):
        item = self.image(identity)
        if item['deleted']:
            raise KeyError('图片已移入回收站')
        path = self.data / 'previews' / f'{identity}.png'
        if not path.is_file():
            raise KeyError('这张图没有 8 位预览')
        return path

    def ensure_preview(self, identity):
        try:
            return self.preview_file(identity)
        except KeyError:
            pass
        item = self.image(identity)
        if item['deleted']:
            raise KeyError('图片已移入回收站')
        master = self.within(item['path'])
        header = read_header(master.read_bytes()[:33])
        if header['bit_depth'] != 16:
            raise KeyError('这张图没有 8 位预览')
        self._write_preview(identity, master)
        return self.preview_file(identity)

    def save_job(self, job):
        public = {k: v for k, v in job.items() if not k.startswith('_')}
        with self.db() as db:
            if db.execute('SELECT 1 FROM private_jobs WHERE job_id=?', (job['id'],)).fetchone():
                return
            db.execute('INSERT OR REPLACE INTO jobs VALUES(?,?)', (job['id'], json.dumps(public, ensure_ascii=False)))

    def jobs(self, limit=50):
        with self.db() as db:
            if limit is None:
                rows = db.execute('SELECT payload FROM jobs ORDER BY rowid DESC')
                return [json.loads(r[0]) for r in rows]
            return [json.loads(r[0]) for r in db.execute('SELECT payload FROM jobs ORDER BY rowid DESC LIMIT ?', (limit,))]

    def presets(self):
        with self.db() as db:
            return [dict(r) | {'config': json.loads(r['config'])} for r in db.execute('SELECT * FROM presets ORDER BY created DESC')]

    def add_preset(self, name, config):
        identity = uuid.uuid4().hex
        with self.db() as db:
            db.execute('INSERT INTO presets VALUES(?,?,?,?)', (identity, name, json.dumps(config, ensure_ascii=False), time.time()))
        return identity

    def delete_preset(self, identity):
        with self.db() as db:
            db.execute('DELETE FROM presets WHERE id=?', (identity,))

    def encrypt_copy(self, identity, password):
        item = self.image(identity)
        source = self.file(identity)
        if source.stat().st_size > 128 * 1024 * 1024:
            raise ValueError('私密库单文件上限 128 MiB')
        # Encrypt the image and its metadata together; reveal only opaque IDs outside.
        import base64
        payload = json.dumps({'image': base64.b64encode(source.read_bytes()).decode(), 'record': item}, ensure_ascii=False).encode()
        salt, nonce = os.urandom(16), os.urandom(12)
        key = Scrypt(salt=salt, length=32, n=2**17, r=8, p=1).derive(password.encode())
        header = b'QSTUDIO1' + salt + nonce
        encrypted = header + AESGCM(key).encrypt(nonce, payload, header)
        identity = uuid.uuid4().hex
        path = self.data / 'vault' / f'{identity}.qvault'
        path.write_bytes(encrypted)
        # Always a copy. Originals are not silently removed or claimed securely erased.
        return identity

    def archive_private(self, identity, vault_id):
        # Preserve source files, but deny normal gallery/file/metadata access.
        with self.db() as db:
            db.execute('INSERT OR REPLACE INTO vault_images VALUES (?,?)', (identity, vault_id))

    def private_ids(self):
        with self.db() as db:
            return {row[0] for row in db.execute('SELECT image_id FROM vault_images')}

    def decrypt(self, identity, password):
        if len(identity) != 32 or not all(c in '0123456789abcdef' for c in identity):
            raise KeyError('私密文件不存在')
        path = self.data / 'vault' / f'{identity}.qvault'
        if not path.exists():
            raise KeyError('私密文件不存在')
        data = path.read_bytes()
        if data[:8] not in (b'QSTUDIO1', b'QSTUDIO2'):
            raise ValueError('不支持的私密文件版本')
        key = Scrypt(salt=data[8:24], length=32, n=2**17, r=8, p=1).derive(password.encode())
        return json.loads(AESGCM(key).decrypt(data[24:36], data[36:], data[:36]))
