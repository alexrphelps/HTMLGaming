(function initAtcSimAirspace(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Airports = AtcSim.Airports;

  // Airspace: the data a radar position works in, as opposed to the ground surface
  // data/airports.js already describes. Named fixes, arrival/departure gates on the sector
  // boundary, the boundary itself, feeder routes, and the airports the sector contains.
  //
  // ---- The coordinate-origin rule (read this before adding an airspace) -------------------
  //
  // data/airports.js coordinates are AIRPORT-LOCAL: the origin is that airport's own reference
  // point. Coordinates in this file are AIRSPACE-LOCAL: the origin is the airspace's *reference
  // airport's* reference point. Both are the same frame otherwise - feet, x east, y north,
  // headings clockwise from north, exactly as core/geo.js defines it.
  //
  // Ridgeport Approach's reference airport is RDG, so RDG's two frames coincide - and only
  // RDG's do. Nothing here translates between frames automatically. A satellite field declares
  // its runway geometry directly in the airspace frame (built from its ARP offset by
  // buildSatelliteRunway below); a satellite's data/airports.js nodes and thresholds are never
  // read by any TRACON code path. So Cedar Fork exists twice, in two frames at two levels of
  // detail: as a full taxiway graph for the tower that works it, and as an ARP and a runway pair
  // for the approach controller who only ever sees it from ten miles up. That is correct, not a
  // duplication bug - an approach position does not model taxiways.
  //
  // The one place the two frames must agree is the reference airport itself, and
  // AtcSim.airspace.test.js asserts RDG's runway ends here equal Airports.RIDGEPORT's exactly so
  // that agreement cannot silently drift.
  //
  // Consequences worth knowing: world.airport still resolves to the reference airport, so
  // Vocabulary's runway options, world.runwayOccupants and Airports.getRunwayEnd all keep working
  // untouched. sim/world.js's runwayEndFor() is the seam that sends satellite lookups here
  // instead.

  function nm(value) { return Geo.nmToFt(value); }

  // 'enroute'    - an interior fix, useful as a vector target
  // 'arrivalGate'/'departureGate' - on the boundary, where traffic enters and leaves the sector
  // 'final'      - derived from a runway by buildFinal below, never declared by hand
  function fix(id, eastNm, northNm, options) {
    const settings = options || {};
    return {
      id,
      x: nm(eastNm),
      y: nm(northNm),
      altitudeFt: settings.altitudeFt === undefined ? null : settings.altitudeFt,
      kind: settings.kind || 'enroute'
    };
  }

  // A satellite's runway, in the airspace frame. The runway is centred on the declared ARP - the
  // same relationship the reference airport's own record has - so each end's threshold is half
  // the length back along its own heading.
  function buildSatelliteRunway(airportEntry, declared) {
    const ends = declared.headings.map((heading, position) => {
      const threshold = Geo.fromTrackOffset(
        airportEntry.x, airportEntry.y, heading, -declared.lengthFt / 2, 0
      );
      return {
        id: String(declared.id).split('/')[position],
        heading,
        threshold: { x: threshold.x, y: threshold.y }
      };
    });
    ends[0].opposite = ends[1].id;
    ends[1].opposite = ends[0].id;

    const runway = {
      id: declared.id,
      lengthFt: declared.lengthFt,
      widthFt: declared.widthFt || 100,
      ends
    };
    ends.forEach(end => { end.runway = runway; });
    return runway;
  }

  // A final approach fix, derived from the runway it serves rather than declared alongside it -
  // so it can never drift from the threshold it is supposed to sit a given distance off the end
  // of, however the runway's own geometry is later edited.
  function buildFinal(declared, end) {
    const point = Geo.fromTrackOffset(
      end.threshold.x, end.threshold.y, end.heading, -nm(declared.distanceNm), 0
    );
    return {
      id: declared.id,
      airport: declared.airport,
      runway: declared.runway,
      distanceNm: declared.distanceNm,
      x: point.x,
      y: point.y,
      altitudeFt: declared.altitudeFt,
      kind: 'final'
    };
  }

  // ---- Ridgeport Approach ------------------------------------------------------------------
  //
  // Four arrival gates and four departure gates spread around the boundary, so the merge puzzle
  // (design doc S5.2's signature mechanic) has real geometry to it: two streams that converge
  // from opposite sides need genuinely different handling from two that arrive off the same
  // quadrant. Each arrival gate feeds an interior fix roughly on the downwind, which is where the
  // streams start competing for the same piece of sky.
  //
  // Sector is an octagon about 44nm across, comfortably inside the 320,000ft (~53nm) view width
  // the tracon config profile sets, so the boundary is always visible on the scope at zoom 1.

  const RIDGEPORT_APPROACH = {
    id: 'RAP',
    name: 'Ridgeport Approach',
    referenceAirport: 'RDG',
    ceilingFt: 15000,
    floorFt: 0,

    boundary: [
      { x: nm(22), y: nm(9) },
      { x: nm(9), y: nm(22) },
      { x: nm(-9), y: nm(22) },
      { x: nm(-22), y: nm(9) },
      { x: nm(-22), y: nm(-9) },
      { x: nm(-9), y: nm(-22) },
      { x: nm(9), y: nm(-22) },
      { x: nm(22), y: nm(-9) }
    ],

    fixes: [
      // Arrival gates, one per quadrant.
      fix('BRAMR', 16, 14, { altitudeFt: 11000, kind: 'arrivalGate' }),
      fix('TILDN', -14, 15, { altitudeFt: 11000, kind: 'arrivalGate' }),
      fix('DUNEL', -15, -13, { altitudeFt: 11000, kind: 'arrivalGate' }),
      fix('OSPRY', 17, -12, { altitudeFt: 11000, kind: 'arrivalGate' }),
      // Interior feeder fixes - where the streams are handed the downwind and start to merge.
      fix('KELSO', 7, 9, { altitudeFt: 7000 }),
      fix('MARSH', -8, -8, { altitudeFt: 7000 }),
      fix('ARBOR', -9, 8, { altitudeFt: 7000 }),
      fix('SIENA', 9, -8, { altitudeFt: 7000 }),
      // Departure gates.
      fix('RIDGE', 2, 20, { altitudeFt: 11000, kind: 'departureGate' }),
      fix('HOLLO', 2, -20, { altitudeFt: 11000, kind: 'departureGate' }),
      fix('VECTR', 21, 3, { altitudeFt: 11000, kind: 'departureGate' }),
      fix('WESTN', -21, 3, { altitudeFt: 11000, kind: 'departureGate' })
    ],

    finals: [
      { id: 'ROSLY', airport: 'RDG', runway: '09', distanceNm: 8, altitudeFt: 2500 },
      { id: 'TAMBR', airport: 'RDG', runway: '27', distanceNm: 8, altitudeFt: 2500 },
      { id: 'CEDRA', airport: 'CDR', runway: '05', distanceNm: 6, altitudeFt: 3400 },
      { id: 'MILVA', airport: 'MVL', runway: '18', distanceNm: 6, altitudeFt: 3000 }
    ],

    airports: [
      // `fromAirports` copies the runway geometry straight out of data/airports.js. Only legal
      // for the reference airport, whose two frames coincide - see the origin rule above.
      {
        id: 'RDG', icao: 'KRDG', name: 'Ridgeport Regional',
        x: 0, y: 0, elevationFt: 420, primary: true, fromAirports: 'RDG'
      },
      {
        id: 'CDR', icao: 'KCDR', name: 'Cedar Fork Muni',
        x: nm(12), y: nm(-9), elevationFt: 980,
        runways: [{ id: '05/23', lengthFt: 3800, widthFt: 100, headings: [50, 230] }]
      },
      {
        id: 'MVL', icao: 'KMVL', name: 'Millvale Field',
        x: nm(-14), y: nm(8), elevationFt: 610,
        runways: [{ id: '18/36', lengthFt: 3100, widthFt: 75, headings: [180, 360] }]
      }
    ],

    // Feeder routes. One data source for three consumers: the scope's video map, the option list
    // the `direct` instruction offers, and the initial waypoint chain a boundary spawn follows
    // until the player vectors it off - so an aircraft nobody has spoken to yet is still going
    // somewhere sensible.
    routes: [
      { id: 'BRAMR1', kind: 'arrival', fixes: ['BRAMR', 'KELSO'] },
      { id: 'TILDN1', kind: 'arrival', fixes: ['TILDN', 'ARBOR'] },
      { id: 'DUNEL1', kind: 'arrival', fixes: ['DUNEL', 'MARSH'] },
      { id: 'OSPRY1', kind: 'arrival', fixes: ['OSPRY', 'SIENA'] },
      { id: 'RIDGE2', kind: 'departure', fixes: ['RIDGE'] },
      { id: 'HOLLO2', kind: 'departure', fixes: ['HOLLO'] },
      { id: 'VECTR2', kind: 'departure', fixes: ['VECTR'] },
      { id: 'WESTN2', kind: 'departure', fixes: ['WESTN'] }
    ]
  };

  // ---- Ridgeport Center (ZRG) — High-Altitude En Route Sector -----------------------------
  //
  // 180nm x 150nm high-altitude Center sector (FL180-FL450) overlying Ridgeport Approach,
  // with transcontinental jetways, crossing corridors, and MOA/weather reroute space.
  const RIDGEPORT_CENTER = {
    id: 'ZRG',
    name: 'Ridgeport Center',
    referenceAirport: 'RDG',
    ceilingFt: 45000,
    floorFt: 18000,

    boundary: [
      { x: nm(88), y: nm(38) },
      { x: nm(40), y: nm(74) },
      { x: nm(-40), y: nm(74) },
      { x: nm(-88), y: nm(38) },
      { x: nm(-88), y: nm(-38) },
      { x: nm(-40), y: nm(-74) },
      { x: nm(40), y: nm(-74) },
      { x: nm(88), y: nm(-38) }
    ],

    fixes: [
      // Sector boundary gates
      fix('WSTGT', -82, 6, { altitudeFt: 34000, kind: 'arrivalGate' }),
      fix('ESTGT', 82, 6, { altitudeFt: 35000, kind: 'arrivalGate' }),
      fix('NRTGT', -4, 70, { altitudeFt: 36000, kind: 'arrivalGate' }),
      fix('STHGT', 4, -70, { altitudeFt: 33000, kind: 'arrivalGate' }),
      fix('NWKRN', -66, 52, { altitudeFt: 32000, kind: 'arrivalGate' }),
      fix('SEKRN', 66, -52, { altitudeFt: 37000, kind: 'arrivalGate' }),
      // Interior high-altitude VOR / RNAV crossing intersections
      fix('KRYST', -28, 12, { altitudeFt: 34000 }),
      fix('VORTX', 0, 2, { altitudeFt: 34000 }),
      fix('MONRO', 30, -8, { altitudeFt: 34000 }),
      fix('ALDER', 6, 34, { altitudeFt: 34000 }),
      fix('BRCKS', -12, -32, { altitudeFt: 34000 }),
      // Descent gate into Ridgeport Approach (TRACON)
      fix('RAPGT', 18, 14, { altitudeFt: 20000, kind: 'departureGate' })
    ],

    finals: [],

    airports: [
      {
        id: 'RDG', icao: 'KRDG', name: 'Ridgeport Regional',
        x: 0, y: 0, elevationFt: 420, primary: true, fromAirports: 'RDG'
      }
    ],

    routes: [
      { id: 'J42E', kind: 'enroute', fixes: ['WSTGT', 'KRYST', 'VORTX', 'ESTGT'] },
      { id: 'J42W', kind: 'enroute', fixes: ['ESTGT', 'MONRO', 'VORTX', 'WSTGT'] },
      { id: 'J88N', kind: 'enroute', fixes: ['STHGT', 'BRCKS', 'VORTX', 'ALDER', 'NRTGT'] },
      { id: 'J88S', kind: 'enroute', fixes: ['NRTGT', 'ALDER', 'VORTX', 'BRCKS', 'STHGT'] },
      { id: 'Q110SE', kind: 'enroute', fixes: ['NWKRN', 'KRYST', 'VORTX', 'MONRO', 'SEKRN'] },
      { id: 'Q110NW', kind: 'enroute', fixes: ['SEKRN', 'MONRO', 'VORTX', 'KRYST', 'NWKRN'] },
      { id: 'RDGARR', kind: 'arrival', fixes: ['WSTGT', 'KRYST', 'RAPGT'] }
    ]
  };

  const AIRSPACES = { RAP: RIDGEPORT_APPROACH, ZRG: RIDGEPORT_CENTER };

  // ---- Derived lookups ---------------------------------------------------------------------

  // Airspaces are static data, so the derived lookups are built once and cached on the object -
  // exactly the shape data/airports.js's index() uses.
  function index(airspace) {
    if (airspace._index) return airspace._index;

    const airportsById = {};
    const endsById = {};       // 'CDR/05' -> end
    const fixesById = {};
    const routesById = {};

    airspace.airports.forEach(entry => {
      const resolved = Object.assign({}, entry);
      if (entry.fromAirports) {
        // The reference airport keeps the geometry it already has; a copy so nothing here can
        // mutate the shared Airports record.
        const source = Airports.get(entry.fromAirports);
        resolved.runways = source.runways;
      } else {
        resolved.runways = entry.runways.map(declared => buildSatelliteRunway(entry, declared));
      }
      resolved.runways.forEach(runway => {
        runway.ends.forEach(end => {
          endsById[entry.id + '/' + end.id] = Object.assign({ runway }, end);
        });
      });
      airportsById[entry.id] = resolved;
    });

    airspace.fixes.forEach(item => { fixesById[item.id] = item; });

    // Finals are resolved after the airports, since each one is derived from a runway end.
    const finals = airspace.finals.map(declared => {
      const end = endsById[declared.airport + '/' + declared.runway];
      return end ? buildFinal(declared, end) : null;
    }).filter(Boolean);
    finals.forEach(item => { fixesById[item.id] = item; });

    airspace.routes.forEach(route => { routesById[route.id] = route; });

    airspace._index = { airportsById, endsById, fixesById, routesById, finals };
    return airspace._index;
  }

  function get(airspaceId) {
    const airspace = AIRSPACES[String(airspaceId || '').toUpperCase()] || null;
    if (airspace) index(airspace);
    return airspace;
  }

  function getFix(airspace, fixId) {
    if (!airspace) return null;
    return index(airspace).fixesById[String(fixId || '').toUpperCase()] || null;
  }

  // Declaration order, deliberately not Object.keys - same reasoning as Airports.runwayEndIds.
  function fixIds(airspace) {
    if (!airspace) return [];
    const ids = airspace.fixes.map(item => item.id);
    return ids.concat(index(airspace).finals.map(item => item.id));
  }

  function fixesOfKind(airspace, kind) {
    if (!airspace) return [];
    const all = airspace.fixes.concat(index(airspace).finals);
    return all.filter(item => item.kind === kind);
  }

  function getAirport(airspace, airportId) {
    if (!airspace) return null;
    return index(airspace).airportsById[String(airportId || '').toUpperCase()] || null;
  }

  // Shaped exactly like Airports.getRunwayEnd's return (id/heading/threshold plus a `runway`
  // back-reference), so sim/aircraft.js cannot tell which one it is holding.
  function getRunwayEnd(airspace, airportId, runwayId) {
    if (!airspace) return null;
    return index(airspace).endsById[airportId + '/' + String(runwayId)] || null;
  }

  // The approach a runway is served by, if one is defined.
  function getApproach(airspace, airportId, runwayId) {
    if (!airspace) return null;
    return index(airspace).finals
      .find(item => item.airport === airportId && item.runway === String(runwayId)) || null;
  }

  function getRoute(airspace, routeId) {
    if (!airspace) return null;
    return index(airspace).routesById[String(routeId || '').toUpperCase()] || null;
  }

  function routesOfKind(airspace, kind) {
    if (!airspace) return [];
    return airspace.routes.filter(route => route.kind === kind);
  }

  // Ray-cast point-in-polygon against the boundary, plus the ceiling. Used by sim/world.js's
  // TRACON sectorExit to decide when an aircraft has left the sector.
  function contains(airspace, x, y, altitudeFt) {
    if (!airspace) return false;
    if (altitudeFt !== undefined && altitudeFt !== null && altitudeFt > airspace.ceilingFt) return false;

    const points = airspace.boundary;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const a = points[i];
      const b = points[j];
      const straddles = (a.y > y) !== (b.y > y);
      if (straddles && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  function nearestGate(airspace, x, y, kind) {
    const gates = fixesOfKind(airspace, kind || 'departureGate');
    let best = null;
    let bestDistance = Infinity;
    gates.forEach(gate => {
      const distance = Geo.distance(x, y, gate.x, gate.y);
      if (distance < bestDistance) { best = gate; bestDistance = distance; }
    });
    return best;
  }

  AtcSim.Airspace = {
    AIRSPACES,
    RIDGEPORT_APPROACH,
    RIDGEPORT_CENTER,
    get,
    index,
    getFix,
    fixIds,
    fixesOfKind,
    getAirport,
    getRunwayEnd,
    getApproach,
    getRoute,
    routesOfKind,
    contains,
    nearestGate
  };
})(typeof window !== 'undefined' ? window : globalThis);
