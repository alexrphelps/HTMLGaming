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

  function altitudeOptions() {
    return [2000, 3000, 5000, 7000].map(value => ({
      value,
      label: String(value / 1000) + ',000'
    }));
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
        if (!routeTo(aircraft, world, end.entryNode)) return { ok: false, reason: 'Cannot reach the runway' };
        aircraft.assignedRunway = runway;
        aircraft.clearances.lineUp = true;
        aircraft.state = 'enteringRunway';
        return { ok: true };
      }
    },

    clearedForTakeoff: {
      id: 'clearedForTakeoff',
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
    }
  };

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
    applicableTo,
    resolveArgs,
    routeTo,
    spokenRunway,
    spokenAltitude,
    spokenHeading
  };
})(typeof window !== 'undefined' ? window : globalThis);
