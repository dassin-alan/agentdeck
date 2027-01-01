const { createHash } = require("node:crypto");
const { readdirSync, readFileSync, lstatSync } = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { page } = require("./build.cjs");
const reviewed = require("./manifest.json");

const dir = path.resolve(__dirname, "../dist");
assert.ok(lstatSync(dir).isDirectory());
assert.deepEqual(readdirSync(dir), ["index.html"], "Only the demo may be published");
const file = path.join(dir, "index.html");
assert.ok(lstatSync(file).isFile());
const actual = readFileSync(file);
assert.ok(actual.equals(Buffer.from(page())), "Built HTML does not match sources");
const digest = createHash("sha256").update(actual).digest("hex");
assert.equal(digest, reviewed.sha256, "Review the new HTML before changing the manifest");
assert.equal(reviewed.version, require("../package.json").version);
console.log(digest + "  index.html");
