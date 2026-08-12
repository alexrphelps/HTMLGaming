const { loadRuntime, createSession, run, issueAndSettle } = require('../helpers/atcSimRuntime');

describe('ATC Sim command parser', () => {
  const AtcSim = loadRuntime();
  const session = createSession(AtcSim, 'tower_intro');
  run(session, 3);
  const world = session.world;

  test('parses callsign, verb and argument', () => {
    const result = AtcSim.Parser.parse('RDG412 TAXI 09', world, null);
    expect(result.ok).toBe(true);
    expect(result.callsign).toBe('RDG412');
    expect(result.instructionId).toBe('taxi');
    expect(result.args.runway).toBe('09');
  });

  test('is case insensitive and tolerant of extra spaces', () => {
    const result = AtcSim.Parser.parse('  rdg412   taxi   09 ', world, null);
    expect(result.ok).toBe(true);
    expect(result.instructionId).toBe('taxi');
  });

  test('uses the selected aircraft when the callsign is omitted', () => {
    const selected = world.find('RDG412');
    const result = AtcSim.Parser.parse('TAXI 09', world, selected);
    expect(result.ok).toBe(true);
    expect(result.callsign).toBe('RDG412');
  });

  test('refuses a bare verb with nothing selected', () => {
    const result = AtcSim.Parser.parse('CTO', world, null);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/No aircraft selected/);
  });

  test('TL and TR carry the turn direction', () => {
    const left = AtcSim.Parser.parse('CVA51 TL 090', world, null);
    const right = AtcSim.Parser.parse('CVA51 TR 090', world, null);
    const plain = AtcSim.Parser.parse('CVA51 FH 090', world, null);
    expect(left.args.direction).toBe('left');
    expect(right.args.direction).toBe('right');
    expect(plain.args.direction).toBeUndefined();
    expect(left.args.heading).toBe(90);
  });

  test('accepts altitudes in feet or in thousands', () => {
    expect(AtcSim.Parser.parseAltitude('5000')).toBe(5000);
    expect(AtcSim.Parser.parseAltitude('5')).toBe(5000);
    expect(AtcSim.Parser.parseAltitude('12000')).toBe(12000);
    expect(AtcSim.Parser.parseAltitude('abc')).toBeNull();
  });

  test('rejects an unknown callsign', () => {
    const result = AtcSim.Parser.parse('ZZZ999 CTO', world, null);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/No aircraft called/);
  });

  test('rejects an unknown verb', () => {
    const result = AtcSim.Parser.parse('RDG412 WIBBLE', world, null);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not an instruction/);
  });

  test('rejects an out-of-range heading and says why', () => {
    const result = AtcSim.Parser.parse('CVA51 TL 900', world, null);
    expect(result.ok).toBe(false);
    expect(result.hint).toMatch(/000-360/);
  });

  test('rejects a runway the field does not have', () => {
    const result = AtcSim.Parser.parse('RDG412 TAXI 36', world, null);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Unknown runway/);
  });

  test('rejects empty input', () => {
    expect(AtcSim.Parser.parse('', world, null).ok).toBe(false);
  });

  test('every instruction in the vocabulary is typeable', () => {
    const syntax = AtcSim.Parser.helpLines();
    expect(syntax.length).toBe(AtcSim.Vocabulary.list().length);
    syntax.forEach(line => {
      line.aliases.forEach(alias => expect(AtcSim.Parser.isVerb(alias)).toBe(true));
    });
  });
});

describe('ATC Sim instruction applicability', () => {
  test('offers only what the aircraft can actually accept', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);

    const parked = session.world.find('RDG412');
    let ids = AtcSim.Vocabulary.applicableTo(parked, session.world).map(item => item.id);
    expect(ids).toContain('taxi');
    expect(ids).toContain('holdShort');
    // Nothing airborne, and nothing that requires being at the runway.
    expect(ids).not.toContain('clearedForTakeoff');
    expect(ids).not.toContain('flyHeading');
    expect(ids).not.toContain('lineUpAndWait');

    const arrival = session.world.find('CVA51');
    ids = AtcSim.Vocabulary.applicableTo(arrival, session.world).map(item => item.id);
    expect(ids).toContain('clearedToLand');
    expect(ids).toContain('flyHeading');
    expect(ids).toContain('goAround');
    expect(ids).not.toContain('taxi');
  });

  test('an instruction the aircraft cannot accept is rejected at issue time', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);

    const result = session.pipeline.issue({
      aircraft: session.world.find('RDG412'),
      instruction: AtcSim.Vocabulary.get('clearedForTakeoff'),
      args: {}
    });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/cannot accept/);
    // Nothing happened to the aircraft.
    expect(session.world.find('RDG412').clearances.takeoff).toBe(false);
  });

  test('applicability updates as the aircraft moves through its states', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });
    run(session, 240);

    const ids = AtcSim.Vocabulary.applicableTo(session.world.find('RDG412'), session.world)
      .map(item => item.id);
    expect(ids).toContain('lineUpAndWait');
    expect(ids).toContain('clearedForTakeoff');
  });
});

describe('ATC Sim instruction pipeline', () => {
  test('an instruction does not take effect until the read-back arrives', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);

    const result = session.pipeline.issue({
      aircraft: session.world.find('RDG412'),
      instruction: AtcSim.Vocabulary.get('taxi'),
      args: { runway: '09' }
    });
    expect(result.ok).toBe(true);
    expect(result.transmission.stage).toBe(AtcSim.Pipeline.STAGE.TRANSMITTING);
    // Still parked - the pilot has not answered yet.
    expect(session.world.find('RDG412').state).toBe('parked');

    run(session, 0.5);
    expect(session.world.find('RDG412').state).toBe('parked');

    run(session, 1);
    expect(result.transmission.stage).toBe(AtcSim.Pipeline.STAGE.EXECUTED);
    expect(session.world.find('RDG412').state).toBe('taxiOut');
  });

  test('produces a read-back and logs both sides of the exchange', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    const result = issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });

    const transmission = result.transmission;
    expect(transmission.controllerText).toContain('Ridgeport four one two');
    expect(transmission.controllerText).toContain('runway zero niner');
    expect(transmission.readbackText).toContain('runway zero niner');
    expect(transmission.readbackCorrect).toBe(true);

    const kinds = session.world.eventLog.entries.map(entry => entry.kind);
    expect(kinds).toContain('transmission');
    expect(kinds).toContain('readback');
    expect(kinds).toContain('execution');
  });

  test('read-backs are correct while the error rate is zero', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    expect(session.world.config.comms.readbackErrorRate).toBe(0);

    for (let i = 0; i < 10; i += 1) {
      const result = issueAndSettle(session, 'CVA51', 'flyHeading', { heading: 90 + i });
      expect(result.transmission.readbackCorrect).toBe(true);
      expect(result.transmission.readbackArgs.heading).toBe(90 + i);
    }
  });

  // Section 8 step 5a: a NORDO aircraft has no pilot to read anything back to, so issue() skips
  // straight to execution instead of waiting on the normal transmit/readback/accept cycle.
  test('a NORDO aircraft executes immediately, with no separate readback log entry', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    session.world.find('RDG412').nordo = true;

    const result = session.pipeline.issue({
      aircraft: session.world.find('RDG412'),
      instruction: AtcSim.Vocabulary.get('taxi'),
      args: { runway: '09' }
    });

    expect(result.ok).toBe(true);
    expect(result.transmission.stage).toBe(AtcSim.Pipeline.STAGE.EXECUTED);
    expect(session.world.find('RDG412').state).toBe('taxiOut');

    const kinds = session.world.eventLog.entries.map(entry => entry.kind);
    expect(kinds).not.toContain('readback');
    expect(kinds).toContain('note');
    expect(kinds).toContain('execution');
  });

  // Section 8 step 5b: an active frequencyCongestion window (scenarios/injects.js) stretches
  // readyAt by its multiplier - a transmission that would normally settle almost immediately
  // stays in TRANSMITTING for noticeably longer while the window is active.
  test('an active commsCongestion window multiplies the transmit delay', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    const baseDelay = session.world.config.comms.transmitDelaySeconds;
    session.world.commsCongestion = { until: session.world.simTime + 60, multiplier: 3 };

    const result = session.pipeline.issue({
      aircraft: session.world.find('RDG412'),
      instruction: AtcSim.Vocabulary.get('taxi'),
      args: { runway: '09' }
    });

    expect(result.transmission.readyAt - result.transmission.issuedAt)
      .toBeCloseTo(baseDelay * 3, 5);
  });

  // The Phase 2 mechanic, wired and tested now so switching it on is a config change rather
  // than a rewrite. What makes it matter: acceptance executes what the pilot read back, not
  // what the controller said, so an uncaught error really does send the aircraft astray.
  describe('with read-back errors switched on', () => {
    function erroringSession() {
      const AtcSim = loadRuntime();
      const session = createSession(AtcSim, 'tower_intro', {
        comms: { transmitDelaySeconds: 1.1, readbackErrorRate: 1, autoAcknowledge: false, logLimit: 80 }
      });
      run(session, 3);
      return session;
    }

    test('the read-back is corrupted and the transmission waits for review', () => {
      const session = erroringSession();
      const AtcSim = session.AtcSim;

      const result = session.pipeline.issue({
        aircraft: session.world.find('CVA51'),
        instruction: AtcSim.Vocabulary.get('flyHeading'),
        args: { heading: 90 }
      });
      run(session, 2);

      const transmission = result.transmission;
      expect(transmission.stage).toBe(AtcSim.Pipeline.STAGE.AWAITING_REVIEW);
      expect(transmission.readbackCorrect).toBe(false);
      expect(transmission.corruptedField).toBe('heading');
      expect(transmission.readbackArgs.heading).not.toBe(90);
      // Nothing applied yet - it is waiting on the player.
      expect(session.world.find('CVA51').targetHeading).not.toBe(transmission.readbackArgs.heading);
      expect(session.pipeline.pending()).toHaveLength(1);
    });

    test('accepting a wrong read-back executes the wrong instruction', () => {
      const session = erroringSession();
      const AtcSim = session.AtcSim;

      const result = session.pipeline.issue({
        aircraft: session.world.find('CVA51'),
        instruction: AtcSim.Vocabulary.get('flyHeading'),
        args: { heading: 90 }
      });
      run(session, 2);

      const wrongHeading = result.transmission.readbackArgs.heading;
      session.pipeline.accept(result.transmission.id);

      expect(result.transmission.stage).toBe(AtcSim.Pipeline.STAGE.EXECUTED);
      expect(session.world.find('CVA51').targetHeading).toBe(wrongHeading);
      // Uncaught - logged as a miss so the Phase 3 debrief can score it.
      expect(session.world.eventLog.byKind(AtcSim.EventLog.KIND.MISSED)).toHaveLength(1);
      expect(session.world.eventLog.byKind(AtcSim.EventLog.KIND.CAUGHT)).toHaveLength(0);
    });

    test('challenging a wrong read-back reissues the original instruction', () => {
      const session = erroringSession();
      const AtcSim = session.AtcSim;

      const result = session.pipeline.issue({
        aircraft: session.world.find('CVA51'),
        instruction: AtcSim.Vocabulary.get('flyHeading'),
        args: { heading: 90 }
      });
      run(session, 2);

      const correction = session.pipeline.challenge(result.transmission.id);
      expect(result.transmission.stage).toBe(AtcSim.Pipeline.STAGE.CHALLENGED);
      expect(result.transmission.caughtError).toBe(true);
      expect(correction.ok).toBe(true);
      // The correction carries the controller's original argument, not the pilot's version.
      expect(correction.transmission.args.heading).toBe(90);
      // Caught, not just noted - the debrief distinguishes a genuine catch from a false alarm.
      expect(session.world.eventLog.byKind(AtcSim.EventLog.KIND.CAUGHT)).toHaveLength(1);
    });

    test('challenging a correct read-back logs a false alarm, not a catch', () => {
      const AtcSim = loadRuntime();
      const session = createSession(AtcSim, 'tower_intro', {
        comms: { transmitDelaySeconds: 1.1, readbackErrorRate: 0, autoAcknowledge: false, logLimit: 80 }
      });
      run(session, 3);

      const result = session.pipeline.issue({
        aircraft: session.world.find('CVA51'),
        instruction: AtcSim.Vocabulary.get('flyHeading'),
        args: { heading: 90 }
      });
      run(session, 2);
      expect(result.transmission.readbackCorrect).toBe(true);

      session.pipeline.challenge(result.transmission.id);
      expect(result.transmission.caughtError).toBe(false);
      expect(session.world.eventLog.byKind(AtcSim.EventLog.KIND.CAUGHT)).toHaveLength(0);
      expect(session.world.eventLog.byKind(AtcSim.EventLog.KIND.NOTE)).toHaveLength(1);
    });

    test('argument-free instructions cannot be misread', () => {
      const session = erroringSession();
      const AtcSim = session.AtcSim;
      expect(
        AtcSim.Pipeline.corruptArgs(AtcSim.Vocabulary.get('goAround'), {}, session.world.rng, session.world)
      ).toBeNull();
    });
  });
});

describe('ATC Sim instruction effects', () => {
  test('a heading vector takes an arrival off the approach', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });
    expect(session.world.find('CVA51').clearances.land).toBe(true);

    issueAndSettle(session, 'CVA51', 'flyHeading', { heading: 360, direction: 'left' });
    const aircraft = session.world.find('CVA51');
    expect(aircraft.state).toBe('cruise');
    expect(aircraft.clearances.land).toBe(false);
    // North is stored canonically as 0 and only displayed as 360.
    expect(aircraft.targetHeading).toBe(0);
    expect(AtcSim.Geo.formatHeading(aircraft.targetHeading)).toBe('360');
  });

  test('clearing a vectored aircraft to land puts it back on the approach', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    issueAndSettle(session, 'CVA51', 'flyHeading', { heading: 360 });
    expect(session.world.find('CVA51').state).toBe('cruise');

    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });
    expect(session.world.find('CVA51').state).toBe('approach');
  });

  test('hold position stops a taxiing aircraft and continue taxi restarts it', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });
    run(session, 30);

    issueAndSettle(session, 'RDG412', 'holdPosition', {});
    run(session, 15);
    const stopped = session.world.find('RDG412');
    expect(stopped.holding).toBe(true);
    expect(stopped.speedKt).toBe(0);
    const restingX = stopped.x;

    issueAndSettle(session, 'RDG412', 'continueTaxi', {});
    run(session, 20);
    expect(session.world.find('RDG412').holding).toBe(false);
    expect(session.world.find('RDG412').x).not.toBeCloseTo(restingX, 3);
  });

  test('an altitude instruction is refused on the approach but accepted after a vector', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);

    // On the approach the glideslope owns the altitude, so the instruction is not offered.
    const onApproach = session.pipeline.issue({
      aircraft: session.world.find('CVA51'),
      instruction: AtcSim.Vocabulary.get('altitude'),
      args: { altitude: 4000 }
    });
    expect(onApproach.ok).toBe(false);

    issueAndSettle(session, 'CVA51', 'flyHeading', { heading: 270 });
    issueAndSettle(session, 'CVA51', 'altitude', { altitude: 4000 });
    expect(session.world.find('CVA51').targetAltitudeFt).toBe(4000);
  });

  test('go around cancels the landing clearance and flies the pattern', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });
    issueAndSettle(session, 'CVA51', 'goAround', {});

    const aircraft = session.world.find('CVA51');
    expect(aircraft.state).toBe('goAround');
    expect(aircraft.clearances.land).toBe(false);
    expect(aircraft.waypoints.length).toBe(4);
  });

  test('phraseology spells callsigns and numbers the way they are spoken', () => {
    const AtcSim = loadRuntime();
    expect(AtcSim.AircraftTypes.spokenCallsign('RDG412')).toBe('Ridgeport four one two');
    expect(AtcSim.AircraftTypes.spokenCallsign('SKN206')).toBe('Skyline two zero six');
    expect(AtcSim.Vocabulary.spokenRunway('09')).toBe('runway zero niner');
    expect(AtcSim.Vocabulary.spokenAltitude(3000)).toBe('tree thousand');
    expect(AtcSim.Vocabulary.spokenAltitude(3500)).toBe('tree thousand five hundred');
  });
});
