const { loadRuntime, loadUiRuntime, createSession, run } = require('../helpers/atcSimRuntime');

describe('ATC Sim Phase C: Compound commands, audio, scope pan/zoom/RBL, and visual replay', () => {
  test('Parser.parseChain parses compound multi-instruction clearances in a single line', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'rdg_tracon_dev_1');
    run(session, 10, 0.25);

    const parsed = AtcSim.Parser.parseChain('CVA411 TL 270 DM 4 SP 190', session.world, null);
    expect(parsed.ok).toBe(true);
    expect(parsed.callsign).toBe('CVA411');
    expect(parsed.commands).toHaveLength(3);
    expect(parsed.commands[0].instructionId).toBe('flyHeading');
    expect(parsed.commands[0].args).toEqual({ heading: 270, direction: 'left' });
    expect(parsed.commands[1].instructionId).toBe('altitude');
    expect(parsed.commands[1].args).toEqual({ altitude: 4000 });
    expect(parsed.commands[2].instructionId).toBe('speed');
    expect(parsed.commands[2].args).toEqual({ speed: 190 });
  });

  test('game.issueTyped executes chained compound commands cleanly', () => {
    const AtcSim = loadUiRuntime();
    const game = AtcSim.createGame(global.document, { scenarioId: 'rdg_tracon_dev_1' });
    game.world.config.comms.autoAcknowledge = true;
    game.world.config.comms.halfDuplex = false;
    for (let i = 0; i < 40; i += 1) game.step(0.25);

    const res = game.issueTyped('CVA411 TL 240 DM 5 SP 200');
    expect(res.ok).toBe(true);
    for (let i = 0; i < 15; i += 1) game.step(0.25);

    const ac = game.world.find('CVA411');
    expect(ac.targetHeading).toBe(240);
    expect(ac.targetAltitudeFt).toBe(5000);
    expect(ac.targetSpeedKt).toBe(200);
  });

  test('Audio engine initializes safely without AudioContext and toggles cleanly', () => {
    const AtcSim = loadRuntime();
    const audio = AtcSim.Audio.create({});
    expect(audio.enabled).toBe(true);
    expect(audio.voiceEnabled).toBe(false);
    expect(audio.toggle()).toBe(false);
    expect(audio.toggleVoice()).toBe(true);
    expect(() => audio.onLogEntry({ kind: 'alert', detail: { severity: 'incident' } })).not.toThrow();
    expect(() => audio.onLogEntry({ kind: 'readback', message: 'Heading two seven zero', detail: { callsign: 'RDG1' } })).not.toThrow();
    audio.dispose();
  });

  test('Scope supports panning, cursor-centered zoom, and resetZoom resets pan', () => {
    const AtcSim = loadUiRuntime();
    const game = AtcSim.createGame(global.document, { scenarioId: 'tower_intro' });
    const view = game.view;

    view.panByPixels(50, -30);
    expect(view.state.panX).not.toBe(0);
    expect(view.state.panY).not.toBe(0);

    const beforeZoom = view.toWorld(120, 90);
    view.setZoomAt(2, 120, 90);
    const afterZoom = view.toWorld(120, 90);
    expect(afterZoom.x).toBeCloseTo(beforeZoom.x, 3);
    expect(afterZoom.y).toBeCloseTo(beforeZoom.y, 3);

    view.resetZoom();
    expect(view.state.zoom).toBe(1);
    expect(view.state.panX).toBe(0);
    expect(view.state.panY).toBe(0);
  });

  test('Replay captures rolling 1Hz frames and attaches visual replay window to incidents', () => {
    const AtcSim = loadRuntime();
    const world = AtcSim.World.create({ scenario: { seed: 'rep-test', traffic: [] }, seed: 'rep-test' });
    const a = AtcSim.Aircraft.create({
      callsign: 'AAA1', type: 'E175', flight: 'departure',
      x: 0, y: 0, altitudeFt: 5000, headingDeg: 90, speedKt: 200, state: 'cruise'
    });
    const b = AtcSim.Aircraft.create({
      callsign: 'BBB2', type: 'E175', flight: 'departure',
      x: 5000, y: 0, altitudeFt: 5000, headingDeg: 270, speedKt: 200, state: 'cruise'
    });
    world.aircraft.push(a, b);

    for (let i = 0; i < 20; i += 1) world.step(0.5);

    expect(world.replay.frames.length).toBeGreaterThanOrEqual(8);
    expect(world.incidents.length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(world.incidents[0].frames)).toBe(true);
    expect(world.incidents[0].frames.length).toBeGreaterThanOrEqual(2);
  });
});
