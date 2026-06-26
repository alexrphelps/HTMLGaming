# Live Docked Station System Design

## 1. Purpose

Docking becomes a playable in-world experience.

When docked, the player enters a top-down station interior, controlling a pilot avatar that walks through rooms representing station services.

A living extension of the cockpit: functional, readable, grounded in the game world.

## 2. Core Vision

Docking becomes a place.

The player docks their ship, exits into a station interior, and walks between rooms that represent docked systems. Contracts, trade, ship fitting, pilot traits, factions, navigation, and stargate travel become in-world spaces instead of abstract menu tabs.

Player fantasy:
- "I landed my ship."
- "I am walking through the station."
- "The market, contract board, ship bay, and faction office exist as places."
- "The station's owner, purpose, wealth, and danger are visible."
- "Undocking means returning to my ship and launching back into space."

## 3. Pillars

### 3.1 Embodied Menus

Every major station function exists as a physical room, kiosk, desk, console, or district.

What a system does is understood by where it lives:
- Contracts at a job board.
- Trade in a market.
- Ship fitting near the hangar and module bay.
- Traits trained in a simulation lounge.
- Factions from an office or command desk.
- Navigation in a chartroom.
- Stargate travel in a separate, more mysterious chamber.

Menus still exist as panels, terminals, overlays, or holograms opened from in-world interactions.

### 3.2 Fast and Readable

Station interior adds atmosphere, not friction.

Walking is quick. Interaction points are close. Important services are visible, labeled, easy to find.

The player never feels lost when they want to repair, trade, change equipment, or undock.

### 3.3 Deterministic Station Variety

Station layouts vary between stations but remain stable within a career.

The same station feels familiar when the player returns. A trade hub, military outpost, pirate-controlled port, and ancient stargate station do not feel identical.

Authored-feeling variety:
- Some stations are compact outposts.
- Some are ring-like stations.
- Some have long market corridors.
- Some have large hangars.
- Some have faction-heavy security.
- Some feel damaged, improvised, or occupied.

### 3.4 Station Ownership Must Matter Visually

Stations are part of the living faction world. If a station changes ownership, the interior reflects that.

Faction control visible through:
- signage
- banners
- guards or silhouettes
- color accents
- room dressing
- warning panels
- station announcements
- market tone
- command-room styling

The same station under different control remains recognizable, but its mood changes.

### 3.5 No Flat Menu Regression

The old station menu must not remain the main docked experience.

The station room is the docked state. Panels are accessed through physical station interactions, not through a central menu list.

## 4. Docking Experience Flow

### 4.1 Entering a Station

When the player docks:
1. The ship enters the station.
2. The player transitions into the live station interior.
3. The pilot avatar appears in the Hangar.
4. The player's current ship is visible nearby as a large parked ship object.
5. The player walks to nearby station services or returns to the ship to undock.

First impression: "I am inside the station now."

### 4.2 Using Station Services

The player walks to a room, console, desk, or market stall and interacts with it.

Interaction opens a reworked station panel appropriate to that room. These panels feel like terminal screens, holographic overlays, local service boards, or dockside interfaces.

The player closes the panel and returns to walking inside the station.

### 4.3 Leaving a Station

Undocking remains explicit.

The player undocks by returning to the parked ship in the Hangar and interacting with it. The ship contains the primary Undock interaction.

Leaving feels physical and deliberate: the player returns to their vessel, launches, and resumes flight.

## 5. Station Layout Design

Stations use deterministic random layouts that are readable and thematically appropriate.

Each station interior is generated from a set of layout styles, room types, station themes, and faction visual identities. Layouts vary, but all layouts remain practical.

The player must always quickly identify:
- where they spawned
- where their ship is
- where to undock
- where the main services are
- which services are locked or unavailable
- which faction controls the station

## 6. Layout Archetypes

Station interiors use several broad layout styles.

### 6.1 Compact Outpost

A small station with a medium sized hanger connected to a simple central room and the nearby service areas.

Best for: remote stations, early-game stations, minor trade posts, dangerous frontier docks.

Feel: practical, cramped, functional, easy to understand

### 6.2 Hub-and-Spoke Station

A medium station with a large sized hanger opens into a central concourse, which connects to several distinct service rooms.

Best for: standard stations, guild-friendly ports, mixed-service locations

Feel: readable, classic sci-fi station, easy to navigate, balanced

### 6.3 Linear Dock

A large station with a extra large sized hanger, opens into a central concourse, which connects to several distinct service rooms.

Best for: industrial docks, trade belts, freight depots, low-cost stations

Feel: utilitarian, cargo-heavy, like a working port

### 6.4 Ring Station

Rooms arranged around a loop or circular corridor.

Best for: larger stations, major trade hubs, stations with high traffic

Feel: polished, navigable, slightly grander, good for returning visits

### 6.5 Split-Wing Station

The hangar branches into two or three wings, each with a different purpose.

Best for: faction stations, military stations, smuggler stations, stations with separated public and restricted areas

Feel: more authored, more dramatic, stronger identity

### 6.6 Major Station Complex

A larger layout with more decorative spaces, bigger rooms, clearer signage, and stronger faction presence.

Best for: capital stations, faction headquarters, major markets, stargate-linked stations

Feel: important, prestigious, busy, more memorable

## 7. Station Areas

### 7.1 Hangar /  Module Bay

The player's arrival and departure space.

The emotional anchor of the docked experience. The player's current ship visible as a large parked spaceship object, not a tiny icon or menu label. The ship is the player's home, tool, and escape route.
The player inspects and modifies their actual vessel.

Functions:
- Player spawn point after docking.
- Shows current ship as a large physical object.
- Ship contains the Undock interaction.
- Nearby station console provides Ship Console access - Opens the reworked Ship / equipment / module fitting panel.
    - View current hull.
    - Manage ship equipment.
    - Manage weapons and modules.
Visual identity: docking clamps, gantries, module racks, suspended parts, ship silhouettes, repair arms, weapon mounts, module pods, ship holograms, maintenance platforms

Design goal: "This is where I landed, and this is where I leave." - Standing beside their ship, making real changes to it.

### 7.2 Contract Board

The player finds work here.

Opens a reworked Contracts panel showing the current active contract summary.

Functions:
- Browse available contracts.
- View active contract status.
- Accept work.
- Understand faction or guild opportunities.
- Preserve existing contract logic and progression rules.

Visual identity: work board, dispatch office, or guild counter — glowing job listings, scrolling risk ratings, faction stamps, courier crates, bounty notices, clerks or terminal silhouettes, contract holograms

Design goal: Standing at a real station board choosing their next job.

### 7.3 Trade Market

A larger station area with three distinct interaction points. A real market district, not a single shop button.

Interaction areas:
- **Commodities Stall**: reworked Trade Goods menu for cargo, commodities, supply, demand, and station trade identity.
- **Module Market**: reworked Module Market menu for purchasable hardware, station specialties, rotating equipment availability.
- **Owned Fittings Desk**: reworked Owned Fittings menu for managing, selling, reviewing, reusing owned equipment.

Visual identity: cargo crates, price boards, small stalls, freight containers, neon shop signs, trade scales, scrolling commodity tickers, dockworkers or vendor silhouettes, locked cabinets for rare modules, faction-flavored goods

Design goal: An actual commercial area where different services occupy different spaces.

### 7.4 Traits / Training Lounge

The pilot improves themselves rather than the ship.

Opens a reworked Pilot Traits panel.

Functions:
- View pilot disciplines.
- Upgrade traits.
- Review capstones and specializations.
- Support retraining when available.
- Keep pilot identity separate from ship equipment.

Visual identity: personal and cerebral — simulation pods, neural calibration chairs, training terminals, projection rings, holographic obstacle courses, discipline symbols, diagnostic displays, quiet lighting

Design goal: This room upgrades the pilot, not the ship.

### 7.5 Faction Office

Station politics, allegiance, reputation, and control.

Opens a reworked Factions panel.

Functions:
- View faction standings.
- Interact with faction identity systems.
- Show station's current controlling faction.
- Reflect allegiance, hostility, neutrality, or restricted access.

Visual identity: changes based on station ownership.
- Concord: orderly, secure, official.
- Corsair: improvised, dangerous, opportunistic.
- Guild/neutral: commercial, practical, contract-driven.

Design goal: Feel the politics of the station without reading a paragraph of explanation.

### 7.6 Sector Chartroom

Ordinary navigation and local mapping.

Opens the Local Map overlay panel in reworked station-room form.

Functions:
- View local chart.
- Understand current region and galaxy context.
- Review discovered and visited areas.
- Support normal navigation planning.
- Keep stargate travel separate.

Visual identity: navigational planning space — holographic star maps, sector grids, route tables, beacon charts, wall-mounted galaxy displays, moving coordinate lines, small charting terminals, sensor sweep animations

Design goal: Plotting routes through known space.

### 7.7 Stargate Chamber

Separate from the Sector Chartroom.

Functions:
- Opens Stargate overlay panel when available.
- Shows locked state if requirements not met.
- Communicates stargate travel is special and gated.
- Keeps stargate travel visually distinct from local navigation.

Locked state: room still exists where appropriate, but access blocked or dormant. The player understands this is a real station system they may unlock later, not a missing menu.

Visual identity: mythic and advanced — sealed blast doors, dormant gate machinery, singularity core housing, ancient-looking rings, heavy warning signs, deep purple/cyan/white energy accents, locked control plinth, pulsing containment field, distant hum or visual shimmer

Design goal: "This is not just another terminal. This is how galaxies are crossed."

## 8. Optional Flavor Rooms

Non-essential rooms that make layouts feel more alive. These rooms do not slow the player down or hide important services.

Possible flavor rooms: Crew Lounge, Repair Alcove, Cargo Storage, Maintenance Closet, Observation Window, Security Checkpoint, Dockmaster Booth, Data Archive, Med Bay, Relay Room, Fuel Pump Gallery, Smuggler Corner, Abandoned Service Hall, Quarantine Bay, Shrine of Lost Pilots, Black Box Memorial, Salvage Cage

Flavor rooms contain ambience, locked doors, small lore text, decorative terminals, or faction mood. They do not introduce major new systems unless specifically designed later.

## 9. Station Visual Language

Station interior preserves Frontier Wayfarer's existing identity.

### Core Style
- black-space foundation
- neon green and cyan telemetry
- geometric sci-fi shapes
- readable silhouettes
- monospace instrumentation
- cockpit-like overlays
- clean tactical labels
- non-emoji iconography

### Avoid
- flat all-green screens
- oversized menu blocks
- cluttered visual noise
- cartoonish interiors
- emoji-based icons
- tiny cramped layouts
- unclear interactables
- rooms that look decorative but are actually required

## 10. Interaction Design

The player always knows what they can interact with.

### Interaction Rules
- Nearby interactables highlight clearly.
- The nearest interactable shows a readable prompt.
- Locked interactables explain why they are locked.
- Interacting opens the relevant station panel.
- Closing the panel returns the player to the station interior.
- The player is not forced back into flight unless they explicitly undock.

### Prompt Tone

Short and diegetic.

Examples:
- "Open Contract Board"
- "Browse Commodities"
- "Inspect Modules"
- "Review Owned Fittings"
- "Open Sector Chart"
- "Access Stargate Chamber"
- "Train Pilot Traits"
- "View Faction Office"
- "Board Ship / Undock"

## 11. Reworked Station Panels

Existing station panels reworked to feel like they belong to the room that opened them. Information depth split into their own tabs. Presentation matches the physical terminal, board, console, or hologram.

## 12. Locked and Restricted Systems

Locked content remains visible where it makes the world feel bigger, but does not become usable early.

Examples:
- Stargate Chamber may exist before the player can use it.
- Restricted faction services appear but deny access.
- Advanced trade or smuggling-related areas visually present but unavailable.
- Higher-tier systems show dormant terminals or sealed doors.

Locked systems communicate:
- what the system is
- why it is unavailable
- what kind of progress might eventually unlock it

Tone: informative, not frustrating.

## 13. Player Comfort and Usability

The station never feels like a maze that wastes time.

### Required Comfort Rules
- The ship/undock point is easy to find.
- Major services clearly labeled.
- Important rooms visually distinct.
- No confusing paths to memorize.
- Walking distances short.
- Station readable at a glance.
- Quick recovery after closing a panel.
- Atmosphere and convenience both supported.

Station interior adds immersion without slowing the core game loop.

## 14. Station Ambience

Stations feel alive through small visual details rather than complex simulation.

Possible ambience: blinking terminal lights, scrolling market prices, animated contract board flicker, pulsing room signs, ship maintenance sparks, cargo scanner sweeps, holographic map rotation, slow stargate energy shimmer, faction banners, drifting maintenance drones, starfield windows, distant silhouettes, warning lights near restricted rooms

Ambience supports readability. It does not distract from service locations or active prompts.

## 15. The Role of the Station in the Game Loop

Live station supports the existing Frontier Wayfarer rhythm:
1. Fly through dangerous space.
2. Complete contracts, salvage, discoveries, trade, or combat.
3. Return to station.
4. Bank rewards.
5. Repair, refit, trade, train, or choose new work.
6. Undock and continue the career.

The station is the player's pause between risks. Where the career becomes visible.

Docking feels like relief, opportunity, and preparation.

## 17. Experience Goals

The Docked Station System succeeds when:
- docking feels more immersive than opening a menu
- station interior feels connected to the wider universe
- every major service has a physical place
- player understands where to go
- player can use services quickly
- station ownership is visually meaningful
- current ship feels physically present
- undocking feels deliberate
- locked systems feel exciting rather than missing
- major stations feel bigger and more important than minor stations
- returning to a familiar station feels recognizable
- the old Station menu is no longer needed

## 18. Design Summary

The Live Docked Station System turns stations from abstract menus into playable spaces.

The player lands, walks, trades, trains, plans, refits, negotiates, and launches from a station that feels like part of the world.

The station remains simple enough to use quickly, but rich enough to make the universe feel inhabited.

The most important design rule: Docking feels like entering a place, not opening a menu.
