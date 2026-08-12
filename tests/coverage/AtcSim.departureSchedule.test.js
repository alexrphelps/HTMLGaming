const {
  loadRuntime, createSession, run, runUntil, issueAndSettle
} = require('../helpers/atcSimRuntime');

// Covers the three pieces of the "gate departures start visible + scheduled departure times"
// feature: aircraft due at or before simTime 0 are spawned at World.create() rather than on the
// first step() (js/sim/world.js), a landed arrival with a `turnaround` plan turns back into a
// fresh departure job at its gate (js/sim/aircraft.js), and a late departure is scored
// (js/scoring/evaluation.js).

describe('ATC Sim traffic present at scenario start', () => {
  test('a spawnAt: 0 departure is already in world.aircraft immediately after World.create()', () => {
    const AtcSim = loadRuntime();
    const { scenario } = AtcSim.ScenarioSchema.normalize({
      id: 'test-visible-at-start',
      traffic: [
        { callsign: 'RDG101', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2' },
        { callsign: 'SKN140', type: 'CRJ7', flight: 'departure', spawnAt: 30, gate: 'G3' }
      ]
    });

    const world = AtcSim.World.create({ scenario, seed: 'visible-at-start' });

    // Present from the very first frame - no step() has run yet.
    expect(world.find('RDG101')).not.toBeNull();
    expect(world.find('RDG101').state).toBe('parked');
    // A later spawn should not have jumped the queue.
    expect(world.find('SKN140')).toBeNull();
    expect(world.pending.length).toBe(1);
  });
});

describe('ATC Sim departure scheduling and turnarounds', () => {
  function turnaroundScenario() {
    return AtcSim.ScenarioSchema.normalize({
      id: 'test-turnaround',
      airport: 'RDG',
      activeRunway: '09',
      seed: 'turnaround-test',
      traffic: [
        {
          callsign: 'CVA51', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 2.6,
          runway: '09', gate: 'G1', origin: 'Millvale',
          turnaround: { afterSeconds: 200, runway: '09' }
        }
      ]
    }).scenario;
  }

  let AtcSim;
  beforeEach(() => {
    AtcSim = loadRuntime();
  });

  test('a spawn-time targetDepartureTime is logged as departureScheduled', () => {
    const { scenario } = AtcSim.ScenarioSchema.normalize({
      id: 'test-target-departure',
      traffic: [
        { callsign: 'RDG101', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', targetDepartureTime: 480 }
      ]
    });
    const world = AtcSim.World.create({ scenario, seed: 'target-departure' });

    expect(world.find('RDG101').targetDepartureTime).toBe(480);
    const scheduled = world.eventLog.byKind(AtcSim.EventLog.KIND.FLIGHT)
      .find(entry => entry.detail && entry.detail.event === 'departureScheduled');
    expect(scheduled).toBeDefined();
    expect(scheduled.detail.callsign).toBe('RDG101');
    expect(scheduled.detail.targetTime).toBe(480);
  });

  test('a landed, dwelled arrival with a turnaround plan becomes a new departure job instead of despawning', () => {
    const scenario = turnaroundScenario();
    const world = AtcSim.World.create({ scenario, seed: scenario.seed, eventLog: AtcSim.EventLog.create({ limit: 0 }) });
    const pipeline = AtcSim.Pipeline.create(world, {});
    const session = { AtcSim, world, pipeline, scenario };

    run(session, 3);
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });
    runUntil(session, 600, state => state.world.find('CVA51').state === 'arrived', 0.25);

    const arrivedAt = world.simTime;
    // Just short of the dwell: still an arrival, not yet converted.
    run(session, world.config.ground.gateDwellSeconds - 1);
    expect(world.find('CVA51').flight).toBe('arrival');
    expect(world.find('CVA51').done).toBe(false);

    // Past the dwell: converted in place, not removed.
    run(session, 2);
    const aircraft = world.find('CVA51');
    expect(aircraft).not.toBeNull();
    expect(aircraft.done).toBe(false);
    expect(aircraft.flight).toBe('departure');
    expect(aircraft.state).toBe('parked');
    expect(aircraft.turnaround).toBeNull();
    expect(aircraft.targetDepartureTime).toBeCloseTo(arrivedAt + world.config.ground.gateDwellSeconds + 200, 0);

    const turnaroundLog = world.eventLog.byKind(AtcSim.EventLog.KIND.FLIGHT)
      .filter(entry => entry.detail && entry.detail.callsign === 'CVA51');
    expect(turnaroundLog.some(entry => entry.detail.event === 'turnaround')).toBe(true);
    expect(turnaroundLog.filter(entry => entry.detail.event === 'departureScheduled').length).toBe(1);
  });

  test('an arrival with no turnaround plan still despawns as before (regression guard)', () => {
    const AtcSimLocal = loadRuntime();
    const session = createSession(AtcSimLocal, 'tower_intro');
    run(session, 3);
    issueAndSettle(session, 'CVA51', 'clearedToLand', { runway: '09' });
    runUntil(session, 600, state => state.world.find('CVA51').state === 'arrived', 0.25);
    run(session, session.world.config.ground.gateDwellSeconds + 2);

    expect(session.world.find('CVA51')).toBeNull();
  });
});

describe('ATC Sim late-departure scoring', () => {
  function scenarioWith(evaluationOverrides) {
    return {
      traffic: [{ callsign: 'RDG101' }],
      evaluation: Object.assign({
        enabled: true,
        weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
        thresholds: { pass: 80, marginal: 60 },
        parSeconds: null,
        graceSeconds: 60,
        penalties: {
          missedReadback: 20, goAround: 10, rejection: 5, falseAlarmChallenge: 10,
          lossOfSeparation: 40, lateDeparture: 8
        },
        rewards: { caughtReadback: 5 }
      }, evaluationOverrides)
    };
  }

  test('departing within the grace window is not penalized', () => {
    const AtcSim = loadRuntime();
    const log = AtcSim.EventLog.create({ limit: 0 });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'scheduled', {
      callsign: 'RDG101', event: 'departureScheduled', targetTime: 500
    });
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'airborne', {
      callsign: 'RDG101', event: 'airborne'
    });
    // Backfill the airborne entry's time the way eventLog normally would via its clock - push()
    // stamps `time` from the clock at push time, so advance the log's own notion of "now" by
    // pushing through a fake clock-less log is not possible; instead assert on metrics directly
    // via a log where entries are pushed at the right simulated moments.
    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(), null);
    // No clock wired to this log, so both entries share time 0 - well within the 60s grace window.
    expect(report.metrics.lateDepartures).toBe(0);
    expect(report.metrics.onTimeDepartures).toBe(1);
    expect(report.scores.safety).toBe(100);
  });

  test('departing well past the grace window penalizes safety', () => {
    const AtcSim = loadRuntime();
    const clock = { simTime: 0 };
    const log = AtcSim.EventLog.create({ limit: 0, clock });
    clock.simTime = 500;
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'scheduled', {
      callsign: 'RDG101', event: 'departureScheduled', targetTime: 500
    });
    clock.simTime = 700;
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'airborne', {
      callsign: 'RDG101', event: 'airborne'
    });

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(), null);
    expect(report.metrics.lateDepartures).toBe(1);
    expect(report.metrics.onTimeDepartures).toBe(0);
    expect(report.scores.safety).toBe(92); // 100 - 8 penalty
  });

  test('a turnaround\'s second departureScheduled is matched against its own airborne event, not the first leg\'s', () => {
    const AtcSim = loadRuntime();
    const clock = { simTime: 0 };
    const log = AtcSim.EventLog.create({ limit: 0, clock });

    clock.simTime = 100;
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'scheduled', {
      callsign: 'CVA51', event: 'departureScheduled', targetTime: 100
    });
    clock.simTime = 105;
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'airborne', { callsign: 'CVA51', event: 'airborne' }); // on time

    clock.simTime = 900;
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'scheduled', {
      callsign: 'CVA51', event: 'departureScheduled', targetTime: 900
    });
    clock.simTime = 1200;
    log.push(AtcSim.EventLog.KIND.FLIGHT, 'airborne', { callsign: 'CVA51', event: 'airborne' }); // very late

    const report = AtcSim.Evaluation.computeShiftReport(log, scenarioWith(), null);
    expect(report.metrics.onTimeDepartures).toBe(1);
    expect(report.metrics.lateDepartures).toBe(1);
  });
});
