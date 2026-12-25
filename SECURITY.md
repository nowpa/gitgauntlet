# Security policy

## Supported versions

Only the latest release is supported.

GitGauntlet is zero-dependency. It runs entirely in your browser and only reads the public GitHub REST API; the only data it sends to GitHub is the owner/repo you type
(to api.github.com); it needs no token. A crafted input that
crashes it, hangs it, or injects markup/script into its output is a
security bug, not just a bug.

## Reporting a vulnerability

Please report privately through GitHub's private vulnerability
reporting: the **Security** tab of this repository, then
**Report a vulnerability**. Do not open a public issue with the
details. If that option is unavailable, open a public issue with the
[support question template](https://github.com/nowpa/gitgauntlet/issues/new?template=question.yml)
that only asks for a private channel, without any details of the
flaw. Code of conduct reports are not vulnerabilities: see
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). General help:
[SUPPORT.md](SUPPORT.md).

Include the smallest input that reproduces the problem and what you
expected instead. There is no bounty program.
