# Runtime replay

Run `python -B runtime/replay.py ../ledger-demo` from the repository root with Python 3.10+. Pick a new directory. Open the resulting index.html offline or inspect events.json. The SQLite ledger is local to that directory. No installation, network, model or account is involved.

| Tick | Event to verify |
| --- | --- |
| 0 | A study and an unrelated job start on separate workers. Review waits for approval. |
| 1–3 | The unrelated job fails. Review gets approval. The scheduler closes, restarts and deduplicates the study request. |
| 4–5 | The lease expires while the worker is unavailable. The next lease uses attempt 2. |
| 6–8 | The report arrives. Only acceptance of the matching bytes releases the dependent task. |
| 9–11 | Review runs and delivers. Its result still awaits acknowledgement. |

## Reuse the scheduler

Use one Ledger connection per dispatcher. Submit dependencies before their consumers. A request ID may be repeated only with an identical capability, dependency set and approval requirement. Call approve for waiting tasks, then dispatch with the current worker capabilities and a nondecreasing logical tick. Each worker has one slot. The adapter must return the original ticket with its result. Only the current unexpired attempt can finish. Completion stores the SHA-256 of the result. Keep the actual bytes outside this ledger for acceptance and review.

BEGIN IMMEDIATE serializes the claim transaction. The event and task updates commit together. An expiry permits another attempt. A real worker would still need side-effect deduplication at the destination. Approval is a simulated state transition without authentication. The local clock and worker roster are supplied by the caller. No live provider, desktop installation, private history or production approval state is connected.

Run `python -m unittest discover -s tests -v` for recovery and concurrent dispatch tests. After npm ci, run `npm test` for the event slider and existing timeline checks.
