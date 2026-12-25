# Contributing to GitGauntlet

GitGauntlet is a zero-dependency project (turn a public GitHub repo into a playable browser dungeon); there is
nothing to install.

## Run the tests

```bash
node --test
```

Every behaviour change needs a test that locks it in, and a nearby
honest case that must keep working. Note the change under
`## Unreleased` in `CHANGELOG.md`, and keep `README.md` claims in
sync with what the code actually does — no claim without a test or a
runnable example behind it.

## Bug reports

Open an issue with the smallest input that reproduces the problem,
the command or steps you ran, and what you expected instead. The
issue templates ask for exactly that.

By submitting a contribution you agree to license it under the MIT
License, the same license as this project (inbound = outbound).
