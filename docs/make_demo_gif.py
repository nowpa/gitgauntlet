#!/usr/bin/env python3
"""Regenerate docs/demo.gif (animated demo dungeon).

Maintainer tool, not part of the zero-dependency game: it
needs Node (to run the real game core extracted from
index.html -- buildWorld/demoData/move, so the animation
shows actual game logic, not a mock-up) and Pillow (to
render frames). The result is a rendered illustration
animation, NOT a browser screenshot: the HUD is simplified
and no browser chrome, form, buttons, or log are shown.
README captions must keep saying so.

Usage: python3 docs/make_demo_gif.py
"""

import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WIDTH, HEIGHT = 720, 620
TILE = 36
HUD = 80
FRAME_MS = 180

NODE_SIM = r"""
const fs = require("fs"), vm = require("vm");
const html = fs.readFileSync(process.argv[1], "utf8");
const src = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const sb = { URL, URLSearchParams, AbortController,
             module: { exports: {} } };
vm.runInNewContext(src, sb);
const C = sb.module.exports;
let s = C.buildWorld(C.demoData());
const snap = () => JSON.parse(JSON.stringify({
  walls: s.walls, player: s.player, exit: s.exit,
  artifacts: s.artifacts, enemies: s.enemies,
  hearts: s.hearts, maxHearts: s.maxHearts, xp: s.xp,
  status: s.status, message: s.message,
  questDone: C.questDone(s),
}));
const frames = [snap()];
// BFS to the nearest remaining target (artifact tile, enemy
// tile -- moving into it attacks -- or the exit once the
// quest is done), stepping through the real move() so
// pickups, combat, hearts, and XP are the game's own.
for (let step = 0; step < 400 && s.status === "playing"; step++) {
  const targets = new Set();
  for (const a of s.artifacts) if (!a.taken) targets.add(a.x + "," + a.y);
  for (const e of s.enemies) if (e.alive) targets.add(e.x + "," + e.y);
  if (C.questDone(s)) targets.add(s.exit.x + "," + s.exit.y);
  if (!targets.size) break;
  const walls = new Set(s.walls);
  if (!C.questDone(s)) walls.add(s.exit.x + "," + s.exit.y);
  const prev = new Map([[s.player.x + "," + s.player.y, null]]);
  const queue = [s.player];
  let goal = null;
  while (queue.length && !goal) {
    const c = queue.shift();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const n = { x: c.x + dx, y: c.y + dy }, k = n.x + "," + n.y;
      if (walls.has(k) || prev.has(k)) continue;
      prev.set(k, c);
      if (targets.has(k)) { goal = n; break; }
      queue.push(n);
    }
  }
  if (!goal) break;
  let cur = goal;
  while (prev.get(cur.x + "," + cur.y) &&
         !(prev.get(cur.x + "," + cur.y).x === s.player.x &&
           prev.get(cur.x + "," + cur.y).y === s.player.y))
    cur = prev.get(cur.x + "," + cur.y);
  s = C.move(s, cur.x - s.player.x, cur.y - s.player.y);
  frames.push(snap());
}
process.stdout.write(JSON.stringify(frames));
"""


def simulate():
    out = subprocess.run(
        ["node", "-e", NODE_SIM, os.path.join(ROOT, "index.html")],
        check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def font(size, bold=False):
    from PIL import ImageFont
    names = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf"
        % ("-Bold" if bold else ""),
        "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    ]
    for name in names:
        if os.path.exists(name):
            return ImageFont.truetype(name, size)
    return ImageFont.load_default()


def render(frame):
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (WIDTH, HEIGHT), "#0d1117")
    d = ImageDraw.Draw(img)
    taken = sum(1 for a in frame["artifacts"] if a["taken"])
    closed = sum(1 for e in frame["enemies"] if not e["alive"])
    title = "GitGauntlet — demo/gauntlet-keep"
    if frame["status"] == "won":
        title += " — escaped!"
    d.text((16, 10), title, fill="#e6edf3", font=font(22, bold=True))
    d.text((16, 42),
           "Hearts %d/%d   XP %d   Artifacts %d/%d   Issues %d/%d"
           % (frame["hearts"], frame["maxHearts"], frame["xp"],
              taken, len(frame["artifacts"]),
              closed, len(frame["enemies"])),
           fill="#8b949e", font=font(18))
    walls = set(frame["walls"])
    glyph = font(26, bold=True)

    def cell(x, y, char, color):
        d.text((x * TILE + TILE / 2, HUD + y * TILE + TILE / 2),
               char, fill=color, font=glyph, anchor="mm")

    for y in range(15):
        for x in range(20):
            if "%d,%d" % (x, y) in walls:
                d.rectangle([x * TILE, HUD + y * TILE,
                             (x + 1) * TILE - 1,
                             HUD + (y + 1) * TILE - 1],
                            fill="#57606a")
    ex, ey = frame["exit"]["x"], frame["exit"]["y"]
    cell(ex, ey, "▣" if frame["questDone"] else "▦",
         "#3fb950" if frame["questDone"] else "#58a6ff")
    for a in frame["artifacts"]:
        if not a["taken"]:
            cell(a["x"], a["y"], "◆", "#d29922")
    for e in frame["enemies"]:
        if e["alive"]:
            cell(e["x"], e["y"], "✕", "#f85149")
    cell(frame["player"]["x"], frame["player"]["y"], "@", "#3fb950")
    return img


def main():
    try:
        import PIL  # noqa: F401
    except ImportError:
        sys.exit("Pillow is required: pip install pillow")
    states = simulate()
    # Every second step keeps the loop near 8 seconds; the
    # final frame is always kept and held so the ending reads.
    sampled = states[::2]
    if sampled[-1] is not states[-1]:
        sampled.append(states[-1])
    frames = [render(f) for f in sampled]
    out = os.path.join(ROOT, "docs", "demo.gif")
    durations = [FRAME_MS] * len(frames)
    durations[-1] = 1500
    frames[0].save(out, save_all=True, append_images=frames[1:],
                   duration=durations, loop=0)
    print("wrote %s (%d frames, %dx%d)"
          % (out, len(frames), WIDTH, HEIGHT))


if __name__ == "__main__":
    main()
