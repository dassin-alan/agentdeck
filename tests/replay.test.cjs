const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function create() {
  const ctx = vm.createContext({});
  for (const file of ["shelf", "tree", "timeline145"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../manager/core", file + ".js"), "utf8"), ctx);
  }
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../demo/fixture.js"), "utf8"), ctx);
  return ctx.replay;
}

test("the same work takes 80 s in parallel and 130 s when queued", () => {
  const replay = create();
  for (const [delay, coverage, overlap, peak] of [[10, 80, 50, 2], [60, 130, 0, 1], [0, 70, 60, 2]]) {
    const { verified, metrics } = replay(delay, false).timeline;
    assert.equal(verified, true);
    assert.equal(metrics.subagentSumMs, 130000);
    assert.equal(metrics.subagentCoverageMs, coverage * 1000);
    assert.equal(metrics.subagentOverlapMs, overlap * 1000);
    assert.equal(metrics.subagentPeakConcurrency, peak);
  }
});

test("delivery does not imply acknowledgement", () => {
  const replay = create();
  const first = replay(10, false).timeline;
  const last = replay(10, true).timeline;
  assert.equal(first.metrics.subagentFinished, 3);
  assert.equal(first.metrics.subagentAckPending, 1);
  assert.equal(first.metrics.subagentAcked, 2);
  assert.equal(last.metrics.subagentAcked, 3);
  assert.equal(last.metrics.subagentAckPending, 0);
  assert.equal(first.metrics.subagentCoverageMs, last.metrics.subagentCoverageMs);
});
