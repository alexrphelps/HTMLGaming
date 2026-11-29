(function initAtcSimReplay(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Lightweight rolling 1 Hz pose ring buffer for interactive visual Incident Replay.
  //
  // Captures aircraft snapshots every 1s of sim time (up to 90s history) and attaches a frozen
  // before/during/after frame window onto each incident record in `world.incidents`, so
  // `ui/incidentReview.js` can scrub and play back the exact 2D radar/tower conflict visually
  // without re-simulating the entire shift.

  const SAMPLE_INTERVAL_SEC = 1;
  const MAX_FRAMES = 90;
  const PRE_WINDOW_SEC = 30;
  const POST_WINDOW_SEC = 12;

  function createBuffer() {
    return {
      frames: [],
      lastSampleTime: -Infinity,
      activeCaptures: []
    };
  }

  function snapshot(world) {
    return {
      time: world.simTime,
      aircraft: world.aircraft.map(ac => ({
        id: ac.id,
        callsign: ac.callsign,
        typeId: ac.typeId,
        flight: ac.flight,
        x: Math.round(ac.x),
        y: Math.round(ac.y),
        altitudeFt: Math.round(ac.altitudeFt),
        headingDeg: Math.round(ac.headingDeg),
        speedKt: Math.round(ac.speedKt),
        state: ac.state,
        conflict: ac.conflict,
        stca: !!ac.stca
      })),
      predictedConflicts: (world.predictedConflicts || []).map(c => ({
        pair: c.pair.slice(),
        tCpaSec: Math.round(c.tCpaSec),
        posA: { x: Math.round(c.posA.x), y: Math.round(c.posA.y) },
        posB: { x: Math.round(c.posB.x), y: Math.round(c.posB.y) }
      }))
    };
  }

  function sample(world) {
    if (!world || !world.replay) return;
    const buf = world.replay;
    if (world.simTime - buf.lastSampleTime < SAMPLE_INTERVAL_SEC) return;
    buf.lastSampleTime = world.simTime;

    const frame = snapshot(world);
    buf.frames.push(frame);
    if (buf.frames.length > MAX_FRAMES) buf.frames.shift();

    // Attach replay frames to any newly recorded incident and keep appending post-incident frames
    // until POST_WINDOW_SEC has elapsed.
    (world.incidents || []).forEach(incident => {
      if (!incident.frames) {
        const minTime = incident.time - PRE_WINDOW_SEC;
        incident.frames = buf.frames.filter(f => f.time >= minTime).slice();
      } else if (world.simTime <= incident.time + POST_WINDOW_SEC) {
        incident.frames.push(frame);
      }
    });
  }

  AtcSim.Replay = { createBuffer, sample, snapshot };
})(typeof window !== 'undefined' ? window : globalThis);
