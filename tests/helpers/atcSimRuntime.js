const { createBrowserContext, loadBrowserScript } = require('./browserScriptHarness');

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
  'games/atc_sim/js/sim/aircraft.js',
  'games/atc_sim/js/sim/world.js',
  'games/atc_sim/js/commands/vocabulary.js',
  'games/atc_sim/js/commands/parser.js',
  'games/atc_sim/js/commands/pipeline.js',
  'games/atc_sim/js/scenarios/schema.js',
  'games/atc_sim/js/scenarios/tower_intro.js'
];

function loadRuntime(overrides) {
  const context = createBrowserContext(overrides);
  RUNTIME_SCRIPTS.forEach(file => loadBrowserScript(context, file, []));
  return context.window.AtcSim;
}

// Builds a world plus pipeline for a scenario id, with an optional config override applied on
// top of the scenario's own (used to switch on read-back errors, for instance).
function createSession(AtcSim, scenarioId, configOverride) {
  const base = AtcSim.Scenarios.get(scenarioId || 'tower_intro');
  const scenario = configOverride
    ? Object.assign({}, base, { config: Object.assign({}, base.config, configOverride) })
    : base;

  const world = AtcSim.World.create({ scenario, seed: scenario.seed });
  const pipeline = AtcSim.Pipeline.create(world, {});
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
  loadRuntime,
  createSession,
  run,
  runUntil,
  issueAndSettle
};
