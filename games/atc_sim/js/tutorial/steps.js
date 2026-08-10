(function initAtcSimTutorialSteps(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // The guided walkthrough's script, expressed as data so the engine (tutorial.js) stays a dumb
  // player of it. Written for someone who has never worked a radio - design doc S4 Stage A's
  // "very low pressure... introduce the interface at its simplest: select aircraft, issue a
  // basic instruction, confirm."
  //
  // Each step:
  //   id       - stable identifier. Also used by the engine to hang a couple of side effects
  //              (starting the field's traffic, unpausing the clock) off specific steps rather
  //              than off their *position* in this array - see tutorial.js's STEP_HOOKS.
  //   screen   - 'briefing' | 'play' | null. A step whose screen does not match where the player
  //              currently is gets skipped rather than shown (see tutorial.js's advanceToShowable).
  //   target   - a CSS selector for the element to spotlight, or null for a centered card.
  //   refine   - an optional, more specific selector tried first, falling back to `target` if it
  //              matches nothing yet (a flight strip that has not been selected, for instance).
  //   title/body - the teaching text.
  //   waitFor  - omitted to advance on the Next button, or { event, match } to require the player
  //              to actually perform the action. `event` is one of the names game.js emits
  //              ('select', 'issue', 'showScreen', 'beginShift', 'reviewReadback') or that
  //              commandBar.js emits via game.emit ('expand'); `match(payload, game)` is an
  //              optional extra check - omit it to accept any occurrence of the event.

  // Shared by the two guided-action steps below: did an `issue` event report a successful
  // instruction of the right kind, for the right aircraft.
  function issuedOk(payload, instructionId, callsign) {
    return !!(payload && payload.result && payload.result.ok
      && payload.request && payload.request.instruction
      && payload.request.instruction.id === instructionId
      && payload.request.aircraft && payload.request.aircraft.callsign === callsign);
  }

  const STEPS = [
    {
      id: 'welcome',
      screen: null,
      target: null,
      title: 'Welcome to Ridgeport Tower',
      body: 'You are about to work the tower position at Ridgeport Regional. Your job: get every '
        + 'airplane where it needs to go - into the air, onto the ground, or to a gate - without '
        + 'ever putting two of them in the same place at once. This walkthrough shows you the '
        + 'whole screen before anything gets busy.'
    },
    {
      id: 'briefing',
      screen: 'briefing',
      target: '.briefing-card',
      title: 'The pre-shift briefing',
      body: 'Every shift starts here: the weather, what equipment is working, who else is on '
        + "duty, and a short list of objectives. Light winds and a short list means an easy day - "
        + "you'll see harder shifts later in your career."
    },
    {
      id: 'take-position',
      screen: 'briefing',
      target: '#start-shift-btn',
      title: 'Take the position',
      body: "Click this when you're ready. It hands you the tower and starts the shift.",
      waitFor: { event: 'beginShift' }
    },
    {
      id: 'scope',
      screen: 'play',
      target: '#scope-canvas',
      title: 'The scope',
      body: 'This is the field from above. Green symbols are aircraft on the ground, blue ones '
        + 'are in the air. The wide grey stripe is the runway, the thinner grey lines are '
        + 'taxiways, and the small squares are the gates. The circle in the corner shows the wind.'
    },
    {
      id: 'strips',
      screen: 'play',
      target: '#strip-board',
      refine: '[data-callsign="CVA51"]',
      title: 'Flight strips',
      body: "Every aircraft on your frequency gets a strip here, showing its callsign, type, and "
        + 'what it is currently doing. Click a strip (or the aircraft itself on the scope) to '
        + 'select it. Try selecting Cascade 51, the arrival, now.',
      waitFor: { event: 'select', match: aircraft => !!aircraft && aircraft.callsign === 'CVA51' }
    },
    {
      id: 'selected',
      screen: 'play',
      target: '#selected-panel',
      title: 'The selected aircraft',
      body: 'With Cascade 51 selected, this panel fills in with its details - altitude, speed, '
        + 'assigned runway, and any clearance it already has. This is the panel to check before '
        + 'you say anything to it.'
    },
    {
      id: 'commands',
      screen: 'play',
      target: '#command-buttons',
      title: 'Telling an aircraft what to do',
      body: 'These buttons are always just the instructions Cascade 51 can legally accept right '
        + 'now - the game will not let you offer something that makes no sense. Each one shows '
        + 'its keyboard shorthand too, if you would rather type.'
    },
    {
      id: 'clear-to-land',
      screen: 'play',
      target: '#command-buttons',
      refine: '[data-instruction="clearedToLand"]',
      title: 'Clear it to land',
      body: 'Cascade 51 is inbound on final for runway 09 and needs a landing clearance. Click '
        + '"Cleared to land" to see the runway choice.',
      waitFor: { event: 'expand', match: instructionId => instructionId === 'clearedToLand' }
    },
    {
      id: 'select-runway',
      screen: 'play',
      target: '#command-args',
      refine: '.arg-chip[data-instruction="clearedToLand"]',
      title: 'Pick the runway',
      body: 'Cascade 51 is landing on runway 09. Click that runway to complete the clearance.',
      waitFor: { event: 'issue', match: payload => issuedOk(payload, 'clearedToLand', 'CVA51') }
    },
    {
      id: 'comms',
      screen: 'play',
      target: '#comms-log',
      title: 'The comms log',
      body: 'Every transmission shows up here in amber - and the pilot always reads it back, in '
        + 'white. Later in your career the read-back sometimes comes back wrong, and catching '
        + 'that is your job. For now, trust it.'
    },
    {
      id: 'select-departure',
      screen: 'play',
      target: '#strip-board',
      refine: '[data-callsign="RDG412"]',
      title: 'Now a departure',
      body: 'Ridgeport 412 is parked at its gate, waiting to go. Select its strip.',
      waitFor: { event: 'select', match: aircraft => !!aircraft && aircraft.callsign === 'RDG412' }
    },
    {
      id: 'taxi-departure',
      screen: 'play',
      target: '#command-buttons',
      refine: '[data-instruction="taxi"]',
      title: 'Send it out',
      body: 'Click "Taxi to runway" to send Ridgeport 412 toward runway 09.',
      waitFor: { event: 'issue', match: payload => issuedOk(payload, 'taxi', 'RDG412') }
    },
    {
      id: 'readback-review',
      screen: 'play',
      target: '#readback-panel',
      title: 'Check the read-back',
      body: 'Later in your career the pilot sometimes reads an instruction back wrong, and '
        + "catching it before it happens is your job. Ridgeport 412 just misheard something - "
        + 'if the read-back below matches what you said, Accept it. If it does not, Challenge it '
        + 'and the tower will say it again.',
      waitFor: { event: 'reviewReadback' }
    },
    {
      id: 'wrapup',
      screen: 'play',
      target: null,
      title: "You're on your own now",
      body: 'That covers the basics. Pause and Speed, top right, slow things down or catch you '
        + 'up; Commands lists every instruction in the game. Cascade 51 will land and Ridgeport '
        + '412 will taxi out on their own from here - the rest of the shift is yours.'
    }
  ];

  AtcSim.TutorialSteps = { STEPS, issuedOk };
})(typeof window !== 'undefined' ? window : globalThis);
