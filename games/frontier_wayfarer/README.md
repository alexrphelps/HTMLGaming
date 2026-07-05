# Frontier Wayfarer

## Purpose

This game is a single-player top-down inertial starfighter open-universe RPG built in plain browser JavaScript with no build step and no runtime dependencies.

The intended player fantasy is:

1. Fly one personal ship across seven connected galaxies, each retaining a persistent irregular 8-by-8 local chart and seeded objectives.
2. Aim directly with the mouse while managing inertia, heat, energy, shields, cargo, and module loadout.
3. Progress through contracts, discoveries, combat, factions, trade, salvaging, and ship upgrades.
4. Grow a long-lived career that survives defeat, with losses focused on unbanked rewards, cargo risk, and repairable module damage.

## Non-Negotiable Product Direction

- Preserve the no-build browser-script architecture under `window.FrontierWayfarer`.
- Keep the universe finite and region-authored, not endless procedural space.
- Keep one active persistent personal ship, with dock-only switching among purchased hull frames rather than a fleet or disposable hull loop.
- Keep pilot traits separate from ship modules.
- Keep module effects and trait effects funneled through centralized derived-stat calculation instead of mutating duplicate runtime fields.
- Keep progression gated through milestones and accomplishments rather than exposing everything at once.

Out of scope unless explicitly requested:

- Walking characters outside the live docked station experience
- Per-ship inventories, cargo holds, crews, or fleet deployment
- Refactoring to TypeScript, bundlers, or frameworks

## Current Gameplay Contract

### Flight And Combat

- The ship always faces the mouse pointer for aiming.
- Movement is inertial and top-down.
- Current flight controls:
  - `W` / `S`: forward and reverse thrust
  - `A` / `D`: strafe
  - Mouse 1: fire `primary1`
  - Mouse 2: fire `primary2` when equipped
  - `F`: begin an interaction cast / dock
  - `R`: charge or disengage the fitted Asterion Light Drive
  - `Space`, `Q`, `E`, `Shift`: active module slots
  - `Tab`: cycle target
  - `M`, `T`, `C`: open key panels
- There is no intrinsic boost anymore. Mobility spikes come from equipped active modules.
- Heat and energy are core combat constraints and should remain central to combat readability and loadout decisions.

### World Structure

- Each galaxy uses a unique contiguous 8-by-8 sector mask with 48 to 56 active authored regions. The original thirty sectors retain their IDs and world coordinates inside the expanded chart.
- Each region occupies a 13,500-by-10,800 sector inside the finite 67,500-by-64,800 world envelope.
- World streaming is deterministic around a saved world seed.
- Chunk generation and floating-origin behavior are part of the technical contract and should not be casually removed.
- Region traversal is seamless; this is not an encounter-map structure.
- The mid-game Asterion Light Drive shifts travel into a separate interaction-free visual layer while preserving the ship's real world coordinates.
- `galaxies.js` owns sector masks and stargate travel; `objectives.js` owns deterministic per-career map objectives, Ancient Relic placement, progress, and rewards.
- `objectives.js` also owns the late-game Frontier Charter, a career-wide capstone checklist that derives progress from existing galaxy visits, map objective payouts, capital kills, relic recovery, and Charter capstone missions.

### Economy

The old single diamond currency has been replaced by three wallet resources:

- Aetherium: routine trade, repairs, insurance, cargo systems, common contracts
- Sunshards: discoveries, exploration tech, surveying, retraining
- Helionite: weapons, shields, chassis, combat hardware, faction gear

Important wallet rules:

- Wallet state is split into `banked` and `unbanked`.
- Flight rewards usually go into `unbanked`.
- Docking deposits all unbanked resources into the banked wallet.
- Destruction removes unbanked resources but preserves banked balances.
- Prices and rewards use object-shaped multi-currency values, not single numbers.

## Progression Contract

Progression should feel staged and earned. Hidden or locked content is expected.

### Unlock Flow

The current intended progression order is:

1. `Cold Start` tutorial:
   - unlocks Guild contracts
   - unlocks Trade Tier I
   - unlocks the `Shift` ability slot
   - awards Afterburner
2. `Parts Run` tutorial:
   - unlocks shield systems
   - awards the first Scout shield generator
3. After 3 completed non-tutorial contracts:
   - unlock escort contracts
   - unlock Trade Tier II
   - unlock the `Space` ability slot
   - unlock broader civilian tech
4. First anomaly discovery:
   - unlock surveys
   - unlock Sunshard technology
   - unlock the `Q` ability slot
   - unlock Blink Drive
5. Level 3 plus 10 kills:
   - unlock bounties
   - unlock stronger combat modules
   - unlock EMP Wave
6. Corsair standing 10:
   - unlock smuggling
   - unlock restricted relic trading
7. Faction membership or 10 independent contracts:
   - unlock the `E` ability slot
8. Faction standing 25:
   - unlock assaults
   - unlock advanced faction hardware
9. Anomaly Rim visit plus level 6:
   - unlock Trade Tier III
   - unlock advanced exploration and shield tech

If future progression changes are made, update the unlock evaluator and the milestone messaging together so the HUD and panels still tell the truth.

### Contracts And Waypoints

- Accepting a contract keeps the Wayfarer docked and replaces the local board with a confirmed active-contract summary. Launch remains an explicit ship interaction in the Hangar.
- Only one contract can be active. Ordinary work has one stage; advanced work unlocks after three completed contracts and may contain sequential or parallel stages.
- Every currently actionable destination appears in the objective HUD and as an edge-clamped flight waypoint. Parallel deliveries expose all outstanding stops, while broad searches show an area until close sensors resolve the exact contact.
- Survey, salvage, and rescue contracts derive a mission contact at their saved target coordinates and resolve it atomically when interacted with.
- Salvage and contract contacts use tap-to-start interaction casts. Progress only advances in range, tolerates a brief 0.75-second range break, and cancels on damage, menu entry, docking, or Light Speed.
- Contract kills, interactions, escorts, and deliveries only advance inside their assigned objective area. Ordinary discoveries and salvage keep their normal rewards but do not satisfy remote contracts.
- Manual board refreshes advance a persisted deterministic revision and have a global two-minute real-time cooldown. Initial board generation is free and tutorial boards remain fixed.
- Normal stations offer three to six contracts per refresh; major stations offer five to eight. The seeded count and offers are stable for each board revision.
- Escort contracts create a persistent 220-hull friendly convoy at a rendezvous 1,800 KM from its destination. Raiders arrive together in distant wedge formations, prioritize the convoy, and switch aggro to the player when attacked. The contract fails if the convoy is destroyed or left beyond escort range for eight seconds.
- Abandoning a contract removes its waypoint and applies the standing penalty to its issuer.
- After six completed contracts, rare scripted work can appear before ordinary advanced generation. Scripted contracts still use the existing scan, pickup, dock, kill, search, choice, and timer stage primitives; they do not introduce a separate mission engine.
- Once the Frontier Charter becomes visible, the first board slot can surface Charter capstone work. These missions reuse the scripted contract stage primitives and should not create a separate mission system.
- Sealing the final Charter marks the career as complete, grants a persistent title, and leaves the save in free-flight mode for continued play.

### Live Docked Stations

- Docking enters a playable top-down station interior instead of auto-opening the old Station panel.
- The pilot spawns in a large hangar bay beside the parked current ship. Hangars are oversized role-play spaces with docking pads, service gantries, cargo stacks, and other parked ships; the ship is the only Undock interaction, so launching back to space is physical and deliberate.
- `stationLayouts.js` exposes the seven generated station layout manifests, while `stationInterior.js` owns deterministic per-station layout assignment, pilot walking, service proximity, locked-service explanations, and terminal dispatch.
- Station ambience is drawn from the station's assigned generated full-station top-down background (`assets/station-layout-grand-v2.png` through `assets/station-layout-grand-v2.6.png`), stretched to the exact 2400x1600 planned layout. Each station keeps one save-backed variation for the whole playthrough, with matching manifest zones and service points so movement aligns with the selected image.
- Add `?stationDebug=1` to the URL, or set `state.settings.stationDebug`, to render the walk-zone/service alignment overlay over the station image during tuning.
- Major station services exist as physical interactables: Ship Console, Contract Board, Commodities, Module Market, Owned Fittings, Training Lounge, Faction Office, Sector Chartroom, and Stargate Chamber.
- Station interactables open `stationTerminalPanel`, a separate service terminal surface from the cockpit OS panel. Closing a terminal returns to walking inside the station.
- Station service terminals use clean focused panels without redundant tab strips. Ship Console owns dockside ship management, and Commodities, Module Market, and Owned Fittings are separate physical market terminals instead of one crowded tabbed trade screen.
- Docking records station-service visits. The Sector Chartroom can sell deterministic intel leads for unknown stations, unknown points of interest, local campaign pressure, market specialties, and cache rumors; purchased intel reveals or annotates existing world content rather than spawning new content.
- The Sector Chartroom terminal is local-map only with no tab strip, no panel scrollbar, and a fitted responsive local chart. The Stargate Chamber terminal is stargate-travel only with no tab strip, no panel scrollbar, and a fitted responsive gate chart. These are separate physical rooms and separate terminal panels even when the stargate system is fully online.
- The Stargate Chamber is a side chamber, never the station center. Station interiors use a pilot-following camera so the large concourse, market wings, offices, and hangar footprint feel explorable instead of compressed into a tiny whole-map view.
- Station layout identity is assigned from the shared grand concourse variation pool, while effective faction control changes signage, color accents, and control messaging without changing the station's chosen base geometry.
- The Stargate Chamber can be visible before it is usable. Its interaction reports the missing hull/reactor/engine requirements rather than silently hiding the system.

### Ship Progression

The player begins with the balanced `Wayfarer` and may purchase eight additional frames: Guild Mule, Concord Kestrel, Concord Bulwark, Corsair Wraith, Meridian Ranger, Concord Lancer, Corsair Ravager, and Prism Eidolon. Hulls have distinct silhouettes, weapon mounts, collision radii, hull, mass, cargo, thrust, strafe, speed, shield, cooling, energy-recharge, turn, and sensor bases. Modules, cargo, insurance, frame tier, and loadout remain career-wide; only one hull is active, and switching is dock-only and blocked by incompatible mass or cargo.

Current ship slot model:

- `primary1`
- `primary2`
- `reactor`
- `engine`
- `defense`
- `cargo`
- `utility1`
- `utility2`
- `utility3`
- `utility4`
- `abilitySpace`
- `abilityQ`
- `abilityE`
- `abilityShift`

### Station Markets

- Every station has a deterministic commodity and module specialty plus a smaller rotating selection.
- Supplemental stock rotates every twenty minutes of career play and persists in the save; major stations carry broader inventories and major-only hardware.
- Unstocked cargo cannot be purchased locally, but owned cargo can always be sold so a pilot is never trapped with an unusable hold.

The old dedicated secondary-weapon slot is gone. Weapon groups now map to the two primary slots.

Weapon families are behavior-driven: green pulse bolts, violet piercing rail shots, amber homing seekers, a cyan charge-and-release beam lance, a magenta scatter array, a teal chaining arc projector, a ramping solar repeater, lock-on Bloodhound torpedoes, a three-stage Prism Nova Coil, disabling ion needles, and missile-intercepting flak. Weapon behavior belongs in `weapons.js`, while enemy archetypes, faction targeting, and boss phases belong in `encounters.js`.

### Factions And Bosses

- Bandits are factionless and hostile everywhere. Concord and Corsair patrols use standing thresholds: +10 friendly, 0 through +9 neutral, -1 through -49 hostile, and -50 docking denial.
- Allegiance guarantees friendly treatment from the selected faction and hostile treatment from its opponent. Provoking or destroying neutral/friendly faction ships costs standing.
- Friendly boards add priority work, negative-standing boards shrink, and faction assaults explicitly target the opposing faction.
- Faction campaign pressure is tracked per galaxy. Contracts, failures, invasion results, faction combat, and stargate travel can push pressure, which influences takeover rolls and surfaces as Stable, Contested, Blockaded, Fortified, or Captured status.
- Risk-five boss contracts unlock at level 6 and twenty kills: Guild boards target the Marauder Carrier, Concord boards target the Void Reaver, and Corsair boards target the Aegis Frigate.
- After an introductory boss victory and level 10, risk-six capital contracts introduce the Foundry Ark, Solar Bastion, and Eclipse Cruiser. Contract victories unlock rare warned roaming rematches in danger-five regions.
- Specialist encounter roles include torpedo bombers, beam lancers, mine layers, support tenders, and jammer drones. Capital components and active roaming damage state persist through saves.
- The Local Map campaign readout should show recent pressure causes so the player understands whether contracts, invasions, or Charter work are changing a galaxy.

### Shields

New careers start shieldless until the tutorial awards the first generator.

Shield behavior is module-driven, not globally intrinsic. Current shield families:

- Scout: 55 capacity, 12/sec recharge, 2s delay
- Balanced: 95 capacity, 8/sec recharge, 3s delay
- Bulwark: 165 capacity, 4/sec recharge, 5s delay
- Prism: 80 capacity, 16/sec recharge, 1.5s delay

Future shield changes should keep the identity tradeoff between capacity, recharge speed, and post-hit delay.

### Pilot Traits

Pilot progression is permanent and separate from ship equipment.

Disciplines:

- Ace
- Engineer
- Pathfinder
- Operator

Each discipline has:

- four 3-rank traits
- one capstone
- two mutually exclusive one-rank specializations unlocked after its capstone

Capstones should remain gated by both discipline investment and a matching achievement. Full retraining should remain station-based and paid, not free everywhere.
Ranked trait cards show the cumulative current effect rather than only the per-rank description.

## UI Direction

Keep:

- black-space presentation
- neon green and cyan telemetry roots
- geometric ship readability
- cockpit/combat HUD feel
- monospace instrumentation mood

Do not regress into:

- flat all-green hierarchy
- emoji-dependent iconography
- oversized screen-blocking overlays
- cramped 800x600-first layout assumptions
- utility UI competing with combat-critical data

Current UI contract:

- Sparse world HUD during flight
- One active-contract waypoint with destination and distance, rendered above normal flight and Light Drive views
- Responsive start command layout and cockpit workspace that scale from wide desktop views down to narrow embedded frames
- Desktop cockpit navigation uses a dedicated system rail; compact layouts convert it to a horizontal strip
- Cockpit hotkeys switch directly between tabs. Repeating the active hotkey closes it in flight or returns to the Station panel while docked.
- The Station header always includes an Undock button when docked, regardless of which cockpit tab is open
- Contract boards use a two-column VIEW-first layout with expandable inline briefs and acceptance inside the opened brief.
- The Ship console uses dedicated profile, core-system, and weapons/utility panels with a static fitted-ship profile.
- Bottom-center systems dock for hull, shield, energy, and heat
- Ability HUD aligned with the systems dock
- Currency visible in world HUD, start screen, pause/panel header, station screens, and defeat flow
- Distinct full-screen cockpit panels for contracts, trade, ship, traits, factions, navigation, and settings
- Code-drawn or asset-based non-emoji iconography, including the custom reticle cursor
- The Wayfarer silhouette visibly reflects fitted weapons, defenses, cargo, utilities, drives, and active modules
- Passive utility modules also animate in flight: repair drones orbit, sensors sweep, heat sinks vent, and cargo pods trail position lights
- Unaffordable paid actions remain clickable, display an explicit insufficient-credit state, and report the missing currencies
- Primary and secondary fire should emit from the visible weapon tip for every ship orientation, not from the ship centerline

## Intergalactic Stargates

- Meridian Reach and the six additional fixed galaxies each use a persistent irregular 8-by-8 local chart within the seven-node station-stargate network.
- Intergalactic travel requires the Gateheart Singularity Core and Atlas Stargate Engine fitted together on a Tier IV specialist hull.
- The Station Stargate inner tab only appears inside Navigation while docked with the complete compatible drive pair.
- Stargate routes are one hop at a time. Each galaxy keeps its own local position, discoveries, visited regions, market state, contract board, and procedural world seed.
- Active contracts must be completed or abandoned before station-stargate travel.

## World Hazards

- Asteroids drift and rotate in three size tiers. Weapon damage splits large rocks into medium fragments, medium rocks into small fragments, and destroys small rocks for a modest unbanked Aetherium reward.
- Player and enemy ships physically separate and rebound from asteroid impacts. High-speed impacts damage both bodies, while all projectiles stop at the first asteroid or ship they cross.
- The starting Trade Belt sector should remain comparatively sparse so the opening route reads clearly.
- Asteroid mutations persist while a career remains loaded, including across chunk unloads, but are intentionally not written into the save file.
- The sector perimeter is a visible nebula rather than a collision wall. Flight and Blink may cross it, but escalating nebula exposure damages hull directly and rapidly becomes lethal.
- Nebula gas should extend visibly into the end zones, with a thicker and denser layered presentation well beyond the practical boundary so the hazard reads as a region, not a line.
- Internal geometry remains unchanged, but all player-facing distance and speed telemetry is expressed as `KM` and `KM/S` to establish the intended galactic scale.

## Code Architecture

This game uses ordered browser scripts. Script order in `index.html` is part of the runtime contract.

Current script order:

1. `js/namespace.js`
2. `js/data.js`
3. `js/math.js`
4. `js/expansion.js`
5. `js/geometry.js`
6. `js/galaxies.js`
7. `js/stationWar.js`
8. `js/registry.js`
9. `js/state.js`
10. `js/wallet.js`
11. `js/objectives.js`
12. `js/unlocks.js`
13. `js/progression.js`
14. `js/interactions.js`
15. `js/world.js`
16. `js/economy.js`
17. `js/contracts.js`
18. `js/save.js`
19. `js/combat.js`
20. `js/abilities.js`
21. `js/weapons.js`
22. `js/encounters.js`
23. `js/worldEvents.js`
24. `js/lightSpeed.js`
25. `js/runtime.js`
26. `js/commands.js`
27. `js/input.js`
28. `js/stationLayouts.js`
29. `js/stationInterior.js`
30. `js/renderer.js`
31. `js/game.js`
32. `js/components.js`
33. `js/ui.js`
34. `js/main.js`

High-level ownership map:

- `namespace.js`: root namespace bootstrap
- `data.js`: authored/static game definitions
- `state.js`: canonical save/runtime state creation
- `wallet.js`: all currency normalization and transactions
- `unlocks.js`: progression milestone evaluation and visibility rules
- `expansion.js`: hulls, weapon/enemy/boss definitions, specializations, faction thresholds, station intel, narrative flavor
- `galaxies.js`: seven-galaxy route graph, Tier IV hull classes, stargate modules, local-chart snapshots, and intergalactic travel
- `stationWar.js`: persisted effective station ownership, campaign pressure, stargate-travel takeover rolls, and station-invasion battle choices
- `progression.js`: trait logic, derived hull/ship stats, equipment and hull fitting, respec logic
- `weapons.js`: player weapon firing, charging, guidance, piercing, splash, and chain effects
- `encounters.js`: enemy creation, faction targeting, patrol combat, and boss phases
- `worldEvents.js`: ambient object rewards, proximity scenarios, and one-shot living-world outcomes
- `world.js`: region selection, chunks, landmarks, world streaming, floating origin
- `economy.js`: markets, pricing, buying, selling, module purchases
- `contracts.js`: contract generation, scripted templates, boards, rewards, faction joining/leaving
- `save.js`: schema migration and localStorage persistence
- `combat.js`: damage, defeat, repair consequences
- `abilities.js`: active-module behavior and cooldowns
- `lightSpeed.js`: Asterion charge, shifted travel, steering, boundary exit, and rematerialization state
- `input.js`: keyboard and mouse state
- `stationLayouts.js`: generated station-interior image, boundary-zone, and service-point manifests
- `stationInterior.js`: deterministic docked station layouts, pilot walking, physical service prompts, locked station-service explanations, and terminal dispatch
- `renderer.js`: canvas rendering and HUD-space drawing support
- `game.js`: main runtime loop and cross-system orchestration
- `ui.js`: cockpit panels, HUD text, button actions, menu flows
- `main.js`: page bootstrapping

## Persistence Contract

- Current save schema version is `13`.
- Schema 3 careers retain their historical coordinate scaling; schema 10 adds irregular 8-by-8 charts and persisted seeded map objectives without rescaling current positions. Schema 11 normalizes the tier-7 equipment era without requiring new player state. Schema 12 adds station-control state for faction takeovers. Schema 13 adds station-service intel records and expands station control with per-galaxy campaign pressure.
- Schema 4 careers migrate through schema 5 with the Wayfarer active and owned. Schema 5 careers migrate to schema 6 with boss accomplishments and roaming-capital state initialized safely.
- Saves must continue to migrate forward safely.
- Legacy diamonds migrate to banked Aetherium at 1:1.
- Existing owned modules should be preserved during migration.
- Legacy shield modules should map into the new shield families rather than being dropped.
- Save data should store stable ids and state, not copied definition blobs.

Important save domains:

- pilot progression
- banked and unbanked wallet balances
- ship chassis, slots, owned modules, cargo, and module damage
- reputations and allegiance
- contract board and active contract state
- contract-board revision used for deterministic offer refreshes
- manual board-refresh timestamp and active convoy route/ship state
- consumed procedural signal and salvage ids, preventing regenerated pickups after reload
- discoveries and visited regions
- station-service visits, purchased intel, and intel notes
- station layout variation assignments per galaxy/station
- station-control ownership overrides, campaign pressure, recent campaign events, and active invasion battle state
- economy state
- world seed and location
- ability cooldown/effect state where needed

## Agent Rules For Future Changes

- Read the existing Frontier Wayfarer files before changing progression or economy. Several systems are tightly linked through `Wallet`, `Unlocks`, and `Progression`.
- Treat tests as behavioral contracts, especially `tests/coverage/FrontierWayfarer.systems.test.js`.
- Keep player-facing milestone text synchronized with real unlock logic.
- Prefer data-driven additions in `data.js` before hardcoding new branches in UI or loop code.
- If adding modules or traits, wire them through derived stats and stable ids.
- If adding new rewards or costs, route them through `wallet.js`.
- If changing defeat behavior, preserve the long-term-career model.
- If changing controls, update input handling, UI control text, and tests together.
- If changing loadout slots, update state defaults, migration, fitting logic, UI, and tests together.
- If changing save shape, add migration logic rather than breaking existing careers.

## Verification Expectations

Focused automated coverage already exists and should be treated as the minimum safety net for structural changes.

Recommended checks after meaningful Frontier Wayfarer work:

```powershell
Get-ChildItem games\frontier_wayfarer\js\*.js | node --check
npx jest --coverage=false tests/coverage/FrontierWayfarer.systems.test.js
```

If a change touches launcher registration or risks a neighboring game regression, also run the relevant launcher or game-specific coverage.

## Near-Term Expansion Areas

These are good follow-up directions that match the current architecture:

- deeper faction quest arcs beyond the current patrol, contract, station pressure, shipyard, and boss consequences
- richer authored landmarks and regional encounter identities
- additional bespoke mission scripts using the existing contract-stage primitives
- more active and passive module combinations beyond the six primary weapon families
- additional milestone-driven market and crafting layers
- stronger anomaly-region content and discovery payoffs
- more regional variants for the current enemy-role and boss framework

These are poor directions unless the game is intentionally re-scoped:

- turning Frontier Wayfarer back into a wave-arena arcade loop
- making every shop/category available immediately
- collapsing the three-resource economy back into one number
- moving core progression into faction allegiance so hard that build freedom breaks
- bypassing unlocks by sprinkling one-off UI exceptions
# Extending Frontier Wayfarer

Frontier Wayfarer keeps its dependency-free browser-script boot, but content is exposed through `FrontierWayfarer.Registry`. Add definitions after `registry.js` has loaded and before `main.js` validates the catalog.

- Regions may be any axis-aligned rectangle. Register a `region` with `x`, `y`, `w`, `h`, faction, backdrop, and danger; world bounds are derived from the supplied region set.
- Landmarks reference a registered region ID. World objects and events provide eligibility data and may name a registered handler through `handlerId`.
- Modules target a registered slot category. New concrete slots belong in the `slot` registry, where label, category, input, and UI group are declared once.
- Abilities, world-object interactions, and world events use `Registry.registerHandler(kind, id, handler)` instead of adding branches to central dispatch functions.
- Runtime services implement `update(game, dt)` and can be added to `RuntimePipeline`. Player mutations should be exposed as commands returning `{ ok, reason, changes }`.
- UI actions belong in `ActionRouter`; persistent interface pieces implement `mount`, `render`, and `destroy` through `Components.Component`.

Call `FrontierWayfarer.Registry.validate()` in tests for every content pack. It catches duplicate IDs, missing regions/factions/handlers, unsupported module slots, invalid bounds, and malformed costs.
