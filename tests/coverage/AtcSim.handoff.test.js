const { loadRuntime, createSession, run, runUntil, issueAndSettle } = require('../helpers/atcSimRuntime');

// The `handoff` instruction (js/commands/vocabulary.js) plus the retirement change in
// sim/aircraft.js's stepCruise: a departure becomes eligible to be handed off well before the
// outer range that retires it either way, and the two events are logged distinctly so the
// Phase 3 debrief only credits a real handoff.

function departAndClimb(session, AtcSim, callsign) {
  issueAndSettle(session, callsign, 'taxi', { runway: '09' });
  const reachedHoldShort = runUntil(session, 300, () => {
    const aircraft = session.world.find(callsign);
    return !!aircraft && aircraft.state === 'holdingShort';
  });
  expect(reachedHoldShort).toBe(true);

  issueAndSettle(session, callsign, 'clearedForTakeoff', {});
  const airborne = runUntil(session, 120, () => {
    const aircraft = session.world.find(callsign);
    return !!aircraft && aircraft.domain === 'air';
  });
  expect(airborne).toBe(true);
}

describe('ATC Sim departure handoff', () => {
  test('becomes available past the call range, and executing it is logged separately from the eventual retirement', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    departAndClimb(session, AtcSim, 'RDG412');

    const handoff = AtcSim.Vocabulary.get('handoff');
    expect(handoff.applies(session.world.find('RDG412'), session.world)).toBe(false);

    const reachedCallRange = runUntil(session, 600, () => {
      const aircraft = session.world.find('RDG412');
      return !!aircraft && AtcSim.Geo.distance(0, 0, aircraft.x, aircraft.y)
        >= session.world.config.air.handoffCallRangeFt;
    });
    expect(reachedCallRange).toBe(true);
    expect(handoff.applies(session.world.find('RDG412'), session.world)).toBe(true);

    issueAndSettle(session, 'RDG412', 'handoff', {});
    expect(session.world.find('RDG412').handedOff).toBe(true);
    const handoffEntries = session.world.eventLog.byKind(AtcSim.EventLog.KIND.FLIGHT)
      .filter(entry => entry.detail && entry.detail.event === 'handoff');
    expect(handoffEntries).toHaveLength(1);

    // Handing off does not remove it - only crossing handoffRangeFt does.
    expect(session.world.find('RDG412')).not.toBeNull();
    // A second handoff is not offered - it already has one.
    expect(handoff.applies(session.world.find('RDG412'), session.world)).toBe(false);

    const retired = runUntil(session, 600, () => !session.world.find('RDG412'));
    expect(retired).toBe(true);
    const departedEntries = session.world.eventLog.byKind(AtcSim.EventLog.KIND.FLIGHT)
      .filter(entry => entry.detail && entry.detail.event === 'departedArea');
    expect(departedEntries).toHaveLength(1);
  });

  test('a departure that is never handed off still retires once it clears the outer range', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    departAndClimb(session, AtcSim, 'RDG412');

    const retired = runUntil(session, 1200, () => !session.world.find('RDG412'));
    expect(retired).toBe(true);
    expect(session.world.find('RDG412')).toBeNull();

    const handoffEntries = session.world.eventLog.byKind(AtcSim.EventLog.KIND.FLIGHT)
      .filter(entry => entry.detail && entry.detail.event === 'handoff');
    expect(handoffEntries).toHaveLength(0);
  });
});
