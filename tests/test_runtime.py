import concurrent.futures
from pathlib import Path
import tempfile
import unittest

from runtime.ledger import Ledger, Worker, replay


class Dispatch(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.file = self.root / "demo.db"
        self.db = Ledger(self.file)
        self.addCleanup(self.db.close)
        self.worker = Worker("alpha", ("read",))

    def test_reserve_specialist(self):
        self.db.submit("study", "read", 0)
        self.db.submit("review", "review", 0)
        tickets = self.db.dispatch([Worker("a", ("read", "review")), Worker("b", ("read",))], 0)
        self.assertEqual({t["id"]: t["worker"] for t in tickets}, {"study": "b", "review": "a"})

    def test_idempotence_and_contract(self):
        self.assertTrue(self.db.submit("one", "read", 0))
        self.assertFalse(self.db.submit("one", "read", 0))
        with self.assertRaises(ValueError):
            self.db.submit("one", "write", 1)
        with self.assertRaises(ValueError):
            self.db.submit("other", "read", 1, ["missing"])
        self.assertEqual(len(self.db.snapshot()["tasks"]), 1)

    def test_routing_and_approval(self):
        self.db.submit("one", "read", 0, approval=True)
        self.assertEqual([], self.db.dispatch([self.worker], 0))
        self.db.approve("one", 1)
        self.assertEqual([], self.db.dispatch([Worker("beta", ("write",)), Worker("a", ("read",), False)], 1))
        self.assertEqual("alpha", self.db.dispatch([self.worker], 2)[0]["worker"])

    def test_receipt_required(self):
        self.db.submit("one", "read", 0)
        self.db.submit("two", "read", 0, ["one"])
        first, = self.db.dispatch([self.worker], 0)
        self.db.finish(first, "report", 1)
        self.assertEqual([], self.db.dispatch([self.worker], 2))
        with self.assertRaises(ValueError):
            self.db.accept("one", "wrong", 2)
        self.db.accept("one", "report", 3)
        self.assertEqual("two", self.db.dispatch([self.worker], 4)[0]["id"])

    def test_expiry_rejects_old_result(self):
        self.db.submit("one", "read", 0)
        first, = self.db.dispatch([self.worker], 0)
        with self.assertRaises(ValueError):
            self.db.finish(first, "late", 10)
        second, = self.db.dispatch([self.worker], 10)
        self.assertEqual(second["attempt"], 2)
        with self.assertRaises(ValueError):
            self.db.finish(first, "late", 11)
        self.db.finish(second, "right", 11)

    def test_restart_and_replay(self):
        data = replay(self.root / "case")
        self.assertEqual(data, replay(self.root / "again"))
        self.assertEqual([r["state"] for r in data["tasks"]], ["accepted", "delivered", "failed"])
        self.assertEqual(sum(e["action"] == "expired" for e in data["events"]), 1)

    def test_competing_dispatchers(self):
        self.db.submit("one", "read", 0)
        def attempt(_):
            other = Ledger(self.file)
            try:
                return other.dispatch([self.worker], 1)
            finally:
                other.close()
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            self.assertEqual(sum(map(len, pool.map(attempt, [1, 2]))), 1)

    def test_single_slot_and_clock(self):
        for k in ("one", "two"):
            self.db.submit(k, "read", 2)
        self.assertEqual(1, len(self.db.dispatch([self.worker], 3)))
        self.assertFalse(self.db.dispatch([self.worker], 4))
        with self.assertRaises(ValueError):
            self.db.dispatch([self.worker], 3)
