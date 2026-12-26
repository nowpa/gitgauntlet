# Security policy

## Supported versions

Only the latest release is supported. The GitHub Pages build
tracks `main` and may be ahead of that release; reports against it
are welcome but it is not a supported release.

GitGauntlet is zero-dependency. It runs entirely in your browser and only reads the public GitHub REST API; the data it sends to GitHub is the owner/repo you type and the
repo's default-branch name (in api.github.com request URLs), plus
the usual IP address and browser headers any web request carries;
it needs no token. A share link you copy contains the owner/repo
in its URL — that is the point of the link, and embedded page-URL
credentials are stripped from it. A crafted input that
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

## Threat model and data

Assets: none stored. GitGauntlet keeps no accounts, no cookies, no
local storage, and no telemetry; closing the tab deletes its
in-memory state (browser history and any share link you copied
remain, as with any page). Inputs are the repo name you type and GitHub API responses
(issue titles and file paths are treated as untrusted text and are
never injected as markup). The share link contains only the
owner/repo. Cost surface: unauthenticated GitHub API requests from
your IP (4–6 per dungeon, 60/hour anonymous limit). Succession: if
maintenance stops, the repo will be archived with a note here and
in the README rather than left silently stale.
