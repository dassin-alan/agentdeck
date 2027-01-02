"""Fixed local jobs and executable fault cases. No provider or shell."""
import argparse
import concurrent.futures
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
from .ledger import Ledger, Worker, require
from .replay import render

PY = [sys.executable, "-I", "-B", "-c"]
PROGRAMS = {
    "mean": PY + ["import sys,json,statistics;print(json.dumps(dict(mean=statistics.mean(json.load(sys.stdin)))))"],
    "validate": PY + ["import sys,json;print(json.dumps(dict(count=len(json.load(sys.stdin)))))"],
    "sum": ["node", "-e", "const x=JSON.parse(require('node:fs').readFileSync(0));console.log(JSON.stringify({sum:x.reduce((s,v)=>s+v,0)}))"],
}


def local(job, numbers):
    require(job in PROGRAMS and isinstance(numbers, list) and 0 < len(numbers) <= 10000
            and all(type(n) in (int, float) and abs(n) <= 1e100 and math.isfinite(n)
                    for n in numbers), "invalid job or sample")
    with tempfile.TemporaryDirectory() as cwd:
        r = subprocess.run(PROGRAMS[job], cwd=cwd, input=json.dumps(numbers),
                           text=True, capture_output=True, timeout=10, check=True)
    return json.loads(r.stdout)


CASES = ["process exit", "restart", "concurrent claims", "duplicate submit", "late receipt",
         "process timeout", "approval", "dependency failure", "capability change", "same name",
         "modified result", "cancel race", "pending receipt", "transaction interrupted", "recovery twice"]


def rejected(call):
    try:
        call()
    except ValueError:
        return
    raise AssertionError("unexpected success")


def scenario(folder, case):
    require(1 <= case <= len(CASES), "unknown case")
    file = folder / "jobs.sqlite"
    require(not file.exists(), "choose an empty folder")
    db = Ledger(file)
    pool = [Worker("w", ("mean",))]
    try:
        db.submit("x", "mean", 0, approval=case == 7)
        if case == 8:
            db.submit("y", "mean", 0, ["x"])
        if case == 4:
            require(not db.submit("x", "mean", 0), "duplicate insert")
            rejected(lambda: db.submit("x", "sum", 0))
        if case == 7:
            require(not db.dispatch(pool, 1), "approval bypass")
            db.approve("x", 2)
        if case == 9:
            require(not db.dispatch([Worker("w", ("sum",))], 1), "wrong skill")
        if case == 14:
            db.db.execute("BEGIN IMMEDIATE")
            db.db.execute("UPDATE tasks SET state='failed'")
            db.close()
            db = Ledger(file)
        if case == 3:
            def claim(_):
                conn = Ledger(file)
                try:
                    return conn.dispatch(pool, 3)
                finally:
                    conn.close()
            with concurrent.futures.ThreadPoolExecutor(2) as executor:
                tickets = sum(executor.map(claim, range(2)), [])
        else:
            tickets = db.dispatch(pool, 3)
        ticket, = tickets
        if case in (2, 15):
            for _ in range(2 if case == 15 else 1):
                db.close()
                db = Ledger(file)
                require(not db.dispatch(pool, 4), "duplicate dispatch")
        if case in (5, 10, 15):
            before = ticket
            worker = "w" if case == 10 else "replacement"
            ticket, = db.dispatch([Worker(worker, ("mean",))], 13)
            rejected(lambda: db.finish(before, "late", 14))
            require(ticket["attempt"] == 2, "lost retry")
        now = 15 if case in (5, 10, 15) else 5
        expected = "accepted"
        if case in (1, 6, 8):
            error = "dependency failure"
            if case == 1:
                code = subprocess.run(PY + ["raise SystemExit(7)"], timeout=5).returncode
                require(code == 7, "expected worker failure")
                error = "worker exit 7"
            if case == 6:
                try:
                    subprocess.run(PY + ["import time;time.sleep(5)"], timeout=.15)
                except subprocess.TimeoutExpired:
                    error = "timed out"
                else:
                    raise AssertionError("timeout missed")
            db.finish(ticket, error, now, failed=True)
            require(not db.dispatch(pool, now + 1), "failed dependency released")
            expected = "failed"
        elif case == 12:
            db.cancel("x", now)
            rejected(lambda: db.finish(ticket, "late", now + 1))
            db.confirm_cancel(ticket, now + 2)
            expected = "cancelled"
        else:
            value = json.dumps(local("mean", [1, 3]))
            db.finish(ticket, value, now)
            if case == 11:
                rejected(lambda: db.accept("x", value + "!", now + 1))
            if case == 13:
                expected = "delivered"
            else:
                db.review("x", now + 1)
                db.accept("x", value, now + 2)
                rejected(lambda: db.accept("x", value, now + 3))
        snapshot = db.snapshot()
        require(snapshot["tasks"][0]["state"] == expected, "state mismatch")
        return dict(snapshot, case=CASES[case-1], verified=True, expected=expected,
                    initial=[e for e in snapshot["events"] if e["attempt"] == 0 and e["tick"] == 0])
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir()
    records = []
    for i in range(1, 16):
        folder = args.output / str(i)
        folder.mkdir()
        records.append(scenario(folder, i))
    (args.output / "events.json").write_text(json.dumps(records, indent=2), encoding="utf8")
    (args.output / "index.html").write_text(render(records[0], records), encoding="utf8")
