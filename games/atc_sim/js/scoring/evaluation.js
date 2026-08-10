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

  function computeMetrics(eventLog, scenario) {
    return {
      instructionsIssued: count(eventLog, AtcSim.EventLog.KIND.TRANSMISSION),
      readbacksCaught: count(eventLog, AtcSim.EventLog.KIND.CAUGHT),
      readbacksMissed: count(eventLog, AtcSim.EventLog.KIND.MISSED),
      falseAlarms: eventLog.byKind(AtcSim.EventLog.KIND.NOTE)
        .filter(entry => entry.detail && entry.detail.caughtError === false).length,
      rejections: count(eventLog, AtcSim.EventLog.KIND.REJECTION),
      goArounds: countFlightEvent(eventLog, 'goAround'),
      handoffsCompleted: countFlightEvent(eventLog, 'handoff'),
      arrivalsLanded: countFlightEvent(eventLog, 'gate'),
      trafficTotal: (scenario && scenario.traffic && scenario.traffic.length) || 0
    };
  }

  function computeScores(metrics, evaluation) {
    const penalties = evaluation.penalties;
    const rewards = evaluation.rewards;

    const safety = clampScore(100
      - metrics.readbacksMissed * penalties.missedReadback
      - metrics.goArounds * penalties.goAround
      - metrics.rejections * penalties.rejection);

    const workedTraffic = metrics.arrivalsLanded + metrics.handoffsCompleted;
    const efficiency = metrics.trafficTotal > 0
      ? clampScore((workedTraffic / metrics.trafficTotal) * 100)
      : 100;

    const professionalism = clampScore(100
      + metrics.readbacksCaught * rewards.caughtReadback
      - metrics.falseAlarms * penalties.falseAlarmChallenge);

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
    const metrics = computeMetrics(eventLog, scenario, world);
    const scores = computeScores(metrics, evaluation);
    const outcome = outcomeFor(scores.overall, evaluation.thresholds);
    return { scores, outcome, metrics };
  }

  AtcSim.Evaluation = { computeShiftReport };
})(typeof window !== 'undefined' ? window : globalThis);
