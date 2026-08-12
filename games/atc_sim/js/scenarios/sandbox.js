(function initAtcSimSandbox(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Sandbox Mode (design doc S10): free play at Ridgeport Tower with adjustable wind and traffic
  // density, no career consequences. A pure builder, not a registered scenario of its own -
  // callers register the result via AtcSim.Scenarios.register(AtcSim.Sandbox.build(...)) each
  // time the player launches, always under the fixed id 'sandbox' (re-registering just overwrites
  // the previous configuration).
  //
  // evaluation: null is what actually delivers "no career consequences" - it's the same gate
  // checkShiftComplete() already uses to skip both the debrief screen and Career.recordShift, so
  // Sandbox needs no separate flag anywhere else in the game.

  const TRAFFIC = {
    // Two aircraft: an arrival and a departure, nothing to sequence against anything else.
    light: [
      { callsign: 'CVA51', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 2.6, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG412', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' }
    ],
    // The same three aircraft tower_intro uses - a known-good baseline traffic mix.
    normal: [
      { callsign: 'CVA51', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 2.6, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG412', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN206', type: 'CRJ7', flight: 'departure', spawnAt: 25, gate: 'G3', destination: 'Rockhaven' }
    ],
    // The normal mix plus a fourth aircraft off the one remaining gate (G4).
    busy: [
      { callsign: 'CVA51', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 2.6, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG412', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN206', type: 'CRJ7', flight: 'departure', spawnAt: 25, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'PXR88', type: 'A320', flight: 'departure', spawnAt: 15, gate: 'G4', destination: 'Bellmont' }
    ]
  };

  const DENSITIES = Object.keys(TRAFFIC);

  function build(options) {
    const settings = options || {};
    const density = TRAFFIC[settings.density] ? settings.density : 'normal';
    const wind = {
      directionDeg: AtcSim.Geo.normalizeHeading(
        settings.wind && settings.wind.directionDeg !== undefined ? settings.wind.directionDeg : 90),
      speedKt: settings.wind && settings.wind.speedKt !== undefined ? settings.wind.speedKt : 8
    };

    return {
      id: 'sandbox',
      title: 'Ridgeport Tower — Sandbox',
      discipline: 'tower',
      tier: 'developmental',
      airport: 'RDG',
      activeRunway: '09',
      wind,
      // Fixed per density rather than random, so a given sandbox configuration is still
      // deterministic and reproducible, the same as every other scenario in this game.
      seed: 'sandbox-' + density,
      startTimeSeconds: 9 * 3600 + 12 * 60,
      durationSeconds: 0,

      briefing: {
        summary: 'Free practice at Ridgeport Regional. Nothing here counts toward your career - '
          + 'fly it however you like.',
        weather: 'Wind ' + AtcSim.Geo.formatHeading(wind.directionDeg) + ' at ' + wind.speedKt + ' knots.',
        equipment: 'All systems normal. Runway 09/27 available, no closures.',
        staffing: 'Ground, Local and Flight Data combined at one position.',
        objectives: ['Work the traffic however you like - nothing here is scored.']
      },

      traffic: TRAFFIC[density],
      // The player sets wind directly rather than waiting for a scripted change.
      injects: [],
      // No evaluation - this is what actually makes it consequence-free (see file comment).
      evaluation: null
    };
  }

  AtcSim.Sandbox = { build, DENSITIES };
})(typeof window !== 'undefined' ? window : globalThis);
