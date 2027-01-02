"""An integration exercise for trusted sibling checkouts. Run from AgentDeck."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

from .ledger import Ledger, Worker, require
from .replay import render


def pipeline(parent, target, inject=False):
    export = parent / "agentflow-studio/bridge/export.cjs"
    audit = parent / "skill-lab/skills/skill-package-audit/scripts/skill_lab.py"
    jobs = parent / "local-agent-orchestrator/bridge/jobs.cjs"
    retry = parent / "runforge/bridge/retry.cjs"
    judge = parent / "agent-workflow-evals/skills/delivery-evidence-audit/scripts/delivery.py"
    for path in (export, audit, jobs, retry, judge):
        if not path.is_file():
            raise FileNotFoundError(f"Missing sibling adapter: {path}")

    def call(*args, codes=(0,)):
        proc = subprocess.run(args, timeout=25, capture_output=True,
                              text=True, encoding="utf8")
        if proc.returncode not in codes:
            proc.check_returncode()
        return json.loads(proc.stdout)

    plan = call("node", export, export.with_name("analysis.json"))
    check = call(sys.executable, "-B", audit, "verify", judge.parents[1], "--format", "json", codes=(0, 3))
    require(check["skills"][0]["L2"] == "PASS", "skill references incomplete")
    target.mkdir()
    db = Ledger(target / "run.sqlite")
    run = "recovery" if inject else "baseline"
    samples = [2, 5, 8, 9]
    expected = {"average": {"mean": 6}, "total": {"sum": 24}, "inspect": {"valid": True}}
    tasks = {t["task_id"]: t for t in plan["tasks"]}
    require(set(tasks) == set(expected) and plan["schema_version"] == "1.0", "unexpected contract")
    report = dict(suite="local-analysis", run=run, started=True, requirements=[], results=[])
    try:
        for key, t in tasks.items():
            db.submit(key, t["capabilities"][0], 0, t["dependencies"], t["approval_required"], t["priority"])
            report["requirements"].append(dict(id=key, priority="must", viewport="local"))
        tick = 0
        pool = [Worker("multi", ("validate", "python", "node")), Worker("specialist", ("python",))]
        while len(report["results"]) < len(tasks):
            batch = db.dispatch(pool, tick)
            require(batch and tick < 20, "workflow blocked")
            delay = 1
            for ticket in batch:
                key = ticket["id"]
                t = tasks[key]
                failed = inject and key == "average" and ticket["attempt"] == 1
                if failed:
                    result = {"simulated": "failure before execution"}
                else:
                    result = call("node", jobs, ticket["skill"], json.dumps(samples), str(t["timeout_seconds"]))
                    require(result == expected[key], "unexpected analysis")
                receipt = dict(id=key, run=run, attempt=ticket["attempt"], worker=ticket["worker"],
                               result=result, inputs=samples)
                file = target / f'{key}-{ticket["attempt"]}.json'
                file.write_bytes(json.dumps(receipt, sort_keys=True).encode())
                db.finish(ticket, file.read_text("utf8"), tick, failed)
                action = call("node", retry, json.dumps(dict(state="failed" if failed else "delivered",
                                                           attempt=ticket["attempt"], limit=t["max_attempts"])))
                if failed:
                    require(action["action"] == "retry", "not retryable")
                    delay = max(delay, action["delayTicks"])
                    db.retry(key, tick)
                else:
                    require(action["action"] == "accept", "not delivered")
                    data = file.read_bytes()
                    db.accept(key, data.decode(), tick)
                    binding = dict(id=key, run=run, viewport="local")
                    report["results"].append(dict(**binding, outcome="pass", proof=dict(
                        **binding, file=file.name, sha256=sha256(data).hexdigest())))
            tick += delay
        snapshot = db.snapshot()
    finally:
        db.close()
    for key, obj in [("plan", plan), ("delivery", report), ("events", snapshot), ("inventory", check)]:
        (target / (key + ".json")).write_text(json.dumps(obj, indent=2), encoding="utf8")
    (target / "index.html").write_text(render(snapshot).replace("LOCAL SIMULATION", "LOCAL ANALYSIS"), encoding="utf8")
    verdict = call(sys.executable, "-B", judge, "explain", target / "delivery.json")
    require(verdict["status"] == "PASS" and verdict["verified_score"] == 100, "evaluation failed")
    (target / "verdict.json").write_text(json.dumps(verdict, indent=2), encoding="utf8")
    return verdict


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("output", type=Path)
    ap.add_argument("--inject", action="store_true")
    a = ap.parse_args()
    print(json.dumps(pipeline(Path(__file__).resolve().parents[2], a.output, a.inject)))
