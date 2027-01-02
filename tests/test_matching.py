import random
import tempfile
import unittest
from pathlib import Path
from runtime.ledger import Ledger, Worker
from runtime.matching import match


def oracle(tasks, workers):
    if not tasks or not workers:
        return 0
    options = [oracle(tasks[1:], workers)]
    for i, worker in enumerate(workers):
        if tasks[0]["skill"] in worker.skills:
            options.append(1 + oracle(tasks[1:], workers[:i] + workers[i+1:]))
    return max(options)


class Matching(unittest.TestCase):
    def test_exhaustive(self):
        rng = random.Random(71)
        for _ in range(1000):
            tasks = [dict(id=str(i), skill=rng.choice("abr")) for i in range(rng.randrange(1, 7))]
            workers = [Worker(str(i), tuple(s for s in "abr" if rng.random() < .5))
                       for i in range(rng.randrange(1, 6))]
            for policy in ("maximum", "weighted"):
                result = match(tasks, workers, policy)
                self.assertEqual(len(result), oracle(tasks, workers))
                self.assertEqual(len(result), len(set(result.values())))
                self.assertEqual(result, match(tasks, list(reversed(workers)), policy))
                for key, name in result.items():
                    self.assertIn(tasks[int(key)]["skill"], workers[int(name)].skills)

    def test_late_cancel_and_review(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Ledger(Path(tmp)/"test.db")
            try:
                db.submit("x","a",0)
                db.submit("y","a",0,priority=5)
                ticket, = db.dispatch([Worker("first", ("a",))], 0)
                self.assertEqual(ticket["id"], "y")
                db.cancel("y", 1)
                with self.assertRaises(ValueError):
                    db.finish(ticket, "late", 2)
                db.confirm_cancel(ticket, 2)
                ticket, = db.dispatch([Worker("first", ("a",))], 3)
                db.finish(ticket, "data", 4)
                db.review("x", 5)
                db.reject("x", 6)
                self.assertEqual(db.snapshot()["tasks"][0]["state"], "rejected")
            finally:
                db.close()
