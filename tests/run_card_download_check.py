"""Browser smoke test with a temporary gallery. PLAYWRIGHT_PYTHON can point
to a separate Python environment with Playwright, Chromium and Pillow.
"""
import os
import re
from pathlib import Path
import subprocess
import sys


def check_downloads(port):
    from PIL import Image
    from playwright.sync_api import expect, sync_playwright

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            page = browser.new_page(accept_downloads=True)
            page.set_default_timeout(10000)
            page.goto(f'http://127.0.0.1:{port}/#studio')
            find = page.locator
            expect(find('#gallery-count')).to_have_text('2')
            find('#hc-studio').click()
            find('#hc-choose').click()
            find('#hc-images button').first.click()
            find('#hc-title').fill('听雨')
            find('#hc-front-title').check()

            names = []

            def download(kind, trigger='#hc-download'):
                find(trigger).click()
                stem = find('#hc-download-source').inner_text().split(' · ', 1)[1]
                with page.expect_download() as event:
                    find(f'#hc-download-dialog [data-format="{kind}"]').click()
                file = event.value
                assert file.failure() is None
                suffix = {'front':'卡面.png', 'back':'卡背.png', 'both':'双面.png', 'html':'互动.html'}[kind]
                assert file.suggested_filename == f'{stem}-{suffix}', file.suggested_filename
                assert not set('<>:"/\\|?*').intersection(file.suggested_filename)
                names.append(file.suggested_filename)
                if kind == 'html':
                    return file.path().read_text(encoding='utf-8')
                with Image.open(file.path()) as image:
                    assert image.format == 'PNG'
                    return image.convert('RGBA')

            front, back = download('front'), download('back')
            assert front.size == back.size == (1024, 1536) and front != back
            both = download('both')
            assert both.size == (2048, 1536)
            assert both.crop((0, 0, 1024, 1536)) == front
            assert both.crop((1024, 0, 2048, 1536)) == back
            html = download('html')
            assert re.fullmatch(r'预览[A-Z0-9]{6}-听雨-月光蝶-互动\.html', names[-1]), names
            assert len({name.rsplit('-',1)[0] for name in names}) == 1
            with page.expect_download() as event:
                find('#hc-html').click()
            assert event.value.suggested_filename == names[-1]
            assert 'data:image/png;base64,' in html and 'image_sha256' not in html
            expect(find('#hc-shelf [data-key]')).to_have_count(0)

            find('#hc-save').click()
            shelf = '#hc-shelf .hc-shelf-download'
            expect(find(shelf)).to_be_visible()
            download('html')
            assert names[-1] == '卡001-听雨-月光蝶-互动.html', names
            find('#hc-title').fill('未保存的修改')
            assert download('front') != front
            assert names[-1].startswith('卡001草稿') and '-未保存的修改-' in names[-1]
            assert download('front', shelf) == front
            assert names[-1] == '卡001-听雨-月光蝶-卡面.png'
            expect(find('#hc-title')).to_have_value('未保存的修改')
            expect(find('#hc-save')).to_be_enabled()

            find('#hc-title').fill('雨/夜:星光')
            download('back')
            assert '-雨_夜_星光-' in names[-1]
            find('#hc-title').fill('')
            find('#hc-save').click()
            expect(find('#hc-shelf strong')).to_have_text('未题名')
            download('both', shelf)
            assert re.fullmatch(r'卡001-sample[01]-月光蝶-双面\.png', names[-1]), names
            first = names[-1]
            # Same source, same empty title, same style, independent album entries.
            find('#hc-choose').click()
            find('#hc-images button').first.click()
            expect(find('#hc-edit-state')).to_have_text('制卡预览')
            find('#hc-save').click()
            expect(find(shelf)).to_have_count(2)
            download('both', '#hc-shelf .hc-entry:first-child .hc-shelf-download')
            assert names[-1] == first.replace('卡001-', '卡002-'), names
            print('Checked names:', ', '.join(names))
        finally:
            browser.close()


if __name__ == '__main__':
    from run_gallery_actions_check import TestServer

    server = TestServer()
    try:
        subprocess.run([
            os.environ.get('PLAYWRIGHT_PYTHON', sys.executable), '-B', '-c',
            'import sys; from run_card_download_check import check_downloads; check_downloads(int(sys.argv[1]))',
            str(server.server_address[1]),
        ], cwd=Path(__file__).parent, check=True, timeout=90)
        print('Card download checks passed.')
    finally:
        server.shutdown()
        server.server_close()
