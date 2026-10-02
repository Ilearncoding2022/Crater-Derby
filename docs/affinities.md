# Affinities

A proposal: give every vehicle an element, and let some elements hit others harder (water douses fire, and so on). Nothing here is built yet.

## What it has to do

- **Read at a glance.** Up to eight vehicles of any mix can share a field, so the rule has to fit on one small diagram and on a health tag.
- **Nudge, not decide.** Picks are made openly on one shared screen, and Random is popular. A counter should make a matchup better, never make it hopeless, or the side that picks second wins.
- **Fit the creature.** Like the weapons, a vehicle's element should be guessable from its picture.
- **Grow to 15.** Twelve vehicles now, three more planned (one of them the Wave 2 trapper), with every element ending up the same size.

## Three options

### Option A (recommended): five elements in one ring

Five elements, three vehicles each at 15. Each element **beats one** and **is beaten by one**; the other three matchups (its own element included) are even.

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
| Water | Frog, Pistol Shrimp | amphibian; water jets and bubbles | 220, 170 | 1 |
| Fire | Rocket, Buggy | both fire rockets off a burning engine | 200, 180 | 1 |
| Steel | Tank, Porcupine | armour and points: the Sabot bores through, quills pierce and stick | 240, 210 | 1 |
| Sky | Drifter, Thunderbird, Skunk | they fly, or their shots ride the wind (the Skunk's clouds drift with it) | 160, 200, 200 | full |
| Earth | Mortar, Oak, Dung Beetle | pits, roots and grooves: they all work the ground | 220, 250, 220 | full |

The ring is ordered so the frailest element (Sky, 187 HP on average) beats the toughest (Earth, 230 and the Oak's Regrowth), rather than the other way round, which would pile one weakness on another.

**The next three vehicles** then go to Water, Fire and Steel, one each:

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
| Storm (water and air) | Drifter, Thunderbird, Frog, Pistol Shrimp | Blast |
| Wild (growth) | Oak, Porcupine, Dung Beetle, Skunk | Storm |

- **Pros:** the simplest possible rule, learnt in one look; it splits 4/4/4 today, so Random is fair right now; it matters in most matches, so drafting a team of four feels meaningful.
- **Cons:** two thirds of matchups are uneven, so it's swingy and the side that picks second has a real edge; Storm lumps water and sky together and Wild is vague, so less flavour; adding three later means one per element, which tightly limits what those vehicles can be.

### Option C: attack type against armour type

Each vehicle carries two tags: what its shots are (say Blast, Pierce, Energy) and what its body is (Heavy, Light, Organic). A table says which attacks are strong against which armour.

- **Pros:** the most room for depth (the Tank could have heavy armour but a piercing Sabot); it can follow how the shots actually work instead of a theme.
- **Cons:** two tags per vehicle and a 3 by 3 table is too much to read with eight vehicles on the field; it breaks the "one new system each" rule for every vehicle at once; much harder to balance.

## Rules (for any option)

- **How much:** +15% damage to the element you beat, and nothing taken off the other way. One number, and no "my shot did less" moments. With both directions (say +25% and −20%) a countered matchup swings to over 1.5x, too much for open drafting.
  - **Why +15% is enough:** what decides a matchup is how many hits a kill takes. Across all 29 counter pairs, +15% on the main shot's direct hit already saves one hit in 28 of them (the Rocket against the Tank is the one it misses: 6 hits either way). +25% saves the same one hit almost everywhere and only saves a second for the low-damage, many-hit shots (Buggy, Porcupine, Skunk). So +15% gets nearly all of the effect for a little over half the size.
  - **Kept in mind:** this counts plain direct hits only; the long-flight bonus, blast falloff and the Oak's Regrowth all move the line. Five more damage on a 36 hit is hard to notice, so the coloured number and its word matter more at +15%.
- **Per vehicle, not per weapon.** The Pistol Shrimp's Boiling Bubble stays Water. Per weapon would be richer but means 36 tags to learn instead of 12.
- **What counts:** everything a vehicle's weapons do, its stink and reek, arcs and jumps, grinds, froglets and stuck-quill bonuses included. Fall damage, the hazard and the weather don't count: they have no attacker.
- **Teams:** it goes by element, not side. Fire still melts a Steel teammate, as blasts already hurt teammates.
- **Stacking:** it multiplies with the long-flight bonus and double damage, rounded once at the end.
- **Showing it:**
  - A small element badge on each gallery card, in the hover lines ("Beats Steel. Beaten by Water."), and on each health tag.
  - A hit that counts shows its damage number in the element's colour with a short word over it ("Doused!", "Melted!", "Grounded!"), like "Full snap!".
  - The ring diagram on the setup screen beside the gallery and in the pause menu.
- **Computer:** among targets it can reach about equally well, it picks the one it beats; it never goes out of its way more than that. Its own picks stay random.

## What it needs in the engine

- **Tags:** an `el` field on each entry of `VEH` in `js/core.js`, plus a small `BEATS` table and `affinity(attacker, target)` returning 1.15 or 1.
- **One place to apply it:** `damage(q,amt,color,bx,tx,by)` in `js/combat.js` already gets the vehicle whose shot did it (`by`). Multiplying `amt` there covers every weapon at once, and fall damage and weather bolts pass no `by`, so they stay out without extra checks. The Roller's and Boulder's grind ticks are small and run many times a second, so round their running total, not each tick.
- **Shots and films:** the damage lines under each card stay as they are (against an even matchup).
- **AI:** `js/ai.js` scores targets; weigh in `affinity()` there.

## Balance to watch

- **Sky's frailty:** the Drifter (160 HP) loses to Steel, which has the Tank's Triple Salvo. If it suffers, give Sky the edge on Earth only, or lower the bonus to +10%. If counters barely register in play, raise it to +20%.
- **The Oak:** Earth's toughest member, but its Regrowth heals the same against everyone. Watch whether Sky players can keep it down.
- **Skunk clouds:** stink lingers and hurts whoever starts a turn inside, so a Sky Skunk's cloud hits Earth vehicles 15% harder (10 a turn becomes 12 after rounding) for several turns. That may be strong.
- **Random with Sky and Earth at three each:** until the 15 are in, those two turn up more often. A fair shake per element (pick an element, then a vehicle) would even it out.
