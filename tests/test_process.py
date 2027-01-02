import sys
import tempfile
import unittest
from pathlib import Path
from runtime.process import local, scenario


class Local(unittest.TestCase):
    def test_three_programs(self):
        self.assertEqual(local("mean", [1, 3]), {"mean": 2})
        self.assertEqual(local("sum", [1, 3]), {"sum": 4})
        self.assertEqual(local("validate", [1, 3]), {"count": 2})
        with self.assertRaises(ValueError):
            local("shell", [1])
        with self.assertRaises(ValueError):
            local("mean", [float("nan")])

    def test_all_cases(self):
        for i in range(1, 16):
            with self.subTest(case=i), tempfile.TemporaryDirectory() as d:
                data = scenario(Path(d), i)
                self.assertTrue(data["events"])
                self.assertTrue(data["verified"])
