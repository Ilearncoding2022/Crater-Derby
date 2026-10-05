# New vehicles

Where the roster is heading: what has been built, the rules a new vehicle follows, the options for the last Wave 2 slot, Wave 3, and Wave 4.

## Where things stand

- **Wave 1 (shipped):** the **Oak** and the **Frog**. Their rules are in the Vehicles and Weapons tables in the [README](../README.md).
- **Wave 2 (in progress):** three animals, one for each role below. The **Skunk** (slot 2) and the **Pistol Shrimp** (slot 3) are built, and their rules are in the README. Slot 1, the trapper, is still open: the Spider or the Octopus below.
- **Wave 3 (in progress):** three animals that each take on an existing play style, with a twist. All three are built: the **Thunderbird** (like the Drifter: the wind), the **Porcupine** (like the Rocket: cluster shots) and the **Dung Beetle** (like the Mortar: rolling shots). See Wave 3 below.
- **Wave 4 (built):** the last three, bringing the roster to 15 with three vehicles per element: the **Crocodile** (Water), the **Drill Mole** (Steel, a machine) and the **Dragon** (Fire). Their rules are in the README; the design and the code notes are in Wave 4 below.

## What a new vehicle has to do

- **Own a play style no other vehicle has.** The first five cover heavy direct fire (Tank), speed and spread (Buggy), high lobs and pits (Mortar), short flat power shots (Rocket), and riding the wind and dragging enemies (Drifter). The Oak outlasts and pins enemies from below, and the Frog uses its own leap as its shot.
- **Every weapon comes from the creature.** Each shot is something the real animal (or plant) does, so you can guess a card's weapons from its picture.
- **The animal is the vehicle.** Like the Frog, it wears the game's materials (brass, leather, wood, glass) as gear, and its gun is part of its body, so the aim reads straight off it.
- **One new system each.** With teams, up to eight vehicles can share the field, of any mix of kinds, so a match can carry many vehicles' rules at once. One new system per vehicle keeps a mixed match readable.
- **Drawn like the rest.** Each one is a `vehicleParts()` entry in `js/vehicles.js`, with any new materials added to `TONES` in `js/core.js`, drawn by the unchanged `drawVehicle()`.

## Wave 2: the three roles

The three slots keep the roles picked for the original garden set, because nothing in the game covers them yet:

| Slot | Role | First planned as |
| --- | --- | --- |
| 1 | Trapper: hazards that stay on the field and punish moving, or staying put | Flytrap |
| 2 | Attrition on the wind: clouds that drift with each turn's wind and hurt over time | Mushroom |
| 3 | Straight-line sniper: shots with no drop and no wind that need a clear line | Sunflower |

The three plants were dropped in favour of animals, and their drawings were never added to the game. Two animals are proposed for each slot, the recommended one first.

### Slot 1: the trapper

**Spider (recommended).** A round, fuzzy garden spider with a row of big shiny eyes and a yellow-striped abdomen, in a brass-studded harness. Its front legs swing the silk, so they show the aim.

- **Web Net:** a silk ball that bursts into a web across the ground where it lands, lasting 3 turns. A vehicle that drives into it, or ends its turn on it, gets stuck (no more driving that turn) and takes a little damage. Any blast cuts the web.
- **Bolas:** a sticky ball on a silk line, the way real bolas spiders hunt. It wraps the vehicle it hits and reels it about 130 units toward the spider, and any web on the way catches it. Like the Grapple Anchor, it can't move an Oak (Deep Roots).
- **Cocoon (ultimate):** a big silk bomb that does solid damage and locks the target's gun. On its next turn it must fire at the angle it was left at, though it still chooses its power.
- **Pros:** a web is the easiest trap to read; Web Net then Bolas is a clear combo; a locked aim is a new effect, different from the Oak's no-driving snare.
- **Cons:** some players dislike spiders (a cute style helps, but won't win everyone over); the Bolas pull is the Drifter's anchor in reverse.

**Octopus.** An orange octopus in a brass diving bell with portholes, tentacles curling out underneath to walk on. One tentacle holds the aim.

- **Tentacle Trap:** a tentacle tip that roots in the ground for 3 turns and wraps any vehicle that drives into it or ends its turn beside it: damage, and no more driving that turn.
- **Ink Blot:** an ink bomb that splats the vehicle it hits or lands next to. On their next turn, that player can't see the wind reading or their aim arc.
- **Kraken (ultimate):** four giant tentacles burst from the ground round the landing spot and slam down one after another.
- **Pros:** no spider worries; hiding information is a new kind of effect; the diving bell is a charming vehicle.
- **Cons:** losing the wind reading can feel unfair and barely affects the computer; the trap is close to the Flytrap's; Kraken repeats the several-hits ultimate that Airstrike, Thunderhead and Frogspawn already use.

### Slot 2: attrition on the wind

**Skunk (recommended).** A chubby black-and-white skunk with a collar and a brass bell. Its big fluffy tail arches over its back and is the gun, rising and falling with the aim.

- **Stink Bomb:** bursts into a green cloud that hangs for the enemy's next 3 turns, drifting with each turn's wind. An enemy that starts its turn inside it takes 10.
- **Musk Spray:** a short, wide spray that makes what it hits reek. The reek follows the target wherever it drives and hurts it at the start of its next two turns, so it can't be walked away from like a cloud.
- **Big Stink (ultimate):** one huge cloud, about four vehicles wide, that lasts 4 turns and hurts more each turn.
- **Pros:** instantly readable and funny; the per-turn wind matters across the whole field; the tail shows the aim very clearly.
- **Cons:** damage over time is less satisfying than a big explosion; clouds need the new field-objects system (below); stink jokes won't suit everyone.

**Bumblebee.** A fat, fuzzy bumblebee that walks on six legs with its little wings buzzing, rather than flying, so it doesn't copy the Drifter's hovering. The stinger end aims.

- **Swarm:** a buzzing cloud of bees that hangs where it lands for 3 turns, drifting with the wind and stinging anything that starts its turn inside.
- **Honey Glob:** a sticky splat. The vehicle it hits can drive only a third as far on its next turn, and the honey puddle slows anything that drives through it.
- **Angry Swarm (ultimate):** bees that chase the enemy and sting at the start of each of its next 3 turns, unless it drives far enough away to lose them.
- **Pros:** everyone knows bees; honey is a softer kind of control (a slow, where the Oak's snare is a full stop).
- **Cons:** overlaps the Skunk, since both are cloud vehicles, so pick one; a chasing swarm has to stay escapable or it feels like unavoidable damage.

### Slot 3: the straight-line sniper

**Pistol Shrimp (recommended).** A pink shrimp wearing a water-filled brass diving helmet, with one giant claw that is its gun. The claw points along the aim like a barrel.

- **Snap Shot:** the claw snaps and fires a bubble dead straight, with no drop and no wind, stopping at the first ground or vehicle. The charge sets its reach, and it hits hardest at the very end of it, so the skill is charging just enough.
- **Ricochet Snap:** a smaller bubble that bounces off the ground up to twice before it pops, so it can bank round a ridge the straight shot can't reach.
- **Boiling Bubble (ultimate):** a real pistol shrimp's bubble briefly gets nearly as hot as the surface of the sun. This one burns through about 300 units of ground, leaving a trench, and bursts on the first vehicle beyond.
- **Pros:** the claw-as-gun is the clearest shape of any option; bank shots are a skill no other vehicle has; it doesn't depend on the time of day, which avoids the Sunflower's weak nights.
- **Cons:** a less familiar animal, and a shrimp on land needs the helmet to make sense; like the Sunflower, it could be too consistent on very flat maps.

**Archerfish.** A silver, black-banded fish in a round, brass-rimmed fishbowl on a little wheeled cart. It turns in the bowl to aim, mouth at the surface.

- **Water Jet:** real archerfish knock insects off leaves with jets of water. This is a fast, near-straight jet with no wind; the charge sets its reach.
- **Lob Spit:** a big blob of water lobbed high like a normal shell, for targets behind hills. Its splash washes the target a short way down whatever slope it's on.
- **Hydro Cutter (ultimate):** a high-pressure jet that cuts through a ridge and hits hard beyond it.
- **Pros:** the best-known sniper animal; the fishbowl cart is charming; washing targets downhill uses the terrain in a new way.
- **Cons:** a fish turning in a round bowl shows the aim less clearly than a claw; Lob Spit is plainer than Ricochet Snap.

### Or change a role

- **Antlion:** digs funnel pits that slide vehicles down into its jaws. Pro: the traps are made of real terrain. Con: an obscure animal, and vehicles would need new sliding physics.
- **Beaver:** logs that roll and stop as walls, plus a tail-slap shockwave. Pro: a builder role. Con: a mound-building shot (the Drifter's Dirt Clod) was already tried and dropped.
- **Elephant:** a trunk hose that pushes vehicles, plus a ground-stomp shockwave. Pro: very satisfying. Con: overlaps the Drifter's drag.
- **Snail:** slime that makes the ground slippery, so vehicles slide downhill. Pro: a new kind of terrain control. Con: needs the same sliding physics as the Antlion.

### Recommendation: Spider, Skunk, Pistol Shrimp

These keep the three roles, so the shared systems below serve all of them: things that stay on the field (webs and clouds) and straight shots (the Shrimp). Each also adds an effect the plants didn't have: a locked aim, a reek that follows you, and bank shots.

- **Pros:** a more varied roster (five machines, one plant and four animals); every weapon comes from something the real animal does.
- **Cons:** all three still need drawing before Wave 2 is built.

## What Wave 2 needs in the engine

Built with the Skunk and the Pistol Shrimp unless marked **to do**.

- **Things that stay on the field between turns:** stink clouds are the `stinks` list in `js/stink.js`. `stinkTurn()` runs in `nextTurn()`: clouds age and drift at the same turn changes as the weather (`stormTick()`), then hurt the vehicle about to move if it starts inside. Blasts don't clear them. They're drawn in `render.js` and marked on the minimap. **To do (trapper):** webs or traps can follow the same pattern. Players and the computer both drive through `driveStep()` in `js/match.js`, so that is the one place to check driving into a web, plus `towStep()` for dragged vehicles. Vehicles also move by leaping (Belly Flop), being knocked back (`shove()`), thrown (Uproot) or falling; decide whether a web catches a vehicle that lands in it. A web that any blast cuts would be the first field object cleared in `impact()`.
- **New status effects:** the reek (`reek` and `reekBy` on the player, set by `reek()` in `js/stink.js`), next to the Oak's snare (`snared` and `snaredNow`). **To do:** a locked aim (Spider).
- **Damage over time and double damage:** clouds and reek count twice once double damage is on, like the Roller's grind (the Stink Bomb's 10 becomes 20).
- **Straight shots:** `snapStep()` in `js/combat.js` flies them with no gravity, no wind and no long-flight bonus, at a fixed speed (`SNAP_V`), with the charge setting the reach. The Ricochet Snap bounces with `reflect()`. The Boiling Bubble counts the ground it passes through and `stepProjectiles()` carves its trench, so the computer's simulation never changes the terrain.
- **Computer movement:** `aiCanDrive()` in `js/ai.js` won't drive into a stink cloud, and `planAI()` drives out of one the vehicle starts its turn in, the nearer way. **To do:** the same for webs.
- **Computer and teammates:** `hurtsTeam()` counts a stink cloud's half width plus a turn's worst drift around where it lands (`spread` from `flySim()`). That covers the first turn, not a cloud that drifts onto teammates later.
- **Computer aim for straight shots:** a snap goes where its angle points, whatever the power, so `solve()` tries every degree at full reach and gives it just enough power to arrive (a Snap Shot hits hardest there). Straight shots always solve fresh instead of bracketing from the last miss, wobble ±1.5° rather than ±6°, and switch between Snap Shot and Ricochet Snap when one has no clear line.
- **Menu:** the gallery's three-column grid now holds nine vehicles and Random (10 cards, 4 rows) and fits beside the team panels on desktop and phone. The trapper makes 11 cards, still 4 rows.

## Wave 2 with teams

Team battles came after these proposals, and blasts hurt teammates. How the Skunk answers each question (the trapper should match):

- **Friendly fire for lingering hazards:** stink clouds and reek hurt every vehicle, teammates too, as blasts do, except that a Skunk's own stink never hurts it and other Skunks', ally or enemy, cost it only 75% (`stinkK` in `VEH`).
- **Counting turns:** clouds age at the weather's turn changes, so a Stink Bomb's cloud stays for the other side's next 3 turns (3 turns of each of its vehicles, with teams). Reek counts the soaked vehicle's own turns.
- **Effects on one vehicle, not one player:** reek sits on the vehicle it soaked. Likewise the Ink Blot (if chosen) should hide the wind and aim arc only on the splatted vehicle's turn, and the Cocoon should lock only that vehicle's gun.

## Wave 2 balance to watch

From computer-against-computer matches (the computer plays both sides, so these say as much about its aim as about the vehicles):

- **Skunk** won about half its one-on-ones (against Tank, Buggy, Drifter and Pistol Shrimp). Its clouds did 50 to 160 damage a match. It rarely uses Musk Spray because matches start further apart than the spray reaches. Two Skunks can only hurt each other with direct hits, so a Skunk mirror runs long.
- **Pistol Shrimp** beat the Tank 2 of 3 and lost all 3 to the Mortar, which lobs over the hills the shrimp needs a clear line through. The Boiling Bubble is its best weapon (often 80 to 180 a match).
- **Reach:** snaps reach about 3,000 units at full charge (the Boiling Bubble about 3,400), about as far as a full-power lob. At 1,800 the shrimp couldn't reach across a medium map's opening gap.

## Wave 3: animals on existing play styles

Wave 3 gives three existing play styles an animal of their own, each with a twist so it doesn't copy the original:

| Like the | Style | Animal | Status |
| --- | --- | --- | --- |
| Drifter | Shots that depend on the wind, so they need accuracy | Thunderbird | Built |
| Rocket | Cluster shots | Porcupine | Built |
| Mortar | Rolling shots | Dung Beetle | Built |

### Thunderbird (built; since 2026-10-04 drawn as the Phoenix, and named so in the game)

A golden eagle in brass flying goggles and a leather chest harness. It's a bird on its own, with no cart.

- **How it looks:** its wings beat all the time: slowly while it waits, faster on its turn and when it moves, wider in a strong wind, and with one big downbeat when it fires. Gold sparks snap off its body every so often (more often in wind) and glints run over its feathers. It opens its beak to fire.
- **How it moves:** like the Drifter (`hover`), plus `upright`, which keeps it level over a slope.

Its rules are in the README.

**New system: arcs the wind stretches.** An arc reaches 40 units upwind (or in a calm), plus 16 per unit of wind downwind, so up to 200. All of the Thunderbird's lightning is gold, so it can't be mistaken for the weather's or the Thunderhead's blue.

In the code (`js/thunder.js`):
- `arcReach()` and `inArc()` measure an arc's reach.
- `ballArcs()` runs Ball Lightning's arcs in flight, once per vehicle.
- `chainOf()` and `chainStep()` run Chain Lightning. It's a projectile with no art (`look: 'chain'`) that jumps every 10 frames. A projectile keeps the turn in flight until the last jump.
- The gust is in `impact()` in `js/combat.js`: each vehicle's splash reach depends on whether it's downwind, and the shove points downwind.
- Its hits look like lightning, not fire: `explode(x,y,R,true)` leaves out the fireball, and `thunderImpact()` adds 'tfx' effects (flash, forks, ground crawl, shock rings, sky flash, the thunderclap's upward bolt, the gust's whirl and loose feathers), drawn by `drawTfx()`.

Defaults I chose (the user didn't decide these):
- **Team rules:** the Thunderbird's lightning never hurts the Thunderbird that made it, but it hurts teammates, as blasts and stink do. Arcs and jumps double under double damage and don't earn the long-flight bonus.
- **Calm:** in a calm there's no downwind, so Chain Lightning only strikes once, and the gust spreads evenly and knocks back like any blast.
- **Lightning columns:** a Thunderbird shot that flies through one is charged like any other shot. There's no special case.
- **Computer wind reading:** the computer misreads the wind by ±4 × min(1, 1.5 / the vehicle's `wind`). For the Thunderbird (wind 2.8) that's about ±2.1, so a misreading costs it about what it costs a Tank. Without this, the computer almost never landed a Gale Feather (wind 4).
- **Computer weapon choice:** it counts a Ball Lightning that arcs to its target as a hit, and never fires one that would arc to a teammate. For team safety it treats a gust's extra downwind reach, and one Chain Lightning jump, as spread around the landing point.

**Balance so far.** From 27 one-on-one computer matches, one against each other vehicle in each of three rounds:
- The Thunderbird won 12 of 27, or 44%. It beat the Pistol Shrimp 3 of 3 and the Oak 2 of 3, and lost the Rocket match 2 of 3.
- To get there it was raised from 170 to 200 HP, the feather from 30 to 34 damage, Ball Lightning's arcs from 12 to 14, and Chain Lightning's strike from 32 to 46.

**Wind drift.** On a 500-unit shot in a full wind of 10:
- Ball Lightning drifts about 620 units, as much as the Drifter's Chute Mine (about 570).
- The Gale Feather, at wind 4, drifts about 420.
- Chain Lightning, at wind 1.6, drifts about 160.
- A Tank shell drifts about 190.

**To watch:**
- In a one-on-one there's nothing to jump to, so Chain Lightning's value there is its 46-damage strike.
- In a strong headwind the feather can't reach far, so the Thunderbird then relies on Chain Lightning or on moving.

### Porcupine (built): the quill volley, like the Rocket

Since 2026-10-05 drawn as the Ironhog: a porcupine in riveted gunmetal armour set with chrome spikes, with a spiked mace of a tail. The spikes fall away as it fires and grow back while it waits (`q.bare`). A quill pod on a yoke on its back is the launcher.

- **Quill Volley:** three quills, flat and fast but short. They fly on a shortened path (`reach: 0.16`, about 1,500 units at most, against the Booster's 2,200).
- **Burr Bomb:** lobbed. Its burst cashes in stuck quills, then throws a ring of 8 quills (`burrOf()`) that stick.
- **Quill Storm (ultimate):** 12 quills in a 33° fan, reaching about 2,100 units.

**New system: stuck quills** (`js/quills.js`). A quill sticks in a vehicle it hits directly, or that it bursts within half its blast of; a vehicle holds up to 10. The next blast to hit that vehicle does +3 for each and knocks them all out. Quills that miss stand in the ground for 4 seconds.

Defaults I chose:
- **What cashes in:** any blast does, from any vehicle, a teammate's included, and a weather bolt too. Quills themselves don't, so a volley builds up. Damage that isn't a blast doesn't either: the Thunderbird's arcs and jumps, grinding, stink, and falls.
- **Bonus damage:** it's added before double damage and the long-flight bonus, so both multiply it.
- **No knockback:** single quills don't shove a vehicle, so a Quill Storm doesn't bounce its target around.

### Dung Beetle (built): the ball roller, like the Mortar

A glossy black rhinoceros beetle (side on): a long domed shell, a stepped thorax shield with a scooped front, a tall curved horn and six spiny legs. Its balls leave from over its back, its hind legs kicking up along the aim as it fires.

- **Dung Ball:** lobbed; it rolls downhill like the Roller, growing.
- **Kick Ball:** it keeps 80% of its kick (12 a frame at most), with friction 0.996, so it can climb toward an uphill target.
- **Boulder (ultimate):** radius 22, top speed 2.6. It keeps at least 1.1 for its first 200 frames on ground it can climb.

Rolling is `rollStep()` in `js/combat.js`. Ground rising more than the ball's height in one step is now a wall it bounces back off; that applies to the Mortar's Roller too.

**New system: growing rolls** (`js/dung.js`). A ball grows one size per 220 units rolled, up to 2.5 times. Its blast's damage scales by 1 + 0.75 × (growth − 1), and its reach by 0.6 + 0.4 × growth, before the long-flight bonus. The text over the blast says "Rolled x…".
- **The groove:** the ball carves a groove (`dungGroove()`), but each 10-unit stretch only once. Before that rule, a ball rocking in a dip drilled a deep pit, and the Boulder burrowed into the ground. The computer's simulation doesn't carve.
- **The Boulder's shove:** what's ahead of it is pushed through `q.shove`, so it falls off ledges like a knockback. It's ground at 20 a second (`grind(pr,dps)`), and it stalls against the Oak (Deep Roots).

Defaults I chose:
- **Growing balls burst on contact:** a Dung Ball or Kick Ball bursts on the first vehicle it rolls into. It doesn't grind through like the Roller.
- **The Boulder:** it doesn't shove or grind its own Beetle.
- **Where the groove goes:** it's real ground, so later shots and vehicles meet it.

### Wave 3 balance so far

From 30 one-on-one computer matches each, three against every other vehicle:
- **Porcupine:** won 18 of 30 (60%), before a final trim of the Burr Bomb (24 to 20 damage, ring quills 8 to 6). It beat the Drifter, the Buggy, the Oak and the Thunderbird 3 of 3, and lost all 3 to the Mortar and all 3 to the Frog. The computer mostly fires the Burr Bomb, because matches start farther apart than the volley reaches.
- **Dung Beetle:** won 17 of 30 (57%). It beat the Mortar and the Buggy 3 of 3, and lost all 3 to the Thunderbird.
- **Head to head:** the Porcupine beat the Thunderbird 3 of 3, and the Thunderbird beat the Dung Beetle 3 of 3.

## Wave 4: the last three (built)

Wave 4 brings the roster to 15 and every element to three vehicles, using the slots [affinities](affinities.md) left open: one Water, one Fire and one Steel. Two are animals and one is a machine. Each adds one new system:

| Vehicle | Element | Kind | New system |
| --- | --- | --- | --- |
| Crocodile | Water | Animal | Mud: the target's aim dial swings on its next turn |
| Drill Mole | Steel | Machine | U-shaped tunnels: shots that dive under the ground and burst back up |
| Dragon | Fire | Animal | Lava that runs downhill (and into tunnels) and stays 2 turns |

The matchups chain: the Crocodile beats the Dragon, the Dragon beats the Drill Mole, and the Drill Mole beats the Sky vehicles.

Considered and set aside: water machines (a paddle steamer, a submarine, an icebreaker), which don't suit a battle on land; a support vehicle (healing teammates), which isn't wanted; and an ambush for the Crocodile (Lurk), which would have filled the trapper role, still open in Wave 2.

The numbers below are as built; the code notes for each follow its design.

### Crocodile (Water)

A long, low crocodile in a leather saddle with brass studs and goggles, its tail swishing behind it. Its head is the gun: it lifts with the aim, and the jaws open to fire. Its hull is long and flat (about 44 wide and 12 tall).

- **Stats:** about 230 HP, moves about 200, aims 25° ± 30° (−5° to 55°).
- **Water Bomb:** one water bubble on an ordinary arc, pushed by the wind. Where it lands it hops 3 times, carrying on the way it was flying, each hop lower and shorter; a faster landing makes longer hops. Each hop does 6 to a vehicle it lands on and keeps going, and splashes without a crater. After the third hop it blows up for 30 with a crater (48 at most if everything lands on one vehicle). Only the flight before the first landing counts toward the long-flight bonus.
- **Mud Flick:** the tail flings a ball of mud: no blast, no crater, no knockback. Its small splash (about half a vehicle wide) does 15 and **muddies** every vehicle in it, teammates included.
- **Death Roll (ultimate):** the crocodile lunges forward along the ground, following the slope. The power sets the distance, from 50 units (an empty gauge) to 400 (a full one); the aim dial greys out, since the direction is fixed. Every vehicle it passes, teammates included, takes 40 and is shoved 40 units ahead, over a ledge too. It stops at the edge of any drop rather than roll off it. The Oak takes the 40 but doesn't move (Deep Roots), and the roll stops there.

**New system: mud.** A muddied vehicle's aim dial swings back and forth across its whole aim range on its next turn, one sweep every 0.8 seconds, and the shot leaves at whatever angle the dial is at when it fires (Hold-Shoot or Drag-Shoot alike). Power works as normal, and it can drive. Only that vehicle's own next turn is muddied, like the reek. It doesn't stack, and a Shield soaks it like any damage. A muddied computer vehicle's chosen angle is thrown off by up to about ±12° instead.

In the code (`js/croc.js`):
- **Water Bomb:** `hopOff()` bounces it on from the ground, or from a hull, at 55° with a share of its landing speed (`HOP_K`, 0.3, 0.24 and 0.18, never more than `HOP_VMAX`), and `waterHop()` splashes. Hops never count toward the long-flight bonus (`pr.landed`). The computer's simulation (`flySim`) hops it off hulls too, so it aims the burst, not the first landing.
- **Mud:** `q.mud` is set by the splash (`muddy()`), turned into `q.mudNow` at the start of that vehicle's turn (`nextTurn`), and `mudAim()` sets the angle each frame of that turn. `dialAim()` refuses a drag while it lasts.
- **Death Roll:** `lungeStep()` rolls the shell (the crocodile's middle) along the ground; `lungeHits()` moves the crocodile with it, hits and shoves; the roll ends on `'out'` (`lungeEnd()`). The crocodile is `towed` meanwhile, so nothing else moves it. `drawRollReach()` (render.js) shows the reach by running `lungeStep()` itself. The computer rolls only when `lungeFor()` says it reaches and a simulated roll hits its target first.

### Drill Mole (Steel)

A riveted steam boiler on short treads with a huge spiralled drill cone on the front. The drill head is the gun: it tilts with the aim and spins when it fires. It drives on its treads like the Tank.

- **Stats:** 230 HP, moves 170, aims 35° ± 35° (0° to 70°).
- **Drill Charge:** flies like an ordinary shell. On a vehicle, it bursts there with a smaller blast. On the ground, it drills a **U**: it bores in at the angle it landed at, curves round the bottom and comes back up at that same angle, a faster landing making the U wider and deeper. It bursts as it breaks out of the ground for 28; a vehicle standing over the exit is hit from below and thrown up a little. Breaking into any open space underground (a cave, an earlier tunnel, the air under floating ground) counts as coming out, so it bursts there. The wind and the long-flight bonus count only in the air.
- **Rivet Burst:** a quick, low shot that bursts at the top of its arc into 5 rivets fanning forward, 8 each (40 if all five hit one vehicle).
- **Cave-In (ultimate):** lands like a Drill Charge, then drills a wide, shallow U (about 300 units) just under the surface. The thin roof over it always crumbles, even on floating maps where cut-off ground normally stays put, so everything standing on it drops into the trench: 20, plus the fall damage.

**New system: U-shaped tunnels.** The U is real, lasting ground: later shots and vehicles go through it, and ground left with nothing holding it up falls in (`collapse()` in `js/terrain.js`).

In the code (`js/mole.js`):
- **The U:** `startDig()` turns the landing into a circle's arc from −θ to θ (θ the landing angle, held to 0.35 to 1.4 radians; the width 12 units per unit of landing speed, 100 to 340), and `digStep()` follows it, free of effects, so the computer's simulation runs it too. `digWork()` bores the tunnel (`bore()`, its roof left standing) three steps behind the bit, so the bit is always in solid ground until it breaks out.
- **Breaking out under a vehicle:** `digVictim()` finds it and `tossUp()` throws it 36 units up with a soft landing (`toss.soft` in `tossStep()`).
- **Rivet Burst:** a split (`split:1`) whose pieces are `rivetsOf()`.
- **Cave-In:** `startCave()` and `caveStep()` tunnel along the surface; `caveDone()` reports the tunnel's middle (where the computer aims it). On impact `caveIn()` cuts everything from the surface down to the tunnel's floor, whatever the map, and drops the soil in as falling chunks that heap in the trench.

### Dragon (Fire)

A long Eastern dragon in brass goggles: vermilion with a cream-gold belly, a mane of flame down its back, antler horns, a flame beard and long whiskers, swimming through the air in travelling waves with no wings. Its jaws are the gun: the head follows the aim and opens to fire.

It was first drawn as a stocky bat-winged dragon in a riveted saddle, which looked too mechanical. It was redrawn as one smooth body along a curved spine (`tubeOf()` in vehicles.js), in a cel finish of its own (`dcCel()`): flat bands and a bold ink line where the rest of the roster is die-cast. Its hit area didn't change, so its tail reaches past it. Its wreck coils up instead of rolling over (`wreckRoll()`): the body blends from its living wave into a helix over a second, tail first, drawn in runs (the loops' back halves, then their front halves) so the loops stack, with the head hanging over the side (`DRAGON_WRECK`). Resting the chin on top and tucking the head behind the coil were tried and set aside.

- **Stats:** 190 HP, moves 240, aims 35° ± 40°.
- **Movement:** it hovers like the Drifter and the Thunderbird (`hover`), tilting with the ground under it like the Drifter (it stayed level, `upright`, until 2026-10-04): it climbs any slope, and with nothing under it on a floating map it sinks slowly into the hazard. It floats just over the ground (`HOVER_DROP` in `js/vehicles.js`), and its hit area reaches down to the ground, so ground attacks hit it.
- **Fireball:** a big lob that hits for 32. Its crater fills with lava.
- **Flame Breath:** a short, wide cone of fire about 600 units long, with no wind and no drop. It hits everything in it, 30 up close falling to 12 at the far end, and leaves no lava.
- **Dragonfire (ultimate):** one big fireball and six small ones in a narrow fan (±6°). Each leaves a pool of lava where it lands, the big one's 220 wide and each small one's 110 (it used to drop embers along its arc instead; changed 2026-10-04).

**New system: lava.** Lava runs downhill from where it lands and stays for 2 turns, counted like the stink clouds.
- **Damage:** a vehicle that starts its turn in lava takes 10, and driving into it costs 5 once. That includes hovering vehicles (the heat rises) and teammates, and it counts double once double damage is on.
- **The Dragon itself:** its own lava never hurts it, and another Dragon's costs it 75% (like the Skunk's `stinkK`).
- **With stink clouds:** lava and a stink cloud both hurt a vehicle that starts its turn in both. Only one stink cloud still hurts per turn.
- **Blasts:** they don't clear lava. A crater dug under it lets it flow on downhill.
- **Openings:** lava pours into openings in the ground, including the Drill Mole's tunnels.
- **Water:** the Crocodile's water doesn't put it out.
- **The computer:** `aiCanDrive()` keeps it out of lava, as it does for stink clouds, and it drives out of lava it starts its turn in.

In the code (`js/dragon.js`):
- **Lava:** `lavas` holds the pools (`addLava()`). `tickLava()` runs each one downhill a step at a time along `surfAt()`, so a pool at the mouth of a crater or a tunnel pours into it, up to `LAVA_FLOW` units, then settles; settled pools side by side run together. `lavaTurn()` ages them at the weather's turn changes and burns the vehicle about to move; `lavaDrive()` (from `driveStep()`) burns one driving in. Drawn by `drawLava()` (render.js, on the ground) and on the minimap.
- **Flame Breath:** `breathStep()` moves its front out, free of effects (the computer's simulation flies it too); `breathFire()` burns what the front has reached in the cone with a clear line from the jaws (`lineClear()`), and throws the flames (`flame` particles in effects.js).
- **Dragonfire:** the `spray` flag in `ARMS` (`{n, fan, dmg, splash, crater, lava}`); `volleyOf()` in `js/combat.js` fires the big shell plus `n` small ones, each carrying its own stats and `lavaW`, which `impact()` uses for its pool.

### Wave 4 balance so far

From computer-against-computer matches, two against every other vehicle (28 each; few enough that one match more or less moves a rate by 4 points):
- **Crocodile:** won 14 of 28 (50%), dealing about 140 a match. At first it won 9 of 28: the computer's usual aim scatter (±6° and ±14 power) is carried on through the Water Bomb's hops, so its bursts landed far off. It now takes more care with it (±3°, ±6 power), as it does with the Pistol Shrimp's straight snaps. It beat the Buggy, the Dragon, the Mortar and the Pistol Shrimp 2 of 2, and lost both to the Frog, the Porcupine, the Skunk and the Thunderbird. It rarely rolls: matches start farther apart than a Death Roll reaches, and the computer doesn't drive in to use one.
- **Drill Mole:** won 13 of 28 (46%), dealing about 120 a match, mostly with Drill Charges and Cave-Ins. It beat the Crocodile, the Drifter and the Mortar 2 of 2, and lost both to the Frog, the Porcupine, the Rocket and the Tank.
- **Dragon:** won 13 of 28 (46%), dealing about 150 a match, with Fireballs and Dragonfire; it seldom breathes fire, for the same reason the Crocodile seldom rolls. It beat the Drill Mole, the Oak and the Pistol Shrimp 2 of 2, and lost both to the Crocodile, the Dung Beetle, the Mortar and the Thunderbird.

### Wave 4 pros and cons

- **Pros:** three new systems that don't overlap (mud, U tunnels, lava); the roster reaches 15 with three vehicles per element; lava pouring into tunnels gives the Dragon and the Drill Mole team combos.
- **Cons:** the Dragon is a third hovering vehicle, and it's Fire, not Sky, so Steel's "flak brings fliers down" doesn't touch it; lava that flows downhill and into tunnels is the biggest new piece of engine work; lava stacking with stink clouds (a Fireball can do 32, plus 5 to drive in, plus 10 a turn) could make a Skunk and Dragon team very strong; old tunnels can make a later Drill Charge burst early; the computer plays mud by a different rule than people do.

## Wave 1 balance to watch

- **Frogspawn** carries the clutch's long-flight bonus into all four froglets: 76 damage to an Oak in testing, against 56 before the bonus. That test was one on one, before teams; re-test with more targets on the field.
- **Root Snare** travels underground, so it never earns the long-flight bonus; its value is the snare.
- **Regrowth** is 5 HP a turn. Double damage once every vehicle has had 5 turns limits how long an Oak can drag a match out.
- The computer's Frog doesn't choose where to land yet: it flops at its target.
