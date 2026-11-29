(function initAtcSimAirports(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Ridgeport Regional (RDG) - the Tower discipline's field.
  //
  // Section 11 of the design doc asks for one small, simple airport, and suggests (as a
  // nice-to-have) that all three disciplines share a geographic region. This is the anchor for
  // that: later phases add the Ridgeport TRACON around this field and a Center sector above it,
  // so a player's whole career happens in one metro area.
  //
  // Layout: a single east/west runway with a full-length parallel taxiway to the south, three
  // connectors, and a four-gate ramp reached by taxiway Bravo.
  //
  //        THR09                                                         THR27
  //          |------------------ RUNWAY 09/27 (6000ft) --------------------|
  //          R1 --------------- R2 ------------------------------- R3        (runway nodes)
  //          |                  |                                  |
  //          H1                 H2                                 H3        (hold short)
  //          |                  |                                  |
  //  A_W --- A1 ----- B_A ----- A2 ------------------------------- A3 --- A_E  (taxiway Alpha)
  //                    |
  //                   B_R                                                    (taxiway Bravo)
  //                    |
  //                  RAMP
  //             /    /   \    \
  //           G1   G2     G3   G4                                            (gates)
  //
  // Ground movement is routed by breadth-first search over this graph, so adding a taxiway later
  // means adding nodes and edges here and nothing else.

  function node(id, x, y, kind, label, taxiway) {
    return { id, x, y, kind, label: label || id, taxiway: taxiway || null };
  }

  const RIDGEPORT_NODES = [
    // Runway centreline nodes, at the three connector intersections.
    node('R1', -2900, 0, 'runway', 'Runway 09/27'),
    node('R2', -500, 0, 'runway', 'Runway 09/27'),
    node('R3', 2900, 0, 'runway', 'Runway 09/27'),

    // Hold-short positions - where an aircraft stops without a runway clearance.
    node('H1', -2900, -300, 'holdShort', 'A1 hold short 09', 'A'),
    node('H2', -500, -300, 'holdShort', 'A2 hold short', 'A'),
    node('H3', 2900, -300, 'holdShort', 'A3 hold short 27', 'A'),

    // Taxiway Alpha, full length parallel.
    node('A_W', -3350, -650, 'taxiway', 'Alpha west', 'A'),
    node('A1', -2900, -650, 'taxiway', 'Alpha 1', 'A'),
    node('B_A', -1400, -650, 'taxiway', 'Alpha/Bravo', 'A'),
    node('A2', -500, -650, 'taxiway', 'Alpha 2', 'A'),
    node('A3', 2900, -650, 'taxiway', 'Alpha 3', 'A'),
    node('A_E', 3350, -650, 'taxiway', 'Alpha east', 'A'),

    // Taxiway Bravo, ramp connector.
    node('B_R', -1400, -1150, 'taxiway', 'Bravo', 'B'),
    node('RAMP', -1400, -1450, 'ramp', 'Ramp entrance', 'B'),

    // Gates.
    node('G1', -2150, -1750, 'gate', 'Gate 1'),
    node('G2', -1750, -1750, 'gate', 'Gate 2'),
    node('G3', -1050, -1750, 'gate', 'Gate 3'),
    node('G4', -650, -1750, 'gate', 'Gate 4')
  ];

  const RIDGEPORT_EDGES = [
    ['A_W', 'A1'], ['A1', 'B_A'], ['B_A', 'A2'], ['A2', 'A3'], ['A3', 'A_E'],
    ['A1', 'H1'], ['H1', 'R1'],
    ['A2', 'H2'], ['H2', 'R2'],
    ['A3', 'H3'], ['H3', 'R3'],
    ['R1', 'R2'], ['R2', 'R3'],
    ['B_A', 'B_R'], ['B_R', 'RAMP'],
    ['RAMP', 'G1'], ['RAMP', 'G2'], ['RAMP', 'G3'], ['RAMP', 'G4']
  ];

  const RIDGEPORT = {
    id: 'RDG',
    icao: 'KRDG',
    name: 'Ridgeport Regional',
    elevationFt: 420,
    nodes: RIDGEPORT_NODES,
    edges: RIDGEPORT_EDGES,
    gates: ['G1', 'G2', 'G3', 'G4'],
    runways: [
      {
        id: '09/27',
        lengthFt: 6000,
        widthFt: 150,
        ends: [
          {
            id: '09',
            heading: 90,
            threshold: { x: -3000, y: 0 },
            entryNode: 'R1',
            holdShortNode: 'H1',
            // Runway nodes in the order an aircraft passes them departing/landing on this end.
            // Used to pick the first exit ahead of an aircraft after it slows on rollout.
            nodeOrder: ['R1', 'R2', 'R3'],
            opposite: '27'
          },
          {
            id: '27',
            heading: 270,
            threshold: { x: 3000, y: 0 },
            entryNode: 'R3',
            holdShortNode: 'H3',
            nodeOrder: ['R3', 'R2', 'R1'],
            opposite: '09'
          }
        ]
      }
    ],
    // Career-expansion metadata (career/shiftPlan.js's jobBoard/applyForJob): mirrors real FAA
    // tower level ratings - a small field's facility level caps how far a career there can climb,
    // which is what makes "apply for a different job" a real branching choice instead of a
    // reskin. Purely additive - Airports.get()/index() and every ground-routing helper below only
    // ever read nodes/edges/runways/gates, so this does not touch any existing airport consumer.
    meta: {
      displayName: 'Ridgeport Regional',
      facilityLevel: 2,
      maxTier: 'cpc',
      description: 'A balanced single-runway trainer field. Where every career starts.',
      applyRequirement: null
    }
  };

  // Cedar Fork Muni (CDR) - facility level 1. Small, quiet, single short runway with a two-gate
  // ramp. A career here is intentionally capped at Developmental (real Level 1 towers have no
  // CPC-equivalent staffing) - a low-stakes "starter" job, or a soft landing after a rough
  // stretch elsewhere.
  //
  //   THR05                                          THR23
  //     |------------- RUNWAY 05/23 (3800ft) -----------|
  //     R1 ------------------ RM ------------------------ R2
  //     |                                                 |
  //     H1                                                H2
  //     |                                                 |
  //  A_W-A1 --------------- AM ---------------------------A2-A_E   (taxiway Alpha)
  //                          |
  //                         B_R                                    (taxiway Bravo)
  //                          |
  //                        RAMP
  //                        /  \
  //                      G1    G2
  const CEDAR_FORK_NODES = [
    node('R1', -1455, -1220, 'runway', 'Runway 05/23'),
    node('R2', 1455, 1220, 'runway', 'Runway 05/23'),

    node('H1', -1315, -1390, 'holdShort', 'A1 hold short 05', 'A'),
    node('H2', 1595, 1055, 'holdShort', 'A2 hold short 23', 'A'),

    node('A_W', -1395, -1760, 'taxiway', 'Alpha west', 'A'),
    node('A1', -1165, -1565, 'taxiway', 'Alpha 1', 'A'),
    node('AM', -15, -600, 'taxiway', 'Alpha/Bravo', 'A'),
    node('A2', 1745, 875, 'taxiway', 'Alpha 2', 'A'),
    node('A_E', 1975, 1070, 'taxiway', 'Alpha east', 'A'),

    node('B_R', 175, -830, 'taxiway', 'Bravo', 'B'),
    node('RAMP', 335, -1025, 'ramp', 'Ramp entrance', 'B'),

    node('G1', 305, -1375, 'gate', 'Gate 1'),
    node('G2', 690, -1055, 'gate', 'Gate 2')
  ];

  const CEDAR_FORK_EDGES = [
    ['A_W', 'A1'], ['A1', 'AM'], ['AM', 'A2'], ['A2', 'A_E'],
    ['A1', 'H1'], ['H1', 'R1'],
    ['A2', 'H2'], ['H2', 'R2'],
    ['R1', 'R2'],
    ['AM', 'B_R'], ['B_R', 'RAMP'],
    ['RAMP', 'G1'], ['RAMP', 'G2']
  ];

  const CEDAR_FORK = {
    id: 'CDR',
    icao: 'KCDR',
    name: 'Cedar Fork Muni',
    elevationFt: 980,
    nodes: CEDAR_FORK_NODES,
    edges: CEDAR_FORK_EDGES,
    gates: ['G1', 'G2'],
    runways: [
      {
        id: '05/23',
        lengthFt: 3800,
        widthFt: 100,
        ends: [
          { id: '05', heading: 50, threshold: { x: -1495, y: -1255 }, entryNode: 'R1', holdShortNode: 'H1', nodeOrder: ['R1', 'R2'], opposite: '23' },
          { id: '23', heading: 230, threshold: { x: 1495, y: 1255 }, entryNode: 'R2', holdShortNode: 'H2', nodeOrder: ['R2', 'R1'], opposite: '05' }
        ]
      }
    ],
    meta: {
      displayName: 'Cedar Fork Muni',
      facilityLevel: 1,
      maxTier: 'developmental',
      description: 'A quiet single-runway field. Low traffic, low stakes - a soft place to start '
        + 'or restart a career.',
      applyRequirement: null
    }
  };

  // Desert Valley Regional (DSV) - facility level 2. Same tier ceiling as Ridgeport (a lateral
  // move, not a promotion), but its two independent runway orientations - the primary east/west
  // and a secondary northeast/southwest laid out on the far side of the field - let scenarios
  // swap `activeRunway` to put heavy crosswind and dust-storm weather front and center, which is
  // this field's whole flavor. The taxiway loop reaches both runways' hold-shorts without ever
  // crossing a runway surface (ground routing always avoids every runway node at the airport -
  // see Airports.runwaySurfaceNodes), so the two runways are switched between shift to shift,
  // never worked simultaneously.
  const DESERT_VALLEY_NODES = [
    node('R1', -2560, -450, 'runway', 'Runway 08/26'),
    node('R2', 0, 0, 'runway', 'Runway 08/26'),
    node('R3', 2560, 450, 'runway', 'Runway 08/26'),

    node('H1', -2515, -710, 'holdShort', 'A1 hold short 08', 'A'),
    node('H3', 2605, 195, 'holdShort', 'A3 hold short 26', 'A'),

    node('A_W', -2810, -1065, 'taxiway', 'Alpha west', 'A'),
    node('A1', -2465, -1005, 'taxiway', 'Alpha 1', 'A'),
    node('AM', -295, -620, 'taxiway', 'Alpha/Bravo', 'A'),
    node('A3', 2660, -100, 'taxiway', 'Alpha 3', 'A'),
    node('A_E', 3000, -40, 'taxiway', 'Alpha east', 'A'),

    node('B_R', -240, -955, 'taxiway', 'Bravo', 'B'),
    node('RAMP', -185, -1250, 'ramp', 'Ramp entrance', 'B'),
    node('G1', -480, -1605, 'gate', 'Gate 1'),
    node('G2', -135, -1545, 'gate', 'Gate 2'),
    node('G3', 210, -1485, 'gate', 'Gate 3'),

    // Secondary runway 17/35, offset well clear of 08/26 and its taxiway loop, reached via its
    // own spur off the west end of Alpha so ground routes never need to cross a runway surface.
    node('R4', -2490, -2875, 'runway', 'Runway 17/35'),
    node('R5', -2835, -905, 'runway', 'Runway 17/35'),
    node('H4', -2240, -2830, 'holdShort', 'D1 hold short 17', 'D'),
    node('H5', -2590, -865, 'holdShort', 'D1 hold short 35', 'D'),
    node('D1', -2415, -1850, 'taxiway', 'Delta 1', 'D')
  ];

  const DESERT_VALLEY_EDGES = [
    ['A_W', 'A1'], ['A1', 'AM'], ['AM', 'A3'], ['A3', 'A_E'],
    ['A1', 'H1'], ['H1', 'R1'],
    ['A3', 'H3'], ['H3', 'R3'],
    ['R1', 'R2'], ['R2', 'R3'],
    ['AM', 'B_R'], ['B_R', 'RAMP'],
    ['RAMP', 'G1'], ['RAMP', 'G2'], ['RAMP', 'G3'],
    // West perimeter spur out to runway 17/35, staying off both runways' surface nodes.
    ['A_W', 'D1'], ['D1', 'H4'], ['H4', 'R4'], ['D1', 'H5'], ['H5', 'R5']
  ];

  const DESERT_VALLEY = {
    id: 'DSV',
    icao: 'KDSV',
    name: 'Desert Valley Regional',
    elevationFt: 2150,
    nodes: DESERT_VALLEY_NODES,
    edges: DESERT_VALLEY_EDGES,
    gates: ['G1', 'G2', 'G3'],
    runways: [
      {
        id: '08/26',
        lengthFt: 6400,
        widthFt: 150,
        ends: [
          { id: '08', heading: 80, threshold: { x: -2660, y: -470 }, entryNode: 'R1', holdShortNode: 'H1', nodeOrder: ['R1', 'R2', 'R3'], opposite: '26' },
          { id: '26', heading: 260, threshold: { x: 2660, y: 470 }, entryNode: 'R3', holdShortNode: 'H3', nodeOrder: ['R3', 'R2', 'R1'], opposite: '08' }
        ]
      },
      {
        id: '17/35',
        lengthFt: 5000,
        widthFt: 150,
        ends: [
          { id: '17', heading: 170, threshold: { x: -2825, y: -955 }, entryNode: 'R5', holdShortNode: 'H5', nodeOrder: ['R5', 'R4'], opposite: '35' },
          { id: '35', heading: 350, threshold: { x: -2495, y: -2825 }, entryNode: 'R4', holdShortNode: 'H4', nodeOrder: ['R4', 'R5'], opposite: '17' }
        ]
      }
    ],
    meta: {
      displayName: 'Desert Valley Regional',
      facilityLevel: 2,
      maxTier: 'cpc',
      description: 'Two independent runway orientations and relentless crosswinds. Same rank as '
        + 'Ridgeport - a lateral move for a controller who wants a different kind of shift.',
      applyRequirement: null
    }
  };

  // Harborview International (HBV) - facility level 3. A true parallel runway pair with a middle
  // taxiway sandwiched between them, reached from either end without crossing a runway surface -
  // the west and east perimeter connectors wrap around outside both thresholds. First field a
  // career can reach Supervisor at; requires certifying CPC and proving out at your current
  // facility first (career/shiftPlan.js's jobBoard checks this).
  const HARBORVIEW_NODES = [
    // Runway 1 (10L/28R), north side of the field.
    node('R1a', -3150, 555, 'runway', 'Runway 10L/28R'),
    node('R1b', 0, 0, 'runway', 'Runway 10L/28R'),
    node('R1c', 3150, -555, 'runway', 'Runway 10L/28R'),
    node('H1a', -3110, 800, 'holdShort', 'A1 hold short 10L', 'A'),
    node('H1c', 3195, -310, 'holdShort', 'A3 hold short 28R', 'A'),

    node('A_W', -3465, 1070, 'taxiway', 'Alpha west', 'A'),
    node('A1', -3075, 1000, 'taxiway', 'Alpha 1', 'A'),
    node('AM', 80, 445, 'taxiway', 'Alpha/Bravo', 'A'),
    node('A3', 3230, -115, 'taxiway', 'Alpha 3', 'A'),
    node('A_E', 3625, -180, 'taxiway', 'Alpha east', 'A'),

    node('B_R', 140, 790, 'taxiway', 'Bravo', 'B'),
    node('RAMP', 200, 1135, 'ramp', 'Ramp entrance', 'B'),
    node('G1', -340, 1530, 'gate', 'Gate 1'),
    node('G2', 55, 1465, 'gate', 'Gate 2'),
    node('G3', 450, 1395, 'gate', 'Gate 3'),
    node('G4', 845, 1325, 'gate', 'Gate 4'),

    // Runway 2 (10R/28L), south side of the field, its own hold-shorts facing the middle taxiway.
    node('R2a', -3535, -1610, 'runway', 'Runway 10R/28L'),
    node('R2b', -380, -2165, 'runway', 'Runway 10R/28L'),
    node('R2c', 2770, -2720, 'runway', 'Runway 10R/28L'),
    node('H2a', -3490, -1365, 'holdShort', 'M1 hold short 10R', 'M'),
    node('H2c', 2815, -2475, 'holdShort', 'M3 hold short 28L', 'M'),

    // Middle taxiway, between the two runways - never crosses either.
    node('M_W', -3735, -460, 'taxiway', 'Mike west', 'M'),
    node('M1', -3340, -530, 'taxiway', 'Mike 1', 'M'),
    node('M3', 2960, -1640, 'taxiway', 'Mike 3', 'M'),
    node('M_E', 3355, -1710, 'taxiway', 'Mike east', 'M')
  ];

  const HARBORVIEW_EDGES = [
    ['A_W', 'A1'], ['A1', 'AM'], ['AM', 'A3'], ['A3', 'A_E'],
    ['A1', 'H1a'], ['H1a', 'R1a'],
    ['A3', 'H1c'], ['H1c', 'R1c'],
    ['R1a', 'R1b'], ['R1b', 'R1c'],
    ['AM', 'B_R'], ['B_R', 'RAMP'],
    ['RAMP', 'G1'], ['RAMP', 'G2'], ['RAMP', 'G3'], ['RAMP', 'G4'],

    ['M_W', 'M1'], ['M1', 'M3'], ['M3', 'M_E'],
    ['M1', 'H2a'], ['H2a', 'R2a'],
    ['M3', 'H2c'], ['H2c', 'R2c'],
    ['R2a', 'R2b'], ['R2b', 'R2c'],

    // West and east perimeter connectors, wrapping around outside both runways' thresholds.
    ['A_W', 'M_W'], ['A_E', 'M_E']
  ];

  const HARBORVIEW = {
    id: 'HBV',
    icao: 'KHBV',
    name: 'Harborview International',
    elevationFt: 60,
    nodes: HARBORVIEW_NODES,
    edges: HARBORVIEW_EDGES,
    gates: ['G1', 'G2', 'G3', 'G4'],
    runways: [
      {
        id: '10L/28R',
        lengthFt: 8500,
        widthFt: 150,
        ends: [
          { id: '10L', heading: 100, threshold: { x: -3150, y: 555 }, entryNode: 'R1a', holdShortNode: 'H1a', nodeOrder: ['R1a', 'R1b', 'R1c'], opposite: '28R' },
          { id: '28R', heading: 280, threshold: { x: 3150, y: -555 }, entryNode: 'R1c', holdShortNode: 'H1c', nodeOrder: ['R1c', 'R1b', 'R1a'], opposite: '10L' }
        ]
      },
      {
        id: '10R/28L',
        lengthFt: 8500,
        widthFt: 150,
        ends: [
          { id: '10R', heading: 100, threshold: { x: -3535, y: -1610 }, entryNode: 'R2a', holdShortNode: 'H2a', nodeOrder: ['R2a', 'R2b', 'R2c'], opposite: '28L' },
          { id: '28L', heading: 280, threshold: { x: 2770, y: -2720 }, entryNode: 'R2c', holdShortNode: 'H2c', nodeOrder: ['R2c', 'R2b', 'R2a'], opposite: '10R' }
        ]
      }
    ],
    meta: {
      displayName: 'Harborview International',
      facilityLevel: 3,
      maxTier: 'supervisor',
      description: 'A true parallel runway pair on a coastal approach, with real sustained volume. '
        + 'The first facility on the ladder where a controller can rise to Supervisor.',
      applyRequirement: { minTier: 'cpc', minFacilityLevel: 0, minPassesSinceHire: 3 }
    }
  };

  // Meridian Metro (MMT) - facility level 4, the top of the ladder. Harborview's parallel pair
  // scaled up (longer runways, six gates across two ramps) plus a secondary crosswind runway
  // reached via a west-side spur, mirroring Desert Valley's spur trick so it never needs to cross
  // the parallel pair's surface. The only field a career can reach Facility Manager at.
  const MERIDIAN_NODES = [
    node('R1a', -4200, 0, 'runway', 'Runway 09L/27R'),
    node('R1b', 0, 0, 'runway', 'Runway 09L/27R'),
    node('R1c', 4200, 0, 'runway', 'Runway 09L/27R'),
    node('H1a', -4200, 260, 'holdShort', 'A1 hold short 09L', 'A'),
    node('H1c', 4200, 260, 'holdShort', 'A3 hold short 27R', 'A'),

    node('A_W', -4600, 480, 'taxiway', 'Alpha west', 'A'),
    node('A1', -4200, 480, 'taxiway', 'Alpha 1', 'A'),
    node('AM', 0, 480, 'taxiway', 'Alpha/Bravo', 'A'),
    node('A3', 4200, 480, 'taxiway', 'Alpha 3', 'A'),
    node('A_E', 4600, 480, 'taxiway', 'Alpha east', 'A'),

    node('B_R', 0, 820, 'taxiway', 'Bravo', 'B'),
    node('RAMP1', 0, 1150, 'ramp', 'Ramp 1 entrance', 'B'),
    node('G1', -900, 1450, 'gate', 'Gate 1'),
    node('G2', -450, 1450, 'gate', 'Gate 2'),
    node('G3', 0, 1450, 'gate', 'Gate 3'),
    node('G4', 450, 1450, 'gate', 'Gate 4'),
    node('G5', 900, 1450, 'gate', 'Gate 5'),

    node('R2a', -4200, -2400, 'runway', 'Runway 09R/27L'),
    node('R2b', 0, -2400, 'runway', 'Runway 09R/27L'),
    node('R2c', 4200, -2400, 'runway', 'Runway 09R/27L'),
    node('H2a', -4200, -2140, 'holdShort', 'M1 hold short 09R', 'M'),
    node('H2c', 4200, -2140, 'holdShort', 'M3 hold short 27L', 'M'),

    node('M_W', -4600, -1200, 'taxiway', 'Mike west', 'M'),
    node('M1', -4200, -1200, 'taxiway', 'Mike 1', 'M'),
    node('M2', 0, -1200, 'taxiway', 'Mike/Charlie', 'M'),
    node('M3', 4200, -1200, 'taxiway', 'Mike 3', 'M'),
    node('M_E', 4600, -1200, 'taxiway', 'Mike east', 'M'),

    node('C_R', 0, -1550, 'taxiway', 'Charlie', 'C'),
    node('RAMP2', 0, -1850, 'ramp', 'Ramp 2 entrance', 'C'),
    node('G6', -200, -2100, 'gate', 'Gate 6'),

    // Secondary crosswind runway 05/23, reached via a west-side spur off Alpha, clear of both
    // parallel runways and the Mike taxiway.
    node('R3a', -5420, 515, 'runway', 'Runway 05/23'),
    node('R3b', -4985, 880, 'runway', 'Runway 05/23'),
    node('H3', -5660, 640, 'holdShort', 'D1 hold short 05', 'D'),
    node('D1', -5000, 480, 'taxiway', 'Delta 1', 'D')
  ];

  const MERIDIAN_EDGES = [
    ['A_W', 'A1'], ['A1', 'AM'], ['AM', 'A3'], ['A3', 'A_E'],
    ['A1', 'H1a'], ['H1a', 'R1a'],
    ['A3', 'H1c'], ['H1c', 'R1c'],
    ['R1a', 'R1b'], ['R1b', 'R1c'],
    ['AM', 'B_R'], ['B_R', 'RAMP1'],
    ['RAMP1', 'G1'], ['RAMP1', 'G2'], ['RAMP1', 'G3'], ['RAMP1', 'G4'], ['RAMP1', 'G5'],

    ['M_W', 'M1'], ['M1', 'M2'], ['M2', 'M3'], ['M3', 'M_E'],
    ['M1', 'H2a'], ['H2a', 'R2a'],
    ['M3', 'H2c'], ['H2c', 'R2c'],
    ['R2a', 'R2b'], ['R2b', 'R2c'],
    ['M2', 'C_R'], ['C_R', 'RAMP2'], ['RAMP2', 'G6'],

    ['A_W', 'M_W'], ['A_E', 'M_E'],

    // West spur out to the crosswind runway, off Alpha, clear of both parallel runways.
    ['A_W', 'D1'], ['D1', 'H3'], ['H3', 'R3a'], ['R3a', 'R3b'], ['D1', 'R3b']
  ];

  const MERIDIAN = {
    id: 'MMT',
    icao: 'KMMT',
    name: 'Meridian Metro',
    elevationFt: 610,
    nodes: MERIDIAN_NODES,
    edges: MERIDIAN_EDGES,
    gates: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'],
    runways: [
      {
        id: '09L/27R',
        lengthFt: 10000,
        widthFt: 150,
        ends: [
          { id: '09L', heading: 90, threshold: { x: -4200, y: 0 }, entryNode: 'R1a', holdShortNode: 'H1a', nodeOrder: ['R1a', 'R1b', 'R1c'], opposite: '27R' },
          { id: '27R', heading: 270, threshold: { x: 4200, y: 0 }, entryNode: 'R1c', holdShortNode: 'H1c', nodeOrder: ['R1c', 'R1b', 'R1a'], opposite: '09L' }
        ]
      },
      {
        id: '09R/27L',
        lengthFt: 10000,
        widthFt: 150,
        ends: [
          { id: '09R', heading: 90, threshold: { x: -4200, y: -2400 }, entryNode: 'R2a', holdShortNode: 'H2a', nodeOrder: ['R2a', 'R2b', 'R2c'], opposite: '27L' },
          { id: '27L', heading: 270, threshold: { x: 4200, y: -2400 }, entryNode: 'R2c', holdShortNode: 'H2c', nodeOrder: ['R2c', 'R2b', 'R2a'], opposite: '09R' }
        ]
      },
      {
        id: '05/23',
        lengthFt: 4500,
        widthFt: 100,
        ends: [
          { id: '05', heading: 50, threshold: { x: -5420, y: 515 }, entryNode: 'R3a', holdShortNode: 'H3', nodeOrder: ['R3a', 'R3b'], opposite: '23' },
          { id: '23', heading: 230, threshold: { x: -4985, y: 880 }, entryNode: 'R3b', holdShortNode: 'H3', nodeOrder: ['R3b', 'R3a'], opposite: '05' }
        ]
      }
    ],
    meta: {
      displayName: 'Meridian Metro',
      facilityLevel: 4,
      maxTier: 'manager',
      description: 'A complex multi-runway hub with the highest sustained traffic on the ladder. '
        + 'The only facility a career can reach Facility Manager at.',
      applyRequirement: { minTier: 'supervisor', minFacilityLevel: 3, minPassesSinceHire: 3 }
    }
  };

  // ---- Graph helpers -------------------------------------------------------------------

  // Airports are static data, so the derived lookups are built once and cached on the object.
  function index(airport) {
    if (airport._index) return airport._index;

    const nodesById = {};
    airport.nodes.forEach(item => { nodesById[item.id] = item; });

    const adjacency = {};
    airport.nodes.forEach(item => { adjacency[item.id] = []; });
    airport.edges.forEach(edge => {
      if (!adjacency[edge[0]] || !adjacency[edge[1]]) return;
      adjacency[edge[0]].push(edge[1]);
      adjacency[edge[1]].push(edge[0]);
    });

    const endsById = {};
    airport.runways.forEach(runway => {
      runway.ends.forEach(end => { endsById[end.id] = Object.assign({ runway }, end); });
    });

    airport._index = { nodesById, adjacency, endsById };
    return airport._index;
  }

  function getNode(airport, nodeId) {
    return index(airport).nodesById[nodeId] || null;
  }

  function getRunwayEnd(airport, endId) {
    return index(airport).endsById[String(endId)] || null;
  }

  // Declaration order, deliberately not Object.keys: '27' is an integer-like key and '09' is
  // not, so JS would enumerate the runway ends as 27, 09 and every runway picker in the game
  // would list them backwards.
  function runwayEndIds(airport) {
    const ids = [];
    airport.runways.forEach(runway => {
      runway.ends.forEach(end => ids.push(end.id));
    });
    return ids;
  }

  // Breadth-first search over the taxiway graph. Unweighted is the right call here: the network
  // is small, edges are of comparable length, and BFS gives the fewest-turns route, which is
  // what a ground controller would actually issue. `avoid` lets a caller keep a route off the
  // runway (an aircraft taxiing to the ramp must not be sent along the active).
  function findRoute(airport, fromNodeId, toNodeId, options) {
    const settings = options || {};
    const avoid = settings.avoid || [];
    const graph = index(airport);
    if (!graph.nodesById[fromNodeId] || !graph.nodesById[toNodeId]) return null;
    if (fromNodeId === toNodeId) return [fromNodeId];

    const blocked = {};
    avoid.forEach(id => { if (id !== fromNodeId && id !== toNodeId) blocked[id] = true; });

    const previous = { [fromNodeId]: null };
    const queue = [fromNodeId];
    let head = 0;

    while (head < queue.length) {
      const current = queue[head];
      head += 1;
      if (current === toNodeId) break;

      const neighbours = graph.adjacency[current] || [];
      for (let i = 0; i < neighbours.length; i += 1) {
        const next = neighbours[i];
        if (previous[next] !== undefined || blocked[next]) continue;
        previous[next] = current;
        queue.push(next);
      }
    }

    if (previous[toNodeId] === undefined) return null;

    const path = [];
    let cursor = toNodeId;
    while (cursor !== null && cursor !== undefined) {
      path.unshift(cursor);
      cursor = previous[cursor];
    }
    return path;
  }

  // Closest graph node to a position, optionally restricted to certain node kinds. Ground
  // instructions route from wherever the aircraft actually is, so they need a node to start
  // from; a stationary aircraft is always sitting on or beside one.
  function nearestNode(airport, x, y, kinds) {
    const Geo = AtcSim.Geo;
    let best = null;
    let bestDistance = Infinity;

    airport.nodes.forEach(item => {
      if (kinds && kinds.indexOf(item.kind) === -1) return;
      const distance = Geo.distance(x, y, item.x, item.y);
      if (distance < bestDistance) {
        best = item;
        bestDistance = distance;
      }
    });
    return best;
  }

  // Every runway node, so a taxi route can be told to stay clear of the runway surface.
  function runwaySurfaceNodes(airport) {
    return airport.nodes.filter(item => item.kind === 'runway').map(item => item.id);
  }

  // Turns a node path into the taxiway names a controller would read out:
  // ["G2","RAMP","B_R","B_A","A1","H1"] -> "Bravo, Alpha".
  function describeRoute(airport, path) {
    if (!path || path.length === 0) return '';
    const graph = index(airport);
    const names = [];
    path.forEach(id => {
      const item = graph.nodesById[id];
      if (!item || !item.taxiway) return;
      if (names[names.length - 1] !== item.taxiway) names.push(item.taxiway);
    });
    const spoken = {
      A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot',
      G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima',
      M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo',
      S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray',
      Y: 'Yankee', Z: 'Zulu'
    };
    return names.map(name => spoken[name] || name).join(', ');
  }

  // First runway node ahead of a position along a landing/departure direction. Used when an
  // arrival finishes its rollout and needs somewhere to turn off.
  function nextRunwayNodeAhead(airport, endId, x, y) {
    const end = getRunwayEnd(airport, endId);
    if (!end) return null;
    const graph = index(airport);
    const Geo = AtcSim.Geo;

    for (let i = 0; i < end.nodeOrder.length; i += 1) {
      const item = graph.nodesById[end.nodeOrder[i]];
      if (!item) continue;
      const offset = Geo.trackOffset(x, y, end.heading, item.x, item.y);
      if (offset.along > 150) return item.id;
    }
    // Past the last turnoff - fall back to the far end so the aircraft always has a target.
    return end.nodeOrder[end.nodeOrder.length - 1];
  }

  const AIRPORTS = { RDG: RIDGEPORT, CDR: CEDAR_FORK, DSV: DESERT_VALLEY, HBV: HARBORVIEW, MMT: MERIDIAN };

  AtcSim.Airports = {
    AIRPORTS,
    RIDGEPORT,
    get(id) { return AIRPORTS[String(id).toUpperCase()] || RIDGEPORT; },
    index,
    getNode,
    getRunwayEnd,
    runwayEndIds,
    findRoute,
    nearestNode,
    runwaySurfaceNodes,
    describeRoute,
    nextRunwayNodeAhead
  };
})(typeof window !== 'undefined' ? window : globalThis);
