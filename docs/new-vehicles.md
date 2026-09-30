# New vehicles

Where the roster is heading: what has shipped, the rules a new vehicle follows, and the options for the next three.

## Where things stand

- **Wave 1 (shipped):** the **Oak** and the **Frog**. Their rules are in the Vehicles and Weapons tables in the [README](../README.md).
- **Wave 2 (next):** three animals, one for each role below. None is built yet; this file holds the options.

## What a new vehicle has to do

- **Own a play style no other vehicle has.** The first five cover heavy direct fire (Tank), speed and spread (Buggy), high lobs and pits (Mortar), short flat power shots (Rocket), and riding the wind and dragging enemies (Drifter). The Oak outlasts and pins enemies from below, and the Frog uses its own leap as its shot.
- **Every weapon comes from the creature.** Each shot is something the real animal (or plant) does, so you can guess a card's weapons from its picture.
- **The animal is the vehicle.** Like the Frog, it wears the game's materials (brass, leather, wood, glass) as gear, and its gun is part of its body, so the aim reads straight off it.
- **One new system each.** Only two vehicles are ever on the field, so a match only carries two vehicles' rules.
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
- **Bolas:** a sticky ball on a silk line, the way real bolas spiders hunt. It wraps the vehicle it hits and reels it about 130 units toward the spider, and any web on the way catches it.
- **Cocoon (ultimate):** a big silk bomb that does solid damage and locks the target's gun. On its next turn it must fire at the angle it was left at, though it still chooses its power.
- **Pros:** a web is the easiest trap to read; Web Net then Bolas is a clear combo; a locked aim is a new effect, different from the Oak's no-driving snare.
- **Cons:** some players dislike spiders (a cute style helps, but won't win everyone over); the Bolas pull is the Drifter's anchor in reverse.

**Octopus.** An orange octopus in a brass diving bell with portholes, tentacles curling out underneath to walk on. One tentacle holds the aim.

- **Tentacle Trap:** a tentacle tip that roots in the ground for 3 turns and wraps any vehicle that drives into it or ends its turn beside it: damage, and no more driving that turn.
- **Ink Blot:** an ink bomb that splats the vehicle it hits or lands next to. On their next turn, that player can't see the wind reading or their aim arc.
- **Kraken (ultimate):** four giant tentacles burst from the ground round the landing spot and slam down one after another.
- **Pros:** no spider worries; hiding information is a new kind of effect; the diving bell is a charming vehicle.
- **Cons:** losing the wind reading can feel unfair and barely affects the computer; the trap is close to the Flytrap's; Kraken repeats the several-hits ultimate that Airstrike and Thunderhead already use.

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

- **Things that stay on the field between turns** (webs, clouds, traps): one list beside `projectiles`, updated at turn changes in `nextTurn()`, cleared by blasts in `impact()`, checked where `update()` drives a vehicle and in `towStep()`, drawn in `render.js` and marked on the minimap.
- **New status effects:** a locked aim (Spider), a reek that follows a vehicle (Skunk) or a slow (Bumblebee), next to the Oak's snare (`snared` and `snaredNow` on the player).
- **Straight shots** for the sniper: no gravity or wind, reach set by the charge, drawn growing so the camera has something to follow. Bouncing shots can reuse `reflect()` in `js/combat.js`.
- **Computer movement:** the computer never drives today (it only aims and fires), so it would sit in clouds and webs. It needs a small "step out of danger" move.
- **Menu:** ten cards. Today all seven sit in one row from 1200px wide; ten would want two rows of five.

## Wave 1 balance to watch

- **Frogspawn** carries the clutch's long-flight bonus into all four froglets: 76 damage to an Oak in testing, against 56 before the bonus.
- **Root Snare** travels underground, so it never earns the long-flight bonus; its value is the snare.
- **Regrowth** is 5 HP a turn. Double damage once every vehicle has had 5 turns limits how long an Oak can drag a match out.
- The computer's Frog doesn't choose where to land yet: it flops at its target.
