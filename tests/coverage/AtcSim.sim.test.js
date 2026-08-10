const {
  loadRuntime, createSession, run, runUntil, issueAndSettle
} = require('../helpers/atcSimRuntime');

describe('ATC Sim navigation math', () => {
  const AtcSim = loadRuntime();
  const Geo = AtcSim.Geo;

  test('normalizes headings into 0-360', () => {
    expect(Geo.normalizeHeading(0)).toBe(0);
    expect(Geo.normalizeHeading(370)).toBe(10);
    expect(Geo.normalizeHeading(-10)).toBe(350);
    expect(Geo.normalizeHeading(720)).toBe(0);
  });

  test('turn delta takes the short way round', () => {
    expect(Geo.turnDelta(350, 10)).toBe(20);
    expect(Geo.turnDelta(10, 350)).toBe(-20);
    expect(Geo.turnDelta(90, 270)).toBe(180);
  });

  test('a forced turn direction overrides the shortest turn', () => {
    // Shortest way from 350 to 010 is 20 degrees right; asked to turn left, it must go the
    // other way round. Real controllers use the direction to keep aircraft apart, so this is
    // not a cosmetic detail.
    expect(Geo.stepHeading(350, 10, 5, 'left')).toBe(345);
    expect(Geo.stepHeading(350, 10, 5, 'right')).toBe(355);
    expect(Geo.stepHeading(350, 10, 5, null)).toBe(355);
  });

  test('stepHeading snaps to the target once inside one step', () => {
    expect(Geo.stepHeading(88, 90, 5, null)).toBe(90);
  });

  test('bearing uses the aviation frame - 090 is east', () => {
    expect(Geo.bearing(0, 0, 1000, 0)).toBeCloseTo(90, 5);
    expect(Geo.bearing(0, 0, 0, 1000)).toBeCloseTo(0, 5);
    expect(Geo.bearing(0, 0, -1000, 0)).toBeCloseTo(270, 5);
  });

  test('trackOffset and fromTrackOffset are inverses', () => {
    const point = Geo.fromTrackOffset(-3000, 0, 90, 1500, -400);
    const offset = Geo.trackOffset(-3000, 0, 90, point.x, point.y);
    expect(offset.along).toBeCloseTo(1500, 6);
    expect(offset.cross).toBeCloseTo(-400, 6);
  });

  test('formats headings as three digits with 360 for north', () => {
    expect(Geo.formatHeading(9)).toBe('009');
    expect(Geo.formatHeading(0)).toBe('360');
    expect(Geo.formatHeading(359.6)).toBe('360');
  });

  test('lerpHeading interpolates the short way round, including across the wrap point', () => {
    expect(Geo.lerpHeading(0, 90, 0)).toBe(0);
    expect(Geo.lerpHeading(0, 90, 1)).toBe(90);
    expect(Geo.lerpHeading(0, 90, 0.5)).toBeCloseTo(45, 6);
    // 350 -> 10 is 20 degrees the short way (through 360/0), not 340 the long way round.
    expect(Geo.lerpHeading(350, 10, 0.5)).toBeCloseTo(0, 6);
  });
});

describe('ATC Sim airport graph', () => {
  const AtcSim = loadRuntime();
  const airport = AtcSim.Airports.get('RDG');

  test('routes from a gate to the hold short point without crossing the runway', () => {
    const route = AtcSim.Airports.findRoute(airport, 'G2', 'H1', {
      avoid: AtcSim.Airports.runwaySurfaceNodes(airport)
    });
    expect(route[0]).toBe('G2');
    expect(route[route.length - 1]).toBe('H1');
    route.forEach(id => {
      expect(AtcSim.Airports.getNode(airport, id).kind).not.toBe('runway');
    });
  });

  test('describes a route by the taxiways it uses', () => {
    const route = AtcSim.Airports.findRoute(airport, 'G2', 'H1', {
      avoid: AtcSim.Airports.runwaySurfaceNodes(airport)
    });
    expect(AtcSim.Airports.describeRoute(airport, route)).toBe('Bravo, Alpha');
  });

  test('finds the first runway exit ahead of a landing aircraft', () => {
    // Rolling out on 09, sitting just past midfield: the next turnoff is the far one.
    expect(AtcSim.Airports.nextRunwayNodeAhead(airport, '09', 500, 0)).toBe('R3');
    // At the very start of the roll, the midfield exit is still ahead.
    expect(AtcSim.Airports.nextRunwayNodeAhead(airport, '09', -2500, 0)).toBe('R2');
  });

  test('reports no route when the target does not exist', () => {
    expect(AtcSim.Airports.findRoute(airport, 'G2', 'NOWHERE')).toBeNull();
  });

  test('lists runway ends in declaration order, not JS key order', () => {
    // '27' is an integer-like object key and '09' is not, so Object.keys would enumerate them
    // as 27, 09 - which quietly reversed every runway picker in the UI.
    expect(AtcSim.Airports.runwayEndIds(airport)).toEqual(['09', '27']);
  });
});

describe('ATC Sim departure flow', () => {
  test('taxis from the gate to the hold short line and stops there', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);

    issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });
    expect(session.world.find('RDG412').state).toBe('taxiOut');

    run(session, 240);
    const aircraft = session.world.find('RDG412');
    expect(aircraft.state).toBe('holdingShort');
    expect(aircraft.speedKt).toBe(0);
    // Stopped exactly on the hold short node, not merely near it.
    const holdShort = AtcSim.Airports.getNode(session.world.airport, 'H1');
    expect(aircraft.x).toBeCloseTo(holdShort.x, 6);
    expect(aircraft.y).toBeCloseTo(holdShort.y, 6);
  });

  test('holds short indefinitely without a runway clearance', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });
    run(session, 240);

    const before = session.world.find('RDG412').state;
    run(session, 120);
    expect(before).toBe('holdingShort');
    expect(session.world.find('RDG412').state).toBe('holdingShort');
    expect(session.world.find('RDG412').altitudeFt).toBe(0);
  });

  test('a takeoff clearance from the hold short line gets the aircraft airborne', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });
    run(session, 240);

    issueAndSettle(session, 'RDG412', 'clearedForTakeoff', {});
    expect(session.world.find('RDG412').state).toBe('enteringRunway');

    run(session, 90);
    const aircraft = session.world.find('RDG412');
    expect(['climbout', 'cruise']).toContain(aircraft.state);
    expect(aircraft.altitudeFt).toBeGreaterThan(200);
    expect(aircraft.headingDeg).toBeCloseTo(90, 1);
  });

  test('line up and wait stops on the runway until the takeoff clearance arrives', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });
    run(session, 240);

    issueAndSettle(session, 'RDG412', 'lineUpAndWait', {});
    run(session, 40);

    const waiting = session.world.find('RDG412');
    expect(waiting.state).toBe('lineUpWait');
    expect(waiting.speedKt).toBe(0);
    expect(waiting.altitudeFt).toBe(0);

    issueAndSettle(session, 'RDG412', 'clearedForTakeoff', {});
    run(session, 60);
    expect(AtcSim.Aircraft.isAirborne(session.world.find('RDG412'))).toBe(true);
  });
});

describe('ATC Sim heading chases its target instead of snapping to it', () => {
  // holdingShort, lineUpWait, takeoffRoll and rollout all used to jump straight to a new
  // heading in one tick (facing the runway, aligning with it, or settling after touchdown).
  // They now all set `targetHeading` and let the same Geo.stepHeading call the rest of the sim
  // uses chase it there - this proves the chase is real (bounded change per tick) rather than a
  // disguised snap, for each of those states directly, without depending on Ridgeport's specific
  // geometry (which, for runway 09, happens to need no turn at the hold-short line at all).
  const AtcSim = loadRuntime();

  function assertChases(state, extra) {
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);

    const aircraft = AtcSim.Aircraft.create(Object.assign({
      callsign: 'TEST01', type: 'E175', flight: 'departure', state, x: 0, y: 0, headingDeg: 0
    }, extra));
    aircraft.targetHeading = 120;

    const dt = session.world.config.simStepSeconds;
    const maxTurnPerTick = session.world.config.ground.turnRateDegPerSec * dt;

    AtcSim.Aircraft.update(aircraft, dt, session.world);
    expect(Math.abs(AtcSim.Geo.turnDelta(0, aircraft.headingDeg))).toBeLessThanOrEqual(maxTurnPerTick + 1e-9);
    expect(aircraft.headingDeg).not.toBeCloseTo(120, 6);

    // Given a few seconds, it does get there - the fix is a delay, not a refusal.
    for (let i = 0; i < 200; i += 1) AtcSim.Aircraft.update(aircraft, dt, session.world);
    expect(AtcSim.Geo.turnDelta(aircraft.headingDeg, 120)).toBeCloseTo(0, 2);
  }

  test('holding short', () => assertChases('holdingShort'));
  test('lined up waiting for takeoff clearance', () => assertChases('lineUpWait'));
  test('the takeoff roll', () => assertChases('takeoffRoll', { speedKt: 40 }));
  test('landing rollout', () => assertChases('rollout', { speedKt: 60, runway: '09', gate: 'G2' }));
});

describe('ATC Sim tracks the previous tick for render-time interpolation', () => {
  test('prev* starts equal to the spawn pose', () => {
    const AtcSim = loadRuntime();
    const aircraft = AtcSim.Aircraft.create({
      callsign: 'TEST03', type: 'E175', flight: 'departure', state: 'parked',
      x: 123, y: -456, headingDeg: 77, altitudeFt: 0
    });
    expect(aircraft.prevX).toBe(aircraft.x);
    expect(aircraft.prevY).toBe(aircraft.y);
    expect(aircraft.prevHeadingDeg).toBe(aircraft.headingDeg);
    expect(aircraft.prevAltitudeFt).toBe(aircraft.altitudeFt);
  });

  test('after one tick, prev holds the pose from just before it and current has moved on', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);
    issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });

    const aircraft = session.world.find('RDG412');
    const priorX = aircraft.x;
    const priorY = aircraft.y;
    const dt = session.world.config.simStepSeconds;
    session.world.step(dt);
    session.pipeline.step();

    // One tick later, prev holds exactly where it was a moment ago, and current has moved on.
    expect(aircraft.prevX).toBeCloseTo(priorX, 9);
    expect(aircraft.prevY).toBeCloseTo(priorY, 9);
    expect(aircraft.x).not.toBe(aircraft.prevX);
  });

  test('a done aircraft is not touched again, so its last prev* pose is not overwritten', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    issueAndSettle(session, 'CVA51', 'flyHeading', { heading: 90 });

    const aircraft = session.world.find('CVA51');
    run(session, 3000); // far enough to clear the handoff range and be marked done
    expect(aircraft.done).toBe(true);

    const frozenPrevX = aircraft.prevX;
    session.world.step(session.world.config.simStepSeconds);
    expect(aircraft.prevX).toBe(frozenPrevX);
  });
});

describe('ATC Sim ground taxi leads its turns like air waypoints already do', () => {
  test('captures a node from further out at high taxi speed, not just the fixed radius', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);

    // Fast enough that turn radius alone exceeds the fixed capture radius - the same situation
    // that once made air waypoints impossible to capture without a lead-turn margin.
    const fastKt = 80;
    const turnRadiusFt = AtcSim.Geo.ktToFps(fastKt)
      / (session.world.config.ground.turnRateDegPerSec * Math.PI / 180);
    expect(turnRadiusFt).toBeGreaterThan(session.world.config.ground.captureRadiusFt);

    // B_A is an intermediate node on taxiway Alpha, not the route's end, so capturing it does
    // not trigger the "park exactly on arrival" snap that would otherwise hide the real capture
    // distance. Starting close (rather than at the previous node, A1, 1500ft away) keeps the
    // approach fast enough throughout - taxi speed is always governed back toward the scenario's
    // normal taxi speed, same as every other ground aircraft, so this is not testing an
    // unrealistic sustained speed, just catching it while still fast.
    const mid = AtcSim.Airports.getNode(session.world.airport, 'B_A');
    const aircraft = AtcSim.Aircraft.create({
      callsign: 'TEST02', type: 'E175', flight: 'departure', state: 'taxiOut',
      x: mid.x - 400, y: mid.y, headingDeg: 90, speedKt: fastKt
    });
    aircraft.route = ['B_A', 'A2'];
    aircraft.routeIndex = 0;

    const dt = session.world.config.simStepSeconds;
    let capturedAtDistance = null;
    for (let i = 0; i < 300 && capturedAtDistance === null; i += 1) {
      AtcSim.Aircraft.update(aircraft, dt, session.world);
      if (aircraft.routeIndex > 0) {
        capturedAtDistance = AtcSim.Geo.distance(aircraft.x, aircraft.y, mid.x, mid.y);
      }
    }

    expect(capturedAtDistance).not.toBeNull();
    expect(capturedAtDistance).toBeGreaterThan(session.world.config.ground.captureRadiusFt);
  });
});

describe('ATC Sim arrival flow', () => {
  test('lands and vacates the runway when cleared', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);

    expect(session.world.find('CVA51').state).toBe('approach');
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });

    run(session, 130);
    const aircraft = session.world.find('CVA51');
    expect(['rollout', 'taxiIn']).toContain(aircraft.state);
    expect(aircraft.altitudeFt).toBe(0);
  });

  test('goes around instead of landing without a clearance', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    run(session, 110);

    const aircraft = session.world.find('CVA51');
    expect(aircraft.state).toBe('goAround');
    expect(aircraft.altitudeFt).toBeGreaterThan(100);
    // Climbing away, not descending into the field.
    expect(aircraft.targetAltitudeFt).toBe(session.world.config.air.patternAltitudeFt);
  });

  test('a go-around flies the pattern and rejoins final', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    run(session, 110);
    expect(session.world.find('CVA51').state).toBe('goAround');

    // Still no landing clearance, so it will keep circling - the assertion is that it comes back
    // round to the approach at all, not what it is doing at one arbitrary moment.
    const rejoined = runUntil(session, 400, state => state.world.find('CVA51').state === 'approach');
    expect(rejoined).toBe(true);

    const aircraft = session.world.find('CVA51');
    // Back on the extended centreline, west of the field.
    expect(Math.abs(aircraft.y)).toBeLessThan(3000);
    expect(aircraft.x).toBeLessThan(-3000);
    // And low enough to actually land off it rather than going around again.
    expect(aircraft.altitudeFt).toBeLessThan(1000);
  });

  test('a circling aircraft is eventually landable once cleared', () => {
    // The failure this guards against is a go-around loop: a pattern that hands the aircraft
    // back too high to descend sends it round again forever, and no clearance can rescue it.
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    run(session, 110);
    expect(session.world.find('CVA51').state).toBe('goAround');

    runUntil(session, 400, state => state.world.find('CVA51').state === 'approach');
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });

    const landed = runUntil(session, 300, state => {
      const item = state.world.find('CVA51');
      return item.state === 'rollout' || item.state === 'taxiIn' || item.state === 'arrived';
    });
    expect(landed).toBe(true);
  });

  test('reaches a gate after landing', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });
    // Stop the moment it arrives, not after a fixed duration - an arrived aircraft is only kept
    // around for a short dwell (gateDwellSeconds) before being marked done and removed.
    const arrived = runUntil(session, 600, state => state.world.find('CVA51').state === 'arrived', 0.25);
    expect(arrived).toBe(true);

    const aircraft = session.world.find('CVA51');
    expect(aircraft.state).toBe('arrived');
    expect(aircraft.assignedGate).toBe('G1');
    expect(aircraft.speedKt).toBe(0);
  });

  test('sits at the gate for a short dwell, then is marked done and removed', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });
    runUntil(session, 600, state => state.world.find('CVA51').state === 'arrived', 0.25);

    const aircraft = session.world.find('CVA51');
    expect(aircraft.state).toBe('arrived');
    expect(aircraft.done).toBe(false);

    // Still visibly there just short of the dwell - the objective was met, and the player
    // should actually get to see that before the strip disappears.
    run(session, session.world.config.ground.gateDwellSeconds - 1);
    expect(session.world.find('CVA51')).toBe(aircraft);
    expect(aircraft.done).toBe(false);

    // And gone once the dwell has fully elapsed.
    run(session, 2);
    expect(aircraft.done).toBe(true);
    expect(aircraft.doneReason).toBe('arrived');
    expect(session.world.find('CVA51')).toBeNull();
  });

  test('a parked departure never auto-despawns, however long it waits', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 1);

    const aircraft = session.world.find('RDG412');
    expect(aircraft.state).toBe('parked');
    run(session, 5000, 1);
    expect(session.world.find('RDG412')).toBe(aircraft);
    expect(aircraft.done).toBe(false);
  });
});

describe('ATC Sim determinism', () => {
  // The Phase 7 incident replay depends on this: a run is reconstructible from its seed plus the
  // instructions issued. If stepping ever became frame-rate or Math.random dependent, replay
  // would silently diverge - so it is pinned here from the start.
  function scriptedRun() {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro');
    run(session, 3);
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });
    issueAndSettle(session, 'RDG412', 'taxi', { runway: '09' });
    run(session, 200);
    issueAndSettle(session, 'RDG412', 'clearedForTakeoff', {});
    run(session, 120);

    return session.world.aircraft.map(aircraft => ({
      callsign: aircraft.callsign,
      state: aircraft.state,
      x: Math.round(aircraft.x * 1000),
      y: Math.round(aircraft.y * 1000),
      altitude: Math.round(aircraft.altitudeFt * 1000),
      heading: Math.round(aircraft.headingDeg * 1000)
    }));
  }

  test('the same seed and the same instructions produce identical outcomes', () => {
    expect(scriptedRun()).toEqual(scriptedRun());
  });

  test('the simulation never reaches for Math.random', () => {
    const fs = require('fs');
    const path = require('path');
    const simRoot = path.resolve(__dirname, '../../games/atc_sim/js');

    function walk(directory) {
      return fs.readdirSync(directory, { withFileTypes: true }).reduce((files, entry) => {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) return files.concat(walk(full));
        if (entry.name.endsWith('.js')) files.push(full);
        return files;
      }, []);
    }

    // Comments are stripped first: the files explain *why* they avoid Math.random, and that
    // explanation should not trip the check that enforces it.
    const offenders = walk(simRoot).filter(file => {
      const code = fs.readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      return code.includes('Math.random');
    });
    expect(offenders).toEqual([]);
  });
});

describe('ATC Sim clock', () => {
  const AtcSim = loadRuntime();

  test('pays out whole fixed steps and banks the remainder', () => {
    const clock = AtcSim.Clock.create({ timeScales: [1], scaleIndex: 0, stepSeconds: 0.1 });
    const seen = [];
    clock.advance(0.25, step => seen.push(step));
    expect(seen).toEqual([0.1, 0.1]);
    // The 0.05s remainder was banked, so a further 0.06s is enough for one more step.
    clock.advance(0.06, step => seen.push(step));
    expect(seen).toHaveLength(3);
  });

  test('time compression multiplies elapsed time', () => {
    const clock = AtcSim.Clock.create({ timeScales: [4], scaleIndex: 0, stepSeconds: 0.1 });
    let steps = 0;
    clock.advance(0.25, () => { steps += 1; });
    expect(steps).toBe(10);
  });

  test('a paused clock runs nothing', () => {
    const clock = AtcSim.Clock.create({ timeScales: [1], scaleIndex: 0, stepSeconds: 0.1 });
    clock.setPaused(true);
    let steps = 0;
    clock.advance(5, () => { steps += 1; });
    expect(steps).toBe(0);
    expect(clock.simTime).toBe(0);
  });

  test('a long stall does not fast-forward the whole gap', () => {
    const clock = AtcSim.Clock.create({ timeScales: [1], scaleIndex: 0, stepSeconds: 0.1 });
    let steps = 0;
    clock.advance(600, () => { steps += 1; });
    expect(steps).toBeLessThanOrEqual(AtcSim.CONFIG.maxStepsPerFrame);
  });

  test('alpha reports how far into the next, not-yet-run step real time has progressed', () => {
    const clock = AtcSim.Clock.create({ timeScales: [1], scaleIndex: 0, stepSeconds: 0.1 });
    expect(clock.alpha).toBe(0);

    clock.advance(0.25, () => {});
    // Two whole 0.1s steps paid out, 0.05s left over - halfway into the next step.
    expect(clock.alpha).toBeCloseTo(0.5, 6);
  });

  test('alpha freezes while paused, since the banked time behind it does not move either', () => {
    const clock = AtcSim.Clock.create({ timeScales: [1], scaleIndex: 0, stepSeconds: 0.1 });
    clock.advance(0.25, () => {});
    const alphaBeforePause = clock.alpha;

    clock.setPaused(true);
    clock.advance(5, () => {});
    expect(clock.alpha).toBe(alphaBeforePause);
  });

  test('formats the shift clock as a time of day', () => {
    expect(AtcSim.Clock.formatClock(90, 9 * 3600)).toBe('09:01:30');
    expect(AtcSim.Clock.formatElapsed(125)).toBe('02:05');
  });
});
