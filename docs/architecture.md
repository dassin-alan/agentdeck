# Architecture

## Two independent ways to use the source

The offline viewer builds a single HTML document from [three workbench modules](../demo/build.cjs), a [synthetic run](../demo/fixture.js) and a small bilingual UI. No app files are needed. The viewer feeds the same engine that the Windows build inserts into the client.

The [tree projection](../manager/core/tree.js) matches the environment, thread and run before using details. The [timeline](../manager/core/timeline145.js) counts a receipt only if its observer belongs to the eligible run history. Delivery by itself leaves the result pending. Coverage is the length of the union of execution intervals. Sum is the accumulated duration across workers. In the example at +10 seconds the intervals are [0, 60), [10, 50) and [50, 80). They cover 80 seconds and add up to 130.

## From stock files to a separate server

1. [The CLI](../agentdeck.py) checks the host digest and unpacked files against [base.json](../manager/base.json). Unsupported inputs stop before staging.
2. [Edit instructions](../manager/edits.json) use ordered half-open byte ranges in the original modules. Insertions include local [source fragments](../manager/fragments). A digest check catches a mismatch before subsequent transforms.
3. [The builder](../manager/host.py) applies source edits, validates the twelve entries in the [release specification](../manager/release_spec.py), generates content-based import paths and asks Node to parse ten modules.
4. [Archive handling](../manager/archive.py) checks the modified entries, rereads the new data and compares the original payload. The CLI pins the canonical JSON receipt, including the server and native file digests, before publishing the staged directory.
5. [The launcher](../manager/sandbox.py) checks the Electron digest, holds an exclusive bundle lock, constructs a reduced process environment and assigns the process to its own Windows job. A [one-byte handshake](../manager/lifecycle.cjs) gates the main process. Workers must never wait for a second handshake. Closing the control pipe requests shutdown. Windows job cleanup covers abnormal parent exits.

This release is tied to compiled module names and source anchors. Porting to another host needs a reviewed manifest, edits, deterministic receipt and a fresh host test. Changing just a version string or a digest does not establish compatibility.

## Evidence boundaries

The portable tests cover timeline semantics, synthetic UI interaction, a real Node worker and file operations with a substitute compiler. The optional Windows tests use a real stock archive and isolated server. They do not exercise accounts, billing, model calls, the installed desktop window or browser pairing. Windows launch is supported only for the pinned build. Linux runs the offline tests.
