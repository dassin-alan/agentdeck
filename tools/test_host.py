"""Run the original R14.5 suites against a disposable build with synthetic data."""
from pathlib import Path
import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from agentdeck import BASE, MANAGER, verify
from archive import archive, read, require
from host import TARGETS
from release_spec import SUITES


def fixtures(bundle, tmp):
    data = verify(bundle)
    (tmp / "build_v2.json").write_text(json.dumps(data), "utf8")
    evidence = tmp / "evidence"
    evidence.mkdir()
    archive_path = bundle / "server.asar"
    _, start, entries = archive(archive_path)
    for key in TARGETS:
        name = BASE["paths"][key]
        target = evidence / (Path(name).stem + ".mjs")
        target.write_bytes(read(archive_path, start, entries[name]))
    shutil.copytree(MANAGER / "tests", tmp / "tests")
    shutil.copytree(MANAGER / "tests/src", tmp / "src")
    shutil.copytree(MANAGER / "core", tmp / "core")
    ui = next(evidence.glob("usagePagePreferences-*.mjs")).read_text("utf8")
    sync = ui[ui.index("function quotaInfo("):ui.index("const t3QuotaHubs=")]
    require(sync.strip() == (MANAGER / "core/sync13.js").read_text("utf8").strip(),
            "quota coordinator is not from this checkout")
    fixture = tmp / "tests/quota_refresh.js"
    old = fixture.read_text("utf8")
    fixture.write_text(sync + old[old.index("const t3QuotaHubs="):], encoding="utf8")
    main = next(evidence.glob("main-*.mjs"))
    code = main.read_text("utf8")
    require((tmp / "core/timeline145.js").read_text("utf8") in code and
            json.dumps((tmp / "core/timeline145.css").read_text("utf8"), ensure_ascii=False)[1:-1] in code,
            "timeline differs from checkout")
    return main


def test(bundle):
    with tempfile.TemporaryDirectory(prefix="agentdeck-suites-") as scratch:
        tmp = Path(scratch)
        main = fixtures(bundle, tmp)
        env = {key: os.environ[key] for key in ("SystemRoot", "WINDIR", "PATH", "PATHEXT", "COMSPEC")
               if key in os.environ}
        env.update({key: str(tmp) for key in ("USERPROFILE", "HOME", "TEMP", "TMP", "TMPDIR",
                                             "APPDATA", "LOCALAPPDATA", "T3CODE_HOME", "CODEX_HOME")})
        env.update(NODE_PATH=str(ROOT / "node_modules"), NO_COLOR="1")
        failures = []
        for name in SUITES[:-1]:
            args = ["node"]
            if name == "test_quota_refresh.mjs":
                args.append("--test")
            if name == "perf143.cjs":
                args.append("--expose-gc")
            args.append(str(tmp / "tests" / name))
            if name == "preview1431.cjs":
                args.append(str(main))
            result = subprocess.run(args, cwd=tmp / "tests" if name.startswith("test_") else tmp,
                                    env=env, capture_output=True, timeout=100)
            if result.returncode:
                failures.append(name)
                print("FAIL", name, result.stderr.decode(errors="replace")[-1200:], flush=True)
            else:
                print("PASS", name, flush=True)
        if failures:
            sys.exit("Failed: " + ", ".join(failures))
        print(len(SUITES) - 1, "host suites passed. Run the Electron smoke check separately.")


if __name__ == "__main__":
    test(Path(sys.argv[1]).resolve())
