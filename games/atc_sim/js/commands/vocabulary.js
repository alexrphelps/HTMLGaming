(function initAtcSimVocabulary(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Airports = AtcSim.Airports;
  const Types = AtcSim.AircraftTypes;

  // The instruction vocabulary: one entry per thing a controller can say.
  //
  // Each entry carries everything any part of the game needs to know about that instruction -
  // how to type it, when it is legal, what the controller says, what the pilot reads back, and
  // what it does to the aircraft. Keeping all five together is what lets the command bar, the
  // parser, the read-back pipeline and (later) the scenario editor all work off one source.
  //
  // The `readback` string is not decoration. From Phase 2 the pilot sometimes reads an
  // instruction back *wrong* and the player has to catch it, so read-backs are generated from
  // the instruction's arguments rather than being canned text - a corrupted argument produces a
  // correspondingly wrong read-back for free.

  // ---- Phraseology helpers ---------------------------------------------------------------

  function spokenRunway(runwayId) {
    return 'runway ' + Types.spellDigits(String(runwayId));
  }

  function spokenAltitude(feet) {
    const value = Math.round(feet);
    const thousands = Math.floor(value / 1000);
    const hundreds = Math.round((value % 1000) / 100);
    const words = ['zero', 'one', 'two', 'tree', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
    const spellNumber = digits => String(digits).split('').map(d => words[Number(d)]).join(' ');
    const parts = [];
    if (thousands > 0) parts.push(spellNumber(thousands) + ' thousand');
    if (hundreds > 0) parts.push(words[hundreds] + ' hundred');
    if (parts.length === 0) parts.push('zero');
    return parts.join(' ');
  }

  function spokenHeading(heading) {
    return Types.spellDigits(Geo.formatHeading(heading));
  }

  function callsignOf(aircraft) {
    return Types.spokenCallsign(aircraft.callsign);
  }

  // ---- Shared argument option builders ---------------------------------------------------

  function runwayOptions(aircraft, world) {
    return Airports.runwayEndIds(world.airport).map(id => ({
      value: id,
      label: 'RWY ' + id
    }));
  }

  function holdShortOptions(aircraft, world) {
    return world.airport.nodes
      .filter(node => node.kind === 'holdShort')
      .map(node => ({ value: node.id, label: node.id }));
  }

  // Headings are not enumerable, so the buttons offer turns relative to the current heading and
  // the text box covers everything else. This is the "buttons teach, typing scales" split.
  function headingOptions(aircraft) {
    const current = aircraft ? aircraft.headingDeg : 0;
    return [-30, -15, 15, 30].map(delta => ({
      value: Geo.normalizeHeading(current + delta),
      label: (delta < 0 ? 'L' : 'R') + Math.abs(delta) + '°'
    }));
  }

  function altitudeOptions(aircraft, world) {
    if (world && world.discipline === 'enroute') {
      return [28000, 32000, 36000, 40000].map(value => ({
        value,
        label: 'FL' + String(Math.round(value / 100))
      }));
    }
    return [2000, 3000, 5000, 7000].map(value => ({
      value,
      label: String(value / 1000) + ',000'
    }));
  }

  function speedOptions(aircraft, world) {
    if (world && world.discipline === 'enroute') {
      return [380, 420, 450, 480].map(value => ({ value, label: String(value) + 'kt' }));
    }
    const type = aircraft ? aircraft.type : null;
    const low = type ? type.approachSpeedKt : 120;
    const high = type ? type.cruiseSpeedKt : 280;
    return [160, 190, 210, 250]
      .filter(value => value >= low - 20 && value <= high)
      .map(value => ({ value, label: String(value) + 'kt' }));
  }

  function fixOptions(aircraft, world) {
    if (!world || !world.airspace) return [];
    const Airspace = AtcSim.Airspace;
    const finals = Airspace.index(world.airspace).finals;
    const radiusNm = world.discipline === 'enroute' ? 120 : 22;
    const near = world.airspace.fixes
      .filter(fix => Geo.distance(aircraft.x, aircraft.y, fix.x, fix.y) < Geo.nmToFt(radiusNm));

    return finals.concat(near)
      .slice(0, 6)
      .map(fix => ({ value: fix.id, label: fix.id }));
  }

  // The runways an approach controller can actually send someone to - every runway at every field
  // in the sector, not just the primary one world.airport resolves to.
  function approachRunwayOptions(aircraft, world) {
    if (!world || !world.airspace) return runwayOptions(aircraft, world);
    const byId = AtcSim.Airspace.index(world.airspace).airportsById;
    const options = [];
    Object.keys(byId).forEach(airportId => {
      byId[airportId].runways.forEach(runway => {
        runway.ends.forEach(end => {
          options.push({ value: end.id, label: airportId + ' ' + end.id });
        });
      });
    });
    return options;
  }

  // ---- Ground routing helper -------------------------------------------------------------

  // Routes an aircraft from wherever it is standing to a target node, keeping off the runway
  // surface unless the target is on it.
  function routeTo(aircraft, world, targetNodeId) {
    const airport = world.airport;
    const from = Airports.nearestNode(airport, aircraft.x, aircraft.y);
    if (!from) return null;

    const target = Airports.getNode(airport, targetNodeId);
    const avoid = (target && target.kind === 'runway')
      ? []
      : Airports.runwaySurfaceNodes(airport);

    const path = Airports.findRoute(airport, from.id, targetNodeId, { avoid });
    if (!path) return null;

    aircraft.route = path;
    // The first entry is the node the aircraft is already standing on, so start at the next one.
    aircraft.routeIndex = path.length > 1 ? 1 : 0;
    aircraft.routeGoal = targetNodeId;
    aircraft.holding = false;
    return path;
  }

  // ---- Instruction definitions -----------------------------------------------------------

  const INSTRUCTIONS = {
    taxi: {
      id: 'taxi',
      disciplines: ['tower'],
      label: 'Taxi to runway',
      shorthand: ['TAXI', 'TX'],
      category: 'ground',
      args: [{ name: 'runway', type: 'runway', options: runwayOptions, fallback: world => world.activeRunway }],
      applies(aircraft) {
        return aircraft.domain === 'ground'
          && ['parked', 'taxiOut', 'holdingShort'].indexOf(aircraft.state) !== -1;
      },
      format(aircraft, args, world) {
        const end = Airports.getRunwayEnd(world.airport, args.runway);
        const preview = Airports.findRoute(
          world.airport,
          (Airports.nearestNode(world.airport, aircraft.x, aircraft.y) || {}).id,
          end ? end.holdShortNode : null,
          { avoid: Airports.runwaySurfaceNodes(world.airport) }
        );
        const via = Airports.describeRoute(world.airport, preview);
        return callsignOf(aircraft) + ', ' + spokenRunway(args.runway) +
          ', taxi via ' + (via || 'Alpha') + '.';
      },
      readback(aircraft, args, world) {
        const end = Airports.getRunwayEnd(world.airport, args.runway);
        const preview = Airports.findRoute(
          world.airport,
          (Airports.nearestNode(world.airport, aircraft.x, aircraft.y) || {}).id,
          end ? end.holdShortNode : null,
          { avoid: Airports.runwaySurfaceNodes(world.airport) }
        );
        const via = Airports.describeRoute(world.airport, preview);
        return 'Via ' + (via || 'Alpha') + ', ' + spokenRunway(args.runway) +
          ', ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args, world) {
        const end = Airports.getRunwayEnd(world.airport, args.runway);
        if (!end) return { ok: false, reason: 'Unknown runway ' + args.runway };
        if (!routeTo(aircraft, world, end.holdShortNode)) {
          return { ok: false, reason: 'No taxi route available' };
        }
        aircraft.assignedRunway = args.runway;
        aircraft.state = 'taxiOut';
        return { ok: true };
      }
    },

    holdShort: {
      id: 'holdShort',
      disciplines: ['tower'],
      label: 'Hold short',
      shorthand: ['HS'],
      category: 'ground',
      args: [{ name: 'node', type: 'node', options: holdShortOptions }],
      applies(aircraft) {
        return aircraft.domain === 'ground'
          && ['parked', 'taxiOut', 'holdingShort'].indexOf(aircraft.state) !== -1;
      },
      format(aircraft, args, world) {
        const node = Airports.getNode(world.airport, args.node);
        return callsignOf(aircraft) + ', hold short of ' + (node ? node.label : args.node) + '.';
      },
      readback(aircraft, args, world) {
        const node = Airports.getNode(world.airport, args.node);
        return 'Hold short of ' + (node ? node.label : args.node) + ', ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args, world) {
        const node = Airports.getNode(world.airport, args.node);
        if (!node) return { ok: false, reason: 'Unknown position ' + args.node };
        if (!routeTo(aircraft, world, node.id)) return { ok: false, reason: 'No taxi route available' };
        aircraft.state = 'taxiOut';
        aircraft.holdShortOf = node.id;
        return { ok: true };
      }
    },

    holdPosition: {
      id: 'holdPosition',
      disciplines: ['tower'],
      label: 'Hold position',
      shorthand: ['HP'],
      category: 'ground',
      args: [],
      applies(aircraft) {
        return aircraft.domain === 'ground'
          && ['taxiOut', 'taxiIn'].indexOf(aircraft.state) !== -1
          && !aircraft.holding;
      },
      format(aircraft) { return callsignOf(aircraft) + ', hold position.'; },
      readback(aircraft) { return 'Holding position, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft) {
        aircraft.holding = true;
        return { ok: true };
      }
    },

    continueTaxi: {
      id: 'continueTaxi',
      disciplines: ['tower'],
      label: 'Continue taxi',
      shorthand: ['CT'],
      category: 'ground',
      args: [],
      applies(aircraft) { return aircraft.domain === 'ground' && aircraft.holding; },
      format(aircraft) { return callsignOf(aircraft) + ', continue taxi.'; },
      readback(aircraft) { return 'Continuing taxi, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft) {
        aircraft.holding = false;
        return { ok: true };
      }
    },

    lineUpAndWait: {
      id: 'lineUpAndWait',
      disciplines: ['tower'],
      label: 'Line up and wait',
      shorthand: ['LUAW', 'LU'],
      category: 'local',
      args: [],
      applies(aircraft) { return aircraft.state === 'holdingShort'; },
      format(aircraft, args, world) {
        return callsignOf(aircraft) + ', ' + spokenRunway(aircraft.assignedRunway || world.activeRunway) +
          ', line up and wait.';
      },
      readback(aircraft, args, world) {
        return 'Line up and wait ' + spokenRunway(aircraft.assignedRunway || world.activeRunway) +
          ', ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args, world) {
        const runway = aircraft.assignedRunway || world.activeRunway;
        const end = Airports.getRunwayEnd(world.airport, runway);
        if (!end) return { ok: false, reason: 'No runway assigned' };
        if (AtcSim.GroundTraffic && AtcSim.GroundTraffic.isRunwayClosed(world, runway)) {
          return { ok: false, reason: 'Runway ' + runway + ' is closed for inspection.' };
        }
        if (!routeTo(aircraft, world, end.entryNode)) return { ok: false, reason: 'Cannot reach the runway' };
        aircraft.assignedRunway = runway;
        aircraft.clearances.lineUp = true;
        aircraft.state = 'enteringRunway';
        return { ok: true };
      }
    },

    clearedForTakeoff: {
      id: 'clearedForTakeoff',
      disciplines: ['tower'],
      label: 'Cleared for takeoff',
      shorthand: ['CTO'],
      category: 'local',
      args: [],
      applies(aircraft) {
        return ['holdingShort', 'lineUpWait', 'enteringRunway'].indexOf(aircraft.state) !== -1;
      },
      format(aircraft, args, world) {
        return callsignOf(aircraft) + ', wind ' + spokenHeading(world.wind.directionDeg) +
          ' at ' + world.wind.speedKt + ', ' +
          spokenRunway(aircraft.assignedRunway || world.activeRunway) + ', cleared for takeoff.';
      },
      readback(aircraft, args, world) {
        return 'Cleared for takeoff ' + spokenRunway(aircraft.assignedRunway || world.activeRunway) +
          ', ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args, world) {
        const runway = aircraft.assignedRunway || world.activeRunway;
        const end = Airports.getRunwayEnd(world.airport, runway);
        if (!end) return { ok: false, reason: 'No runway assigned' };
        if (AtcSim.GroundTraffic && AtcSim.GroundTraffic.isRunwayClosed(world, runway)) {
          return { ok: false, reason: 'Runway ' + runway + ' is closed for inspection.' };
        }

        // Still short of the runway: taxi on first. The aircraft's own state machine starts the
        // roll the moment it is lined up, so one clearance covers both cases. Route before
        // committing any clearance state so a failed route leaves the aircraft uncleared.
        if (aircraft.state === 'holdingShort') {
          if (!routeTo(aircraft, world, end.entryNode)) {
            return { ok: false, reason: 'Cannot reach the runway' };
          }
          aircraft.state = 'enteringRunway';
        }

        aircraft.assignedRunway = runway;
        aircraft.clearances.takeoff = true;
        return { ok: true };
      }
    },

    flyHeading: {
      id: 'flyHeading',
      label: 'Fly heading',
      shorthand: ['FH', 'TL', 'TR'],
      // Which shorthand verbs carry a turn direction in the verb itself, for the parser - kept
      // here rather than hardcoded in parser.js so this stays the single source of truth for
      // flyHeading's shorthand.
      directionShorthand: { TL: 'left', TR: 'right' },
      category: 'air',
      args: [{ name: 'heading', type: 'heading', options: headingOptions }],
      applies(aircraft) { return aircraft.domain === 'air'; },
      format(aircraft, args) {
        const direction = args.direction === 'left' ? 'turn left heading '
          : args.direction === 'right' ? 'turn right heading '
            : 'fly heading ';
        return callsignOf(aircraft) + ', ' + direction + spokenHeading(args.heading) + '.';
      },
      readback(aircraft, args) {
        const direction = args.direction === 'left' ? 'Left heading '
          : args.direction === 'right' ? 'Right heading '
            : 'Heading ';
        return direction + spokenHeading(args.heading) + ', ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args) {
        aircraft.targetHeading = Geo.normalizeHeading(args.heading);
        aircraft.turnDirection = args.direction || null;
        // A vector takes the aircraft off any published path it was following.
        aircraft.waypoints = null;
        aircraft.waypointIndex = 0;
        if (aircraft.state === 'approach' || aircraft.state === 'goAround') {
          aircraft.state = 'cruise';
          aircraft.clearances.land = false;
        }
        return { ok: true };
      }
    },

    altitude: {
      id: 'altitude',
      label: 'Altitude',
      shorthand: ['CM', 'DM', 'ALT'],
      category: 'air',
      args: [{ name: 'altitude', type: 'altitude', options: altitudeOptions }],
      applies(aircraft) {
        return aircraft.domain === 'air' && aircraft.state !== 'approach';
      },
      format(aircraft, args) {
        const verb = args.altitude >= aircraft.altitudeFt ? 'climb and maintain ' : 'descend and maintain ';
        return callsignOf(aircraft) + ', ' + verb + spokenAltitude(args.altitude) + '.';
      },
      readback(aircraft, args) {
        const verb = args.altitude >= aircraft.altitudeFt ? 'Climb and maintain ' : 'Descend and maintain ';
        return verb + spokenAltitude(args.altitude) + ', ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args) {
        aircraft.targetAltitudeFt = Math.max(0, args.altitude);
        return { ok: true };
      }
    },

    clearedToLand: {
      id: 'clearedToLand',
      // Matters more than the ground instructions above: clearedToLand `applies` to any airborne
      // aircraft, so without this it would show up on an approach controller's command bar - a
      // clearance that position is never the one to issue.
      disciplines: ['tower'],
      label: 'Cleared to land',
      shorthand: ['CTL'],
      category: 'local',
      args: [{ name: 'runway', type: 'runway', options: runwayOptions, fallback: world => world.activeRunway }],
      applies(aircraft) {
        return aircraft.domain === 'air' && !aircraft.clearances.land;
      },
      format(aircraft, args, world) {
        return callsignOf(aircraft) + ', wind ' + spokenHeading(world.wind.directionDeg) +
          ' at ' + world.wind.speedKt + ', ' + spokenRunway(args.runway) + ', cleared to land.';
      },
      readback(aircraft, args) {
        return 'Cleared to land ' + spokenRunway(args.runway) + ', ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args, world) {
        const end = Airports.getRunwayEnd(world.airport, args.runway);
        if (!end) return { ok: false, reason: 'Unknown runway ' + args.runway };
        if (AtcSim.GroundTraffic && AtcSim.GroundTraffic.isRunwayClosed(world, args.runway)) {
          return { ok: false, reason: 'Runway ' + args.runway + ' is closed for inspection.' };
        }

        aircraft.assignedRunway = args.runway;
        aircraft.clearances.land = true;
        // Clearing an aircraft that had been vectored off puts it back on the approach.
        if (aircraft.state === 'cruise' || aircraft.state === 'goAround') {
          aircraft.state = 'approach';
          aircraft.waypoints = null;
          aircraft.waypointIndex = 0;
        }
        return { ok: true };
      }
    },

    handoff: {
      id: 'handoff',
      disciplines: ['tower'],
      label: 'Contact departure',
      shorthand: ['HO'],
      category: 'air',
      args: [],
      // Only a departure, only once it is far enough out to plausibly be leaving the area, and
      // only once - a second handoff of the same aircraft would just be noise.
      applies(aircraft, world) {
        if (aircraft.domain !== 'air' || aircraft.flight !== 'departure' || aircraft.handedOff) {
          return false;
        }
        const range = Geo.distance(0, 0, aircraft.x, aircraft.y);
        return range >= world.config.air.handoffCallRangeFt;
      },
      format(aircraft) { return callsignOf(aircraft) + ', contact departure, good day.'; },
      readback(aircraft) { return 'Contact departure, good day, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        aircraft.handedOff = true;
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' switched to departure control', {
          callsign: aircraft.callsign, event: 'handoff'
        });
        return { ok: true };
      }
    },

    goAround: {
      id: 'goAround',
      disciplines: ['tower'],
      label: 'Go around',
      shorthand: ['GA'],
      category: 'local',
      args: [],
      applies(aircraft) { return aircraft.state === 'approach'; },
      format(aircraft) { return callsignOf(aircraft) + ', go around.'; },
      readback(aircraft) { return 'Going around, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        aircraft.clearances.land = false;
        aircraft.state = 'goAround';
        aircraft.waypoints = AtcSim.Aircraft.buildGoAroundPattern(world, aircraft.assignedRunway);
        aircraft.waypointIndex = 0;
        aircraft.targetAltitudeFt = world.config.air.patternAltitudeFt;
        aircraft.targetSpeedKt = aircraft.type.climboutSpeedKt;
        return { ok: true };
      }
    },

    // Authentic Tower light-gun signal for NORDO (squawk 7600) aircraft:
    //   GREEN -> cleared to land (in air) / cleared for takeoff (at runway) / continue taxi
    //   RED   -> go around (in air) / stop & hold position (on ground)
    //   FLASH -> cleared to taxi to active runway
    lightGun: {
      id: 'lightGun',
      disciplines: ['tower'],
      label: 'Light gun',
      shorthand: ['LG'],
      category: 'local',
      args: [{
        name: 'signal',
        type: 'signal',
        options() {
          return [
            { value: 'GREEN', label: 'Steady Green' },
            { value: 'FLASH', label: 'Flash Green (Taxi)' },
            { value: 'RED', label: 'Steady Red (Stop/GA)' }
          ];
        }
      }],
      applies(aircraft) { return !!aircraft.nordo; },
      format(aircraft, args) {
        const names = { GREEN: 'steady green', RED: 'steady red', FLASH: 'flashing green' };
        return 'Tower light gun (' + (names[args.signal] || args.signal) + ') aimed at ' + callsignOf(aircraft) + '.';
      },
      readback(aircraft) {
        return callsignOf(aircraft) + ' rocks wings / flashes landing lights (acknowledged).';
      },
      apply(aircraft, args, world) {
        const runway = aircraft.assignedRunway || world.activeRunway;
        const end = Airports.getRunwayEnd(world.airport, runway);
        if (args.signal === 'GREEN') {
          if (aircraft.domain === 'air') {
            if (AtcSim.GroundTraffic && AtcSim.GroundTraffic.isRunwayClosed(world, runway)) {
              return { ok: false, reason: 'Runway ' + runway + ' is closed.' };
            }
            aircraft.assignedRunway = runway;
            aircraft.clearances.land = true;
            if (aircraft.state === 'cruise' || aircraft.state === 'goAround') {
              aircraft.state = 'approach';
              aircraft.waypoints = null;
              aircraft.waypointIndex = 0;
            }
            return { ok: true };
          }
          if (aircraft.state === 'holdingShort' || aircraft.state === 'lineUpWait' || aircraft.state === 'enteringRunway') {
            if (!end) return { ok: false, reason: 'No runway assigned' };
            if (aircraft.state === 'holdingShort') {
              if (!routeTo(aircraft, world, end.entryNode)) return { ok: false, reason: 'Cannot reach runway' };
              aircraft.state = 'enteringRunway';
            }
            aircraft.assignedRunway = runway;
            aircraft.clearances.takeoff = true;
            return { ok: true };
          }
          aircraft.holding = false;
          return { ok: true };
        }
        if (args.signal === 'FLASH') {
          if (aircraft.domain !== 'ground' || !end) return { ok: false, reason: 'Flashing green is for ground taxi.' };
          if (!routeTo(aircraft, world, end.holdShortNode)) return { ok: false, reason: 'No taxi route available' };
          aircraft.assignedRunway = runway;
          aircraft.state = 'taxiOut';
          return { ok: true };
        }
        if (args.signal === 'RED') {
          if (aircraft.domain === 'air') {
            aircraft.clearances.land = false;
            aircraft.state = 'goAround';
            aircraft.waypoints = AtcSim.Aircraft.buildGoAroundPattern(world, runway);
            aircraft.waypointIndex = 0;
            aircraft.targetAltitudeFt = world.config.air.patternAltitudeFt;
            aircraft.targetSpeedKt = aircraft.type.climboutSpeedKt;
            return { ok: true };
          }
          aircraft.holding = true;
          return { ok: true };
        }
        return { ok: false, reason: 'Unknown light gun signal ' + args.signal };
      }
    },

    // ---- Approach control ------------------------------------------------------------------
    //
    // flyHeading and altitude above are deliberately *not* scoped - a vector and a level are the
    // same instruction at any radar position, and the tower issues both too. Everything below is
    // approach-specific.

    speed: {
      id: 'speed',
      disciplines: ['tracon', 'enroute'],
      label: 'Speed',
      shorthand: ['SPD', 'SP'],
      category: 'air',
      args: [{ name: 'speed', type: 'speed', options: speedOptions }],
      applies(aircraft) { return aircraft.domain === 'air'; },
      format(aircraft, args) {
        return callsignOf(aircraft) + ', maintain ' + Types.spellDigits(String(args.speed)) + ' knots.';
      },
      readback(aircraft, args) {
        return Types.spellDigits(String(args.speed)) + ' knots, ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args, world) {
        const high = (world && world.discipline === 'enroute')
          ? 520 : aircraft.type.cruiseSpeedKt;
        aircraft.targetSpeedKt = Geo.clamp(
          args.speed, aircraft.type.approachSpeedKt - 20, high
        );
        return { ok: true };
      }
    },

    directTo: {
      id: 'directTo',
      disciplines: ['tracon', 'enroute'],
      label: 'Proceed direct',
      shorthand: ['DCT', 'D'],
      category: 'air',
      args: [{ name: 'fix', type: 'fix', options: fixOptions }],
      applies(aircraft, world) { return aircraft.domain === 'air' && !!(world && world.airspace); },
      format(aircraft, args) { return callsignOf(aircraft) + ', proceed direct ' + args.fix + '.'; },
      readback(aircraft, args) { return 'Direct ' + args.fix + ', ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        const fix = AtcSim.Airspace.getFix(world.airspace, args.fix);
        if (!fix) return { ok: false, reason: 'Unknown fix ' + args.fix + '.' };
        aircraft.waypoints = [fix];
        aircraft.waypointIndex = 0;
        aircraft.turnDirection = null;
        aircraft.targetHeading = Geo.bearing(aircraft.x, aircraft.y, fix.x, fix.y);
        return { ok: true };
      }
    },

    // Planning, not a path change - but the strip board and the sequence panel both sort on the
    // assigned runway, so telling an aircraft what to expect early is what makes the developing
    // landing order legible. That is mechanically useful, not flavour.
    expectRunway: {
      id: 'expectRunway',
      disciplines: ['tracon'],
      label: 'Expect runway',
      shorthand: ['EXR'],
      category: 'air',
      args: [{ name: 'runway', type: 'runway', options: approachRunwayOptions }],
      applies(aircraft) { return aircraft.domain === 'air' && aircraft.flight === 'arrival'; },
      format(aircraft, args) {
        return callsignOf(aircraft) + ', expect ' + spokenRunway(args.runway) + '.';
      },
      readback(aircraft, args) {
        return 'Expect ' + spokenRunway(args.runway) + ', ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args) {
        aircraft.assignedRunway = args.runway;
        return { ok: true };
      }
    },

    clearedApproach: {
      id: 'clearedApproach',
      disciplines: ['tracon'],
      label: 'Cleared approach',
      shorthand: ['CA', 'APR'],
      category: 'air',
      args: [{ name: 'runway', type: 'runway', options: approachRunwayOptions }],
      applies(aircraft, world) {
        return aircraft.domain === 'air' && aircraft.flight === 'arrival'
          && aircraft.state !== 'finalApproach' && !!(world && world.airspace);
      },
      format(aircraft, args) {
        return callsignOf(aircraft) + ', cleared ILS ' + spokenRunway(args.runway) + ' approach.';
      },
      readback(aircraft, args) {
        return 'Cleared ILS ' + spokenRunway(args.runway) + ' approach, ' + callsignOf(aircraft) + '.';
      },
      apply(aircraft, args, world) {
        let targetAirport = aircraft.assignedAirport || (world && world.airport && world.airport.id);
        let end = world.runwayEndFor(args.runway, targetAirport);
        if (!end && world.airspace && AtcSim.Airspace) {
          const byId = AtcSim.Airspace.index(world.airspace).airportsById;
          Object.keys(byId).some(airportId => {
            const candidate = AtcSim.Airspace.getRunwayEnd(world.airspace, airportId, args.runway);
            if (candidate) {
              end = candidate;
              targetAirport = airportId;
              return true;
            }
            return false;
          });
        }
        if (!end) return { ok: false, reason: 'Runway ' + args.runway + ' is not in this sector.' };

        aircraft.assignedAirport = targetAirport;
        aircraft.assignedRunway = args.runway;
        aircraft.clearances.approach = true;
        aircraft.state = 'finalApproach';
        aircraft.turnDirection = null;
        aircraft.waypoints = AtcSim.Aircraft.buildInterceptPath(world, end, aircraft);
        aircraft.waypointIndex = 0;
        return { ok: true };
      }
    },

    holdAtFix: {
      id: 'holdAtFix',
      disciplines: ['tracon', 'enroute'],
      label: 'Hold at fix',
      shorthand: ['HLD'],
      category: 'air',
      args: [{ name: 'fix', type: 'fix', options: fixOptions }],
      applies(aircraft, world) {
        return aircraft.domain === 'air' && aircraft.state !== 'holding' && !!(world && world.airspace);
      },
      format(aircraft, args) {
        return callsignOf(aircraft) + ', hold at ' + args.fix + ' as published, expect further clearance shortly.';
      },
      readback(aircraft, args) { return 'Hold at ' + args.fix + ', ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        const fix = AtcSim.Airspace.getFix(world.airspace, args.fix);
        if (!fix) return { ok: false, reason: 'Unknown fix ' + args.fix + '.' };
        aircraft.clearances.approach = false;
        aircraft.holdFix = { x: fix.x, y: fix.y, name: fix.id };
        aircraft.state = 'holding';
        aircraft.waypoints = null;
        aircraft.waypointIndex = 0;
        return { ok: true };
      }
    },

    handoffTower: {
      id: 'handoffTower',
      disciplines: ['tracon'],
      label: 'Contact tower',
      shorthand: ['HT'],
      category: 'air',
      args: [],
      // Only once the aircraft is actually established on the approach - switching an arrival to
      // the tower before that is exactly the mistake this position exists to not make.
      applies(aircraft) {
        return aircraft.state === 'finalApproach' && !aircraft.handedOff;
      },
      format(aircraft) { return callsignOf(aircraft) + ', contact tower, good day.'; },
      readback(aircraft) { return 'Tower, good day, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        aircraft.handedOff = true;
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' switched to tower', {
          callsign: aircraft.callsign, event: 'handoffAcknowledged'
        });
        return { ok: true };
      }
    },

    handoffCenter: {
      id: 'handoffCenter',
      disciplines: ['tracon'],
      label: 'Contact center',
      shorthand: ['HC'],
      category: 'air',
      args: [],
      applies(aircraft, world) {
        if (aircraft.domain !== 'air' || aircraft.flight !== 'departure' || aircraft.handedOff) {
          return false;
        }
        return Geo.distance(0, 0, aircraft.x, aircraft.y) >= world.config.air.handoffCallRangeFt;
      },
      format(aircraft) { return callsignOf(aircraft) + ', contact center, good day.'; },
      readback(aircraft) { return 'Center, good day, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        aircraft.handedOff = true;
        // Same event name the tower's own handoff logs, so evaluation.js's handoffsCompleted
        // counts both with no scoring change at all.
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' switched to center', {
          callsign: aircraft.callsign, event: 'handoff'
        });
        return { ok: true };
      }
    },

    // ---- En Route (Center) -----------------------------------------------------------------

    acceptHandoff: {
      id: 'acceptHandoff',
      disciplines: ['enroute'],
      label: 'Accept handoff',
      shorthand: ['ACP'],
      category: 'air',
      args: [],
      applies(aircraft) { return aircraft.domain === 'air' && aircraft.handoffState === 'inbound'; },
      format(aircraft) { return callsignOf(aircraft) + ', Ridgeport Center, radar contact.'; },
      readback(aircraft) { return 'Ridgeport Center, roger, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        aircraft.handoffState = 'accepted';
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' accepted into sector (radar contact)', {
          callsign: aircraft.callsign, event: 'handoffAccepted'
        });
        return { ok: true };
      }
    },

    handoffSector: {
      id: 'handoffSector',
      disciplines: ['enroute'],
      label: 'Handoff next sector',
      shorthand: ['HOF'],
      category: 'air',
      args: [],
      applies(aircraft) {
        return aircraft.domain === 'air' && aircraft.handoffState === 'accepted' && !aircraft.handedOff;
      },
      format(aircraft) { return callsignOf(aircraft) + ', contact next Center sector, good day.'; },
      readback(aircraft) { return 'Switching to next sector, good day, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        aircraft.handedOff = true;
        aircraft.handoffState = 'outbound';
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' handed off to adjacent Center sector', {
          callsign: aircraft.callsign, event: 'handoff'
        });
        return { ok: true };
      }
    },

    approveRequest: {
      id: 'approveRequest',
      disciplines: ['enroute'],
      label: 'Approve request',
      shorthand: ['APP'],
      category: 'air',
      args: [],
      applies(aircraft) { return aircraft.domain === 'air' && !!aircraft.pendingRequest; },
      format(aircraft) {
        const req = aircraft.pendingRequest;
        if (req && req.kind === 'altitude') {
          return callsignOf(aircraft) + ', request approved, climb/descend FL' + Math.round(req.altitudeFt / 100) + '.';
        }
        if (req && req.kind === 'direct') {
          return callsignOf(aircraft) + ', request approved, proceed direct ' + req.fix + '.';
        }
        return callsignOf(aircraft) + ', request approved.';
      },
      readback(aircraft) { return 'Request approved, thank you, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        const req = aircraft.pendingRequest;
        if (!req) return { ok: false, reason: 'No pending pilot request.' };
        if (req.kind === 'altitude' && req.altitudeFt) {
          aircraft.targetAltitudeFt = req.altitudeFt;
        } else if (req.kind === 'direct' && req.fix && world.airspace) {
          const fix = AtcSim.Airspace.getFix(world.airspace, req.fix);
          if (fix) {
            aircraft.waypoints = [fix];
            aircraft.waypointIndex = 0;
            aircraft.targetHeading = Geo.bearing(aircraft.x, aircraft.y, fix.x, fix.y);
          }
        }
        aircraft.pendingRequest = null;
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' pilot request approved', {
          callsign: aircraft.callsign, event: 'requestApproved', kind: req.kind
        });
        return { ok: true };
      }
    },

    denyRequest: {
      id: 'denyRequest',
      disciplines: ['enroute'],
      label: 'Unable request',
      shorthand: ['UNB'],
      category: 'air',
      args: [],
      applies(aircraft) { return aircraft.domain === 'air' && !!aircraft.pendingRequest; },
      format(aircraft) { return callsignOf(aircraft) + ', unable request due traffic.'; },
      readback(aircraft) { return 'Roger, maintaining as cleared, ' + callsignOf(aircraft) + '.'; },
      apply(aircraft, args, world) {
        if (!aircraft.pendingRequest) return { ok: false, reason: 'No pending pilot request.' };
        aircraft.pendingRequest = null;
        world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' pilot request denied (traffic)', {
          callsign: aircraft.callsign, event: 'requestDenied'
        });
        return { ok: true };
      }
    }
  };

  // Which disciplines an instruction belongs to. Absent means all of them.
  //
  // A *position* question, not an aircraft-state question - which is why applies() is the wrong
  // place for it. "Cleared to land" is perfectly legal for an airborne aircraft and always the
  // wrong thing for an approach controller to say.
  //
  // No world means no position context - so nothing is filtered. That keeps "list every
  // instruction in the game" a thing callers can still ask for (the help panel does exactly that
  // before a shift is running), and means the filter can only ever narrow a list that was
  // explicitly asked for in the context of a position.
  function inDiscipline(instruction, world) {
    if (!instruction.disciplines || !world || !world.discipline) return true;
    return instruction.disciplines.indexOf(world.discipline) !== -1;
  }

  function get(instructionId) {
    return INSTRUCTIONS[instructionId] || null;
  }

  function list() {
    return Object.keys(INSTRUCTIONS).map(id => INSTRUCTIONS[id]);
  }

  // Everything the given aircraft could legally be told right now. Drives the command bar, and
  // later the Academy's "what should I say here" prompting.
  function applicableTo(aircraft, world) {
    if (!aircraft) return [];
    return list().filter(instruction => {
      if (!inDiscipline(instruction, world)) return false;
      try {
        return instruction.applies(aircraft, world);
      } catch (error) {
        console.error('❌ ATC Sim: applicability check failed for ' + instruction.id, error);
        return false;
      }
    });
  }

  // Fills in any argument the caller left out, using the instruction's fallback or the first
  // offered option. Buttons rely on this so a one-tap instruction still produces valid args.
  function resolveArgs(instruction, aircraft, world, args) {
    const resolved = Object.assign({}, args);
    (instruction.args || []).forEach(spec => {
      if (resolved[spec.name] !== undefined && resolved[spec.name] !== null) return;
      if (spec.fallback) {
        resolved[spec.name] = spec.fallback(world, aircraft);
        return;
      }
      const options = spec.options ? spec.options(aircraft, world) : [];
      if (options.length > 0) resolved[spec.name] = options[0].value;
    });
    return resolved;
  }

  AtcSim.Vocabulary = {
    INSTRUCTIONS,
    get,
    list,
    inDiscipline,
    applicableTo,
    resolveArgs,
    routeTo,
    spokenRunway,
    spokenAltitude,
    spokenHeading
  };
})(typeof window !== 'undefined' ? window : globalThis);
