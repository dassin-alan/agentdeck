"""Durable local scheduler for explicit logical ticks and synthetic workers."""
from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3
if __package__:
    from .matching import match
else:
    from matching import match


def require(ok, message):
    if not ok:
        raise ValueError(message)


def key(value):
    require(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,48}", value), "invalid ID")
    return value


@dataclass(frozen=True)
class Worker:
    name: str
    skills: tuple[str, ...]
    online: bool = True

    def execute(self, task):
        """A deterministic adapter for a demonstration. No model calls."""
        require(self.online and task["worker"] == self.name and task["skill"] in self.skills,
                "worker unavailable")
        return f"simulation/{self.name}/{task['id']}/{task['attempt']}"


class Ledger:
    def __init__(self, file):
        self.db = sqlite3.connect(file, timeout=5)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
          CREATE TABLE IF NOT EXISTS tasks(
            id TEXT PRIMARY KEY, skill TEXT, deps TEXT, approval INTEGER,
            state TEXT, worker TEXT, attempt INTEGER DEFAULT 0, expires INTEGER, evidence TEXT);
          CREATE TABLE IF NOT EXISTS events(
            seq INTEGER PRIMARY KEY, tick INTEGER, task TEXT, action TEXT, worker TEXT,
            attempt INTEGER, evidence TEXT);
          CREATE TABLE IF NOT EXISTS scheduling(
            task TEXT PRIMARY KEY, priority INTEGER NOT NULL, created INTEGER NOT NULL);
          CREATE INDEX IF NOT EXISTS event_workers ON events(action,worker);
          CREATE TABLE IF NOT EXISTS clock(tick INTEGER);
          INSERT INTO clock SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM clock);
        """)

    def close(self):
        self.db.close()

    def _begin(self, tick):
        require(type(tick) is int and tick >= 0, "invalid tick")
        self.db.execute("BEGIN IMMEDIATE")
        require(self.db.execute("SELECT tick FROM clock").fetchone()[0] <= tick, "stale clock")
        self.db.execute("UPDATE clock SET tick=?", (tick,))

    def _get(self, task_id):
        return self.db.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()

    def _event(self, task_id, tick, action):
        self.db.execute("""INSERT INTO events(tick,task,action,worker,attempt,evidence)
            SELECT ?,id,?,worker,attempt,evidence FROM tasks WHERE id=?""", (tick, action, task_id))

    def submit(self, task_id, skill, tick, deps=(), approval=False, priority=0):
        key(task_id)
        key(skill)
        require(type(priority) is int and 0 <= priority <= 100, "invalid priority")
        require(type(approval) is bool and isinstance(deps, (tuple, list)), "invalid contract")
        ids = sorted(key(d) for d in deps)
        require(len(set(ids)) == len(ids) and task_id not in ids, "invalid dependencies")
        spec = (skill, json.dumps(ids), int(approval))
        with self.db:
            self._begin(tick)
            old = self._get(task_id)
            if old:
                require(tuple(old)[1:4] == spec, "same key, different task")
                saved = self.db.execute("SELECT priority FROM scheduling WHERE task=?", (task_id,)).fetchone()
                require(priority == (saved[0] if saved else 0), "different priority")
                return False
            # Dependencies must exist already, establishing a topological insertion order.
            require(all(self._get(i) for i in ids), "unknown dependency")
            state = "waiting" if approval else "ready"
            self.db.execute("INSERT INTO tasks(id,skill,deps,approval,state) VALUES(?,?,?,?,?)",
                            (task_id, *spec, state))
            self.db.execute("INSERT INTO scheduling VALUES(?,?,?)", (task_id, priority, tick))
            self._event(task_id, tick, state)
            return True

    def approve(self, task_id, tick):
        with self.db:
            self._begin(tick)
            row = self._get(task_id)
            require(row and row["state"] == "waiting", "no pending approval")
            self.db.execute("UPDATE tasks SET state='ready' WHERE id=?", (task_id,))
            self._event(task_id, tick, "approved")

    def dispatch(self, workers, tick, lease=10, policy="weighted"):
        """One slot per worker. Expired attempts lose the right to return a result."""
        require(type(lease) is int and lease > 0, "invalid lease")
        pool = {key(w.name): w for w in workers}
        require(len(pool) == len(workers), "duplicate worker")
        assigned = []
        with self.db:
            self._begin(tick)
            for row in self.db.execute(
                    "SELECT id FROM tasks WHERE state='running' AND expires<=? ORDER BY rowid", (tick,)).fetchall():
                self._event(row["id"], tick, "expired")
                self.db.execute("UPDATE tasks SET state='ready',worker=NULL,expires=NULL WHERE id=?",
                                (row["id"],))
            busy = {r[0] for r in self.db.execute(
                "SELECT worker FROM tasks WHERE state IN ('running','cancel_requested')")}
            load = dict(self.db.execute(
                "SELECT worker,count(*) FROM events WHERE action='started' GROUP BY worker"))
            ready = [dict(r) for r in self.db.execute("""
                SELECT t.*,coalesce(s.priority,0) AS priority,coalesce(s.created,0) AS created
                FROM tasks t LEFT JOIN scheduling s ON t.id=s.task
                WHERE t.state='ready' ORDER BY t.rowid""")
                     if all(self._get(k)["state"] == "accepted" for k in json.loads(r["deps"]))]
            picks = match(ready, [w for n, w in pool.items() if n not in busy], policy, tick, load)
            for row in ready:
                name = picks.get(row["id"])
                if name is None:
                    continue
                self.db.execute("""UPDATE tasks SET state='running',evidence=NULL,worker=?,expires=?,
                                   attempt=attempt+1 WHERE id=?""", (name, tick + lease, row["id"]))
                self._event(row["id"], tick, "started")
                assigned.append(dict(self._get(row["id"])))
        return assigned

    def finish(self, ticket, result, tick, failed=False):
        require(isinstance(result, str) and result.strip(), "evidence required")
        with self.db:
            self._begin(tick)
            task_id = ticket["id"]
            row = self._get(task_id)
            require(row and row["state"] == "running" and row["expires"] > tick
                    and ticket["worker"] == row["worker"] and ticket["attempt"] == row["attempt"],
                    "stale attempt")
            state = "failed" if failed else "delivered"
            self.db.execute("UPDATE tasks SET state=?,evidence=?,expires=NULL WHERE id=?",
                            (state, sha256(result.encode()).hexdigest(), task_id))
            self._event(task_id, tick, state)

    def _transition(self, task_id, tick, allowed, target, ticket=None):
        with self.db:
            self._begin(tick)
            row = self._get(task_id)
            require(row and row["state"] in allowed, "invalid transition")
            if ticket is not None:
                require(row["attempt"] == ticket["attempt"] and row["worker"] == ticket["worker"],
                        "stale cancellation")
            if target == "cancel":
                target = "cancel_requested" if row["state"] == "running" else "cancelled"
            self.db.execute("UPDATE tasks SET state=? WHERE id=?", (target, task_id))
            self._event(task_id, tick, target)

    def cancel(self, task_id, tick):
        self._transition(task_id, tick, ("waiting", "ready", "running"), "cancel")

    def confirm_cancel(self, ticket, tick):
        self._transition(ticket["id"], tick, ("cancel_requested",), "cancelled", ticket)

    def review(self, task_id, tick):
        self._transition(task_id, tick, ("delivered",), "reviewing")

    def reject(self, task_id, tick):
        self._transition(task_id, tick, ("reviewing",), "rejected")

    def retry(self, task_id, tick):
        self._transition(task_id, tick, ("failed", "rejected"), "ready")

    def accept(self, task_id, result, tick):
        with self.db:
            self._begin(tick)
            row = self._get(task_id)
            require(row and row["state"] in ("delivered", "reviewing") and
                    sha256(result.encode()).hexdigest() == row["evidence"], "unmatched delivery")
            self.db.execute("UPDATE tasks SET state='accepted' WHERE id=?", (task_id,))
            self._event(task_id, tick, "accepted")

    def snapshot(self):
        with self.db:
            self.db.execute("BEGIN")
            return {"tasks": [dict(r) for r in self.db.execute("SELECT * FROM tasks ORDER BY rowid")],
                    "events": [dict(r) for r in self.db.execute("SELECT * FROM events ORDER BY seq")]}


def replay(folder: Path):
    folder.mkdir()
    file = folder / "ledger.sqlite"
    db = Ledger(file)
    analyst = Worker("worker-a", ("analysis",))
    reviewer = Worker("worker-b", ("review",))
    db.submit("study", "analysis", 0)
    db.submit("review", "review", 0, ["study"], approval=True)
    db.submit("other", "review", 0)
    first, other = db.dispatch([analyst, reviewer], 0, lease=4)
    db.finish(other, "synthetic failure", 1, failed=True)
    db.approve("review", 2)
    db.close()
    db = Ledger(file)
    db.submit("study", "analysis", 3)
    db.dispatch([Worker("worker-a", ("analysis",), online=False)], 4)
    retry, = db.dispatch([analyst], 5)
    evidence = analyst.execute(retry)
    db.finish(retry, evidence, 6)
    db.accept("study", evidence, 8)
    review, = db.dispatch([reviewer], 9)
    db.finish(review, reviewer.execute(review), 11)
    report = db.snapshot()
    db.close()
    return report
