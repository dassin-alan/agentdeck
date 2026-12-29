"""Build a side-by-side AgentDeck server. Never modify an existing installation."""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
MANAGER = ROOT / "manager"
sys.path.insert(0, str(MANAGER))
BASE = json.loads((MANAGER / "base.json").read_text("utf-8"))
FORMAT = "agentdeck/1"
RECEIPT_SHA256 = "7d37c05bb119c7beeb79d9e965284e5ebeb162bb56bd53cae6beaf1858d99777"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def validate_name(name):
    if not name or "\\" in name or ":" in name or any(
        part in ("", ".", "..") or part.endswith((" ", ".")) for part in name.split("/")
    ):
        raise ValueError("unsafe archive entry")
    return name


def reject_link(path):
    if path.is_symlink() or path.is_junction():
        raise ValueError("links and junctions are not allowed in a bundle")


def apply_delta(original, edits, expected):
    """Each half-open byte range addresses the unmodified module."""
    previous = 0
    buf = bytearray()
    for start, end, insert in edits:
        if not previous <= start <= end <= len(original):
            raise ValueError("invalid edit order or bounds")
        buf.extend(original[previous:start])
        if isinstance(insert, dict):
            name = validate_name(insert["file"])
            buf.extend((MANAGER / "fragments" / name).read_bytes())
        else:
            buf.extend(insert.encode())
        previous = end
    buf.extend(original[previous:])
    if digest(buf) != expected:
        raise ValueError("unexpected bootstrap module. Check the source and LF line endings")
    return bytes(buf)


def check(source):
    if source.name != "server.asar" or sha(source) != BASE["sha256"]:
        raise ValueError("unsupported server.asar. Expected the original Windows 0.1.18 build")
    native = source.with_suffix(".asar.unpacked")
    reject_link(native)
    for name, (_, expected) in BASE["unpacked"].items():
        file = native / validate_name(name)
        if not file.resolve().is_relative_to(native.resolve()) or sha(file) != expected:
            raise ValueError("unexpected unpacked resource: " + name)


def compile_bundle(source, out):
    import host

    result = host.compile_server(source, out / "server.asar", BASE, apply_delta)
    native = source.with_suffix(".asar.unpacked")
    for name, (_, expected) in BASE["unpacked"].items():
        copy = out / native.name / name
        copy.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(native / name, copy)
        if sha(copy) != expected:
            raise ValueError("resource changed while copying")
    if sha(source) != BASE["sha256"]:
        raise ValueError("input changed while building")
    return result


def inventory(directory):
    entries = {}
    for file in sorted(directory.rglob("*")):
        reject_link(file)
        if file.is_dir() or file == directory / "agentdeck.json":
            continue
        if not file.is_file():
            raise ValueError("unexpected bundle entry")
        entries[file.relative_to(directory).as_posix()] = sha(file)
    return entries


def verify(directory):
    reject_link(directory)
    receipt = directory / "agentdeck.json"
    reject_link(receipt)
    data = json.loads(receipt.read_text("utf-8"))
    if (data.get("format") != FORMAT or data.get("verified") is not True
            or data.get("original") != "base-" + BASE["sha256"][:12]
            or not (directory / "server.asar").is_file() or inventory(directory) != data.get("files")):
        raise ValueError("unrecognized or modified bundle")
    return data


def check_release(data):
    # A receipt inside a user-supplied folder is not a trust anchor.
    canonical = json.dumps(data, sort_keys=True, separators=(",", ":")).encode()
    if digest(canonical) != RECEIPT_SHA256:
        raise ValueError("bundle differs from the pinned release")


@contextmanager
def exclusive(directory):
    """Keep launches and reversible moves mutually exclusive without stale lock files."""
    reject_link(directory)
    info = directory.stat()
    if os.name == "nt":
        import ctypes
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.CreateMutexW.restype = ctypes.c_void_p
        key = f"Local\\AgentDeck-{info.st_dev:x}-{info.st_ino:x}"
        lock = kernel.CreateMutexW(None, False, key)
        error = ctypes.get_last_error()
        if not lock:
            raise ctypes.WinError(error)
        try:
            if error == 183:  # ERROR_ALREADY_EXISTS
                raise RuntimeError("bundle in use")
            yield
        finally:
            kernel.CloseHandle(ctypes.c_void_p(lock))
    else:
        import fcntl
        fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
        try:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise RuntimeError("bundle in use") from exc
            yield
        finally:
            os.close(fd)


def destination(target):
    reject_link(target)
    target = target.resolve()
    if not target.name or target.name.lower().endswith((".profile", ".disabled", ".", " ")):
        raise ValueError("use the original bundle name without .disabled or .profile")
    return target


def require_unused(target):
    for suffix in ("", ".disabled", ".profile"):
        if os.path.lexists(target.with_name(target.name + suffix)):
            raise FileExistsError("choose a new name without an existing bundle, profile or backup")


def install(source, target):
    source = source.resolve(strict=True)
    target = destination(target)
    require_unused(target)
    if target.is_relative_to(source.parent):
        raise ValueError("destination must be outside the input directory")
    if source.parent.name.lower() == "resources":
        app = source.parent.parent
        if app.name.lower().startswith("app-"):
            app = app.parent
        if target.is_relative_to(app):
            raise ValueError("destination must be outside the application tree")
    if not target.parent.is_dir():
        raise ValueError("create the parent directory first")
    check(source)
    with tempfile.TemporaryDirectory(prefix=".agentdeck-", dir=target.parent) as staging:
        folder = Path(staging) / "bundle"
        folder.mkdir()
        data = compile_bundle(source, folder)
        data.update(format=FORMAT, original="base-" + BASE["sha256"][:12],
                    files=inventory(folder), verified=True)
        (folder / "agentdeck.json").write_text(
            json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
        check_release(verify(folder))
        require_unused(target)
        folder.rename(target)
    return data


def toggle(target, enable):
    """Rollback is a reversible rename. The original server never changes."""
    target = destination(target)
    parked = target.with_name(target.name + ".disabled")
    before, after = (parked, target) if enable else (target, parked)
    if os.path.lexists(after):
        raise FileExistsError(after)
    with exclusive(before):
        check_release(verify(before))
        if os.path.lexists(after):
            raise FileExistsError(after)
        before.rename(after)
    return after


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    for name in ("check", "install", "verify", "uninstall", "restore", "serve", "smoke"):
        command = sub.add_parser(name)
        if name in ("check", "install"):
            command.add_argument("source", type=Path, help="original Windows resources/server.asar")
        if name != "check":
            command.add_argument("target", type=Path, help="separate bundle directory")
        if name in ("serve", "smoke"):
            command.add_argument("--electron", required=True, type=Path,
                                  help="trusted 0.1.18 desktop executable")
        if name == "serve":
            command.add_argument("--open-browser", action="store_true",
                                 help="allow the host to open the default browser for pairing")
    args = parser.parse_args()
    if args.action == "check":
        check(args.source)
        print("Compatible Windows host", BASE["version"])
    elif args.action in ("uninstall", "restore"):
        print("Moved bundle to", toggle(args.target, args.action == "restore"))
    elif args.action in ("serve", "smoke"):
        from sandbox import start
        target = destination(args.target)
        with exclusive(target):
            data = verify(target)
            check_release(data)
            start(target, args.electron.resolve(), data, smoke=args.action == "smoke",
                  open_browser=getattr(args, "open_browser", False))
    else:
        data = install(args.source, args.target) if args.action == "install" else verify(args.target)
        check_release(data)
        print(data["release"], len(data["plugins"]), "extensions", data["files"]["server.asar"])


if __name__ == "__main__":
    try:
        main()
    except (ValueError, RuntimeError, OSError, KeyError) as error:
        sys.exit("AgentDeck: " + str(error))
