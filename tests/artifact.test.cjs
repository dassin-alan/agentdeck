const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { JSDOM } = require("jsdom");
const { page } = require("../demo/build.cjs");
const root = path.join(__dirname, "..");
const file = path.join(root, "dist/index.html");

test("the CLI writes the exact standalone page with both MIT notices", async () => {
  execFileSync(process.execPath, [path.join(root, "demo/build.cjs")]);
  const bytes = fs.readFileSync(file);
  assert.ok(bytes.equals(Buffer.from(page())), "file differs from build input");
  const dom = await JSDOM.fromFile(file, { runScripts: "dangerously" });
  try {
    const { document, Event } = dom.window;
    const at = id => document.getElementById(id);
    const metrics = () => ["coverage", "sum", "overlap", "receipt"].map(id => at(id).textContent);
    assert.equal(document.querySelectorAll("[src],[href],[srcset],iframe,object").length, 0);
    assert.deepEqual(metrics(), ["80", "130", "50", "2 / 3"]);
    at("delay").value = "60";
    at("delay").dispatchEvent(new Event("input"));
    at("ack").click();
    at("lang").click();
    assert.deepEqual(metrics(), ["130", "130", "0", "3 / 3"]);
    at("reset").click();
    assert.deepEqual(metrics(), ["80", "130", "50", "2 / 3"]);
    const notices = document.querySelector("details pre")?.textContent || "";
    for (const source of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) {
      const text = fs.readFileSync(path.join(root, source), "utf8").split("---\n").pop().trim();
      assert.ok(notices.includes(text), source);
    }
  } finally { dom.window.close(); }
});

test("a delivery interruption can be reconciled without replaying work", () => {
  const dom = new JSDOM(page(), { runScripts: "dangerously" });
  try {
    const el = id => dom.window.document.getElementById(id);
    assert.ok(el("interrupt"));
    el("interrupt").click();
    assert.equal(el("ack").disabled, true);
    el("ack").click();
    el("lang").click();
    assert.equal(el("pending").textContent, "待核对");
    assert.equal(el("receipt").textContent, "2 / 3");
    el("interrupt").click();
    assert.equal(el("pending").textContent, "已送达");
    el("ack").click();
    assert.equal(el("receipt").textContent, "3 / 3");
    assert.equal(el("coverage").textContent, "80");
    assert.equal(el("interrupt").disabled, true);
    el("reset").click();
    assert.equal(el("interrupt").disabled, false);
  } finally { dom.window.close(); }
});
