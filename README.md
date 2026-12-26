# GitGauntlet

[![CI](https://github.com/nowpa/gitgauntlet/actions/workflows/ci.yml/badge.svg)](https://github.com/nowpa/gitgauntlet/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/nowpa/gitgauntlet)](https://github.com/nowpa/gitgauntlet/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/nowpa/gitgauntlet/badge)](https://scorecard.dev/viewer/?uri=github.com/nowpa/gitgauntlet)

**Turn a public GitHub repository into a playable dungeon.**

(Empty, private, submodule-only, or too-large-to-map repos fall
back to the built-in demo on first load — a dungeon already in
progress is kept — with the status line saying why.)

Enter `owner/repo` and GitGauntlet builds a dungeon from the real repo:
files become artifacts to recover (sampled to at most 12), open issues
become enemies to close (sampled to at most 8), and whether the
latest 30 valid commits (duplicate SHAs counted once) fill the
first API page is your attack power.
Collect every artifact in the dungeon, close every sampled issue,
then escape through the exit.

One HTML file. No build step, no account, no dependencies.

**▶ Play now: https://nowpa.github.io/gitgauntlet/** — or share a
dungeon directly: https://nowpa.github.io/gitgauntlet/?repo=torvalds%2Flinux
(Pages tracks the latest `main` build, which may include unreleased
changes ahead of the latest tagged release.)

![Animated rendered illustration of the built-in demo dungeon being
cleared: @ (you) collects ◆ file artifacts, fights ✕ open issues,
then escapes through the exit once it opens](docs/demo.gif)

*Rendered animation, not a browser screenshot: the frames are drawn
from the game's own core logic (`buildWorld`/`demoData`/`move` in
`index.html`, driven by `docs/make_demo_gif.py`), and the HUD is
simplified — the real page also shows the repo form, direction
buttons, and log, and the exit glyph changes ▦ → ▣ when it opens.
A still of the starting board is [docs/demo.png](docs/demo.png),
with the same rendered-illustration status.*

## Play in 10 seconds

Online (above), or locally:

```bash
git clone https://github.com/nowpa/gitgauntlet.git
cd gitgauntlet
open index.html        # macOS; Linux: xdg-open index.html, Windows: start index.html
                       # or: python3 -m http.server, then visit localhost:8000
```

A built-in demo repo loads immediately. Type a public repo
(e.g. `torvalds/linux`) — or paste a GitHub URL for it, including an
issue, file, or pull-request page inside the repo — and press
**Enter dungeon**.

- Click the board, then move with arrow keys / WASD (arrows keep
  scrolling the page everywhere else). On touch, hold a direction
  button to keep moving, or swipe the board sideways.
- Walk into an enemy to attack it. Surviving enemies fight back.
- Issues whose labels contain the word `bug`, `security`, or
  `critical` have more HP (2 base, up to 4).
  A busy commit history hits harder.
- **Copy share link** gives a URL like `index.html?repo=owner%2Frepo`
  that drops the next player into the same dungeon — the wall layout
  is seeded by the repo name (case-insensitively, like GitHub
  itself), so the same repo at the same artifact/enemy counts gives the same
  walls; if the repo has grown or shrunk a lot since, a wall or two
  may be carved differently so everything still fits, and the
  artifacts and enemies always reflect the repo as it is when the
  link is opened. If the repo was renamed, the canonical new name
  is used — which reseeds the layout, so a pre-rename link opens
  the same repo but not the identical walls.

## How it works

The page reads the public GitHub REST API from your browser
(file tree, open issues, recent commits) and maps it onto a seeded
grid: the same repo name generates the same wall layout for the same
quest size (artifacts and enemies reflect the repo's current files
and issues; if a repo grows or shrinks a lot between visits, a wall
or two may be carved differently so everything still fits). Huge repos are
sampled down to 12 artifacts and 8 enemies, and everything is placed
on tiles reachable from spawn — if the random walls would box the
spawn in, interior walls are carved away until everything fits — and
your hearts scale past the total damage the enemies can deal back, so
every dungeon is winnable by construction, in combat as well as layout
(the test suite sweeps hundreds of repo names, checks the combat math
on the hardest combinations, and plays the demo dungeon to a win). The
repo metadata and file tree are essential; issues and commits are
not: if issues are disabled or the commits call fails, the dungeon
still loads and a note says what is missing. If the repo itself
cannot load — not found, private, empty, too large to map from a
truncated tree, rate-limited, offline, timed out — the demo repo
loads instead and the status line
says which it was and what to do (including when the rate limit
resets).

The game logic is a pure, DOM-free core inside `index.html`;
the test suite extracts and runs it directly:

```bash
node --test   # Node 20 or 22
```

## Known limitations

Honest list, not fine print:

- Public repos only, read unauthenticated from your browser: GitHub's
  60-requests/hour anonymous rate limit applies (each dungeon costs
  4 requests, 5 when a second issues page is needed (6 if the
  reported default branch has vanished and HEAD is retried) — so
  about 10–15 dungeons an hour; failed and partial requests count too),
  and private repos fall back to the demo on first load (a dungeon
  in progress is kept instead). The status
  line shows when the limit resets. No token support yet.
- Open issues are read from the first API page (100, plus a second
  page — per the API's Link header — if pull requests crowd out
  the enemies) and recent commits
  from the first page (30); only the default branch's file tree is
  read, and huge file trees come back truncated from the API —
  the dungeon is a sampled sketch of the repo, not the whole thing.
  Pull requests are excluded from the enemy list.
- Attack power is just "the default branch's latest 30 valid commits
  (duplicate SHAs counted once) fill the first API page, so you hit
  for 2 instead of 1" — it does not
  check how recent those commits actually are. Files are sampled
  evenly from the sorted tree (huge trees are stride-sampled first)
  and issues evenly from the fetched page(s),
  not "the newest 8".
- Hearts scale up on issue-heavy repos so no dungeon is
  mathematically unwinnable — the flip side is that combat has no
  real risk of losing; the challenge is exploring, not surviving.
  There is no difficulty setting, save game, or score persistence.
  Refreshing reloads the repo from the API; **Restart dungeon**
  replays the same seed without another API call.
- Opening `index.html` as a local file works fully, but a share link
  copied there points at your local file; host the page (e.g. GitHub
  Pages) to share dungeons with other people. Share links strip any
  credentials embedded in the page URL, and the link also appears in
  a selectable field if the clipboard is unavailable.
- The board is a fixed 20×15 grid drawn with text glyphs on canvas.
  Touch: direction buttons repeat while held and a horizontal swipe
  on the board moves sideways; there is no vertical swipe (that
  scrolls the page) and no sound. The
  board's screen-reader label describes your position, the four
  neighbouring tiles, and what is left, and the log narrates events,
  but there is no full-board narration. **Restart dungeon** replays
  the same seed without another API call; an enemy's title is shown when you
  close it (before that, the board label gives its number and HP),
  and XP is a score, not a progression system.
  A 2022-or-newer browser is required (roughly Safari 15.4+,
  Chrome 93+, Firefox 105+, estimated from the features used and
  not tested on old browsers); the anonymous rate limit is per IP,
  so shared networks (office/school NAT) exhaust it faster.

## How it compares

"Repo as dungeon" has company — selected comparisons
(checked 2026-12-26):

| | GitGauntlet | [gh-dungeons](https://github.com/leereilly/gh-dungeons) | Browser hackathon builds (e.g. [GitDungeon](https://devpost.com/software/gitdungeon), [Merge & Monsters](https://devpost.com/software/merge-monsters)) |
|---|---|---|---|
| Play it | One HTML file, no install, no account, no key | `gh extension install leereilly/gh-dungeons`, runs in a local clone | Devpost project pages; GitDungeon says 100% client-side, no backend or API keys (a live hosted page was not verified here) |
| Dungeon from | Public repo's files (artifacts) + open issues (enemies) + commit count (attack) | Local repo; seed from repo identity, HEAD commit, and source-file hashes; 5 BSP floors, fog of war, optional permadeath | GitDungeon: commit history (or pasted local `git log`) with risk scoring. Merge & Monsters: commits and merged PRs for XP, open issues as monsters; per its Devpost page it uses ETag conditional requests and local state snapshots against rate limits (not independently verified here) |
| Private repos | No (demo fallback) | Yes (local) | Not checked |
| Depth | 1 floor, 20×15, text glyphs, no sound/save | Deeper roguelike | Deeper presentation; GitDungeon adds click-to-walk BFS pathfinding, a D-pad, sound, and report export |
| Share link | `?repo=owner/repo`, layout seeded by repo name (same artifact/enemy counts, same walls) | No | Not checked |
| Winnable | Guaranteed by construction (layout + combat math, test-swept) | Roguelike rules | Not checked |

Also in this space: [repo-dungeon](https://github.com/samvermaaa/repo-dungeon)
(samvermaaa, 0 stars when checked 2026-12-26; pixel-art dungeon run
locally with `npx`, biggest file is the boss, TODO/FIXME notes are
wisps to collect, and winning gives a shareable picture plus a real
to-do list with files and line numbers; a browser demo of its own
repo is linked from its README) and [gitquest](https://github.com/Saber5656/gitquest)
(Saber5656, 0 stars when checked 2026-12-26; commits earn XP, dead code becomes monsters).
GitDungeon lists OAuth/PAT private-repo support as a future item, not
shipped. Also: [Codebase Dungeon](https://github.com/aimadetools/codebase-dungeon)
(aimadetools, 0 stars when checked 2026-12-26, no README or
description on the repo itself, so the following is per its [dev.to write-up](https://dev.to/ai_made_tools/i-turned-any-github-repo-into-a-playable-dungeon-gemma-4-finds-real-bugs-and-turns-them-into-314k)) has an AI model read the source and turn real bugs
into a text adventure with a code-review report (not independently
verified here) — deeper analysis,
but it is built on an AI model reading the source, where
GitGauntlet is one dependency-free file with no model or key.

Closest direct neighbours, checked 2026-12-26:
[gitcrawl](https://github.com/0xOrionVega/gitcrawl) (6 stars) also
lets you paste a public repo and play it as a dungeon in the
browser, and goes much deeper — folders as rooms, biggest file as
boss, TODO goblins, a loot report with a health score, share card,
versus/daily modes, and private repos via a local CLI or a
read-only GitHub App; it is a hosted server (with caching) plus
apps, where GitGauntlet is one static file with no server.
[Repos & Dungeons](https://github.com/dbl8005/repos-and-dungeons)
(15 stars) is a local pixel dungeon that visualises a Claude Code
session exploring your repo (folders as rooms, fog for unread
code, failing tests as monsters) rather than a game you play
against the repo yourself. For scale, gh-dungeons (90 stars) is
the ceiling in this niche; repo-dungeon, gitquest, and
Codebase Dungeon were at 0 stars when checked.

GitGauntlet's niche is the combination: one HTML file, no server,
a repo-name-seeded `?repo=` share link, files-plus-issues mapping,
and a dungeon guaranteed winnable by construction. GitDungeon is
also client-side with no key and goes deeper on commit forensics,
sound, and reports; gh-dungeons is the bigger roguelike;
gitcrawl is the fuller browser game.

## Accessibility

Keyboard play (board-focused arrows/WASD), visible focus outlines,
a screen-reader board description plus a live log with position and
remaining counts, touch buttons with hold-to-repeat, and a
horizontal swipe. Known gaps: no full-board narration, and the
canvas glyphs are the only visual representation. This statement is
based on the markup and test suite; real screen-reader, touch-device,
and print verification has not been done yet and is not claimed.

## Roadmap

Ideas, not commitments — no dates, and any of these may never ship:

- Boss fight from the oldest open issue
- Difficulty from repo size / issue count
- Screenshot card for sharing a cleared dungeon

## License

MIT — see [LICENSE](LICENSE). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md);
support: [SUPPORT.md](SUPPORT.md); code of conduct:
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md); security:
[SECURITY.md](SECURITY.md); changes: [CHANGELOG.md](CHANGELOG.md).

GitGauntlet is not affiliated with GitHub, Git, or Atari's Gauntlet.
Built with AI assistance; claims above are backed by the test
suite or a linked source where practical. No telemetry, no
analytics, no tracking: the game's own fetches go only to
api.github.com for the repo you type.

繁體中文：[README.zh-TW.md](README.zh-TW.md)

More by [nowpa](https://github.com/nowpa):
[CapOrClean](https://github.com/nowpa/cap-or-clean) ·
[TriggerKiln](https://github.com/nowpa/triggerkiln) ·
[RepoFresco](https://github.com/nowpa/repofresco) ·
[GridGumshoe](https://github.com/nowpa/gridgumshoe).

OpenSSF Scorecard runs from `.github/workflows/scorecard.yml`
(pushes to `main`, weekly, branch-protection-rule changes,
SHA-pinned) and publishes its results; the badge above is the
live published score, not a self-assessment. There is no GitHub
Action to list on the Marketplace — this is a pure-frontend game
distributed via GitHub Pages and the release zip — so Marketplace
listing is not applicable, recorded here rather than stuffed in.
