const { loadRuntime, loadUiRuntime, createSession, run } = require('../helpers/atcSimRuntime');

describe('ATC Sim Phase E: Watch Supervisor & Facility Manager Ops Deck', () => {
  test('Supervisor activates on supervisor/manager tiers and tracks workload & fatigue', () => {
    const AtcSim = loadRuntime();
    const cpcSession = createSession(AtcSim, 'rdg_tower_cpc_1');
    const supOff = AtcSim.Supervisor.create(cpcSession.world, cpcSession.pipeline);
    expect(supOff.active).toBe(false);

    const supSession = createSession(AtcSim, 'hbv_tower_sup_1');
    const sup = AtcSim.Supervisor.create(supSession.world, supSession.pipeline);
    expect(sup.active).toBe(true);
    expect(sup.positions).toHaveLength(3);

    const initialFatigue = sup.controllerAt('ground').fatigue;
    sup.step(10);
    expect(sup.controllerAt('ground').fatigue).toBeGreaterThan(initialFatigue);
  });

  test('combinePositions, splitPosition, rotateRelief, togglePlugIn, and issueTmi work cleanly', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'mmt_tower_mgr_1');
    const sup = AtcSim.Supervisor.create(session.world, session.pipeline);

    const oldGround = sup.controllerAt('ground');
    const relief = sup.rotateRelief('ground');
    expect(relief.ok).toBe(true);
    expect(sup.controllerAt('ground').id).not.toBe(oldGround.id);
    expect(oldGround.status).toBe('break');

    const combined = sup.combinePositions('flightData', 'local');
    expect(combined.ok).toBe(true);
    expect(sup.positions.find(p => p.id === 'flightData').combinedInto).toBe('local');

    const split = sup.splitPosition('flightData');
    expect(split.ok).toBe(true);
    expect(sup.positions.find(p => p.id === 'flightData').combinedInto).toBeNull();

    const plugged = sup.togglePlugIn('ground');
    expect(plugged.ok).toBe(true);
    expect(plugged.pluggedIn).toBe(true);

    const beforeSpawn = session.world.pending[0] ? session.world.pending[0].spawnAt : null;
    const tmi = sup.issueTmi('mit', 20);
    expect(tmi.ok).toBe(true);
    if (beforeSpawn !== null) {
      expect(session.world.pending[0].spawnAt).toBe(beforeSpawn + 20);
    }
  });

  test('OpsDeck UI opens on supervisor shift and handles actions', () => {
    const AtcSim = loadUiRuntime();
    const game = AtcSim.createGame(global.document, { scenarioId: 'hbv_tower_sup_1' });
    game.beginShift();

    expect(game.opsDeck.isAvailable()).toBe(true);
    expect(global.document.getElementById('ops-deck-btn').hidden).toBe(false);

    game.opsDeck.toggle();
    expect(game.opsDeck.open).toBe(true);
    expect(global.document.getElementById('ops-positions-list').children.length).toBe(3);

    game.opsDeck.handleAction('mit', null);
    expect(game.supervisor.tmiActive.kind).toBe('mit');
  });
});
