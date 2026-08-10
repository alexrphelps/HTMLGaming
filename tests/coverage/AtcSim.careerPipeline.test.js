const { loadRuntime, createSession, run, issueAndSettle } = require('../helpers/atcSimRuntime');

// The Developmental tier's soft safety net (design doc S7): a "trainer" NOTE alongside a
// corrupted read-back, gated on the pipeline's `careerTier` option (threaded from game.js's
// game.career.tier). Purely a heads-up - it never auto-corrects or blocks anything.

function trainerHints(session) {
  return session.world.eventLog.byKind(session.AtcSim.EventLog.KIND.NOTE)
    .filter(entry => entry.message.indexOf('Trainer:') === 0);
}

describe('ATC Sim Developmental trainer hint', () => {
  test('a corrupted read-back logs a trainer hint when careerTier is developmental', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro',
      { comms: { transmitDelaySeconds: 1.1, readbackErrorRate: 1, autoAcknowledge: false, logLimit: 80 } },
      { careerTier: 'developmental' });
    run(session, 3);

    issueAndSettle(session, 'CVA51', 'flyHeading', { heading: 90 });

    expect(trainerHints(session)).toHaveLength(1);
  });

  test('no trainer hint fires for academy, cpc, or an unset career tier', () => {
    ['academy', 'cpc', undefined].forEach(careerTier => {
      const AtcSim = loadRuntime();
      const session = createSession(AtcSim, 'tower_intro',
        { comms: { transmitDelaySeconds: 1.1, readbackErrorRate: 1, autoAcknowledge: false, logLimit: 80 } },
        careerTier ? { careerTier } : {});
      run(session, 3);

      issueAndSettle(session, 'CVA51', 'flyHeading', { heading: 90 });

      expect(trainerHints(session)).toHaveLength(0);
    });
  });

  test('no trainer hint fires when the read-back is not actually corrupted', () => {
    const AtcSim = loadRuntime();
    const session = createSession(AtcSim, 'tower_intro',
      { comms: { transmitDelaySeconds: 1.1, readbackErrorRate: 0, autoAcknowledge: false, logLimit: 80 } },
      { careerTier: 'developmental' });
    run(session, 3);

    issueAndSettle(session, 'CVA51', 'flyHeading', { heading: 90 });

    expect(trainerHints(session)).toHaveLength(0);
  });
});
