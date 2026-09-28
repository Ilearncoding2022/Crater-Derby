# Crater Derby

Turn-based artillery in the browser. Aim, charge, mind the wind.

Two players share one phone (or one keyboard), or you play against the computer. The two of you start in opposite halves of a battlefield four screens wide, every shell blows a crater in the ground, the wind changes every turn, and the last vehicle standing wins.

## Play

Open `Crater Derby.html` in a browser. There's no build step, no server and no install.

| Action | Touch / mouse | Keyboard |
| --- | --- | --- |
| Move | ◀ ▶ (limited distance per turn) | ← → or A D |
| Aim | − + | ↓ ↑ or S W |
| Fire | Hold **Fire** to charge, release to shoot | Hold Space, release |
| Look around | Drag the battlefield, scroll (wheel or trackpad), or tap the minimap | |

The green tick on the Fire button marks your last shot's power.

The camera frames whoever's turn it is, leaning toward the enemy, then chases the shell and holds on the blast for a moment. Look around as much as you like: the camera stays where you put it until the shot or the next turn. The minimap across the top shows the whole field, both vehicles and any shell in the air, with a box for what's on screen. While you aim with the enemy out of view, an arrow on the edge of the screen points the way.

**Rules:** 20 seconds per turn. Long flights hit harder, up to 2×, counting from about two seconds after launch (or from a bounce); time under a parachute counts half. After 3 minutes every hit does double damage. Soil thrown out by a blast lands in heaps that are real ground: shells hit them and vehicles ride up onto them.

## Vehicles

| Vehicle | Style |
| --- | --- |
| Tank | Olive armoured crawler with a banded cannon. Heavy single shell, big crater, drifts a lot in wind. Tough but slow. |
| Buggy | Yellow dune racer with a triple-barrel gun. Fast shot that splits into three at the top of its arc. Barely affected by wind. Fragile. |
| Mortar | Teal siege carrier; the elevation gear turns as you aim. Always lobs high. The shell bounces once, then explodes, so it can reach behind hills. |
| Rocket | Launcher truck; the rocket box tilts up on a ram. Engine burns after launch for a flat, fast flight. Hits hard with a small crater. |
| Drifter | Balloon cart with a plank gondola and a propeller that spins faster in wind. Parachute mine that sails with the wind after its apex. Biggest blast, weakest armor. |

Each vehicle wears its own paint with steel, brass, wood and glass parts. Your side is shown by the numbered flag floating over it, red for player 1 and blue for player 2, streaming downwind; a marker bounces over the flag whose turn it is. Rivets and panel seams only appear where the vehicle is drawn big enough to show them.

## Battlefields

Every match picks a random time of day (dawn, noon, dusk or night) and ground (grassland, desert, snowfield or slate crater), with big hills and valleys across the whole field. The sky, sun or moon, clouds and far skyline (rolling pines, mesas, ice peaks or crystal spires, depending on the ground) are soft and painterly, and drift slower than the ground as the camera scrolls. Everything on the ground (terrain, vehicles, shells, smoke and debris) has dark outlines and flat shading, tinted to match the time of day. Small props stand on the surface (flowers, cacti, snowy rocks, crystals) and get blown away by nearby hits. In the desert a strong wind raises a sandstorm, and night skies sometimes flash with distant lightning. Craters dig through the top layer, throw soil that lands in loose heaps, and glow with embers for a while. Vehicles bounce on their suspension as they drive, kick up dust and blink their lamps, and the winner gets a few seconds of confetti on the battlefield before the results (tap or press a key to skip).

## Code layout

```
Crater Derby.html   page markup; loads everything below
css/                base (theme), menu, play (HUD and controls), results
js/                 one file per job: terrain, combat, ai, render, minimap, input…
```

The battlefield is `MAP_K` views wide (`js/core.js`) and `viewport.js` scrolls a camera along it; deeper backdrop layers pan less, so each only builds the stretch its depth can ever show. Shots fly `SHOT_K` times faster than they would on a single screen, with every timing stretched to match, so each arc keeps its shape, only bigger.

Drawing is split by layer: `backdrop.js` paints the sky, sun or moon, clouds and wind streaks into cached layers with parallax, `skyline.js` builds each ground's far skyline, `terrain.js` paints the ground itself (cached in view-wide tiles, and only the tiles a blast touches are repainted), `props.js` places and draws the small ground details, `weather.js` runs the sandstorm and the lightning, `vehicles.js` and `shells.js` draw the vehicles and the shells with their trails, and `fx.js` draws explosions, smoke, debris, confetti, blast light and embers, plus the bloom/grading/grain pass, and `minimap.js` draws the minimap and the edge arrow on top. `render.js` puts it all together in frame order.

Art settings: the outline weight, the team colours, the vehicle materials (`TONES`), the vehicle draw scale (`VEH_S`) and the hit and flag boxes (`VEH_BOX`) are in `js/core.js`; the vehicle parts are in `vehicleParts()` in `js/vehicles.js`; the time-of-day and ground palettes are in `js/scene.js`; the skyline shapes are in `js/skyline.js` and the prop colours in `js/props.js`.

The scripts are plain `<script>` tags, not ES modules, so the game runs straight from disk (`file://`). They share one global scope, so **load order matters**: code that runs as a file loads can only use what the files above it in `Crater Derby.html` define (inside functions, everything is there once the page has loaded), and a new file needs its own `<script>` tag in the right place. The first line of each file says what it's for.

The **Bloom, grading and grain** tick box in the menu also switches off the lamp glow at night and thins the sandstorm, since all of those are purely decorative. If the browser can't keep up (for example when it's drawing without the GPU), the game turns that pass off by itself first and then lowers the canvas resolution. When frames are quick again it steps back up, but never to a level that was too slow, and it never turns the pass back on if you unticked it yourself. See `js/main.js`.
