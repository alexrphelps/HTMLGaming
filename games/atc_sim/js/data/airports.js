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
    ]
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
    const spoken = { A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta' };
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

  const AIRPORTS = { RDG: RIDGEPORT };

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
