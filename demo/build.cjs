const fs = require("node:fs");
const path = require("node:path");

function page() {
  const read = file => fs.readFileSync(path.resolve(__dirname, file), "utf8");
  const engine = ["shelf", "tree", "timeline145"].map(name => "../manager/core/" + name + ".js");
  const code = [...engine, "fixture.js", "viewer.js"].map(read).join("\n");
  if (/<\/script/i.test(code)) throw Error("Unexpected closing tag in sources");
  const upstream = read("../THIRD_PARTY_NOTICES.md").split("\n---\n")[1];
  if (!upstream?.includes("Copyright (c) 2026 T3 Tools Inc.")) throw Error("Missing upstream notice");
  const licenses = [read("../LICENSE"), upstream].map(text => text.trim()).join("\n\n")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  return read("index.html").replace("<!-- licenses -->", () => licenses).replace("/* style */", () => read("style.css"))
    .replace("/* scripts */", () => code);
}

if (require.main === module) {
  const dir = path.resolve(__dirname, "../dist");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), page());
  console.log("Open dist/index.html in a browser. No network or host required.");
}
module.exports = { page };
