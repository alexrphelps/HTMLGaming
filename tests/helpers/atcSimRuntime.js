const fs = require('fs');
const path = require('path');
const { createBrowserContext, loadBrowserScript } = require('./browserScriptHarness');

const gameRoot = path.resolve(__dirname, '../../games/atc_sim');

// Shared loader for the ATC Sim tests.
//
// Loads the headless half of the game - everything except render/, ui/ and input/, which need a
// real canvas and DOM. That split is deliberate on the game's side too: the simulation, the
// command vocabulary and the scenario format have no browser dependencies, which is what makes
// them testable at all.

const RUNTIME_SCRIPTS = [
  'games/atc_sim/js/namespace.js',
  'games/atc_sim/js/config.js',
  'games/atc_sim/js/core/rng.js',
  'games/atc_sim/js/core/geo.js',
  'games/atc_sim/js/core/clock.js',
  'games/atc_sim/js/core/eventLog.js',
  'games/atc_sim/js/data/aircraftTypes.js',
  'games/atc_sim/js/data/airports.js',
  'games/atc_sim/js/data/airspace.js',
  'games/atc_sim/js/sim/aircraft.js',
  'games/atc_sim/js/sim/groundTraffic.js',
  'games/atc_sim/js/sim/conflictProbe.js',
  'games/atc_sim/js/sim/separation.js',
  'games/atc_sim/js/sim/sequencing.js',
  'games/atc_sim/js/sim/replay.js',
  'games/atc_sim/js/sim/supervisor.js',
  'games/atc_sim/js/sim/world.js',
  'games/atc_sim/js/audio/soundEngine.js',
  'games/atc_sim/js/commands/vocabulary.js',
  'games/atc_sim/js/commands/parser.js',
  'games/atc_sim/js/commands/pipeline.js',
  'games/atc_sim/js/scenarios/schema.js',
  'games/atc_sim/js/scenarios/injects.js',
  'games/atc_sim/js/scenarios/tower_intro.js',
  'games/atc_sim/js/scenarios/rdg_tower_dev_1.js',
  'games/atc_sim/js/scenarios/rdg_tower_dev_2.js',
  'games/atc_sim/js/scenarios/rdg_tower_dev_3.js',
  'games/atc_sim/js/scenarios/rdg_tower_dev_4.js',
  'games/atc_sim/js/scenarios/rdg_tower_cpc_1.js',
  'games/atc_sim/js/scenarios/rdg_tower_cpc_2.js',
  'games/atc_sim/js/scenarios/rdg_tower_cpc_3.js',
  'games/atc_sim/js/scenarios/rdg_tower_cpc_4.js',
  'games/atc_sim/js/scenarios/rdg_tower_cpc_5.js',
  'games/atc_sim/js/scenarios/cdr_tower_dev_1.js',
  'games/atc_sim/js/scenarios/cdr_tower_dev_2.js',
  'games/atc_sim/js/scenarios/cdr_tower_dev_3.js',
  'games/atc_sim/js/scenarios/dsv_tower_dev_1.js',
  'games/atc_sim/js/scenarios/dsv_tower_dev_2.js',
  'games/atc_sim/js/scenarios/dsv_tower_dev_3.js',
  'games/atc_sim/js/scenarios/dsv_tower_cpc_1.js',
  'games/atc_sim/js/scenarios/dsv_tower_cpc_2.js',
  'games/atc_sim/js/scenarios/dsv_tower_cpc_3.js',
  'games/atc_sim/js/scenarios/dsv_tower_cpc_4.js',
  'games/atc_sim/js/scenarios/hbv_tower_cpc_1.js',
  'games/atc_sim/js/scenarios/hbv_tower_cpc_2.js',
  'games/atc_sim/js/scenarios/hbv_tower_cpc_3.js',
  'games/atc_sim/js/scenarios/hbv_tower_cpc_4.js',
  'games/atc_sim/js/scenarios/hbv_tower_sup_1.js',
  'games/atc_sim/js/scenarios/hbv_tower_sup_2.js',
  'games/atc_sim/js/scenarios/hbv_tower_sup_3.js',
  'games/atc_sim/js/scenarios/mmt_tower_cpc_1.js',
  'games/atc_sim/js/scenarios/mmt_tower_cpc_2.js',
  'games/atc_sim/js/scenarios/mmt_tower_cpc_3.js',
  'games/atc_sim/js/scenarios/mmt_tower_sup_1.js',
  'games/atc_sim/js/scenarios/mmt_tower_sup_2.js',
  'games/atc_sim/js/scenarios/mmt_tower_sup_3.js',
  'games/atc_sim/js/scenarios/mmt_tower_mgr_1.js',
  'games/atc_sim/js/scenarios/mmt_tower_mgr_2.js',
  'games/atc_sim/js/scenarios/mmt_tower_mgr_3.js',
  'games/atc_sim/js/scenarios/rdg_tracon_dev_1.js',
  'games/atc_sim/js/scenarios/rdg_tracon_dev_2.js',
  'games/atc_sim/js/scenarios/rdg_tracon_dev_3.js',
  'games/atc_sim/js/scenarios/rdg_tracon_cpc_1.js',
  'games/atc_sim/js/scenarios/rdg_tracon_cpc_2.js',
  'games/atc_sim/js/scenarios/rdg_tracon_cpc_3.js',
  'games/atc_sim/js/scenarios/rdg_tracon_cpc_4.js',
  'games/atc_sim/js/scenarios/rdg_enroute_dev_1.js',
  'games/atc_sim/js/scenarios/rdg_enroute_dev_2.js',
  'games/atc_sim/js/scenarios/rdg_enroute_dev_3.js',
  'games/atc_sim/js/scenarios/rdg_enroute_cpc_1.js',
  'games/atc_sim/js/scenarios/rdg_enroute_cpc_2.js',
  'games/atc_sim/js/scenarios/rdg_enroute_cpc_3.js',
  'games/atc_sim/js/scenarios/sandbox.js',
  'games/atc_sim/js/scoring/evaluation.js',
  'games/atc_sim/js/career/record.js',
  'games/atc_sim/js/career/shiftPlan.js'
];

function loadRuntime(overrides) {
  const context = createBrowserContext(overrides);
  RUNTIME_SCRIPTS.forEach(file => loadBrowserScript(context, file, []));
  return context.window.AtcSim;
}

// The full script list, everything RUNTIME_SCRIPTS leaves out: rendering, HUD, command bar,
// input wiring, orchestration, and the guided tutorial - in other words, index.html's own list
// minus main.js (tests boot the game by hand, so DOMContentLoaded's auto-boot would be redundant).
const UI_SCRIPTS = RUNTIME_SCRIPTS.concat([
  'games/atc_sim/js/render/scopeBase.js',
  'games/atc_sim/js/render/towerView.js',
  'games/atc_sim/js/render/radarView.js',
  'games/atc_sim/js/ui/hud.js',
  'games/atc_sim/js/ui/commandBar.js',
  'games/atc_sim/js/ui/debrief.js',
  'games/atc_sim/js/ui/incidentReview.js',
  'games/atc_sim/js/ui/jobBoard.js',
  'games/atc_sim/js/ui/disciplineSelect.js',
  'games/atc_sim/js/ui/opsDeck.js',
  'games/atc_sim/js/ui/scenarioEditor.js',
  'games/atc_sim/js/input.js',
  'games/atc_sim/js/game.js',
  'games/atc_sim/js/tutorial/steps.js',
  'games/atc_sim/js/tutorial/tutorial.js',
  'games/atc_sim/js/boot.js'
]);

// index.html's own body, minus its script tags, so the DOM fixture the UI-layer tests mount can
// never drift from what actually ships - every id game.js/hud.js/tutorial.js look up is real.
function indexBodyMarkup() {
  const html = fs.readFileSync(path.join(gameRoot, 'index.html'), 'utf8');
  const match = html.match(/<body>([\s\S]*)<\/body>/);
  if (!match) throw new Error('games/atc_sim/index.html has no <body> to extract');
  return match[1].replace(/<script[\s\S]*?<\/script>/g, '');
}

// Mounts the real markup into the shared jsdom document and loads every UI-layer script into a
// context built for it (see browserScriptHarness's rAF/timer/listener stubs). One jsdom document
// is reused for the whole test file, so callers should call this again (it replaces
// document.body.innerHTML wholesale) at the top of each test rather than sharing game instances
// across tests.
function loadUiRuntime(overrides) {
  global.document.body.innerHTML = indexBodyMarkup();
  const context = createBrowserContext(overrides);
  UI_SCRIPTS.forEach(file => loadBrowserScript(context, file, []));
  return context.window.AtcSim;
}

// Builds a world plus pipeline for a scenario id, with an optional config override applied on
// top of the scenario's own (used to switch on read-back errors, for instance), and optional
// pipeline options (e.g. { careerTier: 'developmental' }, for the Phase 5 trainer-hint tests).
function createSession(AtcSim, scenarioId, configOverride, pipelineOptions) {
  const base = AtcSim.Scenarios.get(scenarioId || 'tower_intro');
  const scenario = configOverride
    ? Object.assign({}, base, { config: Object.assign({}, base.config, configOverride) })
    : base;

  const world = AtcSim.World.create({ scenario, seed: scenario.seed });
  const pipeline = AtcSim.Pipeline.create(world, pipelineOptions || {});
  return { AtcSim, world, pipeline, scenario };
}

// Advances the simulation by a number of simulated seconds, using the production fixed timestep
// by default so tests exercise exactly the stepping the browser does. Long soak tests may pass a
// coarser step: capture radii are hundreds of feet on the ground and thousands in the air, so a
// quarter-second step is still far finer than anything the movement code depends on.
function run(session, seconds, stepSeconds) {
  const step = stepSeconds || session.world.config.simStepSeconds;
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i += 1) {
    session.world.step(step);
    session.pipeline.step();
  }
  return session;
}

// Steps until a predicate holds, up to a time limit. Used where the interesting assertion is
// "this eventually happens" rather than "this is true at second 600" - a go-around circling with
// no landing clearance, for instance, is in a different phase of the pattern every moment.
function runUntil(session, seconds, predicate, stepSeconds) {
  const step = stepSeconds || 0.25;
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i += 1) {
    session.world.step(step);
    session.pipeline.step();
    if (predicate(session)) return true;
  }
  return false;
}

// Issues an instruction and advances far enough for the read-back to arrive, which is what
// actually applies it. Nothing takes effect at issue time - that is the whole point of the
// pipeline - so tests that forget to settle would see no change at all.
function issueAndSettle(session, callsign, instructionId, args) {
  const result = session.pipeline.issue({
    aircraft: session.world.find(callsign),
    instruction: session.AtcSim.Vocabulary.get(instructionId),
    args: args || {}
  });
  run(session, session.world.config.comms.transmitDelaySeconds + 0.2);
  return result;
}

module.exports = {
  RUNTIME_SCRIPTS,
  UI_SCRIPTS,
  loadRuntime,
  loadUiRuntime,
  indexBodyMarkup,
  createSession,
  run,
  runUntil,
  issueAndSettle
};
