const { loadUiRuntime } = require('../helpers/atcSimRuntime');

// Guided Tutorial Mode. Unlike the other AtcSim suites this one needs a real DOM - the engine
// spotlights real elements and reacts to real clicks/selections - so it goes through
// `loadUiRuntime`, which mounts index.html's actual body markup and loads the full UI-layer
// script list (render/ui/input/game/tutorial) into a context stubbed with harmless
// requestAnimationFrame/addEventListener/etc. no-ops. Nothing here drives the rAF loop; every
// state change is made through real DOM clicks or `game`'s own methods, exactly as a live page
// would.

function boot(AtcSim) {
  const doc = global.document;
  const game = AtcSim.createGame(doc, { scenarioId: 'tower_intro' });
  const tutorial = AtcSim.Tutorial.create(doc, game);
  AtcSim.Input.wireControls(doc, game, tutorial);
  game.renderBriefing();
  game.showScreen('briefing');
  return { doc, game, tutorial };
}

function stepId(tutorial, AtcSim) {
  return AtcSim.TutorialSteps.STEPS[tutorial.index].id;
}

// jsdom's localStorage is shared for the whole test file, not reset per test - and several tests
// below deliberately mark the tutorial complete. Clearing the key before every test keeps each
// one's initial `hasCompleted()` reading independent of run order.
beforeEach(() => {
  try {
    global.localStorage.removeItem('atc_sim:tutorial:v1');
  } catch (error) {
    // Nothing to clear.
  }
});

// Command-bar buttons whose sole argument has a fallback (runway-style instructions, per
// commandBar.js) take one click to expand the argument row and a second click on the
// freshly re-rendered button to actually fire, using that fallback. Re-queries between clicks
// because `render(true)` rebuilds the button elements each time.
function clickTwice(doc, selector) {
  doc.querySelector(selector).click();
  doc.querySelector(selector).click();
}

describe('ATC Sim tutorial steps', () => {
  const AtcSim = loadUiRuntime();
  const { STEPS, issuedOk } = AtcSim.TutorialSteps;

  test('every step has an id, title, body and a valid screen', () => {
    STEPS.forEach(step => {
      expect(typeof step.id).toBe('string');
      expect(step.id.length).toBeGreaterThan(0);
      expect(typeof step.title).toBe('string');
      expect(step.title.length).toBeGreaterThan(0);
      expect(typeof step.body).toBe('string');
      expect(step.body.length).toBeGreaterThan(20);
      expect([null, 'briefing', 'play']).toContain(step.screen);
    });
  });

  test('step ids are unique', () => {
    const ids = STEPS.map(step => step.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('a step with no target has no refine either', () => {
    STEPS.filter(step => !step.target).forEach(step => expect(step.refine).toBeUndefined());
  });

  test('issuedOk matches only a successful issue of the right instruction and callsign', () => {
    const request = { instruction: { id: 'taxi' }, aircraft: { callsign: 'RDG412' } };
    expect(issuedOk({ result: { ok: true }, request }, 'taxi', 'RDG412')).toBe(true);
    expect(issuedOk({ result: { ok: true }, request }, 'taxi', 'CVA51')).toBe(false);
    expect(issuedOk({ result: { ok: true }, request }, 'clearedToLand', 'RDG412')).toBe(false);
    expect(issuedOk({ result: { ok: false }, request }, 'taxi', 'RDG412')).toBe(false);
    expect(issuedOk(null, 'taxi', 'RDG412')).toBe(false);
  });
});

describe('ATC Sim tutorial engine - linear playthrough', () => {
  test('walks the whole scripted path to completion using real clicks', () => {
    const AtcSim = loadUiRuntime();
    const { doc, game, tutorial } = boot(AtcSim);

    expect(tutorial.hasCompleted()).toBe(false);
    expect(doc.getElementById('tutorial-overlay').hidden).toBe(true);

    tutorial.start();
    expect(doc.getElementById('tutorial-overlay').hidden).toBe(false);
    expect(stepId(tutorial, AtcSim)).toBe('welcome');

    tutorial.advance(); // welcome -> briefing
    expect(stepId(tutorial, AtcSim)).toBe('briefing');
    expect(doc.getElementById('tutorial-next-btn').hidden).toBe(false);

    tutorial.advance(); // briefing -> take-position
    expect(stepId(tutorial, AtcSim)).toBe('take-position');
    expect(doc.getElementById('tutorial-next-btn').hidden).toBe(true);

    // Next is hidden, and calling it directly does nothing either - the step requires the real
    // click, not a way to talk past it.
    tutorial.advance();
    expect(stepId(tutorial, AtcSim)).toBe('take-position');

    // The real action.
    doc.getElementById('start-shift-btn').click();
    expect(game.screen).toBe('play');
    expect(stepId(tutorial, AtcSim)).toBe('scope');
    // The 'scope' step's hook fast-forwards the scripted traffic onto frequency, then freezes
    // the shift so nothing drifts while later steps are being read.
    expect(game.clock.paused).toBe(true);
    expect(game.world.find('RDG412')).not.toBeNull();
    expect(game.world.find('CVA51')).not.toBeNull();

    tutorial.advance(); // scope -> strips
    expect(stepId(tutorial, AtcSim)).toBe('strips');

    // Selecting the wrong aircraft does not satisfy this step - a non-matching 'select' event is
    // ignored.
    game.selectByCallsign('RDG412');
    expect(stepId(tutorial, AtcSim)).toBe('strips');

    // Clicking CVA51's actual strip does.
    doc.querySelector('[data-callsign="CVA51"]').click();
    expect(game.selected().callsign).toBe('CVA51');
    expect(stepId(tutorial, AtcSim)).toBe('selected');

    tutorial.advance(); // selected -> commands
    expect(stepId(tutorial, AtcSim)).toBe('commands');
    tutorial.advance(); // commands -> clear-to-land
    expect(stepId(tutorial, AtcSim)).toBe('clear-to-land');

    // "Cleared to land" carries a runway argument: the step advances as soon as the chip row
    // opens (the 'expand' event), moving the spotlight onto the runway choice itself rather than
    // completing via the click-button-twice fallback shortcut.
    doc.querySelector('#command-buttons [data-instruction="clearedToLand"]').click();
    expect(stepId(tutorial, AtcSim)).toBe('select-runway');

    doc.querySelector('#command-args .arg-chip[data-instruction="clearedToLand"]').click();
    expect(game.selected().clearances.land).toBe(true);
    expect(stepId(tutorial, AtcSim)).toBe('comms');

    tutorial.advance(); // comms -> select-departure
    expect(stepId(tutorial, AtcSim)).toBe('select-departure');

    doc.querySelector('[data-callsign="RDG412"]').click();
    expect(stepId(tutorial, AtcSim)).toBe('taxi-departure');

    // "Taxi to runway" carries a runway argument with a fallback: the first click opens the chip
    // row, the second fires it with the default runway - real command-bar behaviour.
    clickTwice(doc, '#command-buttons [data-instruction="taxi"]');
    expect(game.world.find('RDG412').state).toBe('taxiOut');
    expect(stepId(tutorial, AtcSim)).toBe('readback-review');

    // The step's own hook manufactures a genuinely wrong read-back (forcing the error rate for
    // one instruction) so the walkthrough always has something real to challenge, regardless of
    // what the scenario's own error rate would have rolled.
    const pending = game.pipeline.pending();
    expect(pending.length).toBe(1);
    expect(pending[0].readbackCorrect).toBe(false);

    // Next is hidden here too - reviewing the read-back is the real action this step requires.
    expect(doc.getElementById('tutorial-next-btn').hidden).toBe(true);

    doc.querySelector('#readback-panel [data-action="challenge"]').click();
    expect(stepId(tutorial, AtcSim)).toBe('wrapup');

    tutorial.advance(); // wrapup -> finish
    expect(tutorial.active).toBe(false);
    expect(doc.getElementById('tutorial-overlay').hidden).toBe(true);
    expect(game.clock.paused).toBe(false);
    expect(tutorial.hasCompleted()).toBe(true);
  });
});

describe('ATC Sim tutorial engine - skip and replay', () => {
  test('skip ends the tutorial immediately, marks it seen, and unpauses the clock', () => {
    const AtcSim = loadUiRuntime();
    const { doc, game, tutorial } = boot(AtcSim);

    tutorial.start();
    tutorial.advance(); // welcome -> briefing
    tutorial.advance(); // briefing -> take-position, the step gated on this click
    doc.getElementById('start-shift-btn').click(); // reach the paused play screen
    expect(game.clock.paused).toBe(true);

    tutorial.skip();
    expect(tutorial.active).toBe(false);
    expect(doc.getElementById('tutorial-overlay').hidden).toBe(true);
    expect(game.clock.paused).toBe(false);
    expect(tutorial.hasCompleted()).toBe(true);
  });

  test('starting again while already active is a no-op, not a restart to step 0', () => {
    const AtcSim = loadUiRuntime();
    const { tutorial } = boot(AtcSim);

    tutorial.start();
    tutorial.advance();
    expect(stepId(tutorial, AtcSim)).toBe('briefing');

    tutorial.start();
    expect(stepId(tutorial, AtcSim)).toBe('briefing');
  });

  test('replaying after the shift has already begun skips the briefing-screen steps', () => {
    const AtcSim = loadUiRuntime();
    const { doc, game, tutorial } = boot(AtcSim);

    game.beginShift(); // player is already on the play screen; tutorial never ran
    tutorial.start();

    // 'welcome' has no screen requirement, so it is still shown first...
    expect(stepId(tutorial, AtcSim)).toBe('welcome');
    tutorial.advance();
    // ...but 'briefing' and 'take-position' require the briefing screen, which is gone, so the
    // engine lands on the first step that actually is showable.
    expect(stepId(tutorial, AtcSim)).toBe('scope');
    expect(doc.getElementById('tutorial-overlay').hidden).toBe(false);
  });
});

describe('ATC Sim tutorial persistence', () => {
  test('falls back to an in-memory flag when localStorage throws', () => {
    const AtcSim = loadUiRuntime({
      localStorage: {
        getItem() { throw new Error('blocked'); },
        setItem() { throw new Error('blocked'); }
      }
    });
    const { tutorial } = boot(AtcSim);

    expect(tutorial.hasCompleted()).toBe(false);
    tutorial.start();
    tutorial.skip();
    // The write threw, but the in-memory fallback still remembers within this session.
    expect(tutorial.hasCompleted()).toBe(true);
  });

  test('persists across a fresh tutorial instance via a working localStorage', () => {
    const AtcSim = loadUiRuntime();
    const first = boot(AtcSim);
    first.tutorial.start();
    first.tutorial.skip();

    const second = boot(AtcSim);
    expect(second.tutorial.hasCompleted()).toBe(true);
  });
});

describe('ATC Sim tutorial - free play after the tutorial ends', () => {
  test('the command bar and strip board work normally once the tutorial is skipped', () => {
    const AtcSim = loadUiRuntime();
    const { doc, game, tutorial } = boot(AtcSim);

    tutorial.start();
    tutorial.advance(); // welcome -> briefing
    tutorial.advance(); // briefing -> take-position
    doc.getElementById('start-shift-btn').click(); // fast-forwards traffic onto frequency
    tutorial.skip();

    // Overlay is fully hidden and inert - a click on a strip still reaches the game underneath,
    // nothing left over from the tutorial is blocking it.
    expect(doc.getElementById('tutorial-overlay').hidden).toBe(true);

    doc.querySelector('[data-callsign="CVA51"]').click();
    expect(game.selected().callsign).toBe('CVA51');

    const result = game.issue({
      aircraft: game.selected(),
      instruction: AtcSim.Vocabulary.get('clearedToLand'),
      args: { runway: '09' }
    });
    expect(result.ok).toBe(true);
  });
});
