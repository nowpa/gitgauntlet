# Changelog

## Unreleased

Planned as 0.1.1; not yet tagged or released.

### Added
- Animated demo GIF (`docs/demo.gif`, 44 frames, 720x620) rendered
  from the game's own core logic by `docs/make_demo_gif.py`, with
  alt text and a not-a-browser-screenshot caption in both READMEs;
  an OpenSSF Scorecard workflow (`.github/workflows/scorecard.yml`,
  SHA-pinned, publishes results) — no score is claimed until its
  first published run completes.
- `ACCESSIBILITY.md` statement and an original
  `docs/social-preview.png` (1280x640).
- Traditional Chinese README (README.zh-TW.md) and a canonical
  .github/labels.yml (17 labels). No-referrer policy, higher
  contrast borders/placeholder, 44px mobile buttons.
- CITATION.cff, security.txt, an accessibility section in the
  README, and links to sibling projects.
- Open Graph/Twitter metadata, a favicon, and footer links to the
  source, releases, and issue tracker.
- Touch: direction buttons repeat while held; a horizontal swipe
  on the board moves sideways (vertical swipes still scroll).
- The share link is shown in a selectable field when the clipboard
  is unavailable. **Reload repo** refetches the current repo;
  **Cancel load** appears while a dungeon is loading.

### Fixed
- Blank (space-only) filenames load as legal files, long display
  text is marked with an ellipsis when truncated, a truncated
  tree reports partial instead of caching as complete, label
  underscores read as spaces for negation, and duplicate distinct
  `?repo=` values (including past the query cap) are rejected
  instead of silently picking one.
- A vanished default branch (tree 404) now retries HEAD instead of
  reporting the repo as not found, and a tree failure aborts the
  optional issues/commits calls instead of spending quota. A tree
  whose only blobs are malformed is a retryable unreadable response,
  not an empty repo. Ghost issues (blank title/labels) and empty
  repo metadata report unknown/partial instead of silent confidence,
  page-2 issue fields use the exact page-1 rules and notes, and the
  API Link header decides whether a second issues page exists.
  Throttle/SAML negation is clause-wise, a primary rate-limit
  message is recognised without headers, an empty rate header no
  longer reads as zero remaining, and the session cache refreshes
  and evicts rename aliases as a pair. A complete issue list
  (all-PR first page, or a second page that finishes it) is no
  longer mislabelled a sampled quest. Invisible/format characters
  are stripped consistently from labels and display text, partial
  file/commit data is labelled in the HUD, board description, and
  clear message, and the demo commit count matches the 30 cap.
- Issue state whitespace/case is normalised on both issue pages
  (a padded "closed" no longer becomes an enemy), page-2 fields are
  checked as strictly as page 1, a non-object `pull_request` or a
  missing state/title/labels reports unknown counts instead of
  silent confidence, SAML/secondary/abuse/cybersecurity negation
  is honoured, and 429/rate-limit wording no longer asserts a
  secondary limit without evidence (waits read as seconds/hours,
  reset times name the local timezone). A sampled quest (truncated
  tree, or more files/issues than the dungeon shows) now says so in
  the HUD, screen-reader description, and clear message; an empty
  repo (size 0, tree 404) is diagnosed as empty, not not-found; a
  bad tree entry or metadata shape no longer marks issue/commit
  counts unknown.
- Pull-request-flooded issue pages now report unknown issue
  counts (and are not cached); artifact display names are unique
  even against real "(2)" filenames; "bug-free"/"anti-bug" style
  labels no longer raise HP; a long query before `repo=` still
  loads; share URLs only keep http/https/file schemes; CSP adds
  `script-src-attr 'none'`; SAML 403s are diagnosed before rate
  limits; clearing with unknown issues is labelled partial;
  embedded share links keep their repo; Restart/demo announce.
- Issue labels like "not a bug" / "non-critical" no longer raise
  enemy HP; oversized share-link parameters are capped; degraded
  loads (unknown issue/commit counts) are no longer cached for the
  session, and a failed second issues page now reports unknown
  counts. The repo field has a visible label and `aria-invalid`
  on bad input; mobile controls are compact so Restart stays in
  view; print and no-JavaScript states hide dead controls.
- Permanent load failures no longer hijack Reload; broken share
  links pasted back are rejected instead of loading the hosting
  repo; degraded loads show unknown issue/commit counts instead
  of fake zeroes.
- Sampling now includes both ends of a huge file/issue list
  (the selected subset changes versus earlier builds).
- Reload retries the repo whose load failed or was cancelled,
  even while another dungeon is loaded. Share links strip
  credentials containing `@` in the password.
- Embedded copies no longer spend visitor quota via Back/Forward
  either; typing the next repo during a load no longer loses the
  keyboard when it finishes; hiding Cancel no longer drops focus.
  Huge repos are sampled across the whole tree, and the
  screen-reader board description names the exit position.
- A failed or cancelled first load can be retried with **Reload
  repo** (it previously had no target while the demo was showing);
  Back/Forward reuses already-loaded dungeons instead of spending
  more API quota; embedded copies no longer auto-load a shared
  repo on the visitor's quota; copying a share link while a repo
  is still loading now says the repo is not verified yet.
- A broken `?repo=` share link now says so instead of silently
  passing the demo off as the shared dungeon; renamed repos load
  under their canonical name (with a note, and archived repos are
  flagged); a failed load no longer destroys a dungeon in
  progress; the demo is playable while a shared repo loads.
- Screen-reader log announces position and what is left, without
  repeating unchanged messages. Keyboard repeat is gated and IME
  composition is ignored; direction buttons survive finger slide
  and second-finger takeover; canvas swipe ignores multi-touch.
- Oversized pastes are rejected instead of freezing the page;
  malformed API branch names and owner/repo values cannot escape
  the API path; bidi/control characters cannot spoof file names.
- Arrows/WASD no longer hijack page scroll: movement acts only
  while the board is focused, a slow load no longer steals focus
  you moved while waiting, and keyboard focus is outlined.
- A pull-request-heavy repo no longer zeroes the enemies; partial
  rate-limit notes say when the limit resets; a submodule-only
  repo is not reported as empty.
- More paste forms parse: Pages URLs (including the user-site
  root), clone commands with trailing flags, credentialed clone
  URLs; more reserved github.com sections are rejected.
- The legend hint wraps on narrow screens instead of overflowing.

### Changed
- Share links strip credentials embedded in the page URL.
- Re-submitting the loading repo is a no-op; superseded or
  cancelled loads abort instead of burning rate limit, and
  Restart cancels a pending load. Ghost API objects (issues
  without a number, commits without a SHA) are ignored.

Tests: 68.

## 0.1.0 - 2026-12-25

First release. Play online at https://nowpa.github.io/gitgauntlet/
or open the single `index.html` locally.

- Repository infrastructure: code of conduct and support guide,
  CodeQL, immutable releases, protected release tags, selected
  GitHub-owned actions with full-SHA pinning required, and CI that
  runs once per pull request instead of duplicating push and
  pull-request runs.

- Accessibility: the board's screen-reader label now describes your
  position, neighbouring tiles, and what is left; walls meet 3:1
  contrast; the exit changes glyph (▦ → ▣) when it opens, not just
  colour. Long file paths and issue titles wrap instead of breaking
  the layout on narrow screens.
- Fixed a rare soft-lock (~0.005% of seeds): a small quest in a
  boxed-in spawn could leave no legal exit tile; generation now
  carves another wall and re-places instead of sealing the dungeon.
  More paste forms parse (ssh ports, `git clone --depth 1 <url>
  <dir>`, Markdown titles, trailing sentence punctuation); more
  reserved github.com sections are rejected up front. Malformed API
  shapes (non-string branch, empty paths, phantom issues) degrade
  instead of throwing or inventing enemies; bidi/control characters
  are stripped from issue titles and file paths. Tests: 31.

- Fixed soft-locked dungeons: the locked exit could seal the only
  passage to a quest tile (~0.6% of seeds), making the dungeon
  mathematically unwinnable despite the claim. Exit placement now
  requires every artifact reachable and every enemy attackable
  without stepping on the locked exit (800-seed sweep test).
- Default branches containing `/` (e.g. `release/1.0`) keep their
  slashes in the tree URL. More paste forms parse (ssh/git URLs,
  clone commands, Markdown links, api/raw/Pages URLs, full-width
  slash); reserved github.com sections are rejected up front.
- Malformed API data degrades instead of throwing; label HP uses
  word boundaries (`type: bug` counts, `insecurity` does not);
  truncated-tree empty results say "too large", not "no files".
- Restart button (same seed, no API call), single aria-live region.
  Tests: 27.

- Honesty pass: "any public GitHub repository" (private/empty repos
  fall back to the demo), the deterministic claim now says wall
  layout (contents reflect the repo at load time), and the layout
  seed is case-insensitive like GitHub names. README gained an
  honest comparison table and fuller known limitations.

- Dungeons are now winnable in combat, not just layout: a quiet repo
  (attack 1) with 8 open issues dealt 8 counter-hits against 5 hearts
  plus at most 3 artifact heals, so it was mathematically unwinnable
  despite the README's "winnable by construction". Hearts now scale
  past the total counter-hit damage (already-winnable dungeons keep
  5), and the HUD shows large heart counts as `♥×N`.
- Tests: 22 (added combat-math cases for the hardest combinations).

- First-contact fixes: pasting a GitHub URL from inside a repo (an
  issue, file, or pull-request page, with or without the scheme) now
  loads that repo instead of being rejected by a message that told you
  to paste a GitHub URL; look-alike hosts and reserved github.com
  sections still do not parse. Share links copied from a locally opened
  `index.html` no longer start with `null` (the `file://` origin), and
  the status line says when a link points at a local file. Updating
  `?repo=` can no longer throw a loaded dungeon back to the demo on
  browsers that reject `replaceState` for local files. Movement keys no
  longer hijack Ctrl/Cmd/Alt shortcuts, and the board no longer steals
  focus (and scroll position) on first load.
- Tests: 21 (added first-contact paste, share-URL, and shortcut cases).

- Loading degrades gracefully instead of all-or-nothing: a repo with
  issues disabled (410) or a failing commits call still builds its
  dungeon, with a note saying what is missing. When the repo itself
  cannot load, the status line now says why and what to do — rate
  limit (with reset time), not found/private, empty, offline, or
  timed out (requests time out after 10s instead of hanging on
  "Loading…") — instead of a bare "GitHub API 403". A slower earlier
  load can no longer overwrite a newer dungeon or the demo.
- Tests: 18 (added fake-GitHub load tests: partial degradation,
  empty/not-found failure, error-message classification).
- Fixed unwinnable dungeons: random walls could box the spawn into a
  few tiles (about 1 in 300 repo names), leaving artifacts and enemies
  unplaced. Generation now carves interior walls until everything fits
  on reachable tiles, as the README always claimed.
- Non-cardinal moves (diagonal, zero, multi-tile) are ignored by the
  game core.
- Tests: 14 (added a 500-name seed sweep, empty/malformed repo data,
  non-cardinal moves, and a solver that plays the demo dungeon to a
  win). README gained an honest Known limitations section.

- Initial MVP: single-file `index.html` that turns a public GitHub repo
  into a playable dungeon via the REST API — files are artifacts, open
  issues are enemies, recent commits set attack power; deterministic
  seeded map, `?repo=` share links, built-in demo repo fallback when
  the API is unreachable or rate-limited. 10 tests.
