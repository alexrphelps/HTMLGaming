(function initAtcSimConfig(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Every tunable the simulation reads lives here so that later phases can retune pacing,
  // difficulty and comms behaviour without hunting through the sim files. Anything a scenario
  // is allowed to override (see scenarios/schema.js) is overridden on a *copy* of these values,
  // never by mutating this object.
  AtcSim.CONFIG = {
    // ---- Simulation clock -------------------------------------------------------------
    // Fixed timestep. The sim advances in whole steps of this size regardless of frame rate,
    // which is what makes a run reproducible from a seed (needed for the Phase 7 incident
    // replay and for the deterministic tests).
    simStepSeconds: 1 / 30,
    // Ceiling on catch-up steps per frame. Without it, a backgrounded tab returns and tries to
    // simulate the whole gap in one frame, which locks the page.
    maxStepsPerFrame: 15,
    timeScales: [1, 2, 4, 8],
    defaultTimeScaleIndex: 1,

    // ---- Comms / instruction pipeline -------------------------------------------------
    // Phase 1 runs the full issue -> readback -> acknowledge -> execute pipeline, but with a
    // zero error rate and automatic acknowledgement, so instructions *look* immediate while the
    // machinery the Academy needs (Phase 2) is already in place and already under test.
    comms: {
      transmitDelaySeconds: 1.1,   // controller transmission -> pilot readback
      readbackErrorRate: 0,        // Academy baseline; career tiers override via tierCommsProfiles
      autoAcknowledge: true,       // Academy baseline; career tiers use timed hear-back review
      reviewWindowSeconds: 0,      // >0: auto-executes pending readback after window unless challenged
      halfDuplex: false,           // true: single-channel radio queue (one transmission at a time)
      logLimit: 80
    },

    // Progressive comms realism by career tier (merged onto comms before scenario overrides).
    // Academy stays immediate/error-free for onboarding & baseline tests; live career shifts
    // progressively layer in read-back errors, timed hear-back windows, and half-duplex radio.
    tierCommsProfiles: {
      developmental: {
        readbackErrorRate: 0.12,
        autoAcknowledge: false,
        reviewWindowSeconds: 7,
        halfDuplex: true
      },
      cpc: {
        readbackErrorRate: 0.18,
        autoAcknowledge: false,
        reviewWindowSeconds: 5.5,
        halfDuplex: true
      },
      supervisor: {
        readbackErrorRate: 0.22,
        autoAcknowledge: false,
        reviewWindowSeconds: 5,
        halfDuplex: true
      },
      manager: {
        readbackErrorRate: 0.22,
        autoAcknowledge: false,
        reviewWindowSeconds: 5,
        halfDuplex: true
      }
    },

    // ---- Ground movement --------------------------------------------------------------
    ground: {
      taxiSpeedKt: 18,
      rampSpeedKt: 8,
      pushbackSpeedKt: 4,
      turnRateDegPerSec: 25,
      // How close to a route node counts as "arrived". Generous enough that a fast timescale
      // cannot step straight past a node between ticks.
      captureRadiusFt: 90,
      accelKtPerSec: 4,
      // How long an arrival sits at its gate, visibly "at the gate" on the strip board, before
      // it is considered done and removed - long enough to actually be seen, short enough not to
      // clutter a finished shift.
      gateDwellSeconds: 15
    },

    // ---- Flight model -----------------------------------------------------------------
    air: {
      turnRateDegPerSec: 3,        // standard rate turn
      climbRateFtPerMin: 1800,
      descentRateFtPerMin: 1200,
      accelKtPerSec: 2.5,
      waypointCaptureFt: 900,
      // Takeoff
      rotateSpeedKt: 130,
      takeoffAccelKtPerSec: 6,
      initialClimbAltitudeFt: 3000,
      // Landing
      approachSpeedKt: 130,
      touchdownAimFt: 900,         // aim point past the threshold
      glideslopeDegrees: 3,
      rolloutDecelKtPerSec: 5,
      // If an arrival gets this close to the threshold without a landing clearance it goes
      // around. A visible, understandable consequence rather than a failure state (doc S9).
      goAroundGateFt: 3200,
      // Low for a real traffic pattern, but it keeps a go-around inside the tower's view and on
      // a profile it can actually descend from when it rejoins final.
      patternAltitudeFt: 1000,
      // Range from the field at which a departure leaves the tower's area outright, whether or
      // not it was ever told to contact departure control.
      handoffRangeFt: 26000,
      // Range at which the `handoff` instruction becomes available - comfortably inside
      // handoffRangeFt, so there is a real window to issue it before the outer bound retires
      // the aircraft anyway.
      handoffCallRangeFt: 18000,
      windAloftEnabled: false
    },

    // ---- Weather (Phase 6: Section 8's "weather events" escalation step) --------------
    wind: {
      // Below real demonstrated crosswind limits for the types flying here (roughly 15-20kt),
      // but high enough that routine light wind never crosses it - only a genuine crosswind
      // inject does.
      crosswindPenaltyThresholdKt: 12,
      // A visible but not crippling runway-occupancy penalty: 30% slower accel/decel through
      // the takeoff roll and landing rollout while over the threshold.
      crosswindAccelFactor: 0.7
    },

    // ---- Separation (Phase 7: Section 9's conflict alerts / loss of separation) --------
    separation: {
      // world.aircraft is small (a handful of aircraft per shift), so a check once a second is
      // about noise/cost hygiene rather than a real performance need - mirrors game.js's own
      // "five times a second is plenty" precedent for the HUD.
      checkIntervalSeconds: 1,
      // Near-miss/alert box: close enough to be worth a controller's attention in this
      // simplified Tower-only sim (no TRACON separation standards modeled here), loose enough
      // that traffic worked correctly on separate approaches/departures won't trip it.
      alertLateralFt: 3000,
      alertVerticalFt: 500,
      // Loss-of-separation box, nested well inside the alert box - essentially unreachable
      // except by an actual controller error (e.g. clearing two aircraft onto conflicting
      // paths).
      incidentLateralFt: 1200,
      incidentVerticalFt: 200
    },

    // ---- Tower view ---------------------------------------------------------------------
    // World units are feet, x east / y north, origin at the airport reference point. The view is
    // centred on the field itself (rather than offset toward finals, as Phase 1 had it) now that
    // zoom is a player control - centring keeps traffic on every side of the field equally
    // visible, and zooming out is how a wide final or a departure nearing the handoff boundary
    // comes back on screen instead of a fixed, direction-specific offset.
    view: {
      centerX: 0,
      centerY: 0,
      widthFt: 36000,
      labelOffsetPx: 14,
      // Multiplies widthFt's implied scale. 1 = the default framing above; below 1 zooms out
      // (more feet per screen), above 1 zooms in. minZoom is chosen so zooming out still comfortably
      // covers a 6nm final and the air/departure handoff boundary (handoffRangeFt); maxZoom is
      // chosen for close-in ground/local work without the runway spilling off screen.
      minZoom: 0.4,
      maxZoom: 3,
      zoomStep: 1.25
    },

    // ---- Per-discipline overrides ---------------------------------------------------------
    //
    // Merged onto everything above *before* a scenario's own `config` block (see sim/world.js),
    // so a scenario can still tune anything on top. A discipline is a different job at a
    // different scale - a 50nm scope, real terminal separation minima and an approach controller's
    // handoff ranges are properties of the position, not of any one shift, so repeating them in
    // every scenario file would be a drift bug waiting to happen.
    //
    // There is no `tower` entry on purpose: everything above *is* the tower profile.
    disciplineProfiles: {
      tracon: {
        view: {
          // ~53nm across, covering the sector boundary with room to spare (design doc S5.2's
          // "roughly 30-50 miles across").
          widthFt: 320000,
          labelOffsetPx: 20,
          minZoom: 0.5,
          maxZoom: 8,
          zoomStep: 1.3,
          // Radar furniture: range rings around the primary field, and how far ahead of a target
          // its velocity leader line projects. A one-minute leader is the standard readout - two
          // targets whose leaders touch are one minute from being on top of each other.
          rangeRingsNm: [5, 10, 15, 20],
          leaderMinutes: 1,
          scaleBarNm: 5
        },
        separation: {
          checkIntervalSeconds: 1,
          // Real terminal minima are 3nm laterally / 1000ft vertically, and that *is* the loss of
          // separation - so it is the incident box here, not the alert box (the tower's numbers
          // above have no equivalent standard behind them). The alert fires a mile earlier, which
          // is roughly where a controller would actually start acting.
          alertLateralFt: 24304,
          alertVerticalFt: 1000,
          incidentLateralFt: 18228,
          incidentVerticalFt: 1000
        },
        air: {
          // Effectively "anywhere in the sector" - an approach controller can switch an aircraft
          // to the next facility whenever the handoff is genuinely complete, not only once it is
          // near the boundary.
          handoffCallRangeFt: 60761,
          // The sector boundary retires aircraft (see data/airspace.js's contains()); this stays
          // only as a backstop far outside it.
          handoffRangeFt: 400000,
          waypointCaptureFt: 3000,
          windAloftEnabled: true
        },
        comms: {
          strictNordo: true
        },
        tracon: {
          // Where the tower takes over: 5nm from the threshold. A TRACON arrival is done at this
          // point - it is never flown to touchdown, so nothing ever operates inside the 3nm
          // incident box on short final.
          approachGateFt: 30381,
          // 2nm of grace past the gate before an aircraft nobody switched is retired anyway,
          // logged as a missed handoff.
          handoffOverrunFt: 12152,
          // In-trail time at the approach gate, the measurement the whole discipline is scored
          // on (see sim/sequencing.js). Under `tight` is a compression bust and reads as a safety
          // problem; over `loose` is wasted runway capacity and reads as an efficiency one.
          // First-pass numbers - expect to tune these by playtest.
          trailTightSeconds: 70,
          trailTargetSeconds: 110,
          trailLooseSeconds: 180,
          // Where and how steeply a `cleared approach` builds its localizer intercept. A badly
          // positioned aircraft therefore flies a visibly bad intercept rather than snapping onto
          // final, which is the feedback.
          interceptFromThresholdFt: 60761,
          interceptAngleDeg: 30
        }
      },
      enroute: {
        view: {
          widthFt: 1300000,
          labelOffsetPx: 20,
          minZoom: 0.45,
          maxZoom: 6,
          zoomStep: 1.3,
          rangeRingsNm: [25, 50, 75],
          leaderMinutes: 3,
          scaleBarNm: 25
        },
        separation: {
          checkIntervalSeconds: 1,
          // High-altitude Center RVSM minima: 5nm lateral / 1000ft vertical; alert at 7nm; 3-minute STCA.
          alertLateralFt: 42533,
          alertVerticalFt: 1000,
          incidentLateralFt: 30381,
          incidentVerticalFt: 1000,
          stcaLookaheadSeconds: 180
        },
        air: {
          handoffCallRangeFt: 243045,
          handoffRangeFt: 1600000,
          waypointCaptureFt: 12000,
          windAloftEnabled: true,
          enrouteSpeedFactor: 1.55
        },
        comms: {
          strictNordo: true
        }
      }
    },

    colors: {
      ground: '#0e151d',
      pavement: '#2b3543',
      pavementEdge: '#48566a',
      runway: '#1d242e',
      runwayEdge: '#8a97a8',
      centerline: '#d8dee7',
      holdShort: '#f0b429',
      gate: '#3a4657',
      aircraftGround: '#7fd4a8',
      aircraftAir: '#8fd0ff',
      aircraftSelected: '#ffc857',
      trail: 'rgba(143, 208, 255, 0.28)',
      label: '#d6e2f0',
      labelSelected: '#ffc857',
      // Stamped per aircraft by sim/separation.js so either view can colour a conflicting pair
      // rather than leaving the alert to the comms log alone (design doc S9's "visual + audio").
      aircraftConflict: '#ff6b6b',
      aircraftEmergency: '#ff4d4f',
      aircraftNordo: '#c084fc',
      runwayOccupied: 'rgba(240, 180, 41, 0.28)',
      runwayIncursion: 'rgba(255, 107, 107, 0.36)',
      conflictVector: 'rgba(255, 107, 107, 0.85)',
      routePreview: 'rgba(255, 200, 87, 0.45)',
      rblLine: '#38bdf8',
      // Radar scope furniture (render/radarView.js).
      rangeRing: 'rgba(72, 86, 106, 0.55)',
      sectorBoundary: '#4d6076',
      videoMap: 'rgba(72, 86, 106, 0.7)',
      fix: '#7d90a8',
      fixGate: '#9ab0c8',
      airportSymbol: '#8a97a8',
      weatherLight: 'rgba(76, 175, 118, 0.20)',
      weatherModerate: 'rgba(224, 178, 62, 0.24)',
      weatherHeavy: 'rgba(214, 92, 82, 0.28)'
    },

    // ---- Career persistence -------------------------------------------------------------
    career: {
      // Shared by career/record.js (shift `history`) and career/shiftPlan.js (`airportsWorked`) -
      // one shift roughly every few minutes of play, so 20 is a few sessions' worth without the
      // saved JSON growing unbounded.
      historyLimit: 20
    },

    storageKey: 'atc_sim:save:v1',
    saveVersion: 1,
    // Guided Tutorial Mode: has-been-seen flag, so a returning player is not walked through it
    // twice unless they ask to replay it.
    tutorialKey: 'atc_sim:tutorial:v1'
  };
})(typeof window !== 'undefined' ? window : globalThis);
