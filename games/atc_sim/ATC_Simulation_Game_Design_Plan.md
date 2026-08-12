# ATC Simulation — Game Design Plan

**Document purpose:** This is a design specification for an Air Traffic Control simulation game. It is intended for an AI coding agent (or dev team) to implement. It defines *what* the game should do and *why* — not *how* to build it technically (engine, architecture, and code structure are left to the implementer).

---

## 1. Vision Statement

The player lives the career of an air traffic controller — from their first day of basic training, through choosing a discipline (Tower, TRACON, or En Route), to becoming a fully certified controller, and eventually into supervisory and facility management roles.

The game should capture what actually makes ATC compelling: **spatial awareness, sequencing under pressure, and the weight of consequence** — not just "click plane, plane moves." Difficulty should ramp the way real training ramps: simple and forgiving at first, then progressively layering in speed, scale, and chaos.

Each **shift is the core gameplay unit** — a self-contained objective with a defined start, a traffic scenario, and an end-of-shift evaluation that feeds into the player's career (pass, and progress; fail badly enough, and get fired). Career progression is the meta-game wrapped around session-to-session play.

---

## 2. Design Pillars

1. **Career-first structure** — the game is framed as "your job," not a level list. Every session is a shift; every shift affects your career.
2. **Discipline choice with real mechanical divergence** — Tower, TRACON, and En Route are not reskins of the same gameplay; each should feel distinct in pacing, view, and decision-making.
3. **Escalation, not just density** — difficulty grows through added complexity (weather, emergencies, lost comms, staffing pressure) as much as through raw aircraft count.
4. **Consequences that teach** — mistakes should mostly produce visible, understandable consequences and feedback, not just an arcade "game over." Reserve hard failure for genuinely catastrophic outcomes.
5. **The player's role changes as they rise** — moving into supervisory/management play should meaningfully change *what the player is doing moment-to-moment*, not just reskin the same screen with a new title.
6. **Built to be replayed and shared** — beyond the career campaign, a sandbox and scenario editor give the game long-term life.

---

## 3. Player Journey — High-Level Structure

```
[ Basic Training (shared) ]
            |
            v
[ Discipline Selection: Tower | TRACON | En Route ]
            |
            v
[ Developmental (on-the-job training, discipline-specific) ]
            |
            v
[ Certified Professional Controller (CPC) — core shift-loop gameplay ]
            |
            v
[ Supervisor / Front Line Manager — management gameplay layer unlocks ]
            |
            v
[ Facility Manager / Air Traffic Manager — top-tier management gameplay ]
```

The player chooses their discipline early (after shared basic training) and that choice defines the bulk of their moment-to-moment gameplay for the rest of the campaign. Management tiers are available regardless of discipline chosen, and retain flavor/callbacks to the discipline the player came from (e.g., a Tower-track supervisor still primarily manages a tower cab team).

---

## 4. Shared Onboarding — "The Academy"

Before choosing a discipline, all players go through a common training track. This mirrors the real tabletop → simulation progression and exists to teach universal skills before specializing.

**Stage A — Fundamentals (very low pressure, untimed or generously paced)**
- Teach the core "always know where every aircraft is" spatial habit.
- Introduce the instruction/command interface at its simplest: select aircraft, issue a basic instruction (e.g., taxi, hold, climb, turn), confirm.
- No failure state here beyond "try again" — this stage is pure tutorial.

**Stage B — Guided Scenarios (light pressure introduced)**
- Small, scripted scenarios with 2–4 aircraft, gentle time pressure, and the first real evaluation ("did you sequence these two aircraft safely?").
- Introduce the concept of a **read-back / confirmation step**: after an instruction is issued, the aircraft echoes it back, and occasionally echoes it back *wrong* — the player must catch and correct this before it's finalized. This is a core mechanic from here forward, across all disciplines.

**Stage C — Academy Final Evaluation**
- A single evaluated scenario (time-boxed, e.g., a fixed number of in-game minutes), scored on safety and efficiency.
- Passing unlocks Discipline Selection. Failing allows a retry (unlike real FAA Academy's one-shot rule — softened here for game flow, but can be tuned by difficulty setting), with an optional "hardcore" mode that mirrors true one-shot elimination for players who want that authenticity/stakes.

---

## 5. Discipline Selection & Career Paths

After the Academy, the player picks one of three disciplines. Each should feel like a genuinely different game *within* the same overall shell (interface, instruction system, and evaluation logic reused, but pacing, view, and decision types diverge).

### 5.1 Tower Control

**Fantasy:** You are the conductor of a single, contained space — the airport and its immediate surroundings. Everything is visible; nothing is abstracted.

**View & scale:** A top-down or angled view of a single airport — runways, taxiways, gates. Small, bounded playing field.

**Core gameplay loop:**
- Manage aircraft on the ground (taxi routing, gate/ramp assignment) and in the immediate air (takeoff, landing, initial climb, final approach).
- Juggle multiple sub-roles within one shift: Ground Control (taxi movement), Local Control (runway/takeoff/landing), and Flight Data (paperwork/clearance prep) — the player may work these as separate stations or as a combined position depending on shift difficulty, mirroring real "position combining" during quiet periods vs. splitting them during rushes.
- Runway selection and configuration changes (e.g., switching which runway is active due to wind) become a mid-shift decision point.

**What makes it unique vs. the other two:**
- Spatial/physical puzzle feel — routing aircraft and vehicles through a constrained taxiway network without gridlock or conflict, closer to a traffic/puzzle game.
- Highest density of *distinct instruction types* (taxi routes, runway crossings, gate holds) but smallest physical area and shortest instruction-to-outcome time.
- Weather has an outsized effect here (crosswinds forcing runway changes, low visibility slowing ground movement).

### 5.2 TRACON (Approach/Departure)

**Fantasy:** You are sequencing a funnel — many aircraft converging toward a small set of airports, and your job is turning chaos into an orderly line.

**View & scale:** A radar-scope view covering a metro area, roughly 30–50 miles across, with one or more airports' worth of arrival/departure streams.

**Core gameplay loop:**
- Vector aircraft (assign headings, altitudes, speeds) to build proper sequencing and spacing for arrivals; manage departures climbing out and needing separation from that arrival stream.
- Merge multiple arrival streams (from different directions/airways) into a single efficient landing order — this "merging" puzzle is the signature TRACON mechanic.
- Balance multiple airports within the same airspace competing for the same corridors (in busier scenarios).

**What makes it unique vs. the other two:**
- The core skill is **sequencing and spacing over time**, not spatial routing — success looks like a smooth, evenly spaced line of aircraft rather than a solved maze.
- Faster pace than Tower (aircraft move fast, decisions must be made further ahead of time) but with more "geometry" to reason about (vectors, turn angles, closure rates) than En Route.
- Weather shows up as convective cells the player must route arrival/departure streams around, actively reshaping the merge puzzle mid-shift.

### 5.3 En Route (Center)

**Fantasy:** You hold the big picture — vast airspace, aircraft cruising for long stretches, and your job is strategic: prevent conflicts long before they'd ever become close calls.

**View & scale:** A large sector map, aircraft shown as slow-moving dots on established routes/airways, covering a wide geographic area at high altitude.

**Core gameplay loop:**
- Monitor aircraft over long time horizons; most conflicts must be resolved minutes in advance rather than seconds.
- Manage handoffs — accepting aircraft entering your sector from neighbors, and handing off aircraft exiting to the next sector/controller, each requiring a coordination step.
- Approve/deny pilot requests (altitude changes for smoother ride, route shortcuts) balanced against maintaining separation and flow.
- Reroute traffic around large-scale weather systems or restricted airspace, often affecting many aircraft's routes at once.

**What makes it unique vs. the other two:**
- Slowest real-time pace but highest *cognitive planning* demand — success is about looking ahead, not reacting fast. This should be reflected mechanically: fewer split-second inputs, more "set a plan in motion and monitor it."
- Sector hand-off coordination (talking to neighboring "controllers," i.e., other game systems/NPCs) is a mechanic unique to this discipline.
- Scale is the differentiator — an En Route shift can span more simultaneous aircraft than the other two disciplines, but with much more lead time to act on each one.

---

## 6. The Shift Loop — Core Gameplay Structure

Every played session (at any career stage) is framed as **one shift**, structured as:

1. **Pre-shift briefing** — shows current weather, any equipment/runway status, and staffing context relevant to the objective. Sets expectations for the shift ahead (light traffic vs. rush, any known complications).
2. **The shift itself** — a time-boxed scenario (real-world-plausible length, compressed for pacing) during which the player handles a traffic flow appropriate to their career stage and discipline.
3. **Position rotation checkpoints** — for longer shifts, the game should offer natural break points (mirroring real 1–2 hour position limits) that function as checkpoints/soft-saves and brief pacing breathers, not necessarily full stops.
4. **End-of-shift debrief/evaluation** — a scored summary: safety (separation maintained, no errors), efficiency (delays caused, throughput achieved), and professionalism (correct phraseology/read-back handling, appropriate handling of requests).

**Shift outcome feeds career progression directly:**
- **Pass** — contributes toward certification progress / performance record; unlocks next shift, which is harder or introduces a new complication type.
- **Marginal/mixed pass** — completed but with notable errors; career progress slows, and the player may receive in-fiction "additional training" before their next shift.
- **Fail** — a shift can be failed outright (e.g., a serious separation loss, a preventable major incident). Repeated or severe failures escalate consequences, matching real-world stakes:
  - First serious failure → formal review / retraining shift (a scenario designed to shore up the specific weakness that caused the failure).
  - Continued failure past a threshold → **termination** — a career-ending outcome for that save/run, framed narratively (a dismissal scene) rather than a generic "Game Over," and offering a fresh career start (new hire, possibly with a difficulty modifier as a form of meta-progression/New Game+).

This pass/fail/fired loop is the throughline connecting session-level gameplay to the career meta-game.

---

## 7. Career Progression System

Progression follows the real-world ladder, and — critically — **gameplay itself changes at each tier**, not just difficulty numbers.

| Tier | Role | What changes in gameplay |
|---|---|---|
| 1 | **Developmental** (any discipline) | Reduced traffic complexity; an in-fiction "trainer" occasionally flags mistakes before they become failures (a soft safety net that is gradually removed); shift objectives are simpler and more forgiving. |
| 2 | **Certified Professional Controller (CPC)** | Full core shift-loop gameplay as described in Section 6, at increasing difficulty; this is the "main game" for most of the campaign. |
| 3 | **Front Line Manager / Supervisor** | The player steps back from working a single position to running a shift. New objective types replace direct traffic control (see 7.1 below). Occasionally the player may still "jump on the boards" briefly during a crunch, blending both gameplay modes. |
| 4 | **Air Traffic Manager / Facility Manager** | Zoomed-out, facility-level objectives: staffing pipeline, budget/equipment decisions, cross-shift performance trends, and handling escalated incidents from below. Least real-time, most strategic/managerial. |

### 7.1 Supervisor/Manager Gameplay (Tier 3–4 detail)

This is a deliberately distinct gameplay mode unlocked mid-to-late campaign, not just a reskinned control screen. The player's "shift objective" becomes management tasks instead of direct traffic control:

- **Staffing the shift** — assign available controllers (NPCs with varying skill/fatigue levels) to positions, deciding who works what and for how long, including calling in overtime under pressure.
- **Position management in real time** — decide when to split a busy combined position into two, or combine quiet positions to free up staff, mirroring the real trade-off between coverage and efficiency.
- **Monitoring, not doing** — watch NPC controllers work their positions (visualized abstractly — e.g., status indicators, workload meters — rather than the player directly controlling aircraft), and intervene only when something is going wrong (an NPC is overloaded, a conflict is developing, weather requires a flow change).
- **Incident response** — when an NPC controller makes an error or a serious event occurs, the supervisor's objective becomes managing the response: pulling the controller off position if needed, coordinating with the scenario's "authority," and later handling the incident review.
- **At the Manager tier**, objectives zoom out further: multi-shift staffing plans, equipment/budget prioritization decisions, and facility-wide performance trends — framed as a slower, more strategic layer sitting above the shift-to-shift game.

This gives the career a genuine mid-to-late-game shift in *what kind of game you're playing*, while staying thematically connected to everything before it.

---

## 8. Escalating Difficulty & Cognitive Load System

Difficulty should ramp primarily through **added complexity types**, layered in gradually, rather than simply increasing aircraft count. Suggested escalation order (tunable per discipline):

1. **Baseline traffic** — low aircraft count, calm weather, no complications. (Tutorial/Developmental tier.)
2. **Increased volume** — more aircraft, tighter timing windows, still no external complications.
3. **Weather events** — crosswinds (Tower), convective cells to route around (TRACON), large-scale reroutes (En Route).
4. **Special aircraft handling** — priority traffic (e.g., medical flights), unusual performance aircraft (much slower/faster than the norm), non-standard requests.
5. **Equipment/communication complications** — a lost-comms (NORDO) aircraft that must be handled via alternate procedures; a radio frequency congestion mechanic where transmissions queue and timing becomes a skill factor.
6. **Emergencies** — a declared emergency aircraft requiring priority handling and coordination, layered on top of otherwise-normal ongoing traffic (the classic "everything else doesn't stop just because one aircraft has a problem" scenario).
7. **Position combining under strain** — the player (at CPC tier) is asked to work two combined positions during a short-staffed or high-traffic scenario, directly testing the multitasking skill built up over the campaign.

Each new complication type should be *introduced in isolation* the first time it appears (its own small dedicated scenario) before being combined with others in later, harder shifts — this keeps the escalation legible rather than overwhelming.

---

## 9. Failure States & Performance Review

Mistakes should mostly produce **visible, explainable consequences** that teach, rather than abrupt failure:

- **Minor errors** (e.g., a slightly inefficient sequencing choice, a late read-back catch) — logged for the end-of-shift debrief, no immediate penalty, but they affect the shift's efficiency/professionalism score.
- **Conflict alerts / near-misses** — when separation is at risk, the game should surface a clear warning (visual + audio cue) giving the player a chance to correct course before it becomes a true loss of separation. This is the primary "oh no, fix it" mechanic, and should be the most common consequence of a mistake.
- **Loss of separation / serious incident** — a hard failure event, but one that triggers a **replay/incident review** showing what happened and why, rather than simply ending the session abruptly. This mirrors real-world incident review culture and turns failure into a teaching moment.
- **Shift-level pass/fail/fired outcome** — as described in Section 6, accumulates across the debrief and career record rather than any single mistake being instantly career-ending (except in a deliberately harsher "hardcore" difficulty option for players who want real-feeling stakes).

Design goal: a player should always understand *why* they failed and *what to do differently*, reinforcing the sense that this is a skill being taught, not a lives/score arcade system.

---

## 10. Sandbox Mode & Community/Scenario Editor

Unlocked after completing (or substantially progressing through) the career campaign:

- **Sandbox Mode** — free play at any discipline and facility unlocked so far, with adjustable parameters: traffic density, weather conditions, complication types (from Section 8's list), and time of day. No career consequences — pure practice/fun mode.
- **Scenario Editor** — lets players construct custom shift scenarios: place an airport/sector layout (from unlocked templates), define an aircraft schedule and types, inject specific complications at specific times, and set pass/fail evaluation criteria.
- **Sharing** — exported/shareable scenario files that other players can load into their own Sandbox Mode, supporting community-made content (custom airports, challenge scenarios, "can you handle this rush hour" style community challenges).
- This layer gives the game replayability well beyond the linear career campaign and mirrors how flight-sim-adjacent communities sustain long-term engagement through user-generated content.

---

## 11. Content Scope Guidance (for initial build)

To keep an initial implementation scoped and buildable, suggested minimum content set:

- **1 Tower airport** (small, simple layout) for the Tower discipline.
- **1 TRACON airspace** covering that same airport plus 1–2 nearby smaller airports, for the TRACON discipline.
- **1 En Route sector** adjoining that TRACON's airspace, for the En Route discipline.
- Reusing the same underlying geographic "region" across all three disciplines (so a player could, narratively, picture their whole career happening in one metro area) is a nice-to-have cohesion detail, not a hard requirement.
- 3–5 shift scenarios per career tier per discipline is a reasonable initial content target, with the Escalating Difficulty System (Section 8) providing the template for generating further scenarios beyond the hand-built initial set.

---

## 12. Summary of What Makes This Design Distinct

- Career framing where **every session is a shift with real stakes** (pass, slow progress, or get fired), rather than a level-select structure.
- **Three mechanically distinct disciplines** chosen after a shared tutorial, each teaching a different core skill (spatial routing / sequencing & merging / long-horizon planning).
- **Supervisor and management play as a genuine gameplay shift**, not a reskin — late-game objectives change from "control traffic" to "manage the people and systems controlling traffic."
- **Escalation through complexity types**, not just aircraft count, keeping difficulty legible and teachable.
- **Failure as a teaching moment** (conflict alerts, incident review) rather than arcade lives, with career-level consequences reserved for accumulated/serious failure.
- **A sandbox and scenario editor** extending the game's life well past the career campaign, with community-shareable content.

---

## 13. Addendum — Multi-Airport Career Expansion

*Added after the initial Ridgeport Tower build shipped (Phases 1-5: Academy, Developmental and CPC
rosters, career progression, job persistence). This section documents the facility-level ladder
and job-board system layered on top of that build, and the scope decisions made for it.*

### 13.1 Facility levels

Every airport (`js/data/airports.js`) carries a `meta` block modeled on real FAA tower level
ratings: `{ displayName, facilityLevel, maxTier, description, applyRequirement }`. `maxTier` caps
the highest career tier reachable at that field - a small facility simply has no roster past its
level, the same way a real Level 1 tower has no CPC-equivalent staffing. This is what makes
choosing where to work a real decision rather than a reskin:

| Facility | Level | Reaches | Notes |
|---|---|---|---|
| Cedar Fork Muni (CDR) | 1 | Developmental | Single short runway, always open - a soft start or restart. |
| Ridgeport Regional (RDG) | 2 | CPC | The original build's field. Every career's starting job. |
| Desert Valley Regional (DSV) | 2 | CPC | Two independent runway orientations, crosswind/dust focus. Lateral move from Ridgeport. |
| Harborview International (HBV) | 3 | Supervisor | True parallel runway pair. Requires CPC certification and 3 passes at the current facility to apply. |
| Meridian Metro (MMT) | 4 | Facility Manager | Three-runway hub, the top of the ladder. Requires Supervisor certification, 3 passes at the current facility, and that facility being level 3+. |

### 13.2 Supervisor and Facility Manager, this build's scope

Section 7.1 above describes Supervisor/Manager as a distinct NPC-staffing and monitoring
gameplay mode. This expansion deliberately does **not** build that mode. Per the scope decision
made when this addendum was planned, Supervisor and Manager tiers stay inside the same
"control the traffic yourself" gameplay as every other tier - they are simply the hardest
hand-authored shifts at Harborview and Meridian Metro (sustained parallel/multi-runway volume,
stacked complications, no isolated single-complication shifts the way Developmental/CPC rosters
open). Section 7's own text already allows this narratively ("the player may still 'jump on the
boards' briefly during a crunch") - these rosters lean on that framing rather than contradicting
it. Building the full staffing/monitoring mode described in 7.1 remains open for a future pass.

### 13.3 The job board

`career/shiftPlan.js` owns two new pure functions:

- `jobBoard(record)` - every registered airport, whether the career is currently eligible to work
  there, and why not if it isn't (`applyRequirement` checks: minimum tier, minimum facility level
  of the *current* posting, and passes flown since the current posting started).
- `applyForJob(record, airportId)` - switches `record.airport`, resets the roster index (starting
  the new facility's roster from the top of the player's current rank, since certification is
  portable but a new facility's own procedures are not), and appends to `record.airportsWorked`.

The UI lives in `js/ui/jobBoard.js` (a new `#jobs-screen`, reached via a "Apply for a different
position" button on the briefing screen) and follows the same event-delegation pattern as every
other dynamically-rendered list in this game (`strip-board`, `readback-panel`): the render module
only builds DOM, and `input.js` wires the actual clicks.

### 13.4 Content scale

Per the design doc's own §11 guidance ("3-5 shift scenarios per career tier... a reasonable
initial content target"), each new facility follows that same per-tier sizing, scaled to its
place on the ladder: Cedar Fork's single Developmental roster is 3 shifts; Desert Valley's two
rosters are 3 and 4; Harborview's two are 4 and 3; Meridian Metro's three are 3, 3 and 3. Traffic
volume, inject stacking (weather, NORDO, frequency congestion, declared emergencies - all from
`scenarios/injects.js`, unchanged) and scenario duration scale up with both tier and facility
level, following the same escalation order §8 already lays out.

---

*End of design plan.*
