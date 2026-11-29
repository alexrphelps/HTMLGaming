const { loadRuntime } = require('../helpers/atcSimRuntime');

// data/airspace.js: the radar sector's data layer. Mostly consistency guards - an airspace is
// static data, so what can go wrong with it is a fix that points at nothing, a runway whose
// geometry disagrees with its own declared heading, or a boundary that does not contain what it
// is supposed to.
//
// The frame-drift guard is the important one. airports.js coordinates are airport-local and
// airspace.js coordinates are airspace-local; the two coincide for exactly one airport (the
// airspace's reference airport) and nothing translates between them automatically. If that one
// agreement ever silently breaks, every approach at Ridgeport quietly aims at the wrong place.

function sector(AtcSim) {
  return AtcSim.Airspace.get('RAP');
}

describe('ATC Sim airspace - structure', () => {
  test('get() resolves the registered airspace and rejects an unknown id', () => {
    const AtcSim = loadRuntime();
    expect(sector(AtcSim).id).toBe('RAP');
    expect(AtcSim.Airspace.get('NOPE')).toBeNull();
  });

  test('fix ids are unique across declared fixes and derived finals', () => {
    const AtcSim = loadRuntime();
    const ids = AtcSim.Airspace.fixIds(sector(AtcSim));
    expect(ids.length).toBe(new Set(ids).size);
  });

  test('every route names fixes that actually exist', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);
    airspace.routes.forEach(route => {
      expect(route.fixes.length).toBeGreaterThan(0);
      route.fixes.forEach(fixId => {
        expect(AtcSim.Airspace.getFix(airspace, fixId)).not.toBeNull();
      });
    });
  });

  test('every gate carries a kind and an entry altitude', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);
    const gates = AtcSim.Airspace.fixesOfKind(airspace, 'arrivalGate')
      .concat(AtcSim.Airspace.fixesOfKind(airspace, 'departureGate'));

    expect(gates.length).toBeGreaterThanOrEqual(8);
    gates.forEach(gate => {
      expect(typeof gate.altitudeFt).toBe('number');
      expect(gate.altitudeFt).toBeGreaterThan(0);
    });
  });

  test('every arrival route starts at an arrival gate, every departure route ends at one', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);

    AtcSim.Airspace.routesOfKind(airspace, 'arrival').forEach(route => {
      expect(AtcSim.Airspace.getFix(airspace, route.fixes[0]).kind).toBe('arrivalGate');
    });
    AtcSim.Airspace.routesOfKind(airspace, 'departure').forEach(route => {
      const last = route.fixes[route.fixes.length - 1];
      expect(AtcSim.Airspace.getFix(airspace, last).kind).toBe('departureGate');
    });
  });
});

describe('ATC Sim airspace - geometry', () => {
  test('the reference airport carries exactly the geometry airports.js already has', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);

    AtcSim.Airports.RIDGEPORT.runways[0].ends.forEach(expected => {
      const actual = AtcSim.Airspace.getRunwayEnd(airspace, 'RDG', expected.id);
      expect(actual).not.toBeNull();
      expect(actual.heading).toBe(expected.heading);
      expect(actual.threshold.x).toBeCloseTo(expected.threshold.x, 6);
      expect(actual.threshold.y).toBeCloseTo(expected.threshold.y, 6);
    });
  });

  test('a satellite runway is centred on its ARP and matches its declared headings', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);

    ['CDR', 'MVL'].forEach(airportId => {
      const entry = AtcSim.Airspace.getAirport(airspace, airportId);
      entry.runways.forEach(runway => {
        const first = runway.ends[0];
        const second = runway.ends[1];

        // The bearing from one threshold to the other must be that end's own declared heading -
        // the same cross-check AtcSim.static.test.js already makes for airports.js.
        const bearing = AtcSim.Geo.bearing(
          first.threshold.x, first.threshold.y, second.threshold.x, second.threshold.y
        );
        expect(Math.abs(AtcSim.Geo.turnDelta(bearing, first.heading))).toBeLessThan(0.5);

        // And they are the declared length apart, centred on the field.
        const span = AtcSim.Geo.distance(
          first.threshold.x, first.threshold.y, second.threshold.x, second.threshold.y
        );
        expect(span).toBeCloseTo(runway.lengthFt, 3);

        const midX = (first.threshold.x + second.threshold.x) / 2;
        const midY = (first.threshold.y + second.threshold.y) / 2;
        expect(midX).toBeCloseTo(entry.x, 3);
        expect(midY).toBeCloseTo(entry.y, 3);
      });
    });
  });

  test('a derived final sits its declared distance off the threshold, on course', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);

    AtcSim.Airspace.index(airspace).finals.forEach(final => {
      const end = AtcSim.Airspace.getRunwayEnd(airspace, final.airport, final.runway);
      const offset = AtcSim.Geo.trackOffset(
        end.threshold.x, end.threshold.y, end.heading, final.x, final.y
      );
      // Short of the threshold by exactly the declared distance, and on the centreline.
      expect(-offset.along).toBeCloseTo(AtcSim.Geo.nmToFt(final.distanceNm), 3);
      expect(Math.abs(offset.cross)).toBeLessThan(1);
    });
  });

  test('getApproach finds the final serving a runway', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);
    expect(AtcSim.Airspace.getApproach(airspace, 'RDG', '09').id).toBe('ROSLY');
    expect(AtcSim.Airspace.getApproach(airspace, 'RDG', '18')).toBeNull();
  });
});

describe('ATC Sim airspace - contains()', () => {
  test('every airport in the sector is inside it', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);
    airspace.airports.forEach(entry => {
      expect(AtcSim.Airspace.contains(airspace, entry.x, entry.y, 3000)).toBe(true);
    });
  });

  test('every gate is inside the boundary it sits on', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);
    airspace.fixes.forEach(fix => {
      expect(AtcSim.Airspace.contains(airspace, fix.x, fix.y, fix.altitudeFt || 5000)).toBe(true);
    });
  });

  test('30nm out on any of four radials is outside', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);
    const far = AtcSim.Geo.nmToFt(30);

    [[far, 0], [-far, 0], [0, far], [0, -far]].forEach(([x, y]) => {
      expect(AtcSim.Airspace.contains(airspace, x, y, 5000)).toBe(false);
    });
  });

  test('above the ceiling is outside, however central', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);
    expect(AtcSim.Airspace.contains(airspace, 0, 0, airspace.ceilingFt + 1000)).toBe(false);
    expect(AtcSim.Airspace.contains(airspace, 0, 0, airspace.ceilingFt - 1000)).toBe(true);
  });

  test('nearestGate picks the closest departure gate', () => {
    const AtcSim = loadRuntime();
    const airspace = sector(AtcSim);
    // North of the field, so the northern departure gate.
    const gate = AtcSim.Airspace.nearestGate(airspace, 0, AtcSim.Geo.nmToFt(10), 'departureGate');
    expect(gate.id).toBe('RIDGE');
  });
});
