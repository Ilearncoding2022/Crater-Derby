# Crater Derby

Turn-based artillery in the browser. Aim, charge, mind the wind.

Two players share one phone (or one keyboard), or you play against the computer. The two of you start in opposite halves of a battlefield about three screens wide, every shell blows a crater in the ground, the wind changes every turn, and the last vehicle standing wins.

## Play

Open `Crater Derby.html` in a browser. There's no build step, no server and no install.

To play on a phone without a server, run `node tools/build-single.js`. It writes `dist/Crater Derby.html`, one self-contained file with the styles, scripts and font inlined, that plays offline. Copy it to the phone and open it in the browser.

| Action | Touch / mouse | Keyboard |
| --- | --- | --- |
| Move | ◀ ▶ (limited distance per turn) | ← → or A D |
| Aim | ▼ ▲ (a tap is one degree, hold to turn faster), or drag the dial on the arc in front of your gun | ↓ ↑ or S W |
| Pick a weapon | Tap one of the three chips above the controls | 1 2 3, or Q E to cycle |
| Fire | Hold **Fire** to charge, release to shoot | Hold Space, release |
| Look around | Drag the battlefield (down to look up into the sky), scroll (wheel or trackpad), or tap the minimap | |
| Zoom | The + / − buttons under the pause button, pinch with two fingers, or ctrl+wheel (a trackpad pinch) | + and − |
| Pause | The ⏸ button in the top-left corner of the battlefield | Esc or P |
| Full screen | The button in the top-right corner of the battlefield (starting a match on a phone enters it too) | |

While you aim, an arc in your team colour rings the front of your gun, spanning the angles your vehicle can aim at (each has its own range, below). The range is set by the vehicle's hull, not level ground, so the gun and its arc tilt with the slope it sits on: nose up a hill and the whole range reaches steeper, nose down and flatter, and on a steep enough slope a high aim can even lob back over your own vehicle. The knob on it marks your aim, and the number beside it (and under Angle) is always the real launch angle from level ground, so the same number is the same shot on any slope; press anywhere on the arc and drag to turn it. The green tick on the Fire button marks your last shot's power. Pausing freezes the turn timer and the shell in flight; the pause menu can also restart the match or go back to the setup. Switching away from the tab pauses too.

The camera frames whoever's turn it is, leaning toward the enemy, then chases the shell and holds on the blast for a moment. Look around as much as you like: the camera stays where you put it until the shot or the next turn. Zoom out up to twice as far to see more of the field (the ground stays along the bottom of the screen, with more sky above); your zoom stays as you set it. Dragging down lifts the view high into the sky, to watch a steep lob all the way to its top; even while you look up, the camera keeps following the shell sideways. The minimap across the top shows the whole field, both vehicles and any shell in the air, with a box for what's on screen. While you aim with the enemy out of view, an arrow on the edge of the screen points the way.

The wind gauge at the top centre shows which way the wind blows and how hard (0 to 10): its arrow grows longer, a pip lights for each unit, and it turns from white through gold to red as the wind picks up. When the wind turns round, or its strength changes by 3 or more, the gauge pops up big over the battlefield and blinks. The wind changes every turn.

**Rules:** 20 seconds per turn. Long flights hit harder and blast wider, up to 2× damage and 1.5× blast size, reached after about three seconds in the air, counting from launch; time under a parachute counts half. After 3 minutes every hit does double damage. Soil thrown out by a blast lands in heaps that are real ground: shells hit them and vehicles ride up onto them. A blast takes a round bite out of the ground: hit from above, it opens a crater to the sky, but a hit into a cliff face (or the underside of floating ground) leaves an overhang, and enough hits in one place punch a hole right through floating ground. A vehicle left with ground a long way below it, or none at all, falls: it lands with the usual fall damage, or on a floating map drops into the hazard below and is lost, whatever its health. There is no guard at an edge: drive off one and you fall. If both vehicles are lost in the same turn, it's a draw.

## Vehicles

Both sides pick from the same seven cards on the setup screen. Tap a player's chip above them (Player 1 in red, Player 2 in blue), then a card; in two-player mode Player 1's pick hands over to Player 2. Each card shows a ring and a tag in the colour of whoever picked it, and both when both did. Against the computer, **Computer picks at random** (on by default) gives it a random vehicle each match; tap the Computer chip and then a card to choose for it instead.

| Vehicle | Style | Aims (off the hull) |
| --- | --- | --- |
| Tank | Olive armoured crawler with a banded cannon. Heavy single shell, big crater, drifts a lot in wind. Tough but slow. | 25° ± 35° (−10° to 60°), starting at 25°: the turret dips a little but can't point up |
| Buggy | Yellow dune racer with a short one-shot rocket tube on an A-frame over the rear deck. Fast shot that splits into three at the top of its arc. Barely affected by wind. Fragile. | 43° ± 43° (0° to 86°): a light tube on a post swings nearly anywhere |
| Mortar | Teal siege carrier; the elevation gear turns as you aim. Always lobs high. The shell blows up and throws two small bombs, so it can reach behind hills. | 67° ± 23° (44° to 90°): lobs only |
| Rocket | Launcher truck; the rocket box tilts up on a ram. Engine burns after launch for a flat, fast flight. Short range: even a full-power lob lands only a little over halfway across the field. Hits hard with a small crater. | 30° ± 30° (0° to 60°): the ram only lifts the rocket box so far |
| Drifter | Airship: a plank gondola floating under a long striped envelope, tilting with the ground below like the rest, with no wheels, and a propeller that spins faster in wind. It drives up any slope and takes no fall damage, though with nothing under it on a floating map it sinks, slowly, into the hazard like anything else. Parachute mine that sails with the wind after its apex. Biggest blast, weakest armor. | 12° ± 48° (−36° to 60°): fires down over the gondola's side; the balloon blocks steep shots |
| Oak | An old oak growing out of an iron-hooped barrel on a plank cart; a rope-lashed bough with a carved bucket is its catapult arm, and a lantern hangs from a side branch. The slowest vehicle and the toughest. **Regrowth**: gets 5 HP back at the start of each of its turns. **Deep Roots**: a grapple anchor hurts it but can't drag it. | 55° ± 25° (30° to 80°): a catapult arm flings upward, never flat |
| Frog | A chunky bullfrog in brass flying goggles and a leather girth strap. It has no gun: its main shot is the frog itself, so its eyes follow the aim. Its own leaps never cause fall damage. | 45° ± 35° (10° to 80°) |

### Weapons

Every vehicle carries two standard weapons, free to use every turn, and an ultimate. You earn one shot of the ultimate on every 3rd turn of your own (turns 3, 6, 9 and so on) and can hold up to 3; a shot earned while you already hold 3 is lost. A shot earned this turn can be fired this turn. The chip shows the shots you hold, or counts down the turns to the next one. Firing it switches you back to the first weapon.

| Vehicle | Standard 1 | Standard 2 | Ultimate |
| --- | --- | --- | --- |
| Tank | **Heavy Shell**: big crater, hard hit, drifts in wind | **Sabot Round**: faster and flatter, barely drifts, bores through up to about 90 units of ground (so it can clear a ridge), smaller hit | **Triple Salvo**: three heavy shells in quick succession, short, on target and long |
| Buggy | **Splitter**: splits into three at the top of its arc | **Scattergun**: five pellets in a fan; fairly short range, hardest up close, down to 30% far off | **Cluster Storm**: splits into three, then each splits into three again |
| Mortar | **Bouncer**: blows up, then throws two small bombs in a fan that blow where they land (each with half the damage and a smaller blast) | **Roller**: lands and rolls downhill, grinding any enemy it rolls through (14 damage a second while touching, ticking about 17 times a second), and goes off where it stops, so a target in a dip takes a beating | **Bunker Buster**: burrows in and blows a huge pit, so the target drops in and takes fall damage too |
| Rocket | **Booster**: engine burn for a flat, fast flight | **Swarm Pods**: three mini rockets that wander apart | **Airstrike**: a flare plants where the shot lands and five missiles rain down around it |
| Drifter | **Chute Mine**: sails with the wind after its apex | **Grapple Anchor**: barely hurts, but hooks the vehicle it hits (or lands next to) and drags it about two vehicle lengths the way the anchor flew; dragged off a ledge, it takes fall damage | **Thunderhead**: a storm cloud that drifts on the wind and strikes the ground below it five times |
| Oak | **Acorn**: a heavy acorn, hard hit and a big crater, drifts in wind | **Root Snare**: a root tunnels under the ground, ignoring hills and wind, as far as you charge it (up to about 2,400 units along the ground), then bursts up; the vehicle right over it takes a little damage and is **snared**: it can't drive (or leap) on its next turn, though it can still aim and fire | **Uproot**: giant roots burst out where it lands and throw every enemy vehicle in reach about 150 units into the air; it lands with the usual fall damage (a Drifter just sinks back) |
| Frog | **Belly Flop**: the frog leaps along the arc and stomps where it lands, and stays there. Landing on a vehicle hurts it most and bounces the frog off beside it. The stomp never hurts the frog | **Tongue Lash**: a near-straight lash with no wind; the charge sets its reach, up to about 650 units. A hard hit on the vehicle it touches, no blast | **Frogspawn**: a clutch that hatches four froglets where it lands (just clear of a vehicle, if it lands on or against one). They hop along the ground to the enemy and pop on it one by one; ground too steep turns them back for good, and each pops after eight hops |

The long-flight bonus and double damage apply to every weapon, except that Root Snare travels underground and so never earns the long-flight bonus. A shell that strikes a vehicle's body does its full damage, however high on the body it hits.

Each vehicle wears its own paint with steel, brass, wood and glass parts. Over each vehicle floats its health tag: the player's number, then a bar of five segments (20% of its health each) in the side's colour, red for player 1 and blue for player 2. A hit leaves the lost part pale for a moment before it drains away, and a marker bounces over the tag whose turn it is. Rivets and panel seams only appear where the vehicle is drawn big enough to show them.

Three more vehicles are planned, all animals. The options for each, and the rules a new vehicle follows, are in [docs/new-vehicles.md](docs/new-vehicles.md).

## Battlefields

The setup screen sets the battlefield: the time of day (dawn, noon, dusk or night), the ground (grassland, desert, snowfield or slate crater), the terrain (grounded, reaching down to the bottom of the world as it always has, or floating: hanging in the air, thick in the middle and thinner toward its tips, over the sea on grassland, quicksand in the desert, icy water on the snowfield and lava in slate crater), the layout (one piece; islands, two to five landmasses about as high as each other with channels of that same hazard between them, grounded ones sloping down to their shores; or tiers, lower ground with floating islands above it and sometimes a third level of small ones on top, always with room for a vehicle underneath), the map size (tiny, small, medium or large: 40%, 75%, 100% or 125% of the standard width, with the starting gap between the vehicles scaled to match) and how hilly it is, on a five-step slider from very mountainous (tall, wide peaks and deep valleys, with more slopes too steep to drive up) to very flat (gentle rolls). Every map gives both sides a fair start: each vehicle starts on ground open to the sky, well in from any drop, and a layout is thrown out and made again until the two start points are about as high as each other, with about as much room to move and about as far from a drop. Each option starts on Random, which picks again every match, and they go back to Random when the page is reopened. A small painting of the battlefield beside the options shows what they make, with a strip along its top as wide as the map is (against a large one), with a new example every couple of seconds for anything left on Random. The sky, sun or moon, clouds and far skyline (rolling pines, mesas, ice peaks or crystal spires, depending on the ground) are soft and painterly, and drift slower than the ground as the camera scrolls. Everything on the ground (terrain, vehicles, shells, smoke and debris) has dark outlines and flat shading, tinted to match the time of day. Small props stand on the surface (flowers, cacti, snowy rocks, crystals) and get blown away by nearby hits. In the desert a strong wind raises a sandstorm, and night skies sometimes flash with distant lightning. Craters dig through the top layer, throw soil that lands in loose heaps, and glow with embers for a while. Vehicles bounce on their suspension as they drive, kick up dust and blink their lamps, and the winner gets a few seconds of confetti on the battlefield before the results (tap or press a key to skip).

## Code layout

```
Crater Derby.html   page markup; loads everything below
css/                base (theme), menu, play (HUD and controls), results
js/                 one file per job: terrain, combat, ai, render, minimap, input…
docs/               design notes: the plan and options for new vehicles
```

The ground is two-dimensional (`js/terrain.js`): each column holds its solid runs from the top down, so layers of ground can sit over one another with open air between. Physics asks for the surface under a given point (`surfAt`, `solidAt`), never just the column's top, so nothing standing under an overhang is caught by the ground above it. Before each repaint the runs are traced into an outline: surfaces (chains of run tops that join across neighbouring columns), undersides, and the sides that close it where a tip, a cave or a hole starts or ends; the painter fills the shape and draws each part in its own style. Maps are built from pieces of ground (`makeLayout`): each piece follows the hill profile at its own height, floating ones with a bottom and tips, grounded ones sloping down to a shore; the start points are picked from them (`pickSpawns`). The hazard under floating ground and in the channels, its splashes and its per-biome looks are in `js/hazard.js`; falling, landing and sinking are in `js/combat.js` (`stepFalls`).

The battlefield is `MAP_K` tiles of `TILE_W` wide, and the screen shows `VIEW_ZOOM_OUT` times a tile across (`js/core.js`); `viewport.js` scrolls a camera along it; deeper backdrop layers pan less, so each only builds the stretch its depth can ever show. Shots fly `SHOT_K` times faster than they would on a single screen, with every timing stretched to match, so each arc keeps its shape, only bigger.

Drawing is split by layer: `backdrop.js` paints the sky, sun or moon, clouds and wind streaks into cached layers with parallax, `skyline.js` builds each ground's far skyline, `terrain.js` paints the ground itself (cached in `TILE_W`-wide tiles, and only the tiles a blast touches are repainted), `props.js` places and draws the small ground details, `weather.js` runs the sandstorm and the lightning, `vehicles.js` and `shells.js` draw the vehicles and the shells with their trails, and `fx.js` draws explosions, smoke, debris, confetti, blast light and embers, plus the bloom/grading/grain pass, and `minimap.js` draws the minimap and the edge arrow on top. `render.js` puts it all together in frame order.

Weapon settings (the `ARMS` table: names, stats and which tricks each has, plus when ultimates unlock) are in `js/core.js`, and their flight behaviour is in `js/combat.js`. Art settings: the outline weight, the team colours, the vehicle materials (`TONES`), the vehicle draw scale (`VEH_S`) and the hit and flag boxes (`VEH_BOX`) are in `js/core.js`; the vehicle parts are in `vehicleParts()` in `js/vehicles.js`; the time-of-day and ground palettes are in `js/scene.js`; the skyline shapes are in `js/skyline.js` and the prop colours in `js/props.js`.

The scripts are plain `<script>` tags, not ES modules, so the game runs straight from disk (`file://`). They share one global scope, so **load order matters**: code that runs as a file loads can only use what the files above it in `Crater Derby.html` define (inside functions, everything is there once the page has loaded), and a new file needs its own `<script>` tag in the right place. The first line of each file says what it's for.

The **Bloom, grading and grain** tick box in the menu also switches off the lamp glow at night and thins the sandstorm, since all of those are purely decorative. If the browser can't keep up (for example when it's drawing without the GPU), the game turns that pass off by itself first and then lowers the canvas resolution. When frames are quick again it steps back up, but never to a level that was too slow, and it never turns the pass back on if you unticked it yourself. See `js/main.js`.
