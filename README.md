# Crater Derby

Turn-based artillery in the browser. Aim, charge, mind the wind.

Two players share one phone (or one keyboard), or you play against the computer. Every shell blows a crater in the ground, the wind changes every turn, and the last vehicle standing wins.

## Play

Open `Crater Derby.html` in a browser. There's no build step, no server and no install.

| Action | Touch / mouse | Keyboard |
| --- | --- | --- |
| Move | ◀ ▶ (limited distance per turn) | ← → or A D |
| Aim | − + | ↓ ↑ or S W |
| Fire | Hold **Fire** to charge, release to shoot | Hold Space, release |

The green tick on the Fire button marks your last shot's power.

**Rules:** 20 seconds per turn. Long flights hit harder, up to 2×, counting from a second after launch (or from a bounce); time under a parachute counts half. After 3 minutes every hit does double damage. Soil thrown out by a blast lands in heaps that are real ground: shells hit them and vehicles ride up onto them.

## Vehicles

| Vehicle | Style |
| --- | --- |
| Tank | Heavy single shell, big crater, drifts a lot in wind. Tough but slow. |
| Buggy | Fast shot that splits into three at the top of its arc. Barely affected by wind. Fragile. |
| Mortar | Always lobs high. The shell bounces once, then explodes, so it can reach behind hills. |
| Rocket | Engine burns after launch for a flat, fast flight. Hits hard with a small crater. |
| Drifter | Parachute mine that sails with the wind after its apex. Biggest blast, weakest armor. |

## Battlefields

Every match picks a random time of day (dawn, noon, dusk or night) and ground (grassland, desert, snowfield or slate crater). The sky, sun or moon, clouds and far skyline (rolling pines, mesas, ice peaks or crystal spires, depending on the ground) are soft and painterly, and drift slower than the ground when the camera moves. Everything on the ground (terrain, vehicles, shells, smoke and debris) has dark outlines and flat shading, tinted to match the time of day. Small props stand on the surface (flowers, cacti, snowy rocks, crystals) and get blown away by nearby hits. In the desert a strong wind raises a sandstorm, and night skies sometimes flash with distant lightning. Craters dig through the top layer, throw soil that lands in loose heaps, and glow with embers for a while. Vehicles bounce on their suspension as they drive, kick up dust and blink their lamps, and the winner gets a few seconds of confetti on the battlefield before the results (tap or press a key to skip).

## Code layout

```
Crater Derby.html   page markup; loads everything below
css/                base (theme), menu, play (HUD and controls), results
js/                 one file per job: terrain, combat, ai, render, input…
```

Drawing is split by layer: `backdrop.js` paints the sky, sun or moon, clouds and wind streaks into cached layers with parallax, `skyline.js` builds each ground's far skyline, `terrain.js` paints the ground itself, `props.js` places and draws the small ground details, `weather.js` runs the sandstorm and the lightning, `vehicles.js` and `shells.js` draw the vehicles and the shells with their trails, and `fx.js` draws explosions, smoke, debris, confetti, blast light and embers, plus the bloom/grading/grain pass. `render.js` puts it all together in frame order.

Art settings: the outline weight and the vehicle and team colours are in `js/core.js`; the time-of-day and ground palettes are in `js/scene.js`; the skyline shapes are in `js/skyline.js` and the prop colours in `js/props.js`.

The scripts are plain `<script>` tags, not ES modules, so the game runs straight from disk (`file://`). They share one global scope, so **load order matters**: code that runs as a file loads can only use what the files above it in `Crater Derby.html` define (inside functions, everything is there once the page has loaded), and a new file needs its own `<script>` tag in the right place. The first line of each file says what it's for.

The **Bloom, grading and grain** tick box in the menu also switches off the lamp glow at night and thins the sandstorm, since all of those are purely decorative. If the browser can't keep up (for example when it's drawing without the GPU), the game turns that pass off by itself first and then lowers the canvas resolution. When frames are quick again it steps back up, but never to a level that was too slow, and it never turns the pass back on if you unticked it yourself. See `js/main.js`.
