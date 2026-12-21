"""Exercise real FastMCP schemas and submission paths with no model or HTTP service."""
import asyncio
from contextlib import ExitStack
import unittest
from unittest.mock import patch
import server


class LabelTools(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        self.sent = []
        def api(path, body=None, token=None):
            if path == 'generation/labels':
                return {'dimensions': [{'tags': ['女仆装', '插画', '泳装']}]}
            if path == 'session':
                return {'app': 'Qwen Atelier', 'token': 'test'}
            if path == 'jobs' and body:
                self.sent.append(body)
                return {'id': 'mock', 'config': body, 'status': 'queued'}
            self.fail(path)
        stack.enter_context(patch.object(server, 'api', side_effect=api))
        stack.enter_context(patch.object(server, 'check_performance',
                                       return_value={'can_submit': True, 'queue_length': 0}))
        stack.enter_context(patch.object(server, 'estimate_generation_time',
                                       return_value={'estimated_seconds': 0, 'note': 'test'}))

    def test_single(self):
        tools = {t.name:t for t in asyncio.run(server.mcp.list_tools())}
        self.assertIn('category', tools['generate_image'].inputSchema['required'])
        self.assertIn('tags', tools['generate_image'].inputSchema['properties'])
        self.assertIn('generation_labels', tools)
        with self.assertRaises((ValueError, TypeError)):
            server.generate_image(prompt='普通女仆', content_confirmed=True)
        with self.assertRaises(ValueError):
            server.generate_image(prompt='普通女仆', content_confirmed=True, category='A', tags=['不存在'])
        self.assertEqual(self.sent, [])
        result = server.generate_image(prompt='普通女仆', content_confirmed=True,
                                       category='A', tags=['插画', '女仆装', '插画'])
        self.assertEqual((result['category'],result['category_source'],result['tags']),
                         ('A','ai',['插画','女仆装']))
        self.assertEqual(len(self.sent), 1)

    def test_loop(self):
        self.assertFalse(server.generate_loop(action='status')['running'])
        opts = dict(action='start',prompts=['花','海'],count=2,content_confirmed=True,interval_seconds=1)
        for extra in ({}, {'category':['A']}, {'category':'B','tags':[['插画']]}):
            with self.assertRaises(ValueError):
                server.generate_loop(**opts,**extra)
        self.assertEqual(self.sent, [])
        self.assertEqual(server._prepare_labels('A', ['插画'], 2)[1]['category'], 'A')
        try:
            server.generate_loop(**opts, category=['A','B'], tags=[['插画'],['泳装']])
            server._LOOP['thread'].join(5)
            self.assertEqual([(t['prompt'],t['category'],t['tags']) for t in self.sent],
                             [('花','A',['插画']),('海','B',['泳装'])])
        finally:
            server.generate_loop(action='stop')


if __name__ == '__main__':
    unittest.main()
