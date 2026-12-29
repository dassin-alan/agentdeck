"""Check the Git index for accidental host files, credentials and machine-specific paths.

Print only paths and rule names. This small check complements manual review.
"""
import json
import io
from pathlib import Path, PurePosixPath
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
MEDIA = {"docs/timeline.png", "docs/timeline.zh-CN.png", "docs/replay.mp4"}
TEXT = {".cjs", ".mjs", ".js", ".json", ".py", ".html", ".css", ".txt", ".md", ".yml"}
RULES = {
    "local path": rb"(?i)(?:[A-Z]:[\\/]+(?:users|projects|github|appdata)[\\/]+|/(?:home|Users)/[a-z0-9_-]+/)",
    "private key": rb"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----",
    "credential pattern": rb"(?:gh[pousr]_|github_pat_|sk-(?:proj-)?)[a-zA-Z0-9_-]{22,}",
    "embedded URL credential": rb"https?://[^/\s@]+:[^/\s@]+@",
    "private profile": rb"(?i)\b(?:cookies\.sqlite|login\s+data|local\s+state)\b",
}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def check():
    files = git("ls-files", "--stage", "-z").split(b"\0")
    paths = set()
    references = set()
    objects = {}
    errors = []
    for item in files:
        if not item:
            continue
        info, path = item.split(b"\t", 1)
        mode, oid, stage = info.split()
        name = path.decode("utf8")
        paths.add(name)
        p = PurePosixPath(name)
        if mode not in (b"100644", b"100755") or stage != b"0":
            errors.append((name, "non-regular file or conflict"))
            continue
        if any(part.lower().endswith((".profile", ".disabled", ".asar.unpacked")) or
               part.lower() in ("node_modules", ".t3", "dist", "userdata") for part in p.parts):
            errors.append((name, "runtime directory"))
        if name not in MEDIA and (p.suffix not in TEXT and name not in
                                  {"LICENSE", ".gitattributes", ".gitignore"} or
                                  p.name.startswith(".env") or p.name == "agentdeck.json"):
            errors.append((name, "unexpected type or local receipt"))
            continue
        objects[name] = oid
    ids = b"".join(oid + b"\n" for oid in objects.values())
    sizes = subprocess.check_output(["git", "cat-file", "--batch-check=%(objectsize)"],
                                    cwd=ROOT, input=ids).splitlines()
    if any(int(size) > 2_000_000 for size in sizes) or sum(map(int, sizes)) > 20_000_000:
        raise SystemExit("oversize indexed files")
    blobs = io.BytesIO(subprocess.check_output(["git", "cat-file", "--batch"], cwd=ROOT, input=ids))
    for name, oid in objects.items():
        actual, kind, size = blobs.readline().split()
        content = blobs.read(int(size))
        if actual != oid or kind != b"blob" or blobs.read(1) != b"\n":
            raise SystemExit("unexpected Git object")
        if name in MEDIA:
            if not (content.startswith(b"\x89PNG") if name.endswith(".png") else content[4:8] == b"ftyp"):
                errors.append((name, "unexpected media"))
            continue
        if b"\0" in content or b"\r" in content:
            errors.append((name, "binary or non-LF"))
        content.decode("utf8")
        for label, regex in RULES.items():
            if re.search(regex, content):
                errors.append((name, label))
        if name == "manager/edits.json":
            for spec in json.loads(content).values():
                for _, _, insertion in spec["edits"]:
                    if isinstance(insertion, dict):
                        references.add("manager/fragments/" + insertion["file"])
    for missing in references - paths:
        errors.append((missing, "missing edit fragment"))
    for required in MEDIA | {"LICENSE", "THIRD_PARTY_NOTICES.md", "agentdeck.py", "manager/edits.json"}:
        if required not in paths:
            errors.append((required, "missing required file"))
    if errors:
        for name, reason in errors:
            print(reason, name)
        raise SystemExit(1)
    print(f"PASS {len(paths)} indexed files, including {len(MEDIA)} reviewed media files")


if __name__ == "__main__":
    check()
