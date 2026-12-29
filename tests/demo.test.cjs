const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { page } = require("../demo/build.cjs");

test("the offline viewer loads the real timeline and reacts to both controls", () => {
  const dom = new JSDOM(page(), { runScripts: "dangerously" });
  try {
    const { document, Event } = dom.window;
    const el = id => document.getElementById(id);
    assert.equal(document.querySelectorAll("[src],link[href]").length, 0);
    assert.equal(el("coverage").textContent, "80");
    assert.equal(el("sum").textContent, "130");
    assert.equal(el("pending").textContent, "Delivered");
    el("delay").value = "60";
    el("delay").dispatchEvent(new Event("input"));
    assert.equal(el("coverage").textContent, "130");
    assert.equal(el("overlap").textContent, "0");
    el("ack").click();
    assert.equal(el("pending").textContent, "Accepted");
    assert.equal(el("receipt").textContent, "3 / 3");
    el("lang").click();
    assert.equal(document.documentElement.lang, "zh-CN");
    assert.equal(el("pending").textContent, "已签收");
    el("reset").click();
    assert.equal(el("receipt").textContent, "2 / 3");
    assert.equal(el("delay").value, "10");
  } finally {
    dom.window.close();
  }
});
