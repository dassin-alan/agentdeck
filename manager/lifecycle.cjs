// Only start the host after the launcher has placed us in its private Windows job.
if (require("node:worker_threads").isMainThread && process.env.AGENTDECK_LAUNCH === "1") {
  delete process.env.AGENTDECK_LAUNCH;
  const fs = require("node:fs");
  const go = Buffer.alloc(1);
  if (fs.readSync(0, go, 0, 1, null) !== 1 || go[0] !== 1) process.exit(1);

  // Closing this private pipe asks the foreground server to drain its own resources.
  process.stdin.once("end", () => {
    if (!process.emit("SIGTERM")) process.exitCode = 1;
  });
  process.stdin.resume();
}
