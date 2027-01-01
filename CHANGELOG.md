# Change log

## 0.1.1

- Publish an offline bilingual replay with embedded MIT notices and a simulated disconnect and receipt check.
- Verify the exact bytes of the HTML on Windows and Linux against the reviewed digest in demo/manifest.json. Publish only that file through a separate manual Pages workflow.
- Document the compatibility boundary and recovery steps. The R14.5 host code is unchanged.

## 0.1.0

First public source release, based on the R14.5 extension set for one Windows 0.1.18 build.

- Reconstruct the local bundle from checked stock files and source edits.
- Verify output before activation and support reversible disable and restore.
- Launch a separate loopback service with a dedicated home and process lifecycle.
- Explore parallel coverage and acknowledgement in an offline bilingual replay.
- Run portable tests on Windows and Linux, with optional host checks on Windows.

No desktop app, profiles or provider credentials are distributed.
