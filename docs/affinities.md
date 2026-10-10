# Affinities

Every vehicle has an element, and some elements hit others harder (water douses fire, and so on). **Built** as Option A below with ±10%: the rules as played are in the README's Elements section, and the code is `js/affinity.js`. The rest of this page is the design and the options it was picked from.

## What it has to do

- **Read at a glance.** Up to eight vehicles of any mix can share a field, so the rule has to fit on one small diagram and on a health tag.
- **Nudge, not decide.** Picks are made openly on one shared screen, and Random is popular. A counter should make a matchup better, never make it hopeless, or the side that picks second wins.
- **Fit the creature.** Like the weapons, a vehicle's element should be guessable from its picture.
- **Grow evenly.** Twenty vehicles now (Wave 4 filled the last three slots of 15, and Wave 5 added one to each element), every element the same size.

## Three options

### Option A (recommended): five elements in one ring

Five elements, three vehicles each at 15, four at 20. Each element **beats one** and **is beaten by one**; the other three matchups (its own element included) are even.

```
        Water
      ↗       ↘
  Earth        Fire
    ↑            ↓
   Sky  ←──── Steel
```

| Beats | Why |
| --- | --- |
| Water beats Fire | water douses fire |
| Fire beats Steel | fire melts steel |
| Steel beats Sky | flak: heavy guns bring down fliers |
| Sky beats Earth | storms wear down stone |
| Earth beats Water | earth dams and soaks up water |

| Element | Vehicles now | Why | HP | Open slots |
| --- | --- | --- | --- | --- |
| Water | Frog, Pistol Shrimp, Crocodile, Snowmobile | amphibian; water jets and bubbles; a river animal with water bombs and mud; frozen water: ice lances, frost mines and a wall of ice | 220, 170, 230, 210 | full |
| Fire | Rocket, Buggy, Dragon, Fire Salamander | both fire rockets off a burning engine; it breathes fire and leaves lava; a newt of living lava that sets the ground burning | 200, 180, 190, 180 | full |
| Steel | Tank, Porcupine, Drill Mole, Half-track | armour and points: the Sabot bores through, quills pierce and stick, a steel drill bores tunnels; an armoured carrier's guns and rockets | 240, 210, 230, 220 | full |
| Sky | Drifter, Phoenix, Skunk, Windsurfer | they fly, or their shots ride the wind (the Skunk's clouds drift with it); a Windsurfer sailing on the wind, its kites, balls of air and twisters riding it | 160, 200, 200, 210 | full |
| Earth | Mortar, Turtle, Dung Beetle, Bulldozer | pits, shafts and grooves: they all work the ground; a shell skidding along it and hops that bore into it; a blade that moves it, mounds of it and a dive through it | 220, 230, 220, 245 | full |

The ring is ordered so the frailest element (Sky, 193 HP on average) beats the toughest (Earth, 229, and the Turtle's Withdraw), rather than the other way round, which would pile one weakness on another.

**The next three vehicles** then go to Water, Fire and Steel, one each (built as Wave 4: the Crocodile, the Dragon and the Drill Mole; the options first weighed were):

- **Trapper (Wave 2 slot 1):** the **Octopus** fits Water straight away. The **Spider** can be Steel ("silk stronger than steel"), and then the other two are Water and Fire.
- **Fire:** a firefly, a fire salamander or a bombardier beetle (sprays boiling spray; but we already have a beetle).
- **Steel or Water:** an armadillo, pangolin or snapping turtle (Steel), or a narwhal or pufferfish (Water).

- **Pros:** 60% of matchups are even, so a random or blind pick is rarely punished, and a counter is a bonus to look for, not a must; every element has the same one-up, one-down shape, so it's easy to balance and to learn ("what beats me, what I beat"); strong flavour that matches the "every weapon comes from the creature" rule; the three empty slots give the next vehicles a clear brief.
- **Cons:** with only one counter each, it matters less in a one-on-one (40% of the time, someone has an edge); five icons and a ring take longer to learn than a triangle; Porcupine as Steel is the weakest fit (it's there for its piercing quills); until the 15 are in, Sky and Earth have three members to the others' two, so they turn up more often on Random.

### Option B: three elements in a triangle

Three elements, four vehicles each now and five at 15. Each beats one and is beaten by one, so only matchups within an element are even.

| Element | Vehicles | Beats |
| --- | --- | --- |
| Blast (fire) | Tank, Buggy, Mortar, Rocket | Wild |
| Storm (water and air) | Drifter, Phoenix, Frog, Pistol Shrimp | Blast |
| Wild (growth) | Treebuchet, Porcupine, Dung Beetle, Skunk | Storm |

- **Pros:** the simplest possible rule, learnt in one look; it splits 4/4/4 today, so Random is fair right now; it matters in most matches, so drafting a team of four feels meaningful.
- **Cons:** two thirds of matchups are uneven, so it's swingy and the side that picks second has a real edge; Storm lumps water and sky together and Wild is vague, so less flavour; adding three later means one per element, which tightly limits what those vehicles can be.

### Option C: attack type against armour type

Each vehicle carries two tags: what its shots are (say Blast, Pierce, Energy) and what its body is (Heavy, Light, Organic). A table says which attacks are strong against which armour.

- **Pros:** the most room for depth (the Tank could have heavy armour but a piercing Sabot); it can follow how the shots actually work instead of a theme.
- **Cons:** two tags per vehicle and a 3 by 3 table is too much to read with eight vehicles on the field; it breaks the "one new system each" rule for every vehicle at once; much harder to balance.

## Rules (for any option)

- **How much:** +10% damage to the element you beat, and −10% to the element that beats you. Together that's a 1.22x gap between the two (1.1 / 0.9), a little under what +25% one way would give.
  - **What it does to a duel:** what decides a matchup is how many hits a kill takes. Across all 29 counter pairs, on the main shot's direct hit, the side with the edge saves a hit in 21 and the countered side needs one more in 19. A typical even duel goes from 5 - 5 to 4 - 6 (the Tank against the Drifter) or 5 - 7 (the Drifter against the Mortar or the Dung Beetle). Only the Pistol Shrimp against the Rocket stays where it was, 5 - 5.
  - **Why both ways:** it reads as a true rock-paper-scissors (you deal more to what you beat, less to what beats you) and gives a reason to aim at someone else in a team game. Splitting it 10 and 10 keeps each hit's change small: a 36 hit becomes 40 or 32.
  - **Kept in mind:** the effect is uneven, since it only bites where it pushes a kill past a breakpoint, so some pairs move by a hit and others by two. The figures count plain direct hits only; the long-flight bonus, blast falloff and the Treebuchet's Regrowth all move the line. A 4-point change is hard to see, so the coloured numbers and their words carry it.
- **Per vehicle, not per weapon.** The Pistol Shrimp's Boiling Bubble stays Water. Per weapon would be richer but means 36 tags to learn instead of 12.
- **What counts:** everything a vehicle's weapons do, its stink and reek, arcs and jumps, grinds, froglets and stuck-quill bonuses included. Fall damage, the hazard and the weather don't count: they have no attacker.
- **Teams:** it goes by element, not side. Fire still melts a Steel teammate, as blasts already hurt teammates, and a Steel blast still does 10% less to a Fire teammate.
- **Stacking:** it multiplies with the long-flight bonus and double damage, rounded once at the end.
- **Showing it:**
  - A small element badge on each gallery card, in the hover lines ("Beats Steel. Beaten by Water."), and on each health tag.
  - A hit with the edge shows a short word over its damage number in the attacker's element colour ("Doused!", "Melted!", "Shot down!", "Eroded!", "Dammed!"), like "Full snap!". The number keeps its own colour (gold for lightning, green for stink), so what did the damage still reads.
  - A hit against your counter shows a grey "Resisted" instead, so a smaller number than usual is explained, not a surprise.
  - Once a vehicle shows a word, the rest of the same volley (pellets, quills, grind ticks) doesn't stack more.
  - The ring diagram on the setup screen beside the gallery and in the pause menu.
- **Computer:** among targets it can reach about equally well, it picks the one it beats; it never goes out of its way more than that. Its own picks stay random.

## What it needs in the engine

As built:

- **Tags and table:** `js/affinity.js` (loaded right after `js/core.js`) sets `VEH[type].el` from `VEH_ELEM`, keeps the ring in `ELEMS` (name, colour, word, icon path) and gives `affinity(attackerType, targetType)` (1.1, 0.9 or 1) and `affK(by, q)`, which is 1 with no attacker and while the setup screen films its shots (`demoOn`). `AFF_UP` and `AFF_DOWN` set the two sizes.
- **Where it applies:** at the four places an attacker's damage is worked out, so each rounds once with everything else in it: a blast's damage in `impact()` and the grind in `grind()` (`js/combat.js`), `stinkDmg()` and the reek (`js/stink.js`), and `zapVehicle()` (`js/thunder.js`). The grind adds it to the running total it pays out in whole points, so small ticks still feel it. Falls and weather bolts pass no attacker and stay out.
- **The word:** `damage()` calls `affTag()` when it shows a new damage number with an attacker.
- **Shots and films:** the damage lines under each card stay as they are (against an even matchup). Small amounts round to whole points, so a 10 becomes 11 or 9 and a 12 becomes 13 or 11.
- **Computer:** `planAI()` in `js/ai.js` takes `(affinity - 1) * AI_AFF` off a target's score: 30 world units of miss (times `AI_K`) toward a target it beats, the same as its lean toward the one it shot at last, and as much away from one that beats it.

## Balance to watch

- **Sky's frailty:** the Drifter (160 HP) loses to Steel, which has the Tank's Triple Salvo. It now needs 6 hits to sink the Tank while the Tank needs 4 (5 each before). If it suffers, drop the penalty (keep the +10% edge only). If counters barely register in play, raise the edge to +15% before raising the penalty.
- **The Turtle** (replaced the Treebuchet on 2026-10-10): its Withdraw halves what it takes until its next turn, against everyone alike. Watch whether Sky players can keep it down.
- **Many-hit shots:** the Buggy, Porcupine and Skunk need many hits, so ±10% moves them by two or three (the Tank against the Skunk goes from 6 - 20 to 5 - 22). Those duels were lopsided already; watch that they don't feel hopeless.
- **Skunk clouds:** stink lingers and hurts whoever starts a turn inside, so a Sky Skunk's cloud hits Earth vehicles 10% harder (10 a turn becomes 11) for several turns, and Steel vehicles 10% softer (9). That may be strong against a slow Turtle sitting in it.
- **Random with Sky and Earth at three each:** until the 15 are in, those two turn up more often. A fair shake per element (pick an element, then a vehicle) would even it out.
