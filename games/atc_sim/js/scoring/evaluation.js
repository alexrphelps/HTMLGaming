(function initAtcSimEvaluation(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // The end-of-shift debrief (design doc S6): safety, efficiency and professionalism, each a
  // 0-100 score, combined into an overall score and a pass/marginal/fail outcome.
  //
  // Deliberately a pure function over the event log rather than a live counters object - the log
  // already records everything that happened, in order, with structured detail, so scoring is
  // just arithmetic over data that already exists. No RNG, no side effects: the same log and the
  // same scenario always produce the same report.

  function count(eventLog, kind) {
    return eventLog.byKind(kind).length;
  }

  function countFlightEvent(eventLog, eventName) {
    return eventLog.byKind(AtcSim.EventLog.KIND.FLIGHT)
      .filter(entry => entry.detail && entry.detail.event === eventName)
      .length;
  }

  function clampScore(value) {
    return Math.max(0, Math.min(100, value));
  }

  function countAlerts(eventLog, severity) {
    return eventLog.byKind(AtcSim.EventLog.KIND.ALERT)
      .filter(entry => entry.detail && entry.detail.severity === severity).length;
  }

  // Matches each 'airborne' (wheels-up) FLIGHT event against the most recent 'departureScheduled'
  // target for that callsign, in log order - a single chronological pass so a turnaround's second
  // departureScheduled (world.js's spawn(), or aircraft.js's turnaround()) is only ever compared
  // against the airborne event that actually follows it, not an earlier leg's.
  function computeDepartureTimeliness(eventLog, graceSeconds) {
    const scheduled = {};
    let onTimeDepartures = 0;
    let lateDepartures = 0;
    eventLog.byKind(AtcSim.EventLog.KIND.FLIGHT).forEach(entry => {
      if (!entry.detail) return;
      if (entry.detail.event === 'departureScheduled') {
        scheduled[entry.detail.callsign] = entry.detail.targetTime;
      } else if (entry.detail.event === 'airborne') {
        const target = scheduled[entry.detail.callsign];
        if (target === undefined) return;
        delete scheduled[entry.detail.callsign];
        if (entry.time - target <= (graceSeconds || 0)) onTimeDepartures += 1;
        else lateDepartures += 1;
      }
    });
    return { onTimeDepartures, lateDepartures };
  }

  function computeMetrics(eventLog, scenario, graceSeconds) {
    const flightEvents = eventLog.byKind(AtcSim.EventLog.KIND.FLIGHT);
    const towerHandoffs = flightEvents.filter(entry => entry.detail && entry.detail.event === 'handoffToTower');
    const tightSpacings = towerHandoffs.filter(entry => entry.detail.verdict === 'tight').length;
    const looseSpacings = towerHandoffs.filter(entry => entry.detail.verdict === 'loose').length;

    return Object.assign({
      instructionsIssued: count(eventLog, AtcSim.EventLog.KIND.TRANSMISSION),
      readbacksCaught: count(eventLog, AtcSim.EventLog.KIND.CAUGHT),
      readbacksMissed: count(eventLog, AtcSim.EventLog.KIND.MISSED),
      falseAlarms: eventLog.byKind(AtcSim.EventLog.KIND.NOTE)
        .filter(entry => entry.detail && entry.detail.caughtError === false).length,
      rejections: count(eventLog, AtcSim.EventLog.KIND.REJECTION),
      goArounds: countFlightEvent(eventLog, 'goAround'),
      handoffsCompleted: countFlightEvent(eventLog, 'handoff'),
      handoffsToTower: towerHandoffs.length,
      missedTowerHandoffs: countFlightEvent(eventLog, 'missedTowerHandoff'),
      tightSpacings,
      looseSpacings,
      arrivalsLanded: countFlightEvent(eventLog, 'gate'),
      nearMisses: countAlerts(eventLog, 'nearMiss'),
      lossesOfSeparation: countAlerts(eventLog, 'incident'),
      runwayIncursions: countAlerts(eventLog, 'incursion'),
      groundConflicts: countAlerts(eventLog, 'groundConflict'),
      weatherPenetrations: countAlerts(eventLog, 'weather'),
      requestsApproved: countFlightEvent(eventLog, 'requestApproved'),
      requestsDenied: countFlightEvent(eventLog, 'requestDenied'),
      trafficTotal: (scenario && scenario.traffic && scenario.traffic.length) || 0
    }, computeDepartureTimeliness(eventLog, graceSeconds));
  }

  function computeScores(metrics, evaluation) {
    const penalties = evaluation.penalties || {};
    const rewards = evaluation.rewards || {};

    const safety = clampScore(100
      - metrics.readbacksMissed * (penalties.missedReadback || 0)
      - metrics.goArounds * (penalties.goAround || 0)
      - metrics.rejections * (penalties.rejection || 0)
      - metrics.lossesOfSeparation * (penalties.lossOfSeparation || 0)
      - metrics.nearMisses * (penalties.nearMiss || 0)
      - metrics.lateDepartures * (penalties.lateDeparture || 0)
      - metrics.missedTowerHandoffs * (penalties.missedTowerHandoff || 0)
      - metrics.tightSpacings * (penalties.tightSpacing || 0)
      - metrics.weatherPenetrations * (penalties.weatherPenetration || 0)
      - metrics.runwayIncursions * (penalties.runwayIncursion || 0)
      - metrics.groundConflicts * (penalties.groundConflict || 0));

    const workedTraffic = metrics.arrivalsLanded + metrics.handoffsCompleted + metrics.handoffsToTower;
    const baseEfficiency = metrics.trafficTotal > 0
      ? (workedTraffic / metrics.trafficTotal) * 100
      : 100;
    const efficiency = clampScore(baseEfficiency - metrics.looseSpacings * (penalties.looseSpacing || 0));

    const professionalism = clampScore(100
      + metrics.readbacksCaught * (rewards.caughtReadback || 0)
      + metrics.requestsApproved * (rewards.approvedRequest || 0)
      - metrics.falseAlarms * (penalties.falseAlarmChallenge || 0));

    const weights = evaluation.weights;
    const overall = clampScore(
      safety * weights.safety + efficiency * weights.efficiency + professionalism * weights.professionalism
    );

    return { safety, efficiency, professionalism, overall };
  }

  function outcomeFor(overall, thresholds) {
    if (overall >= thresholds.pass) return 'pass';
    if (overall >= thresholds.marginal) return 'marginal';
    return 'fail';
  }

  // `world` is accepted for symmetry with the rest of the sim's functions (and so a future
  // metric that needs live state, not just the log, has somewhere to read it from) but is not
  // read yet - every current metric comes from the event log.
  function computeShiftReport(eventLog, scenario, world) {
    const evaluation = (scenario && scenario.evaluation) || AtcSim.ScenarioSchema.evaluationDefaults();
    const metrics = computeMetrics(eventLog, scenario, evaluation.graceSeconds);
    const scores = computeScores(metrics, evaluation);
    // A real loss of separation is an explicit fail, not just a bigger safety penalty - with the
    // default weights, efficiency and professionalism at 100 alone already equal the marginal
    // threshold, so no safety penalty could otherwise force 'fail' out of the weighted average.
    const hardFail = metrics.lossesOfSeparation > 0 || metrics.runwayIncursions > 0;
    const outcome = hardFail ? 'fail' : outcomeFor(scores.overall, evaluation.thresholds);
    return { scores, outcome, metrics };
  }

  AtcSim.Evaluation = { computeShiftReport };
})(typeof window !== 'undefined' ? window : globalThis);
