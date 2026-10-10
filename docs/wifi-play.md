# Wifi play: handoff

How two devices play one match over the same wifi, where the code is, how it's tested, what's still open, and the rules to keep when changing the game. Released in v0.41.0 (branch `wifi-play`); the Play over wifi button, the launcher and the direct link added after v0.42.0. Written so a later session can pick it up cold.

## Status

- Done: the relay, linking, the shared setup screen, the match replicated between two devices, dropouts and rejoining, and the test suite. Then (2026-10-10): a **Play over wifi** button under Start match with two ways to link, through the relay or a **direct link** (WebRTC, no server, codes scanned by the devices' cameras), and `Play Crater Derby.bat` to start the relay.
- Tested only in headless Chrome, two tabs on one laptop (the direct link with fake cameras). **Not yet tried on a real phone.** That is the first thing to do next (checklist below).
- Two devices only: host and guest. Teams 3 and 4, if any, are computer teams played on the host.

## Running it

```
Play Crater Derby.bat          # Windows: node tools/serve.js --open, or the game from its file without Node
node tools/serve.js            # on the computer: prints the addresses (port 8080, or the next free one)
node tools/serve.js --open     # and opens the game in the default browser; just opens it if a relay already answers there
node tools/test-wifi.mjs       # every wifi test, headless Chrome, about a minute
node tools/test-wifi.mjs --quick
node tools/test-wifi.mjs match dropouts
```

Open the game from the relay on the host device, press Play over wifi, then Link this device (the first device to link hosts), then scan the QR code on the other: it holds the address with `?wifi`, which links a page at once. A page the relay serves doesn't link by itself otherwise, except after a reload once it has linked (`craterDerby.netStay` 'on' in the tab's sessionStorage). Windows asks whether to let Node through the firewall the first time: allow private networks. Players' instructions are in the README's "Play over wifi" section.

The tests need Chrome, Brave or Edge. Set `CHROME` to the browser's path if it isn't found. They don't need any npm packages.

## How it works

### The pieces

| File | Job |
| --- | --- |
| `tools/serve.js` | Serves `Crater Derby.html`, `css/` and `js/` only (anything else is a 404), answers `/net/info`, and relays WebSocket messages between two seats, host and guest. Its own WebSocket code, no packages. Prints the LAN address and a terminal QR code. A seat whose page went is held 30 s (`SEAT_HOLD_MS`); during a match 10 minutes (`LOCK_HOLD_MS`), or until the other seat leaves. |
| `js/qr.js` | QR encoder (byte mode, level M, versions 1 to 10): the relay's address on the bar, the direct link's codes. |
| `js/jsqr.js` | jsQR 1.4.0 (Apache 2.0, `js/jsqr-LICENSE.txt`), vendored minified: reads QR codes from camera frames where the browser has no `BarcodeDetector` (desktop Chrome on Windows). |
| `js/rtc.js` | The direct link: packs and reads the codes, rebuilds a session description from one, runs the `RTCPeerConnection` and its data channel, and stands in for the relay (`net.via 'rtc'`, `net.tx`). |
| `js/wifi.js` | The Play over wifi box: the two cards, the relay's steps, the direct link's code and camera. |
| `js/net.js` | The page's connection: `netProbe` (was the page served by the relay?), `netJoin`, `netSend(t,obj)`, `netOn(t,fn)`, `netLeave`. Keeps a seat through dropouts and reloads (tab id in `sessionStorage`), reconnects with backoff, pings every 3 s, and every 100 ms while a match is on (`net.busy`, set by sync.js: a phone that sends nothing lets its radio doze, and the access point then holds its packets 100 to 300 ms at a time); a connection silent for 9 s (3 s in a match) is given up and opened again. A duplicated tab shares the id: the newer one takes the seat, and the older stops (`full`, why `replaced`) with a button to link it instead. |
| `js/lobby.js` | The shared setup screen and the bar over the teams (`#netBar`). Who owns what: `ownsTeam(t)`, `setsRules()`, `myTeam()`. Linking and unlinking, `lobbyStart`. |
| `js/sync.js` | The linked match: ownership (`q.remote`), command recording and playback, turn-change snapshots, pause and quit sync, dropouts and resync. |
| `js/core.js` | `gRand`, `gSeed`, `withSeed`, `seedMix`, `lockOn`, `simT`, `wardNow`: the determinism groundwork. |

Load order matters (one global scope): `qr.js`, `net.js`, `lobby.js`, `sync.js` load just before `menu.js`, because the menu asks the lobby who owns what while it loads.

### Determinism (step 3)

Both devices run the whole match. They stay identical because:

- **One seed.** The host's Start sends `{roster, seed, viewH}`. The map is made under `withSeed(matchSeed)`, at the host's view height (`terra.H0`), and each device then views it at its own height without stretching it (`resize` skips `remapHeight` when `lockOn`).
- **Gameplay randomness comes from `gRand()`**, reseeded at every turn from `seedMix(matchSeed, turnNo)`. That covers wind, storms, crates, airstrike spread, storm strikes, the opening team, and the velocities and sizes of soil-carrying chunks. Purely visual effects use `Math.random`.
- **One fixed clock** in a linked match (`lockOn`): `update` runs `simStep()` at 60 steps a second, counted from the shot (`fire` resets `acc`). That steps shells, shoves, falls, soil chunks (`stepDebris`), lava, mines, crates and the hill zone. `simT` is that clock's own time, `simN` its steps counted. `wardNow()` reads `simT` for a crate shield's grace window.
- **While a vehicle aims, the mirror doesn't run its own clock.** The owner's commands each carry the step they happened at (`at: simN`), and every `cmd` message says how far the owner's clock has got. The mirror (`mirrorStep`) steps the clock up to each command's step before playing it, then on to that mark, 30 steps a frame at most. So lava running, mines, glides and falls stand the same on both at every step the owner drove, and the state at the shot is identical. From the shot on, each device runs its own clock again (`fire` resets `acc`): nothing outside the shell's own flight changes the match then.
- **Nothing reads the camera.** Airstrike missiles and the Glacier Drop start from a fixed height when `lockOn`.

### Ownership and commands (step 4)

- The host owns team 0 and the computer teams (2 and 3). The guest owns team 1, its AI slots included. The other device mirrors a vehicle it doesn't own (`q.remote`): no input, and no AI thinking for it.
- During its turn the owner records commands (`sync.out`, through `cmdPush`, which stamps each with `at: simN`) and sends them as they happen, a message a frame at most, as `{t:'cmd', n:turnNo, c:[...], at:simN}`; with no commands, one every 50 ms (`CMD_MS`) while the owner's clock moves on during its banner and aim. The mirror takes messages in as they arrive (`syncPump` from the `netOn` handler, unless paused or loading), not at its next frame:
  - `d`: a drive step that did something (moved, turned, ended a glide, or plowed: a Bulldozer's plow can cut the ground on a step that then fails, `plowN`), with its exact frame fraction `s` and where it ended (`x, y, m` for moves, `f` for facing). The mirror runs `driveStep` with the same arguments, for its side effects (plow, lava), then sets the end position.
  - `z`: the vehicle went into a lightning column or out of one (`netStorm` around `stormVehicle`). The mirror checks it then, and only then.
  - `g`: a Snowmobile glide starting.
  - `s`: the aim, weapon, charging flag and power, for the picture. The mirror eases its dial toward the aim (`p.aimTo`, `MIRROR_AIM`) instead of jumping to each report, and stands it exactly where the owner's was before a weapon switch, at the shot (`f` carries the aim) and at the turn's end (`x`); `aimTo` is a local key, never in a snapshot.
  - `f`: the shot, carrying weapon, angle, power, x, y, facing, moves and ults. The mirror snaps to them, then calls `fire`.
  - `x`: the turn lost (`time`, or `pass` when nobody can be shot at).
- In a linked match, `driveStep` checks crates and mines after every step (`crateTouch`, `tickMines(0)`), so a burst of replayed steps can't skip over them.
- **Only the host ends a turn.** At the end of its settle it lands any soil still in the air (`landDebris`), then sends `{t:'act', snap}` and runs `settleEnd()`. The guest takes the snapshot on (`applySnap`) and runs the same `settleEnd()`, so Sudden Death, the hill's scoring and the final whistle come out the same.
- **The snapshot** (`makeSnap`) holds: every vehicle's fields except `LOCAL_KEYS` (animation state); crates, storms, stink, lava, mines, ice walls and diamonds; the counters; `turnNo`, `matchT`, `simT`, `gState`, `depN`; the ground columns changed since the last snapshot (`sync.colsHit`, filled by `syncCol`); and `colsSum()`. The guest takes on only the columns that differ from its own, so with the match in step a turn change repaints no ground on it. If the guest's ground still differs after applying it, the guest sends `need`, and the next snapshot carries every column.
- Incoming `cmd` and `act` messages wait in `sync.inbox` until this device has loaded and reached that turn (`syncPump`).

### Dropouts (step 5)

- A device that loses the other pauses with a note on the pause menu (`#pauseNote`). The guest stops where it is. The host plays on to a still point first: aiming, or the end of a turn (`syncHold`).
- When the guest is back, the host puts it back in step only at a still point (`resyncPoint`, `syncResyncSoon`). With a shot in the air or a turn still settling, the host plays it out first (unpausing itself if the guest's pause had stopped it), and the guest, still paused, gets it as that turn's end (`at:'act'`). Sent at once, it would start the turn that had just fired over on the guest.
- When both are connected again, the host sends `resync`: `{at, start, setup, snap}`, where `at` is `aim`, `act` or `over`, and the snapshot carries every column. A guest still in that match applies it in place. A reloaded guest makes the match again from the seed (`newMatch`, then `syncResume` once it has loaded), and replies `ready`. The host stays paused until then.
- The guest also sends `rejoin` after its own dropout, since a quick one may never reach the host.
- A resync drops any commands not yet sent (`sync.out`) on both: the snapshot already holds what they did.
- A reloaded host has lost the match. On its setup it links again and sends `lobby`, and the guest, still in the match, leaves it with the notice "That match ended on the host's device." `lobbySync` therefore never sends during a match (`lockOn`).

### The direct link

- **Codes.** `rtcCode` keeps only what a link needs from a session description: the ICE ufrag and password, the DTLS SHA-256 fingerprint, the host (local network) candidates, a flag (invitation or answer) and a 16-bit link id the answer repeats. Packed as bytes, then base64url after `CD1`: about 110 characters for one mDNS address, 210 at most (as many addresses as fit, likeliest first), within `qr.js`'s version 10. `rtcSdp` writes a whole description back (data channel only, `setup` actpass or active, mid 0, SCTP port 5000). No STUN or TURN server: host candidates are all the same wifi needs, and Chrome gives them as mDNS names (`uuid.local`) until the page has camera permission, then raw addresses.
- **Linking.** The host's `rtcInvite` makes the offer and waits for its candidates (`RTC_GATHER_MS` at most); the guest's `rtcAnswer` takes the invitation and makes the answer; the host's `rtcAccept` takes that. Both make the data channel themselves (`negotiated`, id 0). A wrong code says why (an invitation scanned by the host, an answer to an older invitation).
- **Standing in for the relay.** When the channel opens, `rtcUp` sets `net.via='rtc'` and `net.tx`, and feeds `netHear` a `seat` the first time, a `peer {on:true}` after that. The connection going `disconnected` is `peer {on:false}` (it may come back by itself); `failed`, `closed` or the channel closing drops the connection for good. `netSend` goes down `net.tx`: JSON, in `RTC_PART` (16 000 character) parts when longer, so a full-ground resync goes through. The relay's own commands (`lock`, `kick`) do nothing; `ping` goes down the channel and the other device answers it with `pong` (`rtcHear`), so the keepalive and `net.heard` work the same over both links; messages with the relay's own types are never taken from the other device.
- **Dropouts.** A connection gone for good can't be called back without new codes. The bar (`lobbyShow`) and the pause menu (`peerWait`, `#pauseRelink`) offer **Link again**, which opens the box straight into the same side's half (`wifiOpen('relink')`). From there it's the relay's dropout path: the host resyncs once `peer` is on, and a reloaded guest makes the match again from the seed.
- **Camera.** `getUserMedia` needs a secure context: a page from a file or `localhost`, not one served to another device's address (the box says so). `BarcodeDetector` where it reads QR codes (Android Chrome, macOS), else jsQR on a frame scaled to `SCAN_PX`, every `SCAN_MS`.

### Messages

| Message | Direction | Meaning |
| --- | --- | --- |
| `hello {id, v, role}` | page to relay | Take a seat (`role`: the one it had, after a relay restart) |
| `seat {role, peer, locked}`, `peer {on}`, `full {why}`, `pong` | relay to page | Seated; the other device came or went; turned away; keepalive |
| `ping`, `leave`, `lock {on}`, `kick` | page to relay | Keepalive; give up the seat; seats held during a match (host); free the guest's seat (host) |
| `lobby {rules, teams}` / `picks {slots, name}` | host to guest / guest to host | Each side's part of the setup |
| `bye`, `start {roster, seed, viewH}` | either / host | Disconnect on purpose; start (also used for restart and rematch) |
| `cmd {n, c, at}` | owner to mirror | The current turn's commands, and how far the owner's clock has got |
| `act {snap}`, `need` | host / guest | Turn change; "my ground differs, send all of it" |
| `pause {on}`, `quit` | either | Pause both; back to the setup |
| `resync`, `ready`, `rejoin` | host / guest / guest | Dropout recovery |

## Rules for changing the game

Anything new that changes the match (a weapon, vehicle, crate, hazard or timer) has to keep both devices identical:

1. **Draw gameplay randomness from `gRand()`, never `Math.random()`.** Keep `Math.random` for what only the eye sees, so that how many particles a device draws never shifts the sequence.
2. **Never draw `gRand()`, or change the match, under a device-only condition**: `reduceMotion`, the camera or zoom, `busyK()` or particle counts, the screen size, or what's on screen.
3. **Step anything that moves or times gameplay on the fixed clock** when `lockOn`: in `simStep`, not with a frame's `dt`. Time windows within a turn use `wardNow()` or `simT`, not `matchT`. Anything the owner's frame does while aiming, outside `simStep`, that can change the match needs a command, as the mirror doesn't run those frames (see `netStorm`).
4. **A new state field on a vehicle** is sent in snapshots automatically. If it's only for drawing, add it to `LOCAL_KEYS` in `sync.js`. A new gameplay list (like `lavas`) must be added to `makeSnap` and `applySnap`.
5. **Change the ground only through functions that call `syncCol`** (`cutGround`, `deposit`, `heapUp` and the rest already do), or `sync.colsHit` misses it.
6. **Soil-carrying chunks need a `did:++depN`** where `dep` is set.
7. **New player input during a turn must go through a command** (see `netDrive`, `netStorm`, `cmdFire`), or the mirror won't see it. Record every call that changed anything, even one that returns false.
8. Then run `node tools/test-wifi.mjs`. If the determinism suite fails, it prints the first field that differs.

## Tests

Each file in `tools/wifi-test/` says at its top what it checks. The shared harness (`harness.mjs`) starts the relay and headless Chrome, opens laptop-shaped or phone-shaped tabs, and provides `DRIVER`, which steps the game by hand in a tab and plays scripted human turns.

| Suite | Checks |
| --- | --- |
| `relay` | Pages served and refused, seats, relaying, holds (and a match's hold running out or lifted), kick, leave, Origin check |
| `connect` | Two tabs connect, relay restart, a duplicated tab doesn't fight over the seat, reload keeps the seat, page from disk stays offline |
| `setup` | Shared setup both ways, permissions, Start gives the same map, disconnect restores each device's own setup |
| `determinism` | Same match in two tabs (different sizes, frame rates and `Math.random` seeds) identical at every turn change; `NEG=1` must fail |
| `match` | Three whole linked matches over the relay: the same on both at every shot and every turn change, no full-ground resends, same ending; `DEBUG_DRIFT=1` prints differing map chunks and the hits around a difference at a shot |
| `menus` | Pause sync, Restart and Rematch (host only), dropout wait, New game together |
| `dropouts` | Guest reload (host's turn, own turn), guest and host connection cuts, host reload, reload on the results, the guest's phone locked during a shot (back in step at the turn's end, never aiming the turn that fired), the guest cut off on its own turn (it keeps the time it had left) |
| `repair` | Corrupted guest ground is noticed and repaired |
| `direct` | The direct link between two pages from disk, each tab's camera a canvas the test holds the other's QR code up to: codes for every kind of address, linking through the box, a long message in parts, a whole match, the link dropping mid-match and Link again on both, the guest's page reloaded mid-match, Disconnect |
| `solo` | Unlinked deathmatch and King of the Hill still play to the end |

Gotchas when writing or debugging tests:

- **Stepped tabs stop `requestAnimationFrame`** and call `update(dt)` themselves. Skip loading with `loadJob=null; loadWait=null`, because its steps wait on the GPU (`gpuSync` in `js/loading.js`).
- **The computer's charge runs on the wall clock**, and stepped bursts take almost none, so `DRIVER` moves `chargeStart` on by game time. Without that, the AI never fires.
- **Chrome slows timers in background tabs** to as little as once a minute, so reconnects hang. The harness turns that off with launch flags.
- **Waits must be in real time.** A paused tab's step takes no time, so a "400 steps" wait can be over in 0.3 s.
- **What isn't compared in `match`:** the guest's state is set against the host's at the moment the host ends a turn. A guest still a moment behind isn't compared. Wrecks still sinking, crates dropping where their ground was blown away, and lava still running are left out of the comparison: the snapshot settles those.
- The suites run in about a minute because nothing is drawn. Real play runs at real speed.

## Known limits and open items

- **Real devices untested.** Checklist for the first try:
  - The phone opens the address and links.
  - A whole match plays, in both landscape and portrait.
  - Lock the phone mid-turn, then unlock: the match picks back up.
  - Reload the phone's page mid-match: it rebuilds and carries on.
  - Reload the host's page: the guest is told the match ended.
  - Switch the phone's app away and back.
  - Safari on iPhone.
  - The launcher: double-click `Play Crater Derby.bat` (the game opens; a second double-click opens it again without a second server), and on a computer without Node.
  - The direct link: the single-file build on a phone and on a laptop, each scanning the other's code (laptop webcam, phone back camera), then a match, and Link again after locking the phone. Android Chrome opens a downloaded HTML file as `content://`: whether the camera is allowed there is unknown. iPhones can't easily open a local HTML file at all.
- **Different browser engines.** Safari and Chrome may round some maths differently. Snapshots correct anything at each turn change, and a full-ground resend shows up as a console warning on the guest ("the ground differs from the host's"). If it happens often, look at which weapon came before it.
- **A portrait phone as guest** sees the host's world with a lot of plain sky above it, because the world is made for the host's screen shape.
- **Crates in linked matches** count as landed the moment they drop; only the picture floats down. A vehicle that reaches the spot fast grabs one before it's drawn landing.
- **A turn under way restarts after a dropout**, from where the host had the vehicle, with the time the host had left on it (8 s at least: `RESUME_TURN_S`). A shot in the air is played out on the host first.
- **Drift found and fixed (2026-10-10):** `match` used to fail about one run in ten, often after the guest's Bulldozer fired Rock Lob. There were three causes, none to do with Rock Lob itself. A plow that cut the ground on a step that then failed wasn't recorded (`plowN`). Lightning-column zaps were checked at different moments by owner and mirror (`netStorm`, `z`). And the mirror ran its own clock while aiming (the `at` marks). With all three fixed, 25 runs in a row came out identical at every shot and every turn change.
- **A host reload ends the match.** Continuing it would need the host to keep the match somewhere, for example in `sessionStorage`.
- **One match per relay, two seats.** More devices (up to four teams), spectators or room codes would need relay and lobby changes.
- **The relay has no authentication.** It only checks that the WebSocket's Origin matches its host. Anyone on the same network who opens the page can take a free seat. It's meant for a home network.
- **Snapshots** are 2 to 100 KB per turn change, and a full-ground resync is about 250 to 300 KB. Fine on wifi.
- **The Google font** needs internet on the phone. Without it, the menu falls back to a system font.
- **Turn-change timing** is the host's alone. The guest's `matchT` is overwritten at each turn change, so Sudden Death by the clock and the hill's minute marks follow the host.

## Where things were decided

The user's choices for this feature were made at the start of the work (2026-10-09), and the design followed them:

- A Node relay on the host computer.
- Any mix of devices.
- Two devices, with computer teams allowed.
- The host sets the rules, and each device picks its own team.
- The host is authoritative.
- Pause and wait on a dropout.
- A QR code for joining.
- Either device pauses both.
- The served files only, not the single-file build. (Changed 2026-10-10: the direct link works from the single-file build.)
- Later (2026-10-10): a Play over wifi button under Start match opening a box with two cards, through a computer (with a `.bat` launcher that starts the relay as needed) and direct by camera (WebRTC, the single file copied to each device, both devices scanning each other's QR code). Pages from the relay link only when asked.
- Both return to the setup together after a match.
- Local prediction for the guest's own driving: the owner drives at once, and the other device follows.
