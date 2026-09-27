# Crater Derby

Turn-based artillery in the browser. Aim, charge, mind the wind.

Two players share one phone (or one keyboard), or you play against the computer. Every shell blows a crater in the ground, the wind changes every turn, and the last vehicle standing wins.

## Play

Open `Crater Derby.html` in a browser. There's no build step, no server and no install.

| Action | Touch / mouse | Keyboard |
| --- | --- | --- |
| Move | ◀ ▶ (limited distance per turn) | ← → |
| Aim | − + | ↓ ↑ |
| Fire | Hold **Fire** to charge, release to shoot | Hold Space, release |

The green tick on the Fire button marks your last shot's power.

**Rules:** 15 seconds per turn. Long flights hit harder, up to 2× (time under a parachute doesn't count). After 3 minutes every hit does double damage.

## Vehicles

| Vehicle | Style |
| --- | --- |
| Tank | Heavy single shell, big crater, drifts a lot in wind. Tough but slow. |
| Buggy | Fast shot that splits into three at the top of its arc. Barely affected by wind. Fragile. |
| Mortar | Always lobs high. The shell bounces once, then explodes, so it can reach behind hills. |
| Rocket | Engine burns after launch for a flat, fast flight. Hits hard with a small crater. |
| Drifter | Parachute mine that sails with the wind after its apex. Biggest blast, weakest armor. |

## Code layout

```
Crater Derby.html   page markup; loads everything below
css/                base (theme), menu, play (HUD and controls), results
js/                 one file per job: terrain, combat, ai, render, input…
```

The scripts are plain `<script>` tags, not ES modules, so the game runs straight from disk (`file://`). They share one global scope, so **load order matters**: a file can use anything defined in the files above it in `Crater Derby.html`. The first line of each file says what it's for.

If the browser can't keep up (for example when it's drawing without the GPU), the game turns off the bloom/grading/grain pass and then lowers the canvas resolution by itself. See `js/main.js`.
