// Run: node --test
// Extracts the pure core from index.html so the single-file game stays testable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const coreSrc = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const sandbox = { URL, URLSearchParams, AbortController,
                  module: { exports: {} } };
vm.runInNewContext(coreSrc, sandbox);
const Core = sandbox.module.exports;
const plain = v => JSON.parse(JSON.stringify(v)); // vm-realm objects -> plain

test("parseRepoInput accepts owner/repo, URLs, ssh, .git", () => {
  assert.deepEqual(plain(Core.parseRepoInput("torvalds/linux")), { owner: "torvalds", repo: "linux" });
  assert.deepEqual(plain(Core.parseRepoInput("https://github.com/facebook/react.git")),
    { owner: "facebook", repo: "react" });
  assert.deepEqual(plain(Core.parseRepoInput("git@github.com:vuejs/core.git")),
    { owner: "vuejs", repo: "core" });
  // A URL from inside the repo still names the repo (first-contact paste).
  assert.deepEqual(plain(Core.parseRepoInput(" https://github.com/a/b/tree/main ")),
    { owner: "a", repo: "b" });
});

test("first-contact pastes parse; look-alike hosts and reserved sections do not", () => {
  // Regression (pre-release preview): the error message said "paste its
  // GitHub URL", yet the URLs people actually copy — an issue, a file, a
  // PR, or the address bar without the scheme — were all rejected.
  for (const input of [
    "github.com/torvalds/linux", "www.github.com/torvalds/linux",
    "https://github.com/torvalds/linux/issues/123",
    "https://github.com/torvalds/linux/pull/9/files?diff=split#r1",
    "https://github.com/torvalds/linux/blob/master/README.md",
    "torvalds / linux",
  ]) assert.deepEqual(plain(Core.parseRepoInput(input)),
       { owner: "torvalds", repo: "linux" }, input);
  for (const bad of [
    "https://github.com.evil.com/a/b", "https://evil.com/github.com/a/b",
    "git@evil.com:a/b.git", "https://github.com/settings/profile",
    "https://github.com/topics/javascript", "https://github.com/onlyowner",
    "a--b/c", "a".repeat(40) + "/b", "a/" + "b".repeat(101),
  ]) assert.equal(Core.parseRepoInput(bad), null, bad);
});

test("shareUrl works from a local file and re-sharing replaces the old repo", () => {
  // Regression: location.origin is "null" on file:// (the README's first
  // instruction), so copied links read "null/Users/.../index.html?repo=…".
  assert.equal(Core.shareUrl("file:///Users/x/gitgauntlet/index.html", "a", "b"),
    "file:///Users/x/gitgauntlet/index.html?repo=a%2Fb");
  assert.equal(Core.shareUrl("https://example.com/g/?repo=old%2Fx#top", "a", "b"),
    "https://example.com/g/?repo=a%2Fb");
  assert.equal(Core.shareUrl("https://example.com/g/?repo=a%2Fb"),
    "https://example.com/g/"); // clearing back to the demo
});

test("movement keys do not hijack browser shortcuts", () => {
  assert.deepEqual(plain(Core.keyMove("ArrowLeft", {})), [-1, 0]);
  assert.deepEqual(plain(Core.keyMove("W", { shiftKey: true })), [0, -1]);
  for (const mods of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
    assert.equal(Core.keyMove("a", mods), null);       // Ctrl/Cmd+A: select all
    assert.equal(Core.keyMove("ArrowLeft", mods), null); // Alt+Arrow: back
  }
  assert.equal(Core.keyMove("q", {}), null);
});

test("parseRepoInput rejects junk", () => {
  for (const bad of ["", "  ", "justone", "a/b/c", "../etc", "a/..", null, 42])
    assert.equal(Core.parseRepoInput(bad), null, JSON.stringify(bad));
});

test("share link round-trips through the URL query", () => {
  assert.deepEqual(plain(Core.repoFromSearch(Core.shareQuery("a-b", "c.d"))),
    { owner: "a-b", repo: "c.d" });
  assert.equal(Core.repoFromSearch(""), null);
  assert.equal(Core.repoFromSearch("?repo=nope"), null);
});

test("buildWorld is deterministic for the same repo", () => {
  const a = Core.buildWorld(Core.demoData());
  const b = Core.buildWorld(Core.demoData());
  assert.deepEqual(plain(a), plain(b));
});

test("buildWorld caps artifacts/enemies and keeps them off walls", () => {
  const files = Array.from({ length: 5000 }, (_, i) => "src/f" + i + ".js");
  const issues = Array.from({ length: 100 }, (_, i) => ({ number: i, title: "t" + i, labels: [] }));
  const w = Core.buildWorld({ name: "big/repo", files, issues, commits: 3 });
  assert.equal(w.artifacts.length, Core.MAX_FILES);
  assert.equal(w.enemies.length, Core.MAX_ENEMIES);
  const walls = new Set(w.walls);
  for (const t of [...w.artifacts, ...w.enemies, w.exit, w.player])
    assert.ok(!walls.has(t.x + "," + t.y), "tile inside a wall");
  const occupied = [...w.artifacts, ...w.enemies].map(t => t.x + "," + t.y);
  assert.equal(new Set(occupied).size, occupied.length, "tiles overlap");
});

test("every artifact, enemy and the exit are reachable from spawn", () => {
  for (const name of ["a/b", "torvalds/linux", "x/y", "demo/gauntlet-keep"]) {
    const w = Core.buildWorld({ ...Core.demoData(), name });
    const walls = new Set(w.walls), seen = new Set(["1,1"]), q = [{ x: 1, y: 1 }];
    while (q.length) {
      const c = q.pop();
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const k = (c.x + dx) + "," + (c.y + dy);
        if (!walls.has(k) && !seen.has(k)) { seen.add(k); q.push({ x: c.x + dx, y: c.y + dy }); }
      }
    }
    for (const t of [...w.artifacts, ...w.enemies, w.exit])
      assert.ok(seen.has(t.x + "," + t.y), name + ": unreachable tile");
  }
});

test("enemy HP scales with bug/critical labels; attack scales with commits", () => {
  assert.equal(Core.enemyHp({ labels: [] }), 2);
  assert.equal(Core.enemyHp({ labels: [{ name: "Bug" }] }), 3);
  assert.equal(Core.enemyHp({ labels: ["bug", "security"] }), 4);
  assert.equal(Core.buildWorld({ ...Core.demoData(), commits: 0 }).attack, 1);
  assert.equal(Core.buildWorld({ ...Core.demoData(), commits: 30 }).attack, 2);
});

function bareWorld() {
  const w = Core.buildWorld(Core.demoData());
  w.walls = []; w.artifacts = [{ path: "a.js", x: 2, y: 1, taken: false }];
  w.enemies = [{ number: 1, title: "bug", hp: 2, maxHp: 2, x: 1, y: 2, alive: true }];
  w.exit = { x: 3, y: 1 }; w.player = { x: 1, y: 1 }; w.attack = 1; w.hearts = 5;
  return w;
}

test("move collects artifacts, fights enemies, locks the exit until quest done", () => {
  let s = bareWorld();
  s = Core.move(s, 1, 0);                       // onto artifact
  assert.equal(s.artifacts[0].taken, true);
  assert.equal(s.xp, 10);
  s = Core.move(s, 1, 0);                       // exit, but enemy still alive
  assert.equal(s.status, "playing");
  assert.deepEqual(plain(s.player), { x: 2, y: 1 });   // blocked
  s = Core.move(s, -1, 0); s = Core.move(s, 0, 1);  // attack: enemy survives, heart lost
  assert.equal(s.enemies[0].hp, 1);
  assert.equal(s.hearts, 4);
  assert.deepEqual(plain(s.player), { x: 1, y: 1 });
  s = Core.move(s, 0, 1);                       // killing blow: step onto tile
  assert.equal(s.enemies[0].alive, false);
  assert.equal(s.xp, 35);
  s.player = { x: 2, y: 1 };
  s = Core.move(s, 1, 0);                       // exit now open
  assert.equal(s.status, "won");
  assert.equal(s.xp, 85);
});

test("walls block, losing all hearts ends the game, finished games ignore moves", () => {
  let s = bareWorld();
  s.walls = ["2,1"];
  s = Core.move(s, 1, 0);
  assert.deepEqual(plain(s.player), { x: 1, y: 1 });
  s.hearts = 1;
  s = Core.move(s, 0, 1);                       // enemy retaliates for the last heart
  assert.equal(s.status, "lost");
  const after = Core.move(s, 1, 0);
  assert.deepEqual(plain(after.player), plain(s.player));
});

test("demo data builds a playable world with no network", () => {
  const w = Core.buildWorld(Core.demoData());
  assert.ok(w.artifacts.length > 0 && w.enemies.length > 0);
  assert.equal(w.status, "playing");
});

test("no repo name generates a boxed-in, unwinnable dungeon (seed sweep)", () => {
  // Regression: random walls could seal the spawn into 3 tiles, leaving
  // artifacts/enemies with undefined coordinates (found at owner328/repo328,
  // 11 of 3000 names). Carving must make every seed place everything.
  const names = ["owner328/repo328", "owner385/repo385", "owner1463/repo1463"];
  for (let i = 0; i < 500; i++) names.push("owner" + i + "/repo" + i);
  for (const name of names) {
    const w = Core.buildWorld({ ...Core.demoData(), name });
    const walls = new Set(w.walls), seen = new Set(["1,1"]), q = [{ x: 1, y: 1 }];
    while (q.length) {
      const c = q.pop();
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const k = (c.x + dx) + "," + (c.y + dy);
        if (!walls.has(k) && !seen.has(k)) { seen.add(k); q.push({ x: c.x + dx, y: c.y + dy }); }
      }
    }
    const tiles = [...w.artifacts, ...w.enemies, w.exit];
    for (const t of tiles) {
      assert.ok(Number.isInteger(t.x) && Number.isInteger(t.y), name + ": unplaced tile");
      assert.ok(seen.has(t.x + "," + t.y), name + ": unreachable tile");
    }
    const occupied = tiles.map(t => t.x + "," + t.y);
    assert.equal(new Set(occupied).size, occupied.length, name + ": tiles overlap");
  }
});

test("empty and malformed repo data still builds a sane world", () => {
  const empty = Core.buildWorld({ name: "a/b", files: [], issues: [], commits: 0 });
  assert.equal(empty.artifacts.length, 0);
  assert.equal(empty.enemies.length, 0);
  assert.ok(Core.questDone(empty));            // nothing to do: exit is open
  const bare = Core.buildWorld({ name: "a/b" });   // fields missing entirely
  assert.deepEqual([bare.artifacts.length, bare.enemies.length, bare.commits, bare.attack],
    [0, 0, 0, 1]);
  assert.equal(Core.buildWorld({ name: "a/b", files: [], issues: [], commits: -5 }).commits, 0);
  const dup = Core.buildWorld({ name: "a/b", files: ["x.js", "x.js", "y.js"],
    issues: [{ number: 1 }], commits: 0 });          // duplicate file, bare issue
  assert.equal(dup.artifacts.length, 2);
  assert.equal(dup.enemies[0].title, "untitled issue");
  assert.equal(dup.enemies[0].hp, 2);
});

test("non-cardinal moves are ignored", () => {
  const w = Core.buildWorld(Core.demoData());
  for (const [dx, dy] of [[0, 0], [1, 1], [2, 0], [0, -3]])
    assert.deepEqual(plain(Core.move(w, dx, dy).player), { x: 1, y: 1 });
});

function fakeGitHub(routes) {
  return async url => {
    for (const [needle, reply] of Object.entries(routes))
      if (url.includes(needle)) {
        if (reply instanceof Error) throw reply;
        return reply;
      }
    throw new Error("unexpected URL " + url);
  };
}
const httpError = (status, extra = {}) =>
  Object.assign(new Error("GitHub API " + status), { status }, extra);
const okRoutes = {
  "/git/trees/": { truncated: false, tree: [
    { type: "blob", path: "README.md" }, { type: "tree", path: "src" },
    { type: "blob", path: "src/main.js" } ] },
  "/issues": [ { number: 1, state: "open", title: "bug", labels: [] },
               { number: 2, state: "open", title: "a PR", labels: [],
                 pull_request: {url:"x"} } ],
  "/commits": [{sha:"aaaaaaa"}, {sha:"bbbbbbb"}, {sha:"ccccccc"}],
  "api.github.com/repos/a/b": { default_branch: "main", full_name: "a/b" },
};

test("loadRepoData builds dungeon data and filters out pull requests", async () => {
  const { data, notes } = await Core.loadRepoData("a", "b", fakeGitHub(okRoutes));
  assert.deepEqual(plain(data.files), ["README.md", "src/main.js"]);
  assert.deepEqual(plain(data.issues.map(i => i.number)), [1]);
  assert.equal(data.commits, 3);
  assert.deepEqual(plain(notes), []);
});

test("issues disabled or commits failing degrade instead of losing the dungeon", async () => {
  // Regression: one failed call used to reject the whole load and dump
  // the player into the demo, even when the repo itself loaded fine.
  const { data, notes } = await Core.loadRepoData("a", "b", fakeGitHub({
    ...okRoutes, "/issues": httpError(410), "/commits": httpError(500),
  }));
  assert.equal(data.files.length, 2);
  assert.deepEqual(plain(data.issues), []);
  assert.equal(data.commits, 0);
  assert.match(notes.join(" "), /Issues are disabled/);
  assert.match(notes.join(" "), /attack power is at its base/);
  const generic = await Core.loadRepoData("a", "b", fakeGitHub({
    ...okRoutes, "/issues": httpError(403, { rateLimitRemaining: 0 }),
  }));
  assert.match(generic.notes.join(" "), /could not be loaded/);
});

test("loadRepoData still fails loudly when the repo itself cannot load", async () => {
  await assert.rejects(
    Core.loadRepoData("a", "b", fakeGitHub({ "repos/a/b": httpError(404) })),
    err => err.status === 404);
  await assert.rejects(
    Core.loadRepoData("a", "b", fakeGitHub({
      ...okRoutes, "/git/trees/": { truncated: false, tree: [] } })),
    err => err.kind === "empty");
});

test("describeLoadError tells the player what to do, not just a status code", () => {
  const reset = Math.floor(Date.now() / 1000) + 1800;
  assert.match(Core.describeLoadError(
    httpError(403, { rateLimitRemaining: 0, rateLimitReset: reset }), "a", "b"),
    /rate limit is used up.*resets around/);
  assert.match(Core.describeLoadError(
    httpError(429, { retryAfter: 120 }), "a", "b"), /rate limit.*2 minute/);
  assert.match(Core.describeLoadError(httpError(403), "a", "b"), /private/);
  assert.match(Core.describeLoadError(httpError(404), "a", "b"),
    /a\/b was not found.*private/);
  assert.match(Core.describeLoadError(httpError(409), "a", "b"), /looks empty/);
  assert.match(Core.describeLoadError(httpError(503), "a", "b"), /error \(503\)/);
  assert.match(Core.describeLoadError(
    Object.assign(new Error("aborted"), { name: "AbortError" }), "a", "b"),
    /timed out/);
  assert.match(Core.describeLoadError(new TypeError("Failed to fetch"), "a", "b"),
    /offline/);
});

test("combat math cannot make a dungeon unwinnable", () => {
  // Regression (pre-release preview): reachable placement was treated as
  // "winnable by construction", but a quiet repo (attack 1) with 8 open
  // issues deals 8 counter-hits against 5 hearts + at most 3 artifact
  // heals — the 8th counter-hit kills you before the killing blow, in
  // any play order. Hearts must scale past total counter-hit damage.
  const counterHits = w => w.enemies.reduce(
    (sum, e) => sum + Math.max(0, Math.ceil(e.hp / w.attack) - 1), 0);
  const quiet = Core.buildWorld({ name: "a/b", commits: 0,
    files: Array.from({ length: 12 }, (_, i) => "f" + i + ".js"),
    issues: Array.from({ length: 8 }, (_, i) =>
      ({ number: i + 1, title: "t", labels: [] })) });
  assert.equal(counterHits(quiet), 8);
  assert.equal(quiet.hearts, 9);
  assert.equal(quiet.maxHearts, 9);
  const brutal = Core.buildWorld({ name: "a/b", commits: 0,
    files: ["only.js"],
    issues: Array.from({ length: 8 }, (_, i) =>
      ({ number: i + 1, title: "t", labels: ["bug", "security"] })) });
  assert.equal(counterHits(brutal), 24);
  assert.equal(brutal.hearts, 25);
  assert.equal(Core.heartsLabel(brutal.hearts), "♥×25");  // HUD stays one line
  assert.equal(Core.heartsLabel(5), "♥♥♥♥♥");
  assert.equal(Core.heartsLabel(0), "");
  // Dungeons that were already winnable keep the original 5 hearts.
  assert.equal(Core.buildWorld(Core.demoData()).hearts, 5);
  for (const commits of [0, 29, 30, 100])
    for (const labels of [[], ["bug"], ["bug", "security"]]) {
      const w = Core.buildWorld({ name: "x/y", commits, files: ["a.js"],
        issues: Array.from({ length: 8 }, (_, i) =>
          ({ number: i + 1, title: "t", labels })) });
      assert.ok(w.hearts > counterHits(w),
        `commits=${commits} labels=${labels}: hearts must outlast counter-hits`);
    }
});

test("the demo dungeon is actually winnable (greedy solver plays it)", () => {
  // BFS to the nearest remaining objective, treating walls, live enemies and
  // the locked exit as blocked; attack an enemy from an adjacent tile.
  let s = Core.buildWorld(Core.demoData());
  const key = (x, y) => x + "," + y;
  function pathTo(targets) {
    const blocked = new Set(s.walls);
    for (const e of s.enemies) if (e.alive) blocked.add(key(e.x, e.y));
    if (!Core.questDone(s)) blocked.add(key(s.exit.x, s.exit.y));
    const prev = new Map([[key(s.player.x, s.player.y), null]]);
    const q = [{ ...s.player }];
    while (q.length) {
      const c = q.shift();
      if (targets.has(key(c.x, c.y)) && !(c.x === s.player.x && c.y === s.player.y)) {
        const steps = [];
        for (let k = key(c.x, c.y); prev.get(k); k = prev.get(k).from) steps.unshift(prev.get(k).step);
        return steps;
      }
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const n = { x: c.x + dx, y: c.y + dy }, k = key(n.x, n.y);
        if (!blocked.has(k) && !prev.has(k)) {
          prev.set(k, { from: key(c.x, c.y), step: [dx, dy] }); q.push(n);
        }
      }
    }
    return null;
  }
  for (let guard = 0; guard < 500 && s.status === "playing"; guard++) {
    if (Core.questDone(s)) {
      const steps = pathTo(new Set([key(s.exit.x, s.exit.y)]));
      assert.ok(steps, "exit unreachable after quest");
      for (const [dx, dy] of steps) s = Core.move(s, dx, dy);
      break;
    }
    // Standing next to a live enemy? Fight it rather than orbiting it
    // (its other neighbouring tiles are also "targets" for the BFS below).
    const foe = s.enemies.find(e => e.alive &&
      Math.abs(e.x - s.player.x) + Math.abs(e.y - s.player.y) === 1);
    if (foe) { s = Core.move(s, foe.x - s.player.x, foe.y - s.player.y); continue; }
    const targets = new Set(s.artifacts.filter(a => !a.taken).map(a => key(a.x, a.y)));
    for (const e of s.enemies) if (e.alive)
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) targets.add(key(e.x + dx, e.y + dy));
    targets.delete(key(s.player.x, s.player.y));
    const steps = pathTo(targets);
    assert.ok(steps, "solver stuck with quest unfinished");
    for (const [dx, dy] of steps) s = Core.move(s, dx, dy);
  }
  assert.equal(s.status, "won");
  assert.ok(s.hearts > 0);
});

test("layout seed is case-insensitive, like GitHub repo names", () => {
  const data = { files: ["a.js", "b.js"], issues: [{ number: 1, title: "x", labels: [] }], commits: 3 };
  const a = Core.buildWorld({ ...data, name: "Torvalds/Linux" });
  const b = Core.buildWorld({ ...data, name: "torvalds/linux" });
  assert.deepEqual([...a.walls].sort(), [...b.walls].sort());
  assert.deepEqual(a.artifacts.map(x => [x.x, x.y]), b.artifacts.map(x => [x.x, x.y]));
});

test("locked exit never seals off a quest tile (seed sweep)", () => {
  for (let n = 0; n < 800; n++) {
    const s = Core.buildWorld({ name: `owner${n}/repo${n}`, commits: 0,
      files: Array.from({length: 12}, (_, j) => "f" + j + ".js"),
      issues: Array.from({length: 8}, (_, j) =>
        ({ number: j + 1, title: "t", labels: ["bug", "security"] })) });
    const walls = new Set(s.walls), seen = new Set(["1,1"]), q = [{x:1,y:1}];
    while (q.length) { const c = q.shift();
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = c.x + dx, ny = c.y + dy, k = nx + "," + ny;
        if (!walls.has(k) && !(nx === s.exit.x && ny === s.exit.y)
            && !seen.has(k)) { seen.add(k); q.push({x:nx,y:ny}); } } }
    assert.ok(s.artifacts.every(a => seen.has(a.x + "," + a.y)), s.name);
    assert.ok(s.enemies.every(e => [[0,0],[1,0],[-1,0],[0,1],[0,-1]]
      .some(([dx,dy]) => seen.has((e.x+dx) + "," + (e.y+dy)))), s.name);
  }
});

test("paste forms strangers actually use parse; reserved sections do not", () => {
  for (const input of ["ssh://git@github.com/owner/repo.git",
      "git://github.com/owner/repo.git", "https://github.com:443/owner/repo",
      "https://api.github.com/repos/owner/repo",
      "https://raw.githubusercontent.com/owner/repo/main/README.md",
      "https://owner.github.io/repo/", "git clone https://github.com/owner/repo",
      "gh repo clone owner/repo", "[repo](https://github.com/owner/repo)",
      '"owner/repo"', "owner／repo"])
    assert.equal(JSON.stringify(Core.parseRepoInput(input)), '{"owner":"owner","repo":"repo"}', input);
  for (const r of ["pulls","issues","dashboard","api","security"])
    assert.equal(Core.parseRepoInput(`https://github.com/${r}/foo`), null, r);
});

test("malformed API data degrades instead of throwing", () => {
  assert.equal(Core.enemyHp({labels: "bug"}), 2);
  assert.equal(Core.enemyHp({labels: [null, {name: "type: bug"}]}), 3);
  assert.equal(Core.enemyHp({labels: ["insecurity"]}), 2);
  const s = Core.buildWorld({name: 42, files: [null, "a.js"], issues: [null], commits: 0});
  assert.equal(s.artifacts.length, 1);
  assert.equal(Core.keyMove("constructor", {}), null);
  const before = Core.buildWorld(Core.demoData());
  assert.equal(JSON.stringify(Core.move(before, 0.5, 0.5).player), JSON.stringify(before.player));
  assert.equal(JSON.stringify(Core.move(before, "1", 0).player), JSON.stringify(before.player));
});

test("slashy default branch keeps its slashes in the tree URL", async () => {
  const urls = [];
  const fetchJson = async url => { urls.push(url);
    if (url.endsWith("/repos/o/r")) return { default_branch: "release/1.0" };
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    return []; };
  await Core.loadRepoData("o", "r", fetchJson);
  assert.ok(urls.some(u => u.includes("/git/trees/release/1.0?recursive=1")), urls.join());
});

test("locked exit never soft-locks a small quest in a boxed spawn", () => {
  // Regression: o84x2/r84y1 (2 files, 1 issue) boxed the spawn into 6
  // tiles where every spare tile was the only passage to a quest tile;
  // the fallback exit sealed the enemy off forever.
  for (const [name, files, issues] of [
    ["o84x2/r84y1", ["f0.js", "f1.js"], [{number:1,title:"t",labels:[]}]],
    ["user532q4/proj532z1", ["a","b","c","d"], [{number:1,title:"t",labels:[]}]],
  ]) {
    const s = Core.buildWorld({ name, commits: 0, files, issues });
    const walls = new Set(s.walls), seen = new Set(["1,1"]), q = [{x:1,y:1}];
    while (q.length) { const c = q.shift();
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const n = {x:c.x+dx, y:c.y+dy}, k = n.x+","+n.y;
        if (!walls.has(k) && k !== s.exit.x+","+s.exit.y && !seen.has(k)) {
          seen.add(k); q.push(n); } } }
    assert.ok(s.artifacts.every(a => seen.has(a.x+","+a.y)), name);
    assert.ok(s.enemies.every(e => [[0,0],[1,0],[-1,0],[0,1],[0,-1]]
      .some(([dx,dy]) => seen.has((e.x+dx)+","+(e.y+dy)))), name);
  }
  // Sweep small quests, the shape the 800-seed max-quest sweep missed.
  for (let i = 0; i < 3000; i++) {
    const s = Core.buildWorld({ name: "o"+i+"x/r"+i+"y", commits: 0,
      files: ["f0.js","f1.js"], issues: [{number:1,title:"t",labels:[]}] });
    const walls = new Set(s.walls), seen = new Set(["1,1"]), q = [{x:1,y:1}];
    while (q.length) { const c = q.shift();
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const n = {x:c.x+dx, y:c.y+dy}, k = n.x+","+n.y;
        if (!walls.has(k) && k !== s.exit.x+","+s.exit.y && !seen.has(k)) {
          seen.add(k); q.push(n); } } }
    assert.ok(s.artifacts.every(a => seen.has(a.x+","+a.y)), "seed "+i);
    assert.ok(s.enemies.every(e => [[0,0],[1,0],[-1,0],[0,1],[0,-1]]
      .some(([dx,dy]) => seen.has((e.x+dx)+","+(e.y+dy)))), "seed "+i);
  }
});

test("clone commands and sentence pastes parse; reserved sections do not", () => {
  for (const input of [
    "ssh://git@github.com:22/owner/repo.git",
    "git@ssh.github.com:owner/repo.git",
    "ssh://git@ssh.github.com:443/owner/repo.git",
    "//github.com/owner/repo",
    "git clone --depth 1 https://github.com/owner/repo.git",
    "git clone https://github.com/owner/repo.git mydir",
    '[repo](https://github.com/owner/repo "title")',
    "github.com/owner/repo.", "owner/repo!",
  ]) assert.deepEqual(plain(Core.parseRepoInput(input)),
       { owner: "owner", repo: "repo" }, input);
  // Dots that are part of the name survive.
  assert.deepEqual(plain(Core.parseRepoInput("owner/repo.js")),
    { owner: "owner", repo: "repo.js" });
  assert.deepEqual(plain(Core.parseRepoInput("owner/.github")),
    { owner: "owner", repo: ".github" });
  for (const bad of ["https://github.com/apps/foo", "https://github.com/blog/hello",
      "https://github.com/join/x", "https://www.github.io/repo/", "owner/..."])
    assert.equal(Core.parseRepoInput(bad), null, bad);
});

test("boardDescription lets a screen reader play", () => {
  const s = Core.buildWorld(Core.demoData());
  const d = Core.boardDescription(s);
  assert.match(d, /column 2, row 2 of 20 by 15/);
  assert.match(d, /North: wall/);
  assert.match(d, /Artifacts left 12, issues left 4/);
});

test("malformed API shapes degrade instead of throwing or phantom data", async () => {
  const fetchJson = async url => {
    if (url.endsWith("/repos/o/r")) return { default_branch: 123 };
    if (url.includes("/git/trees/")) return { tree: [
      {type:"blob",path:""}, {type:"blob",path:"a.js"}] };
    if (url.includes("/issues")) return [[], {number:1,title:{},labels:[]}];
    return [null, null];
  };
  const { data } = await Core.loadRepoData("o", "r", fetchJson);
  assert.deepEqual(plain(data.files), ["a.js"]);
  assert.equal(data.issues.length, 1);
  assert.equal(data.commits, 0);
  const s = Core.buildWorld({ name: "o/r", files: ["a\u202e.js"],
    issues: [{number:1, title:"x\u202ey", labels:[]}], commits: 0 });
  assert.equal(s.artifacts[0].path, "a.js");
  assert.equal(s.enemies[0].title, "xy");
  // retryAfter: 0 alone does not prove a secondary rate limit.
  assert.match(Core.describeLoadError(
    { status: 403, retryAfter: 0 }, "o", "r"), /throttling/);
  assert.doesNotMatch(Core.describeLoadError(
    { status: 403, retryAfter: 0 }, "o", "r"), /secondary/);
});

test("shareUrl never leaks embedded credentials", () => {
  assert.equal(Core.shareUrl("https://user:secret@example.com/g/?x=1", "a", "b"),
    "https://example.com/g/?repo=a%2Fb");
  assert.equal(Core.shareUrl("//user@example.com/g/", "a", "b"),
    "//example.com/g/?repo=a%2Fb");
  // An @ in the path is not credentials and survives.
  assert.equal(Core.shareUrl("https://example.com/@me/g/", "a", "b"),
    "https://example.com/@me/g/?repo=a%2Fb");
  assert.equal(Core.shareUrl("file:///Users/x/index.html", "a", "b"),
    "file:///Users/x/index.html?repo=a%2Fb");
});

test("movement keys only act on the board; async load does not steal focus", () => {
  assert.equal(Core.shouldMoveOnKey({ id: "game", tagName: "CANVAS" }), true);
  for (const t of [{ id: "", tagName: "BODY" }, { id: "share-btn", tagName: "BUTTON" },
                   { id: "repo-input", tagName: "INPUT" }, null, undefined])
    assert.equal(Core.shouldMoveOnKey(t), false, JSON.stringify(t));
  assert.equal(Core.shouldFocusBoard("enter-btn", "enter-btn"), true);
  assert.equal(Core.shouldFocusBoard("enter-btn", "BODY"), true);
  assert.equal(Core.shouldFocusBoard("enter-btn", "repo-input"), false);
  assert.equal(Core.shouldFocusBoard("repo-input", "share-btn"), false);
});

test("swipeMove needs a horizontal-dominant swipe past the threshold", () => {
  assert.deepEqual(plain(Core.swipeMove(60, 10)), [1, 0]);
  assert.deepEqual(plain(Core.swipeMove(-60, -10)), [-1, 0]);
  assert.equal(Core.swipeMove(10, 0), null);        // tap / click to focus
  assert.equal(Core.swipeMove(30, 40), null);       // vertical: page scroll
  assert.equal(Core.swipeMove(NaN, 0), null);
});

test("partial rate-limit notes say when it resets", async () => {
  const reset = Math.floor(Date.now() / 1000) + 1800;
  const err = httpError(403, { rateLimitRemaining: 0, rateLimitReset: reset });
  const { notes } = await Core.loadRepoData("a", "b", fakeGitHub({
    ...okRoutes, "/issues": err, "/commits": httpError(429, { retryAfter: 120 }),
  }));
  assert.match(notes.join(" "), /no enemies\. It resets around/);
  assert.match(notes.join(" "), /base\. Try again in about 2 minute/);
  assert.equal(Core.rateLimitWhen(httpError(403)), "");       // not rate limit
  assert.equal(Core.rateLimitWhen(httpError(500)), "");
  assert.match(Core.rateLimitWhen(httpError(429, { retryAfter: 0 })), /shortly/);
});

test("page wires focus-visible, selectable share field, long-press and swipe", () => {
  // Static wiring checks only — no browser behaviour is claimed.
  assert.match(html, /:focus-visible\s*\{[^}]*outline/);
  assert.match(html, /id="share-link"[^>]*readonly/);
  assert.match(html, /field\.select\(\)/);
  assert.match(html, /shouldMoveOnKey\(t\)/);
  assert.match(html, /shouldFocusBoard\(focusAtRequest/);
  assert.match(html, /setInterval\(\(\) => doMove\(dx, dy\), 140\)/);
  assert.match(html, /swipeMove\(ev\.clientX/);
  assert.match(html, /touch-action:pan-y/);
});

test("pull requests crowding the issues page do not zero the enemies", async () => {
  const prs = Array.from({length: 100}, (_, i) =>
    ({ number: 1000 + i, title: "PR", labels: [], pull_request: {url:"x"} }));
  const fetchJson = async url => {
    if (url.endsWith("/repos/a/b")) return { default_branch: "main" };
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    if (url.includes("/issues") && url.includes("page=2"))
      return [{ number: 7, title: "real issue", labels: [] }];
    if (url.includes("/issues")) return prs;
    if (url.includes("/commits")) return [{sha:"abc1234"}];
    throw new Error(url);
  };
  const { data } = await Core.loadRepoData("a", "b", fetchJson);
  assert.deepEqual(plain(data.issues.map(i => i.number)), [7]);
});

test("ghost API objects do not become enemies or attack power", async () => {
  const fetchJson = async url => {
    if (url.endsWith("/repos/a/b")) return { default_branch: "main" };
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    if (url.includes("/issues")) return [{title:"no number"}, {number:"3"},
      {number:0}, {number:4, title:"real", labels:[]}];
    return [{}, {sha:""}, {sha:"abc1234"}, null];
  };
  const { data } = await Core.loadRepoData("a", "b", fetchJson);
  assert.deepEqual(plain(data.issues.map(i => i.number)), [4]);
  assert.equal(data.commits, 1);
  const w = Core.buildWorld({ name:"a/b", files:["a.js"],
    issues:[{title:"ghost"}, {number:2, title:"real"}], commits:0 });
  assert.equal(w.enemies.length, 1);
});

test("reserved github.com sections and duplicate loads are rejected", () => {
  for (const r of ["gist","developer","developers","status","raw","home"])
    assert.equal(Core.parseRepoInput(`https://github.com/${r}/foo`), null, r);
  assert.equal(Core.isDuplicateLoad({owner:"A",repo:"B"}, "a", "b"), true);
  assert.equal(Core.isDuplicateLoad({owner:"a",repo:"b"}, "a", "c"), false);
  assert.equal(Core.isDuplicateLoad(null, "a", "b"), false);
});

test("page wires abort, restart-cancel, share race and multi-touch guards", () => {
  assert.match(html, /cancelPendingLoad\(\)/);
  assert.match(html, /loadAbort\.abort\(\)/);
  assert.match(html, /AbortSignal\.any\(\[ctrl\.signal, innerSignal\]\)/);
  assert.match(html, /seq === shareSeq/);
  assert.match(html, /activePointer !== null\) \{/);
  assert.match(html, /property="og:image"/);
  assert.match(html, /rel="icon"/);
  assert.match(html, /github\.com\/nowpa\/gitgauntlet\/issues/);
});

test("Pages URLs, clone flags and credentialed clone URLs parse", () => {
  for (const [input, want] of [
    ["https://nowpa.github.io/", {owner:"nowpa", repo:"nowpa.github.io"}],
    ["https://nowpa.github.io/gitgauntlet/play", {owner:"nowpa", repo:"gitgauntlet"}],
    ["nowpa.github.io/gitgauntlet", {owner:"nowpa", repo:"gitgauntlet"}],
    ["git clone https://github.com/a/b.git --depth 1", {owner:"a", repo:"b"}],
    ["https://user@github.com/a/b.git", {owner:"a", repo:"b"}],
  ]) assert.deepEqual(plain(Core.parseRepoInput(input)), want, input);
  assert.equal(Core.parseRepoInput("https://www.github.io/repo/"), null);
});

test("submodule-only repo is not reported as empty", async () => {
  const fetchJson = async url => {
    if (url.endsWith("/repos/a/b")) return { default_branch: "main" };
    if (url.includes("/git/trees/")) return { tree: [{type:"commit", path:"sub"}] };
    return [];
  };
  await assert.rejects(Core.loadRepoData("a", "b", fetchJson),
    err => err.kind === "submodule-only");
  assert.match(Core.describeLoadError({kind:"submodule-only"}, "a", "b"),
    /only submodules/);
});

test("legend hint wraps and swipe captures the pointer", () => {
  assert.match(html, /\.legend span\.hint \{ white-space:normal/);
  assert.match(html, /class="hint">Click the board/);
  assert.match(html, /setPointerCapture\(ev\.pointerId\)/);
});

test("broken ?repo= is distinguished from no parameter", () => {
  assert.equal(Core.repoParamState("").kind, "none");
  assert.equal(Core.repoParamState("?foo=1").kind, "none");
  for (const bad of ["?repo=!!!", "?repo=", "?repo=onlyowner"])
    assert.equal(Core.repoParamState(bad).kind, "invalid", bad);
  for (const good of ["?repo=torvalds%2Flinux", "?REPO=torvalds%2Flinux",
                      "?repo=torvalds%252Flinux", "?foo=1;repo=torvalds%2Flinux"])
    assert.deepEqual(plain(Core.repoParamState(good).repo),
      {owner:"torvalds", repo:"linux"}, good);
});

test("renamed and archived repos use the canonical name with a note", async () => {
  const fetchJson = async url => {
    if (url.endsWith("/repos/old/name"))
      return { default_branch: "main", full_name: "fresh/name", archived: true };
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    if (url.includes("/issues")) return [];
    return [{sha:"abc1234"}];
  };
  const { data, notes, canonical } = await Core.loadRepoData("old", "name", fetchJson);
  assert.equal(data.name, "fresh/name");
  assert.deepEqual(plain(canonical), {owner:"fresh", repo:"name"});
  assert.match(notes.join(" "), /now lives at fresh\/name/);
  assert.match(notes.join(" "), /archived/);
});

test("PR flood past two pages and control-char filenames are honest", async () => {
  const prs = Array.from({length: 100}, (_, i) =>
    ({ number: 1000 + i, title: "PR", labels: [], pull_request: {url:"x"} }));
  const fetchJson = async url => {
    if (url.endsWith("/repos/a/b")) return { default_branch: "main" };
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    if (url.includes("/issues")) return prs;
    return [{sha:"abc1234"}];
  };
  const { data, notes } = await Core.loadRepoData("a", "b", fetchJson);
  assert.equal(data.issues.length, 0);
  assert.match(notes.join(" "), /first two issue pages/);
  const w = Core.buildWorld({ name:"a/b", commits:0, issues:[],
    files:["foo\nbar.txt", "foobar.txt"] });
  assert.notEqual(w.artifacts[0].path, w.artifacts[1].path);
  assert.ok(w.artifacts.some(a => a.path.includes("␊")));
});

test("move messages carry position; page wires key gate and pad takeover", () => {
  const w = Core.buildWorld(Core.demoData());
  w.walls = ["2,1"];
  assert.match(Core.move(w, 1, 0).message, /column 2, row 2/);
  w.walls = [];
  assert.match(Core.move(w, 1, 0).message, /Column 3, row 2/);
  assert.match(html, /ev\.isComposing/);
  assert.match(html, /ev\.repeat && now - lastKeyMoveAt < 120/);
  assert.match(html, /btn\.setPointerCapture/);
  assert.match(html, /already loaded — restarted from the start \(progress reset\)/);
  assert.match(html, /retryRepo = retryable \? \{ owner, repo \} : null;/);
  
  assert.match(html, /still loading — this repo is not verified yet/);
  assert.match(html, /retryRepo = null; \$\("repo-input"\)\.value = "";/);
  assert.match(html, /Cached copy from earlier this session/);
  assert.match(html, /while \(loadCache\.size > 20\)/);
  assert.match(html, /function hideCancel\(\)/);
  assert.match(html, /inputAtRequest/);
  assert.match(html, /History navigation in an embed/);
  assert.match(html, /const files = sample\(uniquePaths, 2000\)/);
  assert.match(Core.boardDescription(w), /Exit at column/);
  assert.equal(Core.shareUrl("https://user:p@ss@host.example/play", "a", "b"),
    "https://host.example/play?repo=a%2Fb");
  assert.match(html, /cancelPendingLoad\(\); retryRepo = st\.repo;/);
  assert.match(html, /const target = retryRepo \|\| currentRepo;/);
  assert.match(html, /lostpointercapture/);
  assert.match(html, /clearTimeout\(draw\.trailingTimer\)/);
  assert.deepEqual(plain(Core.sample([0,1,2,3,4,5,6,7,8,9], 3)), [0, 5, 9]);
  assert.deepEqual(plain(Core.parseRepoInput(
    "git clone --also-filter-submodules https://github.com/a/b.git")),
    {owner:"a", repo:"b"});
  assert.deepEqual(plain(Core.parseRepoInput(
    "git clone https://github.com/a/b.git --also-filter-submodules")),
    {owner:"a", repo:"b"});
  assert.deepEqual(plain(Core.parseRepoInput(Core.shareUrl(
    "https://nowpa.github.io/gitgauntlet/", "torvalds", "linux"))),
    {owner:"torvalds", repo:"linux"});  // share link round-trip
  assert.equal(Core.parseRepoInput(
    "https://nowpa.github.io/gitgauntlet/?repo=%21%21%21"), null);
  assert.equal(Core.parseRepoInput(
    "https://nowpa.github.io/gitgauntlet/?repo="), null);
  assert.equal(Core.isRetryableLoad({status:404}), false);
  assert.equal(Core.isRetryableLoad({kind:"empty"}), false);
  assert.equal(Core.isRetryableLoad({status:503}), true);
  assert.deepEqual(plain(Core.parseRepoInput(
    "https://nowpa.github.io//gitgauntlet")), {owner:"nowpa", repo:"gitgauntlet"});
  assert.equal(Core.shareUrl("https://user:p?ss@host.example/play", "a", "b"),
    "?repo=a%2Fb");  // unparseable credential shape: no base, no leak
  assert.deepEqual(plain(Core.sample([1,2,3], 1)), [1]);
  assert.match(html, /repo parameter could not be read/);
});

test("oversized paste is rejected fast; long legal URL still parses", () => {
  assert.equal(Core.parseRepoInput("x".repeat(5000)), null);
  assert.deepEqual(plain(Core.parseRepoInput(
    "git clone https://github.com/a/b.git " + "--depth 1 ".repeat(2000))),
    {owner:"a", repo:"b"});  // deep-path truncation still finds the repo
  assert.deepEqual(plain(Core.parseRepoInput(
    "git clone https://github.com/a/b.git " + "--depth 1 ".repeat(100))),
    {owner:"a", repo:"b"});
  const long = "https://github.com/a/b/tree/main/" + "dir/".repeat(100) + "file.js";
  assert.deepEqual(plain(Core.parseRepoInput(long)), {owner:"a", repo:"b"});
  assert.deepEqual(plain(Core.parseRepoInput(
    "git clone https://github.com/a/b.git --depth 1 --single-branch")),
    {owner:"a", repo:"b"});
});

test("malformed branch and owner/repo cannot escape the API path", async () => {
  const urls = [];
  const fetchJson = async url => { urls.push(url);
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    if (url.includes("/repos/")) return { default_branch: "../.." };
    return []; };
  await assert.rejects(Core.loadRepoData("../../user", "x?y#z", fetchJson),
    err => err.kind === "invalid-name");
  assert.equal(urls.length, 0);
  await Core.loadRepoData("a", "b", fetchJson);
  assert.ok(urls.some(u => u.includes("/git/trees/HEAD?recursive=1")), urls.join());
});

test("reserved sections reject, real owner community does not", () => {
  for (const r of ["admin","logout","business","pages","site"])
    assert.equal(Core.parseRepoInput(`https://github.com/${r}/foo`), null, r);
  assert.deepEqual(plain(Core.parseRepoInput("community/foo")),
    {owner:"community", repo:"foo"});
  const w = Core.buildWorld({ name:"a/b", commits:0,
    files:["a\u061cb.js", "ab.js", "\u206a"],
    issues:[{number:1, title:"\u061c\u206a", labels:[]}] });
  const names = w.artifacts.map(a => a.path);
  assert.equal(new Set(names).size, names.length, names.join());
  assert.ok(names.every(n => n.length > 0));
  assert.equal(w.enemies[0].title, "untitled issue");
});

test("page-2 failure degrades with a note; duplicate issues dedupe", async () => {
  const prs = Array.from({length: 100}, (_, i) =>
    ({ number: 1000 + i, title: "PR", labels: [], pull_request: {url:"x"} }));
  const reset = Math.floor(Date.now() / 1000) + 1800;
  const fetchJson = async url => {
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    if (url.includes("page=2")) throw httpError(403,
      { rateLimitRemaining: 0, rateLimitReset: reset });
    if (url.includes("/issues")) return prs;
    if (url.includes("/commits")) return [{sha:"abc1234"}];
    return { default_branch: "main" };
  };
  const { notes } = await Core.loadRepoData("a", "b", fetchJson);
  assert.match(notes.join(" "), /second page could not be loaded\. It resets around/);
  const dup = async url => {
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    if (url.includes("/issues")) return [
      {number:1,title:"x",labels:[]}, {number:1,title:"x again",labels:[]}];
    if (url.includes("/commits")) return [{sha:"abc1234"}];
    return { default_branch: "main" };
  };
  assert.equal((await Core.loadRepoData("a", "b", dup)).data.issues.length, 1);
});

test("dot-segment owner/repo and new reserved sections cannot escape", async () => {
  const urls = [];
  const fetchJson = async url => { urls.push(url);
    if (url.includes("/git/trees/")) return { tree: [{type:"blob",path:"a.js"}] };
    if (url.includes("/issues") || url.includes("/commits")) return [];
    return { default_branch: "main" }; };
  await assert.rejects(Core.loadRepoData("..", "..", fetchJson),
    err => err.kind === "invalid-name");
  assert.equal(urls.length, 0);
  for (const r of ["staff","auth","oauth","billing"])
    assert.equal(Core.parseRepoInput(`https://github.com/${r}/foo`), null, r);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /Your current dungeon is unchanged/);
});

test("secondary rate limit, 429 retry-0 and 451 messages are honest", () => {
  assert.match(Core.describeLoadError(
    httpError(403, { rateLimitRemaining: 57, retryAfter: 60 }), "a", "b"),
    /secondary rate limit.*1 minute/);
  assert.match(Core.describeLoadError(
    httpError(429, { retryAfter: 0 }), "a", "b"), /Try again shortly/);
  assert.match(Core.describeLoadError(httpError(451), "a", "b"),
    /legal reasons \(451\)/);
  assert.match(Core.describeLoadError(
    httpError(403, { rateLimitRemaining: 0, retryAfter: 60 }), "a", "b"),
    /anonymous rate limit is used up/);
});

test("clone and markdown paste forms strangers use parse", () => {
  for (const input of [
    "gh repo clone owner/repo mydir",
    "git clone --quiet https://github.com/owner/repo.git",
    "git clone -- https://github.com/owner/repo.git",
    "git clone -q --single-branch https://github.com/owner/repo.git",
    "[repo](https://github.com/owner/repo 'title')",
    "[![CI](https://example.com/badge.svg)](https://github.com/owner/repo)",
    "ｏｗｎｅｒ／ｒｅｐｏ",
  ]) assert.deepEqual(plain(Core.parseRepoInput(input)),
       { owner: "owner", repo: "repo" }, input);
  assert.deepEqual(plain(Core.keyMove("z", {}, "KeyW")), [0, -1]);  // AZERTY
  const w = Core.buildWorld({ name:"a/b", commits:0, issues:[],
    files:["a\u200cb.js"] });
  assert.ok(w.artifacts[0].path.includes("\u200c"));  // ZWNJ preserved
});

test("clone token forms and first-valid ?repo= parse", () => {
  for (const input of [
    "git clone --quiet --depth 1 https://github.com/owner/repo.git dir",
    "git clone --depth=1 -b main -- https://github.com/owner/repo.git",
    "gh repo clone -- owner/repo",
    "gh repo clone owner/repo -- --depth 1",
    "owner/repo。",
  ]) assert.deepEqual(plain(Core.parseRepoInput(input)),
       { owner: "owner", repo: "repo" }, input);
  assert.deepEqual(plain(Core.repoParamState("?repo=!!!&repo=a%2Fb").repo),
    {owner:"a", repo:"b"});
  assert.match(Core.describeLoadError(httpError(401), "a", "b"), /authentication/);
});

test("reserved copilot/advisories, clone value flags, chinese quotes", () => {
  for (const r of ["copilot","advisories"])
    assert.equal(Core.parseRepoInput(`https://github.com/${r}/foo`), null, r);
  for (const input of [
    "git clone --upload-pack /usr/bin/git-upload-pack https://github.com/owner/repo.git",
    "git clone -qb main https://github.com/owner/repo.git",
    "git -C /tmp clone https://github.com/owner/repo.git",
    "「owner/repo」", "（owner/repo）。", "owner/repo：",
  ]) assert.deepEqual(plain(Core.parseRepoInput(input)),
       { owner: "owner", repo: "repo" }, input);
  const deep = "https://github.com/owner/repo/blob/main/" + "a/".repeat(5000);
  assert.deepEqual(plain(Core.parseRepoInput(deep)), {owner:"owner", repo:"repo"});
});

test("label negation, param caps, degraded cache and a11y wiring", async () => {
  for (const l of ["not a bug", "non-critical", "no-security", "not-bug"])
    assert.equal(Core.enemyHp({ labels: [l] }), 2, l);
  assert.equal(Core.enemyHp({ labels: ["bug", "not critical"] }), 3);
  assert.equal(Core.enemyHp({ labels: ["not a bug, real bug"] }), 3);
  assert.match(html, /function evictCache/);
  assert.match(html, /evictCache\(owner, repo\)/);
  assert.equal(Core.shareUrl("https://example.com/?a=@b", "o", "r"),
    "https://example.com/?repo=o%2Fr");
  assert.equal(Core.repoParamState("?repo=" + "a".repeat(9000)).kind, "invalid");
  assert.equal(Core.repoParamState("?" + "x=1&".repeat(3000)).kind, "none");
  assert.deepEqual(plain(Core.repoParamState(
    "?repo=a%2Fb&pad=" + "x".repeat(9000)).repo), {owner:"a", repo:"b"});
  assert.equal(Core.rateLimitWhen({ status: 403, retryAfter: NaN }), "");
  assert.match(html, /<label for="repo-input">/);
  assert.match(html, /aria-invalid/);
  assert.match(html, /aria-atomic="true"/);
  assert.match(html, /Degraded loads \(unknown issue\/commit counts\) are not cached/);
  assert.match(html, /@media \(max-width:480px\)[\s\S]*?button \{ padding:8px/);
  assert.match(html, /<noscript><style>form/);
  await assert.rejects(
    Core.loadRepoData("a".repeat(40), "b", async () => ({})),
    err => err.kind === "invalid-name");
});

test("unknown-issues clear is partial; SAML beats rate-limit guess", () => {
  assert.match(Core.describeLoadError(
    { status:403, rateLimitRemaining:0, apiMessage:"SAML SSO required" },
    "a","b"), /SAML/);
  assert.equal(Core.shareUrl("javascript:alert(1)", "o", "r"), "?repo=o%2Fr");
  assert.match(html, /script-src-attr 'none'/);
});

test("PR flood unknown, artifact names unique, label negation+", async () => {
  const prs = Array.from({length:100},(_,i)=>({number:1000+i,title:"PR",labels:[],pull_request:{url:"x"}}));
  const fj = async url => url.includes("/git/trees/")
    ? {tree:[{type:"blob",path:"a.js"}]}
    : url.includes("/issues") ? prs
    : url.includes("/commits") ? [{sha:"abc1234"}] : {default_branch:"main"};
  assert.equal((await Core.loadRepoData("a","b",fj)).data.issuesKnown, false);
  const w = Core.buildWorld({name:"a/b",commits:0,issues:[],
    files:["a\u200b","a","a (2)"]});
  assert.equal(new Set(w.artifacts.map(a=>a.path)).size, 3);
  for (const l of ["bug-free","anti-bug","not really a bug","no longer a bug"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  assert.deepEqual(plain(Core.repoParamState(
    "?pad="+"x".repeat(9000)+"&repo=a%2Fb").repo), {owner:"a",repo:"b"});
  assert.equal(Core.shareUrl("java\tscript:alert(1)","o","r"), "?repo=o%2Fr");
  assert.equal(Core.shareUrl("blob:https://x/1","o","r"), "?repo=o%2Fr");
  assert.match(html, /pendingRepo \|\| currentRepo \|\| retryRepo/);
  assert.match(html, /Dungeon restarted/);
  assert.match(html, /shareWriteChain/);
});

test("label negation bounded set and plural bugs", () => {
  for (const l of ["bug free","security-free","without bug","isn't a bug",
                   "security: none","not-a-critical-bug","debug","ladybug",
                   "insecurity","bugfix"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  assert.equal(Core.enemyHp({labels:["bugs"]}), 3);
  assert.equal(Core.enemyHp({labels:["type:bugs"]}), 3);
  assert.equal(Core.enemyHp({labels:[...Array(50).fill("x"),"bug"]}), 3);
  assert.match(html, /aria-errormessage", "status"/);
});

test("malformed API arrays unknown, closed excluded, sha deduped", async () => {
  const fj = async url => url.includes("/git/trees/")
    ? {tree:[{type:"blob",path:"a.js"}]}
    : url.includes("/issues") ? [null,42,{number:"1"},{number:1.5}]
    : url.includes("/commits") ? [null,42,{sha:123},{sha:""}]
    : {default_branch:"main"};
  const r = await Core.loadRepoData("a","b",fj);
  assert.equal(r.data.issuesKnown, false);
  assert.equal(r.data.commitsKnown, false);
  const fj2 = async url => url.includes("/git/trees/")
    ? {tree:[{type:"blob",path:"a.js"}]}
    : url.includes("/issues") ? [{number:1,state:"closed",title:"x",labels:[]},
                                 {number:2,title:"y",labels:[]}]
    : url.includes("/commits") ? Array.from({length:30},()=>({sha:"abc1234"}))
    : {default_branch:"main", disabled:"false"};
  const r2 = await Core.loadRepoData("a","b",fj2);
  assert.deepEqual(plain(r2.data.issues.map(i=>i.number)), [2]);
  assert.equal(r2.data.commits, 1);
  assert.ok(!r2.notes.join(" ").includes("disabled"));
  assert.equal(Core.shareUrl("https://user:p/ss@host.example/play","a","b"),
    "?repo=a%2Fb");  // password with slash: no base rather than leak
  assert.equal(Core.shareUrl("//evil.example/play","a","b"),
    "//evil.example/play?repo=a%2Fb");  // protocol-relative, no creds
  assert.equal(Core.enemyHp({labels:["ＢＵＧ"]}), 3);
  assert.equal(Core.enemyHp({labels:["formerly bug"]}), 2);
  assert.equal(Core.enemyHp({labels:[{name:["bug"]}]}), 2);
});

test("hash share, mixed malformed, label compounds", async () => {
  assert.deepEqual(plain(Core.parseRepoInput(
    "https://nowpa.github.io/gitgauntlet/#repo=torvalds/linux")),
    {owner:"torvalds",repo:"linux"});
  assert.equal(Core.enemyHp({labels:["free of bugs"]}), 2);
  assert.equal(Core.enemyHp({labels:["zero bugs"]}), 2);
  assert.equal(Core.enemyHp({labels:["cybersecurity"]}), 3);
  const fj = async url => url.includes("/git/trees/")
    ? {tree:[{type:"blob",path:"a.js"}]}
    : url.includes("/issues") ? [null,{number:1,title:"x",labels:[]}]
    : url.includes("/commits") ? [null,{sha:"abc1234"}]
    : {default_branch:"main"};
  const r = await Core.loadRepoData("a","b",fj);
  assert.equal(r.data.issuesKnown, false);
  assert.equal(r.data.commitsKnown, false);
});

test("punctuation repos, encoded and VCS paste forms", () => {
  for (const [input, want] of [
    ["o/_",{owner:"o",repo:"_"}], ["o/-",{owner:"o",repo:"-"}],
    ["https://github.com/%6fwner/repo",{owner:"owner",repo:"repo"}],
    ["owner%2Frepo",{owner:"owner",repo:"repo"}],
    ["?repo=owner%2Frepo",{owner:"owner",repo:"repo"}],
    ["https://github.com./owner/repo",{owner:"owner",repo:"repo"}],
    ["git+https://github.com/owner/repo.git",{owner:"owner",repo:"repo"}],
    ["git+ssh://git@github.com/owner/repo.git",{owner:"owner",repo:"repo"}],
    [" ".repeat(9000)+"owner/repo"+" ".repeat(9000),{owner:"owner",repo:"repo"}],
  ]) assert.deepEqual(plain(Core.parseRepoInput(input)), want, input.slice(0,40));
  assert.equal(Core.parseRepoInput("o/."), null);
  assert.equal(Core.parseRepoInput("o/.."), null);
  assert.equal(Core.enemyHp({labels:["not a real bug"]}), 2);
  assert.equal(Core.enemyHp({labels:["critical: low"]}), 2);
});

test("SAML enforcement and negation", () => {
  const msg = m => Core.describeLoadError(
    {status:403, rateLimitRemaining:0, apiMessage:m}, "a","b");
  assert.match(msg("Resource protected by organization SAML enforcement"), /SAML/);
  assert.doesNotMatch(msg("SAML SSO not required"), /requires SAML/);
  assert.doesNotMatch(msg("No SAML SSO required"), /requires SAML/);
  assert.doesNotMatch(msg("SAML authorization is not required"), /requires SAML/);
  assert.equal(Core.isRetryableLoad({status:403,
    apiMessage:"Resource protected by organization SAML enforcement"}), false);
  assert.equal(Core.isRetryableLoad({status:403,
    apiMessage:"SAML SSO not required"}), true);
});

test("closed whitespace, page-2 parity, missing fields are unknown", async () => {
  const base = issues => async url => url.includes("/git/trees/")
    ? {tree:[{type:"blob",path:"a.js"}]}
    : url.includes("/issues") ? issues(url)
    : url.includes("/commits") ? [{sha:"abc1234"}]
    : {default_branch:"main"};
  const closed = await Core.loadRepoData("a","b", base(() => [
    {number:1,state:" closed ",title:"x",labels:[]},
    {number:2,state:"\tclosed\n",title:"y",labels:[]},
    {number:3,state:" open ",title:"z",labels:[]}]));
  assert.deepEqual(plain(closed.data.issues.map(i=>i.number)), [3]);
  assert.equal(closed.data.issuesKnown, true);
  // Missing state/title/labels: included but not confident.
  for (const bad of [{number:1,title:"x",labels:[]},
                     {number:1,state:"open",labels:[]},
                     {number:1,state:"open",title:"x"},
                     {number:1,state:"open",title:"x",labels:[{name:42}]},
                     {number:1,state:"open",title:"x",labels:[],
                      pull_request:"yes"}]) {
    const r = await Core.loadRepoData("a","b", base(() => [bad]));
    assert.equal(r.data.issuesKnown, false, JSON.stringify(bad));
  }
  // Page 2 is held to the same field shape as page 1.
  const prs = Array.from({length:100},(_,i)=>({number:1000+i,
    state:"open",title:"PR",labels:[],pull_request:{url:"x"}}));
  const page2bad = await Core.loadRepoData("a","b", base(url =>
    url.includes("page=2")
      ? [{number:1,state:"open",title:"x",labels:[{name:42}]}]
      : prs));
  assert.equal(page2bad.data.issuesKnown, false);
  assert.match(html, /twitter:image/);
  assert.match(html, /og:locale/);
});

test("SAML/secondary/cyber negation and 429 wording", () => {
  for (const m of ["SAML enforcement is never required",
                   "SAML isn't required",
                   "Access without SAML authorization is allowed"]) {
    const err = {status:403, apiMessage:m};
    assert.doesNotMatch(Core.describeLoadError(err,"a","b"),
      /requires SAML/, m);
    assert.equal(Core.isRetryableLoad(err), true, m);
  }
  const saml429 = {status:429,
    apiMessage:"Resource protected by organization SAML enforcement"};
  assert.match(Core.describeLoadError(saml429,"a","b"), /\(429\)/);
  assert.equal(Core.isRetryableLoad(saml429), false);
  for (const m of ["not a secondary rate limit", "Not abuse detection"])
    assert.doesNotMatch(Core.describeLoadError(
      {status:403, apiMessage:m},"a","b"), /throttling/, m);
  assert.match(Core.describeLoadError(
    {status:403, apiMessage:"abuse detection triggered"},"a","b"),
    /abuse detection\)\. Try again shortly/);
  const bare429 = Core.describeLoadError({status:429},"a","b");
  assert.match(bare429, /throttling.*\(429\)/);
  assert.doesNotMatch(bare429, /secondary/);
  assert.match(Core.describeLoadError(
    {status:429, retryAfter:7200},"a","b"), /about 2 hours/);
  assert.match(Core.describeLoadError(
    {status:429, retryAfter:30},"a","b"), /about 30 seconds/);
  assert.match(Core.rateLimitWhen({status:403, rateLimitRemaining:0,
    rateLimitReset:Math.floor(Date.now()/1000)+600}), /local time/);
  for (const l of ["never cybersecurity","without cybersecurity",
                   "cybersecurity-free","not cyber security",
                   "not-a-cybersecurity-issue"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  assert.equal(Core.enemyHp({labels:["cyber security"]}), 3);
  assert.equal(Core.enemyHp({labels:["bug","security"]}), 4);
});

test("sampled quest, empty repo, decoupled degradation", async () => {
  const many = Array.from({length:100},(_,i)=>({number:i+1,
    state:"open",title:"t"+i,labels:[]}));
  const fj = async url => url.includes("/git/trees/")
    ? {truncated:true,tree:[{type:"blob",path:"a.js"},42]}
    : url.includes("/issues") ? many
    : url.includes("/commits") ? [{sha:"abc1234"}]
    : {default_branch:"main", message:"odd but loaded"};
  const r = await Core.loadRepoData("a","b",fj);
  assert.equal(r.data.questSampled, true);
  assert.equal(r.data.issuesKnown, true);   // tree/meta badness decoupled
  assert.equal(r.data.commitsKnown, true);
  const w = Core.buildWorld(r.data);
  assert.equal(w.questSampled, true);
  assert.match(Core.boardDescription(w), /quest is sampled/);
  const empty = async url => {
    if (url.includes("/git/trees/")) throw httpError(404);
    if (url.includes("/commits")) throw httpError(409);
    if (url.includes("/issues")) return [];
    return {default_branch:null, size:0};
  };
  await assert.rejects(Core.loadRepoData("a","b",empty),
    err => err.kind === "empty");
  assert.equal(Core.isRetryableLoad({kind:"empty"}), false);
  assert.doesNotMatch(Core.describeLoadError(
    {status:403,apiMessage:"SAML enforcement is disabled"},"a","b"),
    /requires SAML/);
  assert.equal(Core.enemyHp({labels:["formerly cybersecurity"]}), 2);
  assert.equal(Core.enemyHp({labels:["ex-cybersecurity"]}), 2);
});

test("branch 404 HEAD fallback, ghost/empty meta, Link page, clause negation", async () => {
  const fj = async url => {
    if (url.includes("/git/trees/gone")) throw httpError(404);
    if (url.includes("/git/trees/HEAD"))
      return {tree:[{type:"blob",path:"a.js"}]};
    if (url.includes("/issues")) return [];
    if (url.includes("/commits")) return [{sha:"abc1234"}];
    return {default_branch:"gone", full_name:"a/b"};
  };
  const r = await Core.loadRepoData("a","b",fj);
  assert.deepEqual(plain(r.data.files), ["a.js"]);
  assert.match(r.notes.join(" "), /built from HEAD/);
  // Both branch and HEAD 404 (repo meta loaded): no-branch, not not-found.
  const fj2 = async url => {
    if (url.includes("/git/trees/")) throw httpError(404);
    if (url.includes("/issues")) return [];
    if (url.includes("/commits")) return [{sha:"abc1234"}];
    return {default_branch:"gone", full_name:"a/b", size:5};
  };
  await assert.rejects(Core.loadRepoData("a","b",fj2),
    err => err.kind === "no-branch");
  assert.match(Core.describeLoadError({kind:"no-branch"},"a","b"),
    /no readable default branch/);
  assert.equal(Core.isRetryableLoad({kind:"no-branch"}), false);
  // Tree failure aborts the optional calls (signal reaches fetcher).
  let aborted = false;
  const fj3 = (url, signal) => {
    if (url.includes("/git/trees/")) return Promise.reject(httpError(500));
    if (url.includes("/issues") || url.includes("/commits"))
      return new Promise((_, reject) => {
        if (signal) signal.addEventListener("abort", () => {
          aborted = true; reject(new Error("aborted")); });
      });
    return Promise.resolve({default_branch:"main"});
  };
  await assert.rejects(Core.loadRepoData("a","b",fj3));
  assert.equal(aborted, true);
  // Malformed-only tree is a retryable bad response, not empty.
  const fj4 = async url => url.includes("/git/trees/")
    ? {tree:[{type:"blob",path:42}]}
    : url.includes("/issues") ? []
    : url.includes("/commits") ? [{sha:"abc1234"}]
    : {default_branch:"main"};
  await assert.rejects(Core.loadRepoData("a","b",fj4),
    err => err.kind === "bad-response");
  assert.equal(Core.isRetryableLoad({kind:"bad-response"}), true);
  // Ghost issue (blank title/label) and empty meta are not confident.
  const base = (issues, meta) => async url =>
    url.includes("/git/trees/") ? {tree:[{type:"blob",path:"a.js"}]}
    : url.includes("/issues") ? issues(url)
    : url.includes("/commits") ? [{sha:"abc1234"}] : meta;
  for (const ghost of [
      {number:1,state:"open",title:"  ",labels:[]},
      {number:1,state:"open",title:"x",labels:[""]},
      {number:1,state:"open",title:"x",labels:[{name:" "}]}]) {
    const g = await Core.loadRepoData("a","b",
      base(() => [ghost], {default_branch:"main"}));
    assert.equal(g.data.issuesKnown, false, JSON.stringify(ghost));
  }
  const emptyMeta = await Core.loadRepoData("a","b",
    base(() => [], {}));
  assert.equal(emptyMeta.data.metaKnown, false);
  assert.match(emptyMeta.notes.join(" "), /metadata could not be read/);
  assert.equal(Core.buildWorld(emptyMeta.data).metaKnown, false);
  // Page-2 padded closed with bad fields: excluded, still confident;
  // page-2 blank title: same note wording as page 1.
  const prs = Array.from({length:100},(_,i)=>({number:1000+i,
    state:"open",title:"PR",labels:[],pull_request:{url:"x"}}));
  const p2closed = await Core.loadRepoData("a","b", base(url =>
    url.includes("page=2")
      ? [{number:1,state:" closed ",title:"",labels:"bad"},
         {number:2,state:"open",title:"real",labels:[]}] : prs,
    {default_branch:"main"}));
  assert.deepEqual(plain(p2closed.data.issues.map(i=>i.number)), [2]);
  assert.equal(p2closed.data.issuesKnown, true);
  const p2ghost = await Core.loadRepoData("a","b", base(url =>
    url.includes("page=2")
      ? [{number:1,state:"open",title:" ",labels:[]}] : prs,
    {default_branch:"main"}));
  assert.equal(p2ghost.data.issuesKnown, false);
  assert.match(p2ghost.notes.join(" "), /enemy strength may be understated/);
  // Link header outranks length: short page with rel=next fetches page 2;
  // full page with no next does not.
  const short = [{number:1,state:"open",title:"x",labels:[]}];
  Object.defineProperty(short, "linkNext", {value:true});
  const linked = await Core.loadRepoData("a","b", base(url =>
    url.includes("page=2")
      ? [{number:2,state:"open",title:"y",labels:[]}] : short,
    {default_branch:"main"}));
  assert.deepEqual(plain(linked.data.issues.map(i=>i.number)), [1,2]);
  const full = Array.from({length:100},(_,i)=>({number:i+1,
    state:"open",title:"t",labels:[]}));
  Object.defineProperty(full, "linkNext", {value:false});
  let page2Fetched = false;
  const unlinked = await Core.loadRepoData("a","b", base(url => {
    if (url.includes("page=2")) page2Fetched = true;
    return full; }, {default_branch:"main"}));
  assert.equal(page2Fetched, false);
  assert.equal(unlinked.data.questSampled, true);  // 100 > 8 enemies
  // Clause-wise throttle, primary message without headers, retryAfter 0.
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"Not abuse detection. Secondary rate limit exceeded"},
    "a","b"), /throttling/);
  assert.doesNotMatch(Core.describeLoadError({status:403,
    apiMessage:"Not abuse detection, not a secondary rate limit"},
    "a","b"), /throttling/);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"API rate limit exceeded for 1.2.3.4"},"a","b"),
    /anonymous rate limit is used up.*Try again shortly/);
  assert.doesNotMatch(Core.describeLoadError({status:403,retryAfter:0},
    "a","b"), /secondary/);
  for (const m of ["Not protected by SAML enforcement",
                   "Access does not require SAML authorization",
                   "SAML-free access", "SAML is not configured"])
    assert.doesNotMatch(Core.describeLoadError(
      {status:403,apiMessage:m},"a","b"), /requires SAML/, m);
  for (const l of ["not cyber-security","cybersecurity: none",
                   "cyber-security: low","cybersecurity formerly",
                   "formerly cyber-security"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  assert.equal(Core.enemyHp({labels:["cyber-security"]}), 3);
  // Page wiring: empty rate header, Link parsing, alias LRU pair.
  assert.match(html, /Number\(""\)===0 lies/);
  assert.match(html, /rel\\s\*=/);
  assert.match(html, /Refresh the alias twin too/);
  assert.match(html, /drop oldest pair first/);
  assert.match(html, /AbortSignal\.any/);
  // Blank-path blobs are not artifacts; cyber needs word boundaries;
  // comma clauses and negative retryAfter still diagnose honestly.
  const blank = await Core.loadRepoData("a","b", async url =>
    url.includes("/git/trees/")
      ? {tree:[{type:"blob",path:"   "},{type:"blob",path:"a.js"}]}
      : url.includes("/issues") ? []
      : url.includes("/commits") ? [{sha:"abc1234"}]
      : {default_branch:"main"});
  assert.deepEqual(plain(blank.data.files), ["   ", "a.js"]);  // blank name is legal
  for (const l of ["anticybersecurity","cybersecurityx","xcyber-security"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"Not a secondary rate limit, abuse detection triggered"},
    "a","b"), /abuse detection\)/);
  assert.match(Core.describeLoadError({status:403,retryAfter:-5},
    "a","b"), /throttling.*Try again shortly/);
  assert.match(html, /aria-errormessage", "status"/);
  assert.match(html, /!ra\.trim\(\)/);
  // questSampled false positives: complete data is not sampled.
  const allPr = Array.from({length:100},(_,i)=>({number:1000+i,
    state:"open",title:"PR",labels:[],pull_request:{url:"x"}}));
  Object.defineProperty(allPr, "linkNext", {value:false});
  const completePr = await Core.loadRepoData("a","b",
    base(() => allPr, {default_branch:"main"}));
  assert.equal(completePr.data.issues.length, 0);
  assert.equal(completePr.data.issuesKnown, true);
  assert.equal(completePr.data.questSampled, false);
  const fiftyPr = Array.from({length:50},(_,i)=>({number:1000+i,
    state:"open",title:"PR",labels:[],pull_request:{url:"x"}}));
  Object.defineProperty(fiftyPr, "linkNext", {value:true});
  const completed = await Core.loadRepoData("a","b", base(url =>
    url.includes("page=2")
      ? [{number:1,state:"open",title:"real",labels:[]}] : fiftyPr,
    {default_branch:"main"}));
  assert.equal(completed.data.questSampled, false);
  // Throttle but/dash clauses; SAML cannot-access is real; dup paths.
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"Not abuse detection but a secondary rate limit"},
    "a","b"), /secondary rate limit\)/);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"Without SAML authorization you cannot access this"},
    "a","b"), /requires SAML/);
  for (const l of ["not: bug","no: critical","never: bug",
                   "hardly a bug","anything but a bug"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  assert.match(html, /link === null/);
  const zw = await Core.loadRepoData("a","b", base(() =>
    [{number:1,state:"open",title:"\u200b\ufeff",labels:[]}],
    {default_branch:"main"}));
  assert.equal(zw.data.issuesKnown, false);
  for (const m of ["SAML authorization is optional","Optional SAML SSO",
                   "SAML enforcement is optional"])
    assert.doesNotMatch(Core.describeLoadError(
      {status:403,apiMessage:m},"a","b"), /requires SAML/, m);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"SAML is not optional"},"a","b"), /requires SAML/);
  for (const m of ["API rate limit not exceeded",
                   "Rate limit exceeded is not the cause"])
    assert.doesNotMatch(Core.describeLoadError(
      {status:403,apiMessage:m},"a","b"), /anonymous rate limit/, m);
  for (const l of ["bug-fix","security: optional","critical (optional)",
                   "optional security"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  const sparse2 = await Core.loadRepoData("a","b",
    base(() => [], {default_branch:"main"}));
  assert.equal(sparse2.data.metaKnown, false);
  for (const l of ["security-optional","critical/optional","bug: fix",
                   "cybersecurity optional"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  assert.doesNotMatch(Core.describeLoadError({status:403,
    apiMessage:"SAML optionally enforced"},"a","b"), /requires SAML/);
  // HEAD fallback non-404 error is diagnosed, not swallowed as 404.
  const fjHead403 = async url => {
    if (url.includes("/git/trees/gone")) throw httpError(404);
    if (url.includes("/git/trees/HEAD")) throw httpError(403);
    if (url.includes("/issues")) return [];
    if (url.includes("/commits")) return [{sha:"abc1234"}];
    return {default_branch:"gone", full_name:"a/b"};
  };
  await assert.rejects(Core.loadRepoData("a","b",fjHead403),
    err => err.status === 403 && !err.kind);
  const bidi = await Core.loadRepoData("a","b", base(() =>
    [{number:1,state:"open",title:"\u202e\u00ad",labels:[]}],
    {default_branch:"main", full_name:"a/b"}));
  assert.equal(bidi.data.issuesKnown, false);
  assert.equal(Core.enemyHp({labels:["b\u200bug"]}), 3);
  assert.equal(Core.enemyHp({labels:["b\u00adug"]}), 3);
  // HEAD tree 404 with meta loaded: no-branch, archived kept.
  const fjHead404 = async url => {
    if (url.includes("/git/trees/")) throw httpError(404);
    if (url.includes("/issues")) return [];
    if (url.includes("/commits")) return [{sha:"abc1234"}];
    return {default_branch:"HEAD", full_name:"a/b", archived:true};
  };
  await assert.rejects(Core.loadRepoData("a","b",fjHead404),
    err => err.kind === "no-branch" && err.archived === true);
  // size 0 with a named branch still tries HEAD first.
  const fjSize0 = async url => {
    if (url.includes("/git/trees/gone")) throw httpError(404);
    if (url.includes("/git/trees/HEAD"))
      return {tree:[{type:"blob",path:"a.js"}]};
    if (url.includes("/issues")) return [];
    if (url.includes("/commits")) return [{sha:"abc1234"}];
    return {default_branch:"gone", full_name:"a/b", size:0};
  };
  assert.deepEqual(plain((await Core.loadRepoData("a","b",fjSize0))
    .data.files), ["a.js"]);
  for (const m of ["Disabled: SAML enforcement","Not required: SAML SSO",
                   "No longer protected by SAML","SAML was removed",
                   "SAML is not optional; enforcement disabled"])
    assert.doesNotMatch(Core.describeLoadError(
      {status:403,apiMessage:m},"a","b"), /requires SAML/, m);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"SAML optional but required for admins"},"a","b"),
    /requires SAML/);
  assert.doesNotMatch(Core.describeLoadError({status:403,
    apiMessage:"API rate limit: not exceeded"},"a","b"),
    /anonymous rate limit/);
  assert.doesNotMatch(Core.describeLoadError({status:403,
    apiMessage:"Abuse detection: disabled"},"a","b"), /throttling/);
  assert.match(Core.rateLimitWhen({status:429,retryAfter:3601}),
    /about 1 hour\./);
  for (const l of ["bug: formerly","security: disabled","bug (disabled)",
                   "used to be a bug","bug fixes"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  const sparse3 = await Core.loadRepoData("a","b", base(() => [],
    {default_branch:42, full_name:"a/b"}));
  assert.equal(sparse3.data.metaKnown, false);
  const combining = await Core.loadRepoData("a","b", base(() =>
    [{number:1,state:"open",title:"\u0301\u0302",labels:[]}],
    {default_branch:"main", full_name:"a/b"}));
  assert.equal(combining.data.issuesKnown, false);
  const sub = await Core.loadRepoData("a","b", async url =>
    url.includes("/git/trees/")
      ? {tree:[{type:"blob",path:"a.js"},{type:"commit",path:"sub"}]}
      : url.includes("/issues") ? []
      : url.includes("/commits") ? [{sha:"abc1234"}]
      : {default_branch:"main", full_name:"a/b"});
  assert.equal(sub.data.treeKnown, true);  // submodule noted, not bad
  assert.match(sub.notes.join(" "), /Submodules are not explored/);
  const dup = await Core.loadRepoData("a","b", async url =>
    url.includes("/git/trees/")
      ? {tree:[{type:"blob",path:"x.js"},{type:"blob",path:"x.js"}]}
      : url.includes("/issues") ? []
      : url.includes("/commits") ? [{sha:"abc1234"}]
      : {default_branch:"main"});
  assert.match(dup.notes.join(" "), /de-duplicated/);
  assert.doesNotMatch(dup.notes.join(" "), /file-list entries could not be read/);
  // treeBad partial propagates to world/board/win, not just notes.
  for (const tree of [
      {tree:[{type:"blob",path:"a.js"},{type:"blob",path:42}]},
      {truncated:"yes",tree:[{type:"blob",path:"a.js"}]}]) {
    const partial = await Core.loadRepoData("a","b", async url =>
      url.includes("/git/trees/") ? tree
      : url.includes("/issues") ? []
      : url.includes("/commits") ? [{sha:"abc1234"}]
      : {default_branch:"main"});
    assert.equal(partial.data.treeKnown, false);
    const w = Core.buildWorld(partial.data);
    assert.match(Core.boardDescription(w), /file list did not fully load/);
  }
  // Deduped counts do not fake a sampled quest in buildWorld.
  assert.equal(Core.buildWorld({name:"a/b",commits:0,issues:[],
    files:Array(13).fill("same.js")}).questSampled, false);
  assert.equal(Core.buildWorld({name:"a/b",commits:0,files:["a.js"],
    issues:Array.from({length:9},()=>({number:1,title:"x",labels:[]}))
    }).questSampled, false);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"SAML SSO is not disabled; authorization required"},
    "a","b"), /requires SAML/);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"SAML is not optional"},"a","b"), /requires SAML/);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"Not abuse detection: a secondary rate limit applies"},
    "a","b"), /secondary rate limit\)/);
  assert.doesNotMatch(html, /filter:invert/);
  assert.match(html, /print-color-adjust:exact/);
  assert.equal(Core.enemyHp({labels:["bug formerly"]}), 2);
  assert.equal(Core.enemyHp({labels:["critical-disabled"]}), 2);
  const sparse = await Core.loadRepoData("a","b",
    base(() => [], {size:5}));
  assert.equal(sparse.data.metaKnown, false);
  const pw = Core.buildWorld({name:"a/b",commits:0,files:["a.js"],
    issues:[], treeKnown:false});
  pw.walls = []; pw.player = {x:pw.exit.x-1, y:pw.exit.y};
  pw.artifacts[0].taken = true;
  assert.match(Core.move(pw,1,0).message, /partial/);
  for (const l of ["disabled critical","removed bug","deprecated bug",
                   "obsolete security","bug: no","bug=none",
                   "(formerly) bug","bug (formerly)"])
    assert.equal(Core.enemyHp({labels:[l]}), 2, l);
  assert.match(Core.describeLoadError({status:403,
    apiMessage:"Not a secondary rate limit, API rate limit exceeded"},
    "a","b"), /anonymous rate limit/);
  assert.doesNotMatch(Core.describeLoadError({status:403,
    apiMessage:"Abuse detection is disabled"},"a","b"), /throttling/);
  assert.doesNotMatch(Core.describeLoadError({status:403,
    apiMessage:"SAML is not optional but SSO is not required"},
    "a","b"), /requires SAML/);
});

test("demo GIF, labels.yml, and Scorecard workflow stay honest", () => {
  const gif = readFileSync(new URL("../docs/demo.gif", import.meta.url));
  assert.equal(gif.subarray(0, 6).toString("ascii"), "GIF89a");
  assert.equal(gif.readUInt16LE(6), 720);
  assert.equal(gif.readUInt16LE(8), 620);
  assert.equal(gif[gif.length - 1], 0x3b); // GIF trailer
  assert.ok(gif.length > 10000);
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const zh = readFileSync(new URL("../README.zh-TW.md", import.meta.url), "utf8");
  // Rendered animation must never be passed off as a screenshot.
  assert.match(readme, /docs\/demo\.gif/);
  assert.match(readme, /Rendered animation, not a browser screenshot/);
  assert.match(zh, /docs\/demo\.gif/);
  assert.match(zh, /不是瀏覽器實機截圖/);
  const labels = readFileSync(
    new URL("../.github/labels.yml", import.meta.url), "utf8");
  const names = [...labels.matchAll(/^- name: "([^"]+)"/gm)].map(m => m[1]);
  assert.equal(names.length, 17);
  assert.equal(new Set(names).size, 17);
  for (const m of labels.matchAll(/color: "([0-9a-f]{6})"/g))
    assert.match(m[1], /^[0-9a-f]{6}$/);
  assert.equal([...labels.matchAll(/color: "/g)].length, 17);
  const scorecard = readFileSync(
    new URL("../.github/workflows/scorecard.yml", import.meta.url), "utf8");
  assert.match(scorecard, /ossf\/scorecard-action@[0-9a-f]{40}/);
  assert.match(scorecard, /publish_results: true/);
});
