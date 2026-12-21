"""Check the new presets without queueing any real generation jobs."""
import unittest
import test_generation_labels as labels
import server


class CardSizes(unittest.TestCase):
    setUp = labels.LabelTools.setUp

    def test_sizes(self):
        args = dict(prompt="test", category="A", content_confirmed=True)
        server.generate_image(**args)
        for name in ("preview", "borderless", "collection"):
            server.generate_image(**args, card_size=name)
        self.assertEqual([(req["width"], req["height"], req["vae_tiling"]) for req in self.sent],
                         [(512, 512, False), (832, 1280, True), (1024, 1536, True), (1248, 1920, True)])
        self.assertTrue(all("card_size" not in req for req in self.sent))

    def test_loop_size(self):
        try:
            server.generate_loop(action="start", prompts=["test"], category="A", count=1,
                                 content_confirmed=True, interval_seconds=1, card_size="collection")
            server._LOOP["thread"].join(4)
            self.assertEqual(len(self.sent),1)
            req=self.sent[0]
            self.assertEqual((req["width"], req["height"], req["vae_tiling"]), (1248, 1920, True))
        finally:
            server.generate_loop(action="stop")

    def test_job_links(self):
        completed=server.job_summary(dict(image_ids=["a"*32]))
        self.assertEqual(completed["card_tool"]["name"],"create_card")
        self.assertNotIn("card_tool", server.job_summary(dict(image_ids=[])))
