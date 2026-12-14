# Security policy

The harness edits agent instruction files and registers a local MCP server, so security matters even though it never uses the network at runtime.

**Please report vulnerabilities privately** via GitHub: **Security → Report a vulnerability** on this repository. Do not open a public issue.

Useful to include: what an attacker can do, steps to reproduce, and the harness and T3 Code versions. Please remove personal data (`doctor --report` hides user names and paths).

Supported: the latest release only.

In scope, for example: secrets or email addresses getting into memory, edits outside the marked sections, uninstall leaving changes behind, memory notes being treated as instructions, the installer downloading anything other than the checksum-verified official Node.js.
