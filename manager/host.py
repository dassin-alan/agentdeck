"""Compose the R14.5 extension sources against the exact Windows host."""

import json
from pathlib import Path
import re
import subprocess

from archive import archive, digest, pack, read, require
from patch import once, patches, registry, source
from release_spec import RELEASE, plugins, validate
from upgrade import upgrade

CLIENT = "apps/server/dist/client/"
TARGETS = (
    "main", "ChatView", "SettingsPanels", "ownerWindow", "usagePagePreferences",
    "runtimeLayer", "McpToolExposure", "CodexAdapter", "settings", "server",
)


def compile_server(original, output, base, apply_delta):
    _, start, index = archive(original)
    paths = base["paths"]
    version = base["version"]
    raw = {name: read(original, start, index[path]) for name, path in paths.items()}
    package = json.loads(read(original, start, index["package.json"]))
    require(package["name"] == "t3code-server" and package["version"] == version, "unexpected package")

    # Only the small project-specific edits are distributed. Original host code stays local.
    edits = json.loads(Path(__file__).with_name("edits.json").read_text("utf8"))
    for name, row in edits.items():
        raw[name] = apply_delta(raw[name], row["edits"], row["result"])
    modules = patches({name: content.decode() for name, content in raw.items()}, version)
    upgrade(modules)
    validate(registry)
    for plugin in registry:
        for name, marker in plugin["checks"].items():
            require(marker in modules[name], "missing extension: " + plugin["id"])

    # Cache keys depend only on the client files. The server can now report that release.
    urls = {}
    for name in TARGETS:
        if paths[name].startswith(CLIENT):
            url = "/" + paths[name][len(CLIENT):]
            urls[url] = url + "?r121=" + digest(modules[name].encode())[:16]
    release = version + "-" + RELEASE + "-" + digest(json.dumps(urls).encode())[:12]
    marker = '    const threadId = (urlOpt.value.searchParams.get(`threadId`) ?? ``).trim();'
    status = ('    if(urlOpt.value.searchParams.get("release143")==="1")'
              'return p8(JSON.stringify(r143ReleaseStatus()),{status:200,'
              'contentType:"application/json",headers:{"cache-control":"no-store"}});\n')
    modules["server"] = once(modules["server"], marker, status + marker)
    modules["server"] += "\n" + source("status143.js").replace("__R143_SERVICE__", release)
    page = re.sub(r'\n    <script type="importmap">.*?</script>', "", modules["index"])
    require("importmap" not in page, "unexpected import map")
    tag = '<meta charset="UTF-8" />'
    modules["index"] = once(page, tag, tag + '\n    <meta name="t3-local-release" content="'
                            + release + '" />\n    <script type="importmap">'
                            + json.dumps({"imports": urls}, separators=(",", ":")) + "</script>")
    for name in TARGETS:
        result = subprocess.run(["node", "--input-type=module", "--check"],
                                input=modules[name].encode(), capture_output=True, timeout=45)
        if result.returncode:
            raise RuntimeError("invalid JavaScript in " + name + ": " +
                               result.stderr.decode(errors="replace")[-350:])
    changed = {paths[name]: modules[name].encode() for name in (*TARGETS, "index")}
    pack(original, output, changed)
    return {"release": release, "plugins": plugins(RELEASE), "assets": urls}
