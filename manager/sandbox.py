"""Run the separate server with a separate home. No desktop profile is inherited."""

import ctypes
import hashlib
import http.client
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time

ELECTRON = "9ddc9f4131ede8045868d3e3741e9d4039fbe894c7219f7ea5468bd6e1f03233"


def environment(home, bundle):
    env = {k: os.environ[k] for k in ("SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT",
                                      "PROCESSOR_ARCHITECTURE") if k in os.environ}
    env.update({k: str(home) for k in ("HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
                                       "TMP", "TEMP", "T3CODE_HOME")})
    env.update(PATH=str(Path(env["SYSTEMROOT"]) / "System32"), ELECTRON_RUN_AS_NODE="1",
               T3CODE_AUTO_BOOTSTRAP_PROJECT_FROM_CWD="0", DO_NOT_TRACK="1",
               CODEX_HOME=str(home / "codex"), AGENTDECK_BUNDLE=str(bundle))
    return env


def probe(port, child, report):
    def get(path):
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
        try:
            conn.request("GET", path)
            response = conn.getresponse()
            return response.status, response.read() if response.status == 200 else b""
        finally:
            conn.close()

    deadline = time.monotonic() + 60
    while time.monotonic() < deadline:
        if child.poll() is not None:
            raise RuntimeError(f"server exited during startup ({child.returncode})")
        try:
            status, page = get("/index.html")
            if status == 200:
                break
        except OSError:
            pass
        time.sleep(0.2)
    else:
        raise RuntimeError("isolated service did not start")
    if report["release"].encode() not in page or len(report["assets"]) != 5:
        raise RuntimeError("unexpected server version or asset set")
    for url in report["assets"].values():
        status, body = get(url)
        if (url.encode() not in page or status != 200
                or hashlib.sha256(body).hexdigest()[:16] != url.split("=")[-1]):
            raise RuntimeError("asset mismatch")
    for query in ("threadId=synthetic", "release143=1"):
        if get("/api/workspace-thread-stats?" + query)[0] != 401:
            raise RuntimeError("expected an authentication challenge")
    print("PASS index 200, 5 assets matched, both anonymous metadata requests returned 401")


def private_job(kernel):
    """Windows closes our job handle even if the parent process exits unexpectedly."""
    class Limits(ctypes.Structure):
        _fields_ = [
            ("per_process_time", ctypes.c_int64), ("per_job_time", ctypes.c_int64),
            ("flags", ctypes.c_uint32), ("min_ws", ctypes.c_size_t), ("max_ws", ctypes.c_size_t),
            ("process_limit", ctypes.c_uint32), ("affinity", ctypes.c_size_t),
            ("priority", ctypes.c_uint32), ("scheduling", ctypes.c_uint32),
        ]

    class ExtendedLimits(ctypes.Structure):
        _fields_ = [("basic", Limits), ("io", ctypes.c_uint64 * 6), ("memory", ctypes.c_size_t * 4)]

    kernel.CreateJobObjectW.restype = ctypes.c_void_p
    job = ctypes.c_void_p(kernel.CreateJobObjectW(None, None))
    if not job:
        raise ctypes.WinError(ctypes.get_last_error())
    limits = ExtendedLimits()
    limits.basic.flags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    if not kernel.SetInformationJobObject(job, 9, ctypes.byref(limits), ctypes.sizeof(limits)):
        error = ctypes.get_last_error()
        kernel.CloseHandle(job)
        raise ctypes.WinError(error)
    return job


def run_child(bundle, electron, report, home, smoke, open_browser=False):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = environment(home, bundle)
    env["AGENTDECK_LAUNCH"] = "1"
    browser = open_browser and not smoke
    argv = [electron, "--require", Path(__file__).with_name("lifecycle.cjs"),
            bundle / "server.asar/apps/server/dist/bin.mjs",
            "start" if browser else "serve", "--base-dir", home,
            "--host", "127.0.0.1", "--port", str(port)]
    if not browser:
        env["T3CODE_NO_BROWSER"] = "1"
        argv.append("--no-browser")
    # A private job contains just the child we spawn. Never enumerate desktop processes.
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    job = private_job(kernel)
    child = None
    assigned = False
    try:
        child = subprocess.Popen(argv, env=env, cwd=home, stdin=subprocess.PIPE,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 creationflags=subprocess.CREATE_NO_WINDOW)
        if not kernel.AssignProcessToJobObject(job, ctypes.c_void_p(int(child._handle))):
            raise ctypes.WinError(ctypes.get_last_error())
        assigned = True
        child.stdin.write(bytes([1]))
        child.stdin.flush()
        probe(port, child, report)
        if not smoke:
            print(f"AgentDeck is running on loopback port {port}. Press Ctrl+C to stop.", flush=True)
            try:
                code = child.wait()
                if code:
                    raise RuntimeError(f"server exited with status {code}")
            except KeyboardInterrupt:
                pass
    finally:
        try:
            if child is not None:
                try:
                    child.stdin.close()
                except BrokenPipeError:
                    pass
                try:
                    code = child.wait(timeout=12)
                except subprocess.TimeoutExpired as error:
                    if not assigned:
                        child.terminate()
                    raise RuntimeError("server did not stop gracefully") from error
                if code and assigned:
                    raise RuntimeError(f"isolated server exited with status {code}")
        finally:
            kernel.CloseHandle(job)
            if child is not None and child.poll() is None:
                child.wait(timeout=10)


def profile(bundle):
    home = bundle.with_name(bundle.name + ".profile")
    marker = home / ".agentdeck-home"
    identity = "agentdeck/1 " + hashlib.sha256(os.fsencode(os.path.normcase(bundle))).hexdigest()
    if not os.path.lexists(home):
        home.mkdir()
        with marker.open("x", encoding="ascii") as f:
            f.write(identity)
    if (home.is_symlink() or home.is_junction() or marker.is_symlink() or not marker.is_file()
            or marker.stat().st_size != len(identity) or marker.read_text("ascii") != identity):
        raise ValueError("refusing to use an unrelated directory as the profile")
    return home


def start(bundle, electron, report, *, smoke, open_browser=False):
    if os.name != "nt":
        raise RuntimeError("sandbox launch requires Windows")
    with electron.open("rb") as binary:
        if hashlib.file_digest(binary, "sha256").hexdigest() != ELECTRON:
            raise ValueError("unsupported Electron binary")
    if smoke:
        with tempfile.TemporaryDirectory(prefix="agentdeck-smoke-") as temp:
            run_child(bundle, electron, report, Path(temp), True)
            time.sleep(1)  # Windows can retain directory handles briefly after child exit.
        return
    run_child(bundle, electron, report, profile(bundle), False, open_browser)
