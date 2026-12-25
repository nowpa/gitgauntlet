# Contributing to GitGauntlet

GitGauntlet is a zero-dependency project (turn a public GitHub repo into a playable browser dungeon); there is
nothing to install.

## Run the tests

```bash
node --test   # Node 20 or 22 (the CI matrix); seed sweeps can
              # take a minute or two on a slow machine
```

Every behaviour change needs a test that locks it in, and a nearby
honest case that must keep working. Note the change under
`## Unreleased` in `CHANGELOG.md`, and keep `README.md` claims in
sync with what the code actually does — no claim without a test or a
runnable example behind it.

## Maintainer releases

Move the `## Unreleased` notes in `CHANGELOG.md` under a heading
in exactly this format (no `v`, no brackets — the release workflow
extracts the section by this heading):

```markdown
## 0.1.1 - YYYY-MM-DD
```

Delete any "Planned as …; not yet tagged or released." line when
you do this, and do not add Play/Verify sections (the workflow
appends them). Sync `CITATION.cff` `version:` and `date-released:`
to the same version and date (the workflow rejects a mismatch),
confirm the tagged commit's CI run is 6/6 success (cancelled does
not count), and update the `Tests:` count from a fresh
`node --test`. Before tagging, verify the heading extracts:

```bash
version=0.1.1
grep -E "^## ${version//./\\.}([[:space:]]|$)" CHANGELOG.md
node --test
```

Then push a matching `vX.Y.Z` tag. The
release workflow re-runs the tests on the exact tagged tree,
packages the zip and its SHA-256 checksum, attests build
provenance for both, and creates the GitHub release. Do not create the
release by hand first.

## Bug reports

Open an issue with the smallest input that reproduces the problem,
the command or steps you ran, and what you expected instead. The
issue templates ask for exactly that. See also
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SECURITY.md](SECURITY.md),
and [SUPPORT.md](SUPPORT.md).

By submitting a contribution you agree to license it under the MIT
License, the same license as this project (inbound = outbound).
