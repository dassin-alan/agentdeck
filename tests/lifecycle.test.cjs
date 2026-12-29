const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { once } = require("node:events");

test("one launch handshake starts the host and its workers, closing stdin requests shutdown",
  { timeout: 10000 }, async t => {
    const hook = path.resolve(__dirname, "../manager/lifecycle.cjs");
    const script = `
      const { Worker } = require("node:worker_threads");
      process.once("SIGTERM", () => process.exit(0));
      const worker = new Worker("require('node:worker_threads').parentPort.postMessage('ready')", { eval: true });
      worker.on("message", msg => process.stdout.write(msg));
    `;
    const child = spawn(process.execPath, ["--require", hook, "-e", script], {
      env: { ...process.env, AGENTDECK_LAUNCH: "1" }, stdio: ["pipe", "pipe", "inherit"]
    });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    const exit = once(child, "exit");
    const ready = once(child.stdout, "data").then(([data]) => data.toString());
    child.stdin.write(Buffer.from([1]));
    assert.equal(await Promise.race([ready, exit]), "ready");
    child.stdin.end();
    assert.deepEqual(await exit, [0, null]);
  });
