(function initAtcSimAircraft(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Airports = AtcSim.Airports;
  const Types = AtcSim.AircraftTypes;

  // One aircraft entity covering both ground and air.
  //
  // The design doc's three disciplines look very different on screen but they are the same
  // object at different scales: Tower cares about the ground half of this state machine, TRACON
  // and En Route care about the air half. Building both halves now means the later disciplines
  // are new views and new scenarios rather than a second engine (plan seam 4).
  //
  // State machine:
  //
  //   parked --taxi--> taxiOut --> holdingShort --lineUp/takeoff--> enteringRunway
  //                                                                       |
  //                                            +--- lineUpWait <----------+
  //                                            |         |
  //                                            +--> takeoffRoll --> climbout --> cruise --> (handoff)
  //
  //   cruise/approach --no clearance--> goAround --> approach
  //   approach --cleared to land--> rollout --> taxiIn --> arrived
  //
  // Anything that is not a movement decision (who may issue what, when) lives in commands/;
  // this file only knows how to move.

  const GROUND_STATES = {
    parked: true, taxiOut: true, holdingShort: true, enteringRunway: true,
    lineUpWait: true, takeoffRoll: true, rollout: true, taxiIn: true, arrived: true
  };

  // Human-readable status for the strip list and the selected-aircraft panel.
  const STATE_LABELS = {
    parked: 'At gate',
    taxiOut: 'Taxiing',
    holdingShort: 'Holding short',
    enteringRunway: 'Entering runway',
    lineUpWait: 'Lined up, waiting',
    takeoffRoll: 'Takeoff roll',
    climbout: 'Climbing out',
    cruise: 'Airborne',
    approach: 'On approach',
    // Radar equivalents of `approach`. Deliberately absent from GROUND_STATES, so `domain` stays
    // 'air' for both without any further plumbing.
    finalApproach: 'Established',
    holding: 'Holding',
    goAround: 'Going around',
    rollout: 'Landing rollout',
    taxiIn: 'Taxiing to gate',
    arrived: 'At gate'
  };

  function createAircraft(spec) {
    const type = Types.getType(spec.type);

    const aircraft = {
      id: spec.id || spec.callsign,
      callsign: String(spec.callsign).toUpperCase(),
      typeId: type.id,
      type,
      flight: spec.flight || 'departure',   // 'departure' | 'arrival'

      // Kinematics. Position is in feet in the world frame; altitude is feet AGL.
      x: spec.x || 0,
      y: spec.y || 0,
      altitudeFt: spec.altitudeFt || 0,
      headingDeg: Geo.normalizeHeading(spec.headingDeg || 0),
      speedKt: spec.speedKt || 0,

      // The previous tick's pose, for render-time interpolation (render/towerView.js). Starts
      // equal to the spawn pose so the very first frame never interpolates from a stale value.
      prevX: spec.x || 0,
      prevY: spec.y || 0,
      prevHeadingDeg: Geo.normalizeHeading(spec.headingDeg || 0),
      prevAltitudeFt: spec.altitudeFt || 0,

      state: spec.state || 'parked',
      domain: 'ground',

      // Commanded values the flight model chases.
      targetHeading: Geo.normalizeHeading(spec.headingDeg || 0),
      targetAltitudeFt: spec.altitudeFt || 0,
      targetSpeedKt: spec.speedKt || 0,
      turnDirection: null,                  // 'left' | 'right' | null (shortest way)

      // Ground routing: a list of node ids from the airport graph.
      route: null,
      routeIndex: 0,
      routeGoal: null,

      // Air routing: a list of {x, y, name} the aircraft flies in order. A tower aircraft is
      // always given these at runtime (a go-around pattern, a touchdown aim point); a radar
      // aircraft can also spawn with a feeder route already loaded.
      waypoints: spec.waypoints || null,
      waypointIndex: 0,

      // Clearances the tower has issued. Kept as explicit flags rather than being folded into
      // the state, because "has a takeoff clearance" and "is holding short" are independent -
      // and Phase 7's review needs to be able to say which clearance was or was not issued.
      clearances: { lineUp: false, takeoff: false, land: false, approach: false },

      assignedRunway: spec.runway || null,
      // Which field this aircraft's runway belongs to. Null (and unread) in a tower world, where
      // there is only ever one; a radar sector contains several, and sim/world.js's
      // runwayEndFor() uses this to know which frame to look the runway up in.
      assignedAirport: spec.assignedAirport || null,
      assignedGate: spec.gate || null,
      holdShortOf: null,

      // Set once an arrival reaches its gate; see the 'arrived' case in update() below.
      arrivedAt: null,

      // Whether the aircraft is currently obeying a hold instruction on the ground.
      holding: false,

      // Set by the `handoff` instruction once a departure has been told to contact departure
      // control. Purely a log/metrics distinction - handoffRangeFt retires the aircraft either
      // way (see stepCruise).
      handedOff: false,

      // Radar-only bookkeeping. `nominalGateSeconds` is how long a straight-in flight from the
      // spawn point would have taken (sim/sequencing.js measures delay against it); `exitFix` and
      // `holdFix` are display/behaviour targets set by the vocabulary.
      nominalGateSeconds: spec.nominalGateSeconds == null ? null : spec.nominalGateSeconds,
      exitFix: spec.exitFix || null,
      holdFix: null,
      // Set by sim/separation.js each pass, for the scope to colour a conflicting pair.
      conflict: null,

      trail: [],
      trailTimer: 0,

      done: false,          // world removes it on the next step
      doneReason: null,
      spawnedAt: spec.spawnedAt || 0,

      // Sim-time seconds this gate departure is expected to be airborne by, or null if the
      // scenario didn't schedule one. Set at spawn (world.js) or by a turnaround (see the
      // 'arrived' case in update() below).
      targetDepartureTime: spec.targetDepartureTime != null ? spec.targetDepartureTime : null,
      // { afterSeconds, runway } for an arrival that should turn back into a departure job once
      // it dwells at the gate, or null. Consumed (set back to null) the moment it fires - a
      // second landing later in the shift just despawns normally.
      turnaround: spec.turnaround || null,

      // Free-form scenario payload (emergency type, priority flag, ...) for later phases.
      tags: spec.tags ? spec.tags.slice() : [],

      // Section 8 steps 5a/6: lost comms (NORDO) and declared emergency. Set either statically
      // (a 'nordo'/'emergency' tag on the traffic entry, mapped by world.js's spawn()) or
      // mid-shift by the matching inject type (scenarios/injects.js).
      nordo: false,
      emergency: false,
      emergencyProfile: null,
      squawk: spec.squawk || '1200',
      stca: false,
      _yielding: false,
      handoffState: spec.handoffState || 'accepted', // 'inbound' | 'accepted' | 'outbound'
      pendingRequest: null
    };

    aircraft.domain = GROUND_STATES[aircraft.state] ? 'ground' : 'air';
    return aircraft;
  }

  // ---- Ground movement -----------------------------------------------------------------

  function currentRouteNode(aircraft, airport) {
    if (!aircraft.route || aircraft.routeIndex >= aircraft.route.length) return null;
    return Airports.getNode(airport, aircraft.route[aircraft.routeIndex]);
  }

  function groundTargetSpeed(aircraft, airport) {
    if (aircraft.holding || aircraft._yielding) return 0;
    const node = currentRouteNode(aircraft, airport);
    if (!node) return 0;
    const config = aircraft._config;
    // Ramp and gate movement is slow; everything else taxis at the type's normal speed.
    if (node.kind === 'gate' || node.kind === 'ramp') return config.ground.rampSpeedKt;
    return Math.min(aircraft.type.taxiSpeedKt, config.ground.taxiSpeedKt);
  }

  function stepGroundMovement(aircraft, dt, world) {
    const config = world.config;
    const airport = world.airport;
    const node = currentRouteNode(aircraft, airport);

    const desiredSpeed = groundTargetSpeed(aircraft, airport);
    aircraft.speedKt = Geo.approach(
      aircraft.speedKt, desiredSpeed, config.ground.accelKtPerSec * dt
    );

    if (node) {
      const desiredHeading = Geo.bearing(aircraft.x, aircraft.y, node.x, node.y);
      aircraft.headingDeg = Geo.stepHeading(
        aircraft.headingDeg, desiredHeading, config.ground.turnRateDegPerSec * dt, null
      );
    }

    if (aircraft.speedKt > 0) {
      const feet = Geo.ktToFps(aircraft.speedKt) * dt;
      const moved = Geo.advance(aircraft, aircraft.headingDeg, feet);
      aircraft.x = moved.x;
      aircraft.y = moved.y;
    }

    if (!node) return false;

    const remaining = Geo.distance(aircraft.x, aircraft.y, node.x, node.y);
    // Lead the turn by roughly the turn radius, the same fix air waypoints already needed
    // (see stepAirMovement) - a fixed capture radius only works by coincidence once turn radius
    // catches up to it, and taxi speed is a scenario/config knob, not a guarantee.
    const turnRadiusFt = Geo.ktToFps(aircraft.speedKt) / (config.ground.turnRateDegPerSec * Math.PI / 180);
    const captureFt = Math.max(config.ground.captureRadiusFt, turnRadiusFt * 1.1);
    if (remaining > captureFt) return false;

    aircraft.routeIndex += 1;
    const finished = aircraft.routeIndex >= aircraft.route.length;
    if (finished) {
      // Park exactly on the final node so hold-short lines and gate positions stay precise
      // however many capture-radius approximations happened along the way.
      aircraft.x = node.x;
      aircraft.y = node.y;
      aircraft.speedKt = 0;
    }
    return finished;
  }

  // ---- Air movement --------------------------------------------------------------------

  function currentWaypoint(aircraft) {
    if (!aircraft.waypoints || aircraft.waypointIndex >= aircraft.waypoints.length) return null;
    return aircraft.waypoints[aircraft.waypointIndex];
  }

  function stepAirMovement(aircraft, dt, world) {
    const config = world.config;

    // A waypoint list overrides the commanded heading - this is how patterns, approaches and
    // (later) STARs steer without needing a separate autopilot concept.
    const waypoint = currentWaypoint(aircraft);
    if (waypoint) {
      aircraft.targetHeading = Geo.bearing(aircraft.x, aircraft.y, waypoint.x, waypoint.y);
      aircraft.turnDirection = null;
    }

    const turnRate = aircraft.type.turnRateDegPerSec || config.air.turnRateDegPerSec;
    const previousHeading = aircraft.headingDeg;
    aircraft.headingDeg = Geo.stepHeading(
      aircraft.headingDeg, aircraft.targetHeading, turnRate * dt, aircraft.turnDirection
    );
    // Once the commanded heading is reached the forced direction has served its purpose.
    if (aircraft.headingDeg === Geo.normalizeHeading(aircraft.targetHeading)) {
      aircraft.turnDirection = null;
    } else if (previousHeading === aircraft.headingDeg && aircraft.turnDirection) {
      aircraft.turnDirection = null;
    }

    aircraft.speedKt = Geo.approach(
      aircraft.speedKt, aircraft.targetSpeedKt, config.air.accelKtPerSec * dt
    );

    const climbing = aircraft.targetAltitudeFt > aircraft.altitudeFt;
    let ratePerMin = climbing
      ? (aircraft.type.climbRateFtPerMin || config.air.climbRateFtPerMin)
      : (aircraft.type.descentRateFtPerMin || config.air.descentRateFtPerMin);
    if (climbing && aircraft.emergencyProfile && aircraft.emergencyProfile.kind === 'engine') {
      ratePerMin *= 0.55;
    }
    aircraft.altitudeFt = Geo.approach(
      aircraft.altitudeFt, aircraft.targetAltitudeFt, (ratePerMin / 60) * dt
    );

    const feet = Geo.ktToFps(aircraft.speedKt) * dt;
    const moved = Geo.advance(aircraft, aircraft.headingDeg, feet);
    if (config.air.windAloftEnabled && world.wind && world.wind.speedKt > 0) {
      const drift = Geo.windDriftFps(world.wind.directionDeg, world.wind.speedKt * 0.6);
      moved.x += drift.x * dt;
      moved.y += drift.y * dt;
    }
    aircraft.x = moved.x;
    aircraft.y = moved.y;

    if (waypoint) {
      const remaining = Geo.distance(aircraft.x, aircraft.y, waypoint.x, waypoint.y);

      // Capture has to account for the turn the aircraft is about to make. A Caravan at 130
      // knots turning at 4 degrees a second has a radius of over half a mile, so a fixed
      // few-hundred-foot capture circle would be flown straight past and then orbited forever.
      // Leading the turn by roughly the turn radius is what real navigation does.
      const turnRadiusFt = Geo.ktToFps(aircraft.speedKt) / (turnRate * Math.PI / 180);
      const captureFt = Math.max(config.air.waypointCaptureFt, turnRadiusFt * 1.1);

      // Overshoot backstop: a waypoint the aircraft has already gone past is not worth turning
      // back for. This is deliberately limited to waypoints it is close to - on a traffic
      // pattern every leg still to come is "behind" the aircraft while it is on crosswind, and
      // an unbounded check would burn through the whole route in two ticks.
      const vector = Geo.headingVector(aircraft.headingDeg);
      const ahead = (waypoint.x - aircraft.x) * vector.x + (waypoint.y - aircraft.y) * vector.y;
      const overshot = ahead < 0 && remaining <= captureFt * 2;

      if (remaining <= captureFt || overshot) {
        aircraft.waypointIndex += 1;
        return waypoint;
      }
    }
    return null;
  }

  function recordTrail(aircraft, dt) {
    aircraft.trailTimer += dt;
    if (aircraft.trailTimer < 2) return;
    aircraft.trailTimer = 0;
    aircraft.trail.push({ x: aircraft.x, y: aircraft.y });
    if (aircraft.trail.length > 30) aircraft.trail.shift();
  }

  // ---- Per-state behaviour --------------------------------------------------------------

  function beginTakeoffRoll(aircraft, world) {
    const end = world.runwayEndFor(aircraft.assignedRunway, aircraft.assignedAirport);
    aircraft.state = 'takeoffRoll';
    aircraft.targetHeading = end ? end.heading : aircraft.headingDeg;
    aircraft.route = null;
    aircraft.routeIndex = 0;
    if (AtcSim.GroundTraffic) AtcSim.GroundTraffic.checkDepartureWake(world, aircraft);
    world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' rolling runway ' + aircraft.assignedRunway, {
      callsign: aircraft.callsign, event: 'takeoffRoll', runway: aircraft.assignedRunway
    });
  }

  // A crosswind past the configured threshold slows the accel/decel rate through the takeoff
  // roll and landing rollout - a visible "this aircraft is taking longer on the runway" effect
  // (Phase 6 / design doc S8's "weather events" step), not a hidden stat. The runway's physical
  // end (not just the aircraft's heading, which chases it smoothly rather than snapping) is what
  // determines the crosswind component.
  function crosswindPenaltyFactor(aircraft, world) {
    const end = world.runwayEndFor(aircraft.assignedRunway, aircraft.assignedAirport);
    if (!end) return 1;
    const crosswindKt = Geo.crosswindComponent(world.wind.directionDeg, world.wind.speedKt, end.heading);
    return crosswindKt >= world.config.wind.crosswindPenaltyThresholdKt
      ? world.config.wind.crosswindAccelFactor : 1;
  }

  function stepTakeoffRoll(aircraft, dt, world) {
    const config = world.config;
    aircraft.headingDeg = Geo.stepHeading(
      aircraft.headingDeg, aircraft.targetHeading, config.ground.turnRateDegPerSec * dt, null
    );
    aircraft.speedKt += config.air.takeoffAccelKtPerSec * crosswindPenaltyFactor(aircraft, world) * dt;

    const feet = Geo.ktToFps(aircraft.speedKt) * dt;
    const moved = Geo.advance(aircraft, aircraft.headingDeg, feet);
    aircraft.x = moved.x;
    aircraft.y = moved.y;

    const rotateSpeed = aircraft.type.rotateSpeedKt || config.air.rotateSpeedKt;
    if (aircraft.speedKt < rotateSpeed) return;

    aircraft.state = 'climbout';
    aircraft.domain = 'air';
    aircraft.clearances.takeoff = false;
    aircraft.targetAltitudeFt = config.air.initialClimbAltitudeFt;
    aircraft.targetSpeedKt = aircraft.type.climboutSpeedKt;
    if (AtcSim.GroundTraffic) AtcSim.GroundTraffic.recordDepartureWake(world, aircraft);
    world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' airborne', {
      callsign: aircraft.callsign, event: 'airborne', runway: aircraft.assignedRunway
    });
  }

  function stepClimbout(aircraft, dt, world) {
    stepAirMovement(aircraft, dt, world);
    recordTrail(aircraft, dt);
    if (aircraft.altitudeFt >= aircraft.targetAltitudeFt - 50) aircraft.state = 'cruise';
  }

  function stepCruise(aircraft, dt, world) {
    stepAirMovement(aircraft, dt, world);
    recordTrail(aircraft, dt);

    // Where "out of the area" is, and what it means, is the world's call - a tower's is a radius
    // about the field, a TRACON's is its sector boundary. See sim/world.js's sectorExit().
    const exit = world.sectorExit(aircraft);
    if (exit) {
      aircraft.done = true;
      aircraft.doneReason = exit.reason;
      world.log(world.log.KIND.FLIGHT, aircraft.callsign + exit.message, {
        callsign: aircraft.callsign, event: exit.event
      });
    }
  }

  // Builds the left-hand traffic pattern for a go-around, expressed relative to the runway so
  // the same code works for either end.
  //
  // The final leg's altitude is the one number that matters here. The pattern has to hand the
  // aircraft back to the approach at or below the glideslope: deliver it high and it cannot
  // descend fast enough to land, goes around again, and loops forever. So the intercept point
  // is placed far enough out that the pattern altitude is already on profile.
  function buildGoAroundPattern(world, runwayId, airportId) {
    const end = world.runwayEndFor(runwayId, airportId);
    if (!end) return [];

    const config = world.config;
    const runway = end.runway;
    const threshold = end.threshold;
    const patternAltitude = config.air.patternAltitudeFt;
    const interceptAlong = -14000;
    const glideslopeAtIntercept = Math.abs(interceptAlong)
      * Math.tan(config.air.glideslopeDegrees * Math.PI / 180);

    const legs = [
      { along: runway.lengthFt + 3500, cross: 0, name: 'upwind', altitude: patternAltitude },
      { along: runway.lengthFt + 3500, cross: -4500, name: 'crosswind', altitude: patternAltitude },
      { along: -7000, cross: -4500, name: 'downwind', altitude: patternAltitude },
      // Descend to the glideslope on the base leg, the way a real pattern does.
      { along: interceptAlong, cross: 0, name: 'final intercept', altitude: glideslopeAtIntercept }
    ];

    return legs.map(leg => {
      const point = Geo.fromTrackOffset(threshold.x, threshold.y, end.heading, leg.along, leg.cross);
      return { x: point.x, y: point.y, name: leg.name, altitude: leg.altitude };
    });
  }

  // ---- Radar approach ---------------------------------------------------------------------
  //
  // A TRACON arrival never lands. The approach controller's job ends when the aircraft is
  // established, in sequence, and switched to the tower - so stepApproach below (the tower's
  // landing code, and the most delicate function in this file) is never entered by a radar
  // scenario at all.
  //
  // That is not only a blast-radius decision. Retiring arrivals at the 5nm approach gate is also
  // what stops two correctly-spaced arrivals from stacking up inside three miles on short final
  // and tripping the terminal separation box for a merge that was actually worked well.

  // The path a `cleared approach` puts an aircraft on: join the localizer at an angle, some way
  // out, then track inbound. Built as waypoints rather than snapping the aircraft onto final, so
  // an aircraft cleared from a bad position flies a visibly bad intercept - which is the feedback.
  function buildInterceptPath(world, end, aircraft) {
    const config = world.config.tracon;
    const defaultFromThreshold = config ? config.interceptFromThresholdFt : Geo.nmToFt(10);
    const angleDeg = config ? config.interceptAngleDeg : 30;
    const gateFt = config ? config.approachGateFt : Geo.nmToFt(5);

    if (aircraft) {
      const offset = Geo.trackOffset(end.threshold.x, end.threshold.y, end.heading, aircraft.x, aircraft.y);
      const distOut = -offset.along;
      const crossAbs = Math.abs(offset.cross);
      const side = offset.cross >= 0 ? 1 : -1;
      // Compute a realistic 30-degree intercept onto the extended centerline ahead of the aircraft,
      // clamped outside the approach gate so the aircraft establishes smoothly instead of doubling back.
      const advanceNeeded = crossAbs / Math.tan(Math.max(15, angleDeg) * Math.PI / 180);
      const joinDist = Geo.clamp(
        distOut > gateFt + Geo.nmToFt(1) ? Math.max(gateFt + Geo.nmToFt(1.5), distOut - advanceNeeded) : defaultFromThreshold,
        gateFt + Geo.nmToFt(1.5),
        Geo.nmToFt(18)
      );
      const leadCross = crossAbs > Geo.nmToFt(0.6) ? side * Math.min(crossAbs * 0.45, Geo.nmToFt(2)) : 0;
      const entry = Geo.fromTrackOffset(end.threshold.x, end.threshold.y, end.heading, -(joinDist + Geo.nmToFt(1.5)), leadCross);
      const gate = Geo.fromTrackOffset(end.threshold.x, end.threshold.y, end.heading, -joinDist, 0);
      return [
        { x: entry.x, y: entry.y, name: 'intercept' },
        { x: gate.x, y: gate.y, name: 'final' },
        { x: end.threshold.x, y: end.threshold.y, name: 'threshold' }
      ];
    }

    const gate = Geo.fromTrackOffset(end.threshold.x, end.threshold.y, end.heading, -defaultFromThreshold, 0);
    const legFt = defaultFromThreshold * Math.tan(angleDeg * Math.PI / 180);
    const entry = Geo.fromTrackOffset(
      end.threshold.x, end.threshold.y, end.heading, -defaultFromThreshold - legFt * 0.5, 0
    );

    return [
      { x: entry.x, y: entry.y, name: 'intercept' },
      { x: gate.x, y: gate.y, name: 'final' },
      { x: end.threshold.x, y: end.threshold.y, name: 'threshold' }
    ];
  }

  function stepFinalApproach(aircraft, dt, world) {
    const config = world.config;
    const end = world.runwayEndFor(aircraft.assignedRunway, aircraft.assignedAirport);
    if (!end) { stepCruise(aircraft, dt, world); return; }

    const offset = Geo.trackOffset(end.threshold.x, end.threshold.y, end.heading, aircraft.x, aircraft.y);
    const distanceToThreshold = -offset.along;

    // Descend on the glideslope, never climbing back onto it - an aircraft cleared from above
    // profile stays high, which is exactly the mistake the player should be able to see.
    const glideslopeAlt = Math.max(0, distanceToThreshold)
      * Math.tan(config.air.glideslopeDegrees * Math.PI / 180);
    aircraft.targetAltitudeFt = Math.min(aircraft.altitudeFt, glideslopeAlt);
    aircraft.targetSpeedKt = Math.min(aircraft.targetSpeedKt, aircraft.type.approachSpeedKt + 20);

    stepAirMovement(aircraft, dt, world);
    recordTrail(aircraft, dt);

    const gateFt = config.tracon ? config.tracon.approachGateFt : Geo.nmToFt(5);
    if (distanceToThreshold > gateFt) return;

    if (aircraft.handedOff) {
      aircraft.done = true;
      aircraft.doneReason = 'handedToTower';
      if (AtcSim.Sequencing) AtcSim.Sequencing.recordGateCrossing(world, aircraft, end);
      return;
    }

    // Past the gate and still on this frequency: the tower never got it. A visible, explainable
    // consequence (design doc S9) rather than a silent despawn - and the single heaviest thing
    // the debrief scores.
    const overrunFt = config.tracon ? config.tracon.handoffOverrunFt : Geo.nmToFt(2);
    if (distanceToThreshold <= gateFt - overrunFt) {
      aircraft.done = true;
      aircraft.doneReason = 'missedTowerHandoff';
      world.log(world.log.KIND.FLIGHT,
        aircraft.callsign + ' reached the field without ever being switched to the tower', {
          callsign: aircraft.callsign, event: 'missedTowerHandoff', runway: end.id
        });
    }
  }

  // A standard right-hand racetrack about the hold fix: one-minute legs, standard rate turns.
  // Built once and then flown forever by wrapping waypointIndex, so holding costs nothing per
  // tick beyond the movement every other air state already does.
  function stepHolding(aircraft, dt, world) {
    if (!aircraft.holdFix) { stepCruise(aircraft, dt, world); return; }

    if (!aircraft.waypoints || aircraft.waypoints.length !== 4) {
      const inboundHeading = aircraft.headingDeg;
      const legFt = Geo.ktToFps(aircraft.speedKt) * 60;
      const widthFt = legFt * 0.35;
      const fix = aircraft.holdFix;
      // Outbound leg is offset to the right of the inbound course - standard turns.
      const corners = [
        Geo.fromTrackOffset(fix.x, fix.y, inboundHeading, 0, 0),
        Geo.fromTrackOffset(fix.x, fix.y, inboundHeading, legFt, 0),
        Geo.fromTrackOffset(fix.x, fix.y, inboundHeading, legFt, widthFt),
        Geo.fromTrackOffset(fix.x, fix.y, inboundHeading, 0, widthFt)
      ];
      aircraft.waypoints = corners.map((point, index) => ({
        x: point.x, y: point.y, name: 'hold' + index
      }));
      aircraft.waypointIndex = 0;
    }

    stepAirMovement(aircraft, dt, world);
    recordTrail(aircraft, dt);

    // Round and round: the pattern is a loop, not a route that runs out.
    if (aircraft.waypointIndex >= aircraft.waypoints.length) aircraft.waypointIndex = 0;
  }

  function stepApproach(aircraft, dt, world) {
    const config = world.config;
    const end = world.runwayEndFor(aircraft.assignedRunway, aircraft.assignedAirport);
    if (!end) { stepCruise(aircraft, dt, world); return; }

    const threshold = end.threshold;
    const offset = Geo.trackOffset(threshold.x, threshold.y, end.heading, aircraft.x, aircraft.y);
    const distanceToThreshold = -offset.along;   // positive while still short of the threshold

    // Steer at the touchdown aim point rather than the threshold, so the aircraft stays on the
    // extended centreline all the way in instead of drifting as it gets close. The aim point
    // only depends on the assigned runway, not on the aircraft's current position, so it is the
    // same every tick for the whole approach - the waypoints array/object is only (re)allocated
    // when the assigned runway actually changes, instead of on every one of the 30 physics
    // ticks/second this state runs for. waypointIndex is still reset to 0 every tick (just a
    // number assignment) so the aircraft keeps re-steering at the aim point right up to capture,
    // matching the previous per-tick-rebuild behavior.
    const hasAimWaypoint = aircraft.waypoints && aircraft.waypoints.length === 1
      && aircraft.waypoints[0].name === 'touchdown';
    if (!hasAimWaypoint || aircraft._approachAimRunway !== aircraft.assignedRunway) {
      const point = Geo.fromTrackOffset(
        threshold.x, threshold.y, end.heading, config.air.touchdownAimFt, 0
      );
      aircraft.waypoints = [{ x: point.x, y: point.y, name: 'touchdown' }];
      aircraft._approachAimRunway = aircraft.assignedRunway;
    }
    aircraft.waypointIndex = 0;
    const aim = aircraft.waypoints[0];

    // Glideslope: hold the descent profile, but never climb back up to it if the aircraft is low.
    if (distanceToThreshold > 0) {
      const glideslopeAlt = distanceToThreshold * Math.tan(config.air.glideslopeDegrees * Math.PI / 180);
      aircraft.targetAltitudeFt = Math.min(aircraft.altitudeFt, glideslopeAlt);
    } else {
      aircraft.targetAltitudeFt = 0;
    }
    aircraft.targetSpeedKt = aircraft.type.approachSpeedKt;

    stepAirMovement(aircraft, dt, world);
    recordTrail(aircraft, dt);

    // No landing clearance by the go-around gate: climb away and re-enter the pattern. A
    // visible, recoverable consequence rather than a failure state (design doc S9).
    if (!aircraft.clearances.land && distanceToThreshold <= config.air.goAroundGateFt) {
      aircraft.state = 'goAround';
      aircraft.waypoints = buildGoAroundPattern(world, aircraft.assignedRunway);
      aircraft.waypointIndex = 0;
      aircraft.targetAltitudeFt = config.air.patternAltitudeFt;
      aircraft.targetSpeedKt = aircraft.type.climboutSpeedKt;
      world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' going around - no landing clearance', {
        callsign: aircraft.callsign, event: 'goAround', runway: aircraft.assignedRunway
      });
      return;
    }

    // Touchdown: at or past the aim point, and actually low enough to land. An aircraft that
    // arrives over the aim point still high (vectored back on at the last moment, say) has to go
    // around rather than teleport onto the runway.
    const aimOffset = Geo.trackOffset(aim.x, aim.y, end.heading, aircraft.x, aircraft.y);
    if (aimOffset.along >= 0 && aircraft.altitudeFt > 60) {
      aircraft.state = 'goAround';
      aircraft.clearances.land = false;
      aircraft.waypoints = buildGoAroundPattern(world, aircraft.assignedRunway);
      aircraft.waypointIndex = 0;
      aircraft.targetAltitudeFt = config.air.patternAltitudeFt;
      aircraft.targetSpeedKt = aircraft.type.climboutSpeedKt;
      world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' going around - too high to land', {
        callsign: aircraft.callsign, event: 'goAround', runway: aircraft.assignedRunway
      });
      return;
    }

    if (aircraft.clearances.land && aimOffset.along >= 0) {
      aircraft.state = 'rollout';
      aircraft.domain = 'ground';
      aircraft.altitudeFt = 0;
      aircraft.targetAltitudeFt = 0;
      // Chased smoothly by stepRollout below, not snapped - the aircraft has been tracking the
      // extended centreline all the way down final, so it is already close to this heading.
      aircraft.targetHeading = end.heading;
      aircraft.waypoints = null;
      aircraft.waypointIndex = 0;
      aircraft.clearances.land = false;
      aircraft.trail.length = 0;
      world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' on the ground runway ' + end.id, {
        callsign: aircraft.callsign, event: 'touchdown', runway: end.id
      });
      if (aircraft.emergency && aircraft.emergencyProfile && aircraft.emergencyProfile.kind === 'hydraulic' && AtcSim.GroundTraffic) {
        AtcSim.GroundTraffic.closeRunway(world, end.runway.id, 45, 'ARFF emergency runway inspection');
      }
    }
  }

  function stepGoAround(aircraft, dt, world) {
    // Each pattern leg carries its own altitude, so the aircraft steps down toward the
    // glideslope as it comes round rather than arriving high and going around again.
    const leg = currentWaypoint(aircraft);
    if (leg && leg.altitude !== undefined) aircraft.targetAltitudeFt = leg.altitude;

    const reached = stepAirMovement(aircraft, dt, world);
    recordTrail(aircraft, dt);

    // Back on the extended centreline at the end of the pattern - rejoin the approach.
    if (reached && aircraft.waypointIndex >= (aircraft.waypoints || []).length) {
      aircraft.state = 'approach';
      aircraft.waypoints = null;
      aircraft.waypointIndex = 0;
      world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' re-established on final', {
        callsign: aircraft.callsign, event: 'rejoinFinal'
      });
    }
  }

  function stepRollout(aircraft, dt, world) {
    const config = world.config;
    aircraft.headingDeg = Geo.stepHeading(
      aircraft.headingDeg, aircraft.targetHeading, config.ground.turnRateDegPerSec * dt, null
    );
    const taxiSpeed = Math.min(aircraft.type.taxiSpeedKt, config.ground.taxiSpeedKt);

    aircraft.speedKt = Math.max(taxiSpeed,
      aircraft.speedKt - config.air.rolloutDecelKtPerSec * crosswindPenaltyFactor(aircraft, world) * dt);
    const feet = Geo.ktToFps(aircraft.speedKt) * dt;
    const moved = Geo.advance(aircraft, aircraft.headingDeg, feet);
    aircraft.x = moved.x;
    aircraft.y = moved.y;

    if (aircraft.speedKt > taxiSpeed) return;

    // Down to taxi speed: turn off at the first exit ahead and taxi to the assigned gate.
    const exitNode = Airports.nextRunwayNodeAhead(
      world.airport, aircraft.assignedRunway, aircraft.x, aircraft.y
    );
    const gate = aircraft.assignedGate || world.airport.gates[0];
    const tail = Airports.findRoute(world.airport, exitNode, gate, {
      avoid: Airports.runwaySurfaceNodes(world.airport)
    });

    aircraft.route = tail || [exitNode];
    aircraft.routeIndex = 0;
    aircraft.routeGoal = gate;
    aircraft.assignedGate = gate;
    aircraft.state = 'taxiIn';
    world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' clear of the runway', {
      callsign: aircraft.callsign, event: 'runwayVacated', gate
    });
  }

  function stepGroundState(aircraft, dt, world) {
    const finished = stepGroundMovement(aircraft, dt, world);
    if (!finished) return;

    if (aircraft.state === 'taxiOut') {
      const node = Airports.getNode(world.airport, aircraft.route[aircraft.route.length - 1]);
      if (node && node.kind === 'holdShort') {
        aircraft.state = 'holdingShort';
        const end = Airports.getRunwayEnd(world.airport, aircraft.assignedRunway);
        const entry = end ? Airports.getNode(world.airport, end.entryNode) : null;
        // Face the runway while holding short - it reads correctly and it means the aircraft
        // does not have to pivot before it can line up. Chased smoothly (see the holdingShort/
        // lineUpWait branch of update() below), not snapped.
        if (entry) aircraft.targetHeading = Geo.bearing(aircraft.x, aircraft.y, entry.x, entry.y);
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' holding short ' + node.label, {
          callsign: aircraft.callsign, event: 'holdingShort', node: node.id
        });
      } else {
        aircraft.state = 'parked';
        aircraft.holding = true;
      }
      aircraft.route = null;
      return;
    }

    if (aircraft.state === 'enteringRunway') {
      const end = Airports.getRunwayEnd(world.airport, aircraft.assignedRunway);
      // Chased smoothly (see the lineUpWait branch of update() below, and stepTakeoffRoll), not
      // snapped.
      aircraft.targetHeading = end ? end.heading : aircraft.headingDeg;
      aircraft.route = null;
      if (aircraft.clearances.takeoff) {
        beginTakeoffRoll(aircraft, world);
      } else {
        aircraft.state = 'lineUpWait';
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' lined up runway ' + aircraft.assignedRunway, {
          callsign: aircraft.callsign, event: 'lineUpWait', runway: aircraft.assignedRunway
        });
      }
      return;
    }

    if (aircraft.state === 'taxiIn') {
      aircraft.state = 'arrived';
      aircraft.arrivedAt = world.simTime;
      aircraft.route = null;
      world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' at the gate', {
        callsign: aircraft.callsign, event: 'gate', gate: aircraft.assignedGate
      });
      return;
    }

    aircraft.route = null;
  }

  // Converts a landed arrival that dwelled at its gate into a fresh departure job in place,
  // rather than despawning it - the "later scenarios: aircraft that fly in, land, and get a new
  // departure time" case. The new target time is computed from the aircraft's *actual*
  // gate-arrival time (afterSeconds later), not a fixed absolute time, since a scenario author
  // can't predict exactly when a given shift's landing will happen.
  function turnaround(aircraft, world) {
    const plan = aircraft.turnaround;
    aircraft.flight = 'departure';
    aircraft.state = 'parked';
    aircraft.route = null;
    aircraft.routeGoal = null;
    aircraft.routeIndex = 0;
    aircraft.clearances = { lineUp: false, takeoff: false, land: false, approach: false };
    aircraft.assignedRunway = plan.runway || null;
    aircraft.targetDepartureTime = world.simTime + plan.afterSeconds;
    aircraft.arrivedAt = null;
    aircraft.turnaround = null;

    world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' turning around at the gate', {
      callsign: aircraft.callsign, event: 'turnaround', gate: aircraft.assignedGate
    });
    world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' scheduled to depart', {
      callsign: aircraft.callsign, event: 'departureScheduled', targetTime: aircraft.targetDepartureTime
    });
  }

  // ---- Entry point ----------------------------------------------------------------------

  function update(aircraft, dt, world) {
    if (aircraft.done) return;

    // Snapshot before anything below mutates x/y/headingDeg/altitudeFt, so `prev*` always holds
    // exactly the previous tick's final pose for the renderer to interpolate from.
    aircraft.prevX = aircraft.x;
    aircraft.prevY = aircraft.y;
    aircraft.prevHeadingDeg = aircraft.headingDeg;
    aircraft.prevAltitudeFt = aircraft.altitudeFt;

    aircraft._config = world.config;
    aircraft.domain = GROUND_STATES[aircraft.state] ? 'ground' : 'air';

    switch (aircraft.state) {
      case 'parked':
        // Never auto-despawns - a parked departure waits indefinitely to be taxied.
        aircraft.speedKt = 0;
        break;
      case 'arrived':
        aircraft.speedKt = 0;
        // Done a short while after reaching the gate, not the instant it does - marking it done
        // immediately would remove it from world.aircraft in the same tick, before it was ever
        // actually rendered as "at the gate".
        if (world.simTime - aircraft.arrivedAt >= world.config.ground.gateDwellSeconds) {
          if (aircraft.turnaround) {
            turnaround(aircraft, world);
          } else {
            aircraft.done = true;
            aircraft.doneReason = 'arrived';
          }
        }
        break;
      case 'taxiOut':
      case 'enteringRunway':
      case 'taxiIn':
        stepGroundState(aircraft, dt, world);
        break;
      case 'holdingShort':
      case 'lineUpWait':
        aircraft.speedKt = 0;
        // Neither state calls stepGroundMovement, which is otherwise the only place ground
        // heading gets chased - without this the aircraft would just sit at whatever heading it
        // arrived with instead of smoothly swinging onto the one it needs (facing the runway,
        // then aligned with it).
        aircraft.headingDeg = Geo.stepHeading(
          aircraft.headingDeg, aircraft.targetHeading, world.config.ground.turnRateDegPerSec * dt, null
        );
        // A takeoff clearance issued while already lined up starts the roll immediately.
        if (aircraft.state === 'lineUpWait' && aircraft.clearances.takeoff) {
          beginTakeoffRoll(aircraft, world);
        }
        break;
      case 'takeoffRoll':
        stepTakeoffRoll(aircraft, dt, world);
        break;
      case 'climbout':
        stepClimbout(aircraft, dt, world);
        break;
      case 'cruise':
        stepCruise(aircraft, dt, world);
        break;
      case 'approach':
        stepApproach(aircraft, dt, world);
        break;
      case 'finalApproach':
        stepFinalApproach(aircraft, dt, world);
        break;
      case 'holding':
        stepHolding(aircraft, dt, world);
        break;
      case 'goAround':
        stepGoAround(aircraft, dt, world);
        break;
      case 'rollout':
        stepRollout(aircraft, dt, world);
        break;
      default:
        break;
    }
  }

  function describeState(aircraft) {
    return STATE_LABELS[aircraft.state] || aircraft.state;
  }

  // Short status line for the flight strip: what the aircraft is doing and where it is going.
  // `world` is optional (only needed for the departure countdown) so existing callers that don't
  // have it handy keep working.
  function describeIntent(aircraft, world) {
    if (aircraft.domain === 'air') {
      return Geo.formatHeading(aircraft.headingDeg) + '°  ' +
        Math.round(aircraft.altitudeFt) + 'ft  ' + Math.round(aircraft.speedKt) + 'kt';
    }
    if (aircraft.state === 'parked') {
      const gate = 'Gate ' + (aircraft.assignedGate || '-');
      if (aircraft.targetDepartureTime == null || !world) return gate;
      const Clock = AtcSim.Clock;
      const remaining = aircraft.targetDepartureTime - world.simTime;
      return gate + ' · ' + (remaining >= 0
        ? 'dep ' + Clock.formatElapsed(remaining)
        : 'dep +' + Clock.formatElapsed(-remaining));
    }
    if (aircraft.state === 'arrived') return 'Gate ' + (aircraft.assignedGate || '-');
    if (aircraft.routeGoal) return '→ ' + aircraft.routeGoal;
    return Math.round(aircraft.speedKt) + 'kt';
  }

  AtcSim.Aircraft = {
    GROUND_STATES,
    STATE_LABELS,
    create: createAircraft,
    update,
    describeState,
    describeIntent,
    currentRouteNode,
    currentWaypoint,
    buildGoAroundPattern,
    buildInterceptPath,
    beginTakeoffRoll,
    isAirborne(aircraft) { return !GROUND_STATES[aircraft.state]; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
