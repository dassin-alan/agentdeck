# AgentDeck

Run [15 fault cases and the six-repository pipeline](docs/lab.md). Compare scheduling strategies in the generated offline viewer.

[Live replay](https://dassin-alan.github.io/agentdeck/) · [Download standalone HTML](https://github.com/dassin-alan/agentdeck/releases/download/v0.1.1/agentdeck-0.1.1.html) · [Compatibility and FAQ](docs/compatibility.md) · [Build checks](https://github.com/dassin-alan/agentdeck/actions/workflows/verify.yml)

[简体中文](README.zh-CN.md) · [10-second replay](docs/replay.mp4) · [Windows setup](docs/windows.md) · [How it works](docs/architecture.md)

**Unofficial extensions for T3 Code.** This independent project has no affiliation with, endorsement from or maintenance by T3 Tools, Inc.

A parent task can finish while a child result is still waiting to be accepted. AgentDeck brings execution intervals, delivery and acknowledgement into one view. The R14.5 source also includes task grouping, usage controls and recovery tools.

![Offline replay showing 130 seconds of work in 80 seconds and one unaccepted report](docs/timeline.png)

*An interactive example with synthetic tasks, rendered by a small standalone viewer using the extension’s timeline engine. The installed workbench has its own Chinese interface.*

## A worker finished. Was the report accepted?

Run `python -B runtime/replay.py ../ledger-demo` with Python 3.10+ and open the generated index.html. Rewind the ledger to compare expiry, retry, delivery and acceptance. [How the scheduler works](docs/runtime.md) · [Python implementation](runtime/ledger.py)

This offline simulation uses SQLite and synthetic workers. It runs independently of the Windows extension and leaves the installed app untouched.

## Try it offline

With Node.js 24 in the repository root, run

```sh
node demo/build.cjs
```

Open `dist/index.html` directly. The single file works offline, without installing dependencies, signing in or starting a server. Select **中文** for Chinese.

1. Set **Start tests at** to 60 seconds. A 60-second review, 40-second test suite and 30-second report take 130 seconds in sequence.
2. Slide back to 10. The review overlaps 50 seconds of other work. Coverage falls to 80 seconds while total work stays at 130.
3. Select **Accept report**. The receipt count changes from 2/3 to 3/3. Execution time stays the same.

4. Undo acceptance, simulate a disconnect and check delivery. The same pending report returns without rerunning work. Download the HTML above to try this without Node.js.

These durations are example inputs. They do not measure a model’s speed.

## Build the Windows extensions

**Compatibility is deliberately narrow.** Version 0.1.1 targets one unmodified Windows build of T3 Code 0.1.18 and its matching Electron executable. Both are supplied locally by you. Read the [compatibility checks and reversible setup](docs/windows.md) before building. Keep your existing app and its data separate. If you use another version, you can still run the offline viewer.

The builder creates a separate server folder. The checkout contains source, edit instructions and tests. No host installation, account configuration, service registration or historical backup is required in the repository. The launcher restricts its child to a separate home and loopback address. Its reduced environment may leave external providers unavailable.

## What ships

| Area | Extension IDs | Purpose |
| --- | --- | --- |
| Task center | `tasks`, `work`, `done` | Inspect run history, filter active tasks and group completed work |
| Usage | `quota`, `refresh`, `stats` | Show provider summaries, refresh state and estimated usage |
| Execution | `router`, `recovery`, `worker` | Select eligible accounts, handle interruptions and guard repeat dispatch |
| Preferences | `prism`, `agy` | Control effort and synchronize supported preferences |
| Project history | `checkpoint` | Surface project checkpoints |

## Verify the checkout

Use Python 3.13, Node.js 24 and npm. The public suite uses temporary files, synthetic data, a real Node subprocess and an in-memory DOM.

```sh
npm ci --ignore-scripts
python -m unittest discover -s tests -v
npm test
npm run demo
node demo/verify.cjs
python tools/check_public.py
```

[CI](.github/workflows/verify.yml) runs the offline checks on Windows and Linux. The [separate host checks](docs/windows.md#verify-the-bundle) require your matching local files. Neither suite validates live account switching, billing, or real model execution.

[Security](SECURITY.md) · [Change log](CHANGELOG.md) · [MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Replay the recovery experiments

Run `python -m runtime.process ../fault-lab` with Python and Node available. Open the new index.html and select one of 15 traces. Compare the expected and final state of task x. Move the slider back to inspect ready, approval, execution and delivery events. The dependency panel measures the longest sum of observed work along a dependency chain, including failed attempts. Waiting time runs from ready or approval until start. Busy time uses half-open tick intervals over the workers seen so far. It is an observation of this trace, independent of machine CPU load.

Open a single events.json from [the local pipeline](runtime/pipeline.py) for a read-only preview. The viewer checks structure and ordering, limits the file to 2 MiB, 500 tasks and 5,000 events and treats labels as plain text. Importing never verifies artifacts. Keep evidence checks in the evaluator.
