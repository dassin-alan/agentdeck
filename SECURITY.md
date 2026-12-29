# Security and privacy

AgentDeck is an unofficial local development tool for a pinned Windows build. Treat the checkout, Node, Python, the host distribution and the output directory as trusted code. Hash checks detect unexpected changes. They cannot make an untrusted installation safe.

- Use the offline demo for evaluations. No accounts or external services are needed.
- Use a dedicated, user-owned directory with no shared write access, links, or cloud synchronization. Never select an active application folder, its profile, or a repository as the destination.
- The foreground service binds to loopback. It uses a separate home and a limited search path. It runs with your Windows permissions. It is **not an OS security sandbox**. Browser pairing is optional and may use an existing browser profile.
- Keep accounts, tokens, private prompts, pairing URLs, generated server bundles, profiles, logs and local receipts out of Git. Real providers may transmit data or incur charges. This release does not verify their behavior.
- Stop the launcher before moving the bundle. A normal exit requests a graceful shutdown. Closing the terminal abruptly may interrupt outstanding profile writes. Uninstall leaves the profile on disk.
- For a suspected vulnerability, use GitHub private vulnerability reporting if available, or contact the maintainer privately. Share a minimal synthetic reproduction and version identifiers. Do not post secrets or real session exports in issues.
