"""The public suite uses disposable files. No installed application is needed."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import agentdeck as deck
import sandbox


class PackageTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.source = self.root / "original" / "server.asar"
        self.source.parent.mkdir()
        self.source.write_bytes(b"original")
        self.dest = self.root / "portable bundle"

    def fake_build(self, source, out):
        self.assertEqual(source, self.source.resolve())
        self.assertFalse(self.dest.exists())
        (out / "server.asar").write_bytes(b"fixture")
        return {"release": "fixture", "plugins": {}, "assets": {}}

    def install(self):
        with (patch.object(deck, "check"), patch.object(deck, "compile_bundle", self.fake_build),
              patch.object(deck, "check_release")):
            deck.install(self.source, self.dest)

    def test_unknown_build_fails_before_install(self):
        with self.assertRaisesRegex(ValueError, "unsupported"):
            deck.install(self.source, self.dest)
        self.assertFalse(self.dest.exists())
        self.assertEqual(self.source.read_bytes(), b"original")

    def test_refuse_existing_or_nested_target(self):
        self.dest.mkdir()
        note = self.dest / "important.txt"
        note.write_text("keep")
        for unsafe in (self.dest, self.source.parent / "other"):
            with self.assertRaises((ValueError, FileExistsError)):
                deck.install(self.source, unsafe)
        self.assertEqual(note.read_text(), "keep")

    def test_interrupted_build_is_not_published(self):
        def interrupted(source, out):
            (out / "partial").touch()
            raise RuntimeError("synthetic failure")
        with patch.object(deck, "check"), patch.object(deck, "compile_bundle", interrupted):
            with self.assertRaisesRegex(RuntimeError, "synthetic failure"):
                deck.install(self.source, self.dest)
        self.assertEqual(list(self.root.iterdir()), [self.source.parent])

    def test_verify_disable_and_restore(self):
        self.install()
        self.assertEqual(deck.verify(self.dest)["release"], "fixture")
        with patch.object(deck, "check_release"):
            parked = deck.toggle(self.dest, False)
            self.assertFalse(self.dest.exists())
            self.assertTrue(parked.is_dir())
            deck.toggle(self.dest, True)
        self.assertEqual((self.dest / "server.asar").read_bytes(), b"fixture")
        self.assertEqual(self.source.read_bytes(), b"original")

    def test_refuse_drift_and_unknown_files(self):
        self.install()
        extra = self.dest / "personal"
        extra.touch()
        with self.assertRaises(ValueError):
            deck.toggle(self.dest, False)
        self.assertTrue(extra.exists())
        extra.unlink()
        (self.dest / "server.asar").write_bytes(b"tampered")
        with self.assertRaises(ValueError):
            deck.verify(self.dest)

    def test_refuse_unknown_bundle(self):
        self.dest.mkdir()
        with self.assertRaises((ValueError, FileNotFoundError)):
            deck.toggle(self.dest, False)
        self.assertTrue(self.dest.exists())

    def test_no_archive_path_from_manifests(self):
        for path in ("../escape", "/absolute", "C:/prefix", r"..\out", "dir//file", "a:b"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                deck.validate_name(path)

    def test_delta_rejects_overlap_and_bad_result(self):
        with self.assertRaises(ValueError):
            deck.apply_delta(b"abcdef", [[1, 4, "x"], [2, 5, "y"]], "bad")
        with self.assertRaises(ValueError):
            deck.apply_delta(b"abcdef", [[1, 4, "x"]], "bad")

    def test_byte_offsets_round_trip(self):
        raw = "街角 ABC".encode()
        expected = "街角 DE".encode()
        self.assertEqual(deck.apply_delta(raw, [[7, 10, "DE"]], deck.digest(expected)), expected)

    def test_reinstall_cannot_adopt_old_profile_or_replace_parked_bundle(self):
        for suffix in (".profile", ".disabled"):
            sibling = self.dest.with_name(self.dest.name + suffix)
            sibling.mkdir()
            with self.assertRaises(FileExistsError):
                self.install()
            self.assertTrue(sibling.is_dir())
            sibling.rmdir()

    def test_application_version_sibling_is_not_a_destination(self):
        source = self.root / "app-0.1.18" / "resources" / "server.asar"
        source.parent.mkdir(parents=True)
        source.write_bytes(b"original")
        with patch.object(deck, "compile_bundle") as build:
            with self.assertRaisesRegex(ValueError, "application tree"):
                deck.install(source, self.dest)
            build.assert_not_called()

    def test_running_bundle_cannot_be_parked_or_launched_twice(self):
        self.install()
        with deck.exclusive(self.dest):
            with self.assertRaisesRegex(RuntimeError, "in use"):
                deck.toggle(self.dest, False)
            with self.assertRaisesRegex(RuntimeError, "in use"):
                with deck.exclusive(self.dest):
                    self.fail("double launch")
        with patch.object(deck, "check_release"):
            self.assertTrue(deck.toggle(self.dest, False).is_dir())

    def test_parked_name_is_reserved(self):
        self.dest = self.root / "mistake.disabled"
        with self.assertRaises(ValueError):
            self.install()

    def test_empty_marker_does_not_authorize_profile_reuse(self):
        home = self.root / (self.dest.name + ".profile")
        home.mkdir()
        (home / ".agentdeck-home").touch()
        with self.assertRaises(ValueError):
            sandbox.profile(self.dest)

    def test_profile_belongs_only_to_its_bundle(self):
        home = sandbox.profile(self.dest)
        self.assertEqual(home, sandbox.profile(self.dest))
        moved = self.root / "other.profile"
        home.rename(moved)
        with self.assertRaises(ValueError):
            sandbox.profile(self.root / "other")

    def test_sandbox_uses_an_independent_home_and_path(self):
        with patch.dict("os.environ", {"SYSTEMROOT": "Windows", "EXAMPLE_PRIVATE": "fixture"}):
            env = sandbox.environment(self.root, self.dest)
        for key in ("HOME", "TEMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "T3CODE_HOME"):
            self.assertEqual(env[key], str(self.root))
        self.assertNotIn("EXAMPLE_PRIVATE", env)
        self.assertEqual(env["T3CODE_AUTO_BOOTSTRAP_PROJECT_FROM_CWD"], "0")

    def test_launch_refuses_a_self_attested_archive(self):
        self.install()
        with self.assertRaisesRegex(ValueError, "pinned"):
            deck.check_release(deck.verify(self.dest))
        with self.assertRaisesRegex(ValueError, "pinned"):
            deck.toggle(self.dest, False)
        self.assertTrue(self.dest.is_dir())

    def test_unpinned_output_never_becomes_an_install(self):
        with patch.object(deck, "check"), patch.object(deck, "compile_bundle", self.fake_build):
            with self.assertRaisesRegex(ValueError, "pinned"):
                deck.install(self.source, self.dest)
        self.assertFalse(self.dest.exists())


if __name__ == "__main__":
    unittest.main()
