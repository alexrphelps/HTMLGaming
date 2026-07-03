(function (ns) {
    const { clamp, distance } = ns.MathUtil;

    const SERVICE_DEFS = {
        ship: { id: 'ship', label: 'Board Ship / Undock', room: 'Hangar', kind: 'ship' },
        shipConsole: { id: 'shipConsole', label: 'Open Ship Console', room: 'Module Bay', tab: 'ship' },
        contracts: { id: 'contracts', label: 'Open Contract Board', room: 'Contract Board', tab: 'contracts' },
        commodities: { id: 'commodities', label: 'Browse Commodities', room: 'Trade Market', tab: 'trade' },
        modules: { id: 'modules', label: 'Inspect Modules', room: 'Module Market', tab: 'trade' },
        ownedFittings: { id: 'ownedFittings', label: 'Review Owned Fittings', room: 'Owned Fittings', tab: 'trade' },
        traits: { id: 'traits', label: 'Train Pilot Traits', room: 'Training Lounge', tab: 'traits' },
        factions: { id: 'factions', label: 'View Faction Office', room: 'Faction Office', tab: 'factions' },
        chartroom: { id: 'chartroom', label: 'Open Sector Chart', room: 'Sector Chartroom', tab: 'navigation', navigationView: 'local' },
        stargate: { id: 'stargate', label: 'Access Stargate Chamber', room: 'Stargate Chamber', tab: 'navigation', navigationView: 'stargate', lock: gateLockReason }
    };

    function rect(id, label, x, y, w, h, type) { return { id, label, x, y, w, h, type: type || 'service' }; }
    function rectZone(id, x, y, w, h, type) { return { id, kind: 'rect', x, y, w, h, type: type || 'walk' }; }
    function circleZone(id, x, y, radius, type) { return { id, kind: 'circle', x, y, radius, type: type || 'walk' }; }
    function ringZone(id, x, y, innerRadius, outerRadius, type) { return { id, kind: 'ring', x, y, innerRadius, outerRadius, type: type || 'walk' }; }
    function pointInRect(p, r, pad) { return p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad; }
    function pointInZone(point, zone, pad) {
        if (!zone) return false;
        if (zone.shape === 'polygon') return pointInPolygon(point, zone.points || []);
        if (zone.kind === 'rect' || zone.shape === 'rect' || zone.w !== undefined) return pointInRect(point, zone, pad || 0);
        const dx = point.x - zone.x, dy = point.y - zone.y, dist = Math.hypot(dx, dy);
        if (zone.kind === 'circle' || zone.shape === 'circle') return dist <= zone.radius + (pad || 0);
        if (zone.kind === 'ring') return dist >= zone.innerRadius - (pad || 0) && dist <= zone.outerRadius + (pad || 0);
        return false;
    }
    function pointInPolygon(point, points) {
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
            const a = points[i], b = points[j];
            if (((a.y > point.y) !== (b.y > point.y)) && point.x < (b.x - a.x) * (point.y - a.y) / ((b.y - a.y) || 1) + a.x) inside = !inside;
        }
        return inside;
    }

    function gateLockReason(state) {
        const gate = ns.Galaxies.gateStatus(state);
        if (gate.ready) return '';
        return `${gate.highestTierHull ? 'TIER IV+ HULL READY' : 'TIER IV+ HULL REQUIRED'} // ${gate.reactor ? 'GATEHEART CORE READY' : 'GATEHEART CORE REQUIRED'} // ${gate.engine ? 'ATLAS ENGINE READY' : 'ATLAS ENGINE REQUIRED'}`;
    }

    function service(id, x, y, options) {
        const def = SERVICE_DEFS[id];
        return Object.assign({ id, x, y, radius: 42, def }, options || {});
    }
    const STATION_LAYOUT_V2 = {
        id: 'grand_concourse',
        width: 2400,
        height: 1600,
        ring: { x: 1200, y: 790, innerRadius: 315, outerRadius: 560 },
        spawn: { x: 1190, y: 1320 },
        ship: { x: 1188, y: 1310 },
        rooms: [
            rect('hangar', 'HANGAR / MODULE BAY', 610, 1030, 1180, 500, 'hangar'),
            rect('atrium', 'OPERATIONS ATRIUM', 980, 570, 440, 440),
            rect('market', 'TRADE MARKET ARCADE', 130, 390, 560, 300),
            rect('board', 'CONTRACT BOARD', 120, 815, 540, 270),
            rect('training', 'TRAINING LOUNGE', 710, 70, 980, 310),
            rect('chart', 'SECTOR CHARTROOM', 1740, 395, 560, 300),
            rect('faction', 'FACTION OFFICE', 1740, 815, 560, 270),
            rect('gate', 'STARGATE CHAMBER', 1750, 1130, 560, 320, 'restricted')
        ],
        corridors: [
            rect('atrium-north', 'ATRIUM BRIDGE', 1110, 360, 180, 240, 'corridor'),
            rect('atrium-south', 'ATRIUM BRIDGE', 1110, 980, 180, 150, 'corridor'),
            rect('atrium-west', 'ATRIUM BRIDGE', 820, 710, 180, 150, 'corridor'),
            rect('atrium-east', 'ATRIUM BRIDGE', 1400, 710, 180, 150, 'corridor'),
            rect('hangar-neck', 'HANGAR NECK', 1040, 1010, 320, 120, 'corridor'),
            rect('market-link', 'MARKET CONNECTOR', 650, 520, 120, 170, 'corridor'),
            rect('board-link', 'BOARD CONNECTOR', 620, 880, 130, 150, 'corridor'),
            rect('training-link', 'TRAINING CONNECTOR', 1090, 350, 220, 120, 'corridor'),
            rect('chart-link', 'CHART CONNECTOR', 1680, 510, 120, 150, 'corridor'),
            rect('faction-link', 'FACTION CONNECTOR', 1680, 880, 120, 150, 'corridor'),
            rect('gate-causeway', 'GATE CAUSEWAY', 1740, 1040, 250, 160, 'corridor')
        ],
        boundaryZones: [
            { id: 'Hanger', kind: 'room', shape: 'rect', x: 841, y: 1067, w: 649, h: 369 },
            { id: 'Hanger-2', kind: 'room', shape: 'rect', x: 1458, y: 1151, w: 162, h: 165 },
            { id: 'Stargate', kind: 'room', shape: 'rect', x: 1868, y: 1103, w: 233, h: 252 },
            { id: 'Factions', kind: 'room', shape: 'rect', x: 1766, y: 781, w: 111, h: 138 },
            { id: 'Factions-2', kind: 'room', shape: 'rect', x: 1835, y: 759, w: 287, h: 45 },
            { id: 'Factions-3', kind: 'room', shape: 'rect', x: 1841, y: 877, w: 227, h: 61 },
            { id: 'Factions-4', kind: 'room', shape: 'rect', x: 2041, y: 794, w: 80, h: 113 },
            { id: 'Faction', kind: 'room', shape: 'polygon', points: [{ x: 1772, y: 444 }, { x: 1768, y: 506 }, { x: 1840, y: 567 }, { x: 1908, y: 573 }, { x: 1943, y: 587 }, { x: 2025, y: 590 }, { x: 2054, y: 579 }, { x: 2086, y: 572 }, { x: 2127, y: 572 }, { x: 2160, y: 545 }, { x: 2159, y: 493 }, { x: 2161, y: 399 }, { x: 2119, y: 347 }, { x: 2065, y: 326 }, { x: 1977, y: 324 }, { x: 1912, y: 320 }, { x: 1896, y: 339 }, { x: 1839, y: 350 }, { x: 1809, y: 385 }, { x: 1771, y: 441 }] },
            { id: 'Hanger-3', kind: 'blocked', shape: 'circle', x: 1983, y: 445, radius: 101 },
            { id: 'Traits', kind: 'room', shape: 'rect', x: 1040, y: 111, w: 277, h: 180 },
            { id: 'Traits-2', kind: 'room', shape: 'rect', x: 968, y: 247, w: 131, h: 110 },
            { id: 'walk-zone', kind: 'room', shape: 'rect', x: 1276, y: 190, w: 161, h: 177 },
            { id: 'Contracts', kind: 'room', shape: 'circle', x: 1185, y: 652, radius: 160 },
            { id: 'Contracts-2', kind: 'blocked', shape: 'circle', x: 1188, y: 655, radius: 56 },
            { id: 'Trade', kind: 'room', shape: 'rect', x: 295, y: 341, w: 262, h: 32 },
            { id: 'Trade-2', kind: 'room', shape: 'rect', x: 495, y: 345, w: 75, h: 234 },
            { id: 'Trade-3', kind: 'room', shape: 'rect', x: 268, y: 544, w: 255, h: 40 },
            { id: 'Trade-4', kind: 'room', shape: 'rect', x: 325, y: 421, w: 197, h: 57 },
            { id: 'Trade-5', kind: 'room', shape: 'rect', x: 256, y: 366, w: 81, h: 93 },
            { id: 'Contrasc', kind: 'room', shape: 'rect', x: 258, y: 448, w: 67, h: 132 },
            { id: 'Contrasc-2', kind: 'room', shape: 'rect', x: 223, y: 413, w: 35, h: 46 },
            { id: 'walk-zone-2', kind: 'room', shape: 'rect', x: 820, y: 1418, w: 39, h: 55 },
            { id: 'walk-zone-3', kind: 'room', shape: 'rect', x: 732, y: 1375, w: 122, h: 38 },
            { id: 'walk-zone-4', kind: 'room', shape: 'rect', x: 730, y: 1408, w: 27, h: 60 },
            { id: 'walk-zone-5', kind: 'room', shape: 'rect', x: 637, y: 1366, w: 102, h: 25 },
            { id: 'walk-zone-6', kind: 'room', shape: 'rect', x: 636, y: 1382, w: 32, h: 54 },
            { id: 'walk-zone-7', kind: 'room', shape: 'rect', x: 638, y: 1112, w: 46, h: 257 },
            { id: 'walk-zone-8', kind: 'room', shape: 'rect', x: 692, y: 1062, w: 156, h: 34 },
            { id: 'walk-zone-9', kind: 'room', shape: 'polygon', points: [{ x: 698, y: 1094 }, { x: 684, y: 1115 }, { x: 636, y: 1115 }, { x: 694, y: 1058 }] },
            { id: 'walk-zone-10', kind: 'room', shape: 'rect', x: 679, y: 1266, w: 165, h: 27 },
            { id: 'walk-zone-11', kind: 'room', shape: 'rect', x: 682, y: 1160, w: 163, h: 32 },
            { id: 'walk-zone-12', kind: 'room', shape: 'rect', x: 991, y: 1425, w: 382, h: 32 },
            { id: 'walk-zone-13', kind: 'room', shape: 'rect', x: 1147, y: 1452, w: 77, h: 29 },
            { id: 'walk-zone-14', kind: 'room', shape: 'rect', x: 216, y: 788, w: 366, h: 92 },
            { id: 'walk-zone-15', kind: 'room', shape: 'rect', x: 429, y: 879, w: 121, h: 57 },
            { id: 'walk-zone-16', kind: 'room', shape: 'rect', x: 211, y: 872, w: 62, h: 74 },
            { id: 'walk-zone-17', kind: 'walk', shape: 'rect', x: 567, y: 810, w: 283, h: 64 },
            { id: 'walk-zone-18', kind: 'walk', shape: 'rect', x: 1609, y: 1179, w: 285, h: 58 },
            { id: 'walk-zone-19', kind: 'walk', shape: 'rect', x: 1913, y: 924, w: 71, h: 186 },
            { id: 'walk-zone-20', kind: 'walk', shape: 'rect', x: 1579, y: 816, w: 191, h: 58 },
            { id: 'walk-zone-21', kind: 'walk', shape: 'rect', x: 563, y: 451, w: 226, h: 71 },
            { id: 'walk-zone-22', kind: 'walk', shape: 'rect', x: 1588, y: 455, w: 189, h: 59 },
            { id: 'walk-zone-23', kind: 'walk', shape: 'polygon', points: [{ x: 726, y: 631 }, { x: 725, y: 689 }, { x: 734, y: 745 }, { x: 745, y: 791 }, { x: 754, y: 808 }, { x: 784, y: 882 }, { x: 818, y: 918 }, { x: 878, y: 966 }, { x: 908, y: 975 }, { x: 940, y: 979 }, { x: 991, y: 996 }, { x: 1023, y: 993 }, { x: 1126, y: 997 }, { x: 1147, y: 998 }, { x: 1230, y: 1003 }, { x: 1317, y: 995 }, { x: 1385, y: 992 }, { x: 1432, y: 979 }, { x: 1484, y: 976 }, { x: 1543, y: 926 }, { x: 1578, y: 873 }, { x: 1624, y: 796 }, { x: 1638, y: 732 }, { x: 1649, y: 680 }, { x: 1632, y: 579 }, { x: 1615, y: 517 }, { x: 1548, y: 424 }, { x: 1462, y: 361 }, { x: 1423, y: 343 }, { x: 1272, y: 338 }, { x: 1221, y: 341 }, { x: 1227, y: 282 }, { x: 1150, y: 285 }, { x: 1158, y: 341 }, { x: 1095, y: 334 }, { x: 963, y: 339 }, { x: 910, y: 345 }, { x: 870, y: 382 }, { x: 822, y: 428 }, { x: 786, y: 457 }, { x: 757, y: 528 }, { x: 728, y: 630 }, { x: 888, y: 629 }, { x: 923, y: 538 }, { x: 959, y: 499 }, { x: 985, y: 467 }, { x: 1017, y: 451 }, { x: 1051, y: 428 }, { x: 1143, y: 402 }, { x: 1225, y: 398 }, { x: 1335, y: 435 }, { x: 1387, y: 466 }, { x: 1426, y: 505 }, { x: 1449, y: 545 }, { x: 1472, y: 591 }, { x: 1480, y: 625 }, { x: 1477, y: 697 }, { x: 1448, y: 790 }, { x: 1417, y: 831 }, { x: 1341, y: 889 }, { x: 1257, y: 921 }, { x: 1184, y: 925 }, { x: 1100, y: 913 }, { x: 1015, y: 891 }, { x: 963, y: 832 }, { x: 919, y: 774 }, { x: 897, y: 715 }, { x: 894, y: 687 }, { x: 890, y: 632 }] },
            { id: 'walk-zone-24', kind: 'walk', shape: 'rect', x: 1155, y: 796, w: 58, h: 301 },
            { id: 'walk-zone-25', kind: 'walk', shape: 'rect', x: 1165, y: 270, w: 48, h: 251 },
            { id: "walk-zone-26", kind: 'walk', shape: 'rect', x: 872, y: 635, w: 167, h: 52},
            { id: "walk-zone-27", kind: 'walk', shape: 'rect', x: 1332, y: 640, w: 152, h: 49}
        ],
        servicePoints: [
            { id: 'stargate', x: 2134, y: 1236, radius: 42 },
            { id: 'chartroom', x: 1898, y: 442, radius: 42 },
            { id: 'factions', x: 1953, y: 830, radius: 42 },
            { id: 'traits', x: 1191, y: 104, radius: 42 },
            { id: 'ownedFittings', x: 1534, y: 1095, radius: 42 },
            { id: 'contracts', x: 1187, y: 655, radius: 42 },
            { id: 'shipConsole', x: 1481, y: 1419, radius: 42 },
            { id: 'commodities', x: 200, y: 516, radius: 42 },
            { id: 'ship', x: 1181, y: 1249, radius: 42 },
            { id: 'modules', x: 375, y: 760, radius: 42 }
        ]
    };

    function cloneDeep(item) { return JSON.parse(JSON.stringify(item)); }
    function cloneRect(item) { return Object.assign({}, item); }
    function layoutVariants() {
        return (ns.StationLayouts?.variants || []).filter(variant => variant?.id && variant?.image && Array.isArray(variant.zones) && Array.isArray(variant.services));
    }
    function stringHash(value) {
        return String(value || '').split('').reduce((total, char) => ((total * 31 + char.charCodeAt(0)) >>> 0), 0);
    }
    function stationLayoutRecord(state, galaxyId) {
        state.stationLayouts = state.stationLayouts && typeof state.stationLayouts === 'object' ? state.stationLayouts : {};
        state.stationLayouts.schema = 1;
        state.stationLayouts.galaxies = state.stationLayouts.galaxies && typeof state.stationLayouts.galaxies === 'object' ? state.stationLayouts.galaxies : {};
        return state.stationLayouts.galaxies[galaxyId] = state.stationLayouts.galaxies[galaxyId] && typeof state.stationLayouts.galaxies[galaxyId] === 'object' ? state.stationLayouts.galaxies[galaxyId] : {};
    }
    function variantFor(state, station) {
        const variants = layoutVariants();
        if (!variants.length) return null;
        const galaxyId = state?.galaxyId || 'galaxy_a', stationId = station?.id || 'station';
        const bucket = state ? stationLayoutRecord(state, galaxyId) : null;
        const existing = bucket?.[stationId], matched = variants.find(variant => variant.id === existing);
        if (matched) return matched;
        const seed = Number(state?.worldSeed) || 0, stationSalt = stringHash(`${galaxyId}:${stationId}`), index = Math.floor(ns.MathUtil.hash(seed, stationSalt, stationSalt >>> 8, 7103) * variants.length) % variants.length;
        const selected = variants[index] || variants[0];
        if (bucket) bucket[stationId] = selected.id;
        return selected;
    }
    function layoutPieces(variant) {
        const rooms = STATION_LAYOUT_V2.rooms.map(cloneRect), corridors = STATION_LAYOUT_V2.corridors.map(cloneRect);
        const boundaryZones = (variant?.zones || STATION_LAYOUT_V2.boundaryZones).map(cloneDeep);
        const walkZones = boundaryZones.filter(zone => zone.kind !== 'blocked');
        const blockedZones = boundaryZones.filter(zone => zone.kind === 'blocked');
        const servicePoints = (variant?.services || STATION_LAYOUT_V2.servicePoints).map(item => Object.assign({}, item));
        const shipPoint = servicePoints.find(point => point.id === 'ship') || STATION_LAYOUT_V2.ship;
        return { width: variant?.width || STATION_LAYOUT_V2.width, height: variant?.height || STATION_LAYOUT_V2.height, image: variant?.image || 'assets/station-layout-grand-v2.png', variantId: variant?.id || STATION_LAYOUT_V2.id, source: variant?.source || null, spawn: { x: shipPoint.x, y: shipPoint.y }, ship: { x: shipPoint.x, y: shipPoint.y }, rooms, corridors, walkZones, blockedZones, servicePoints };
    }

    function servicePositions(archetype, pieces) {
        return pieces.servicePoints.filter(point => SERVICE_DEFS[point.id]).map(point => service(point.id, point.x, point.y, { radius: point.radius }));
    }

    function layoutFor(state, station) {
        const effective = ns.StationWar?.effectiveStation ? ns.StationWar.effectiveStation(state, station) : station;
        const variant = variantFor(state, station), archetype = variant?.id || 'grand_concourse';
        const pieces = layoutPieces(variant);
        return {
            id: `${state?.galaxyId || 'galaxy_a'}:${station?.id}`,
            archetype,
            variantId: pieces.variantId,
            image: pieces.image,
            source: pieces.source,
            width: pieces.width,
            height: pieces.height,
            stationId: station?.id,
            stationName: station?.name || 'Station',
            baseFaction: station?.originalFaction || station?.faction || 'independents',
            faction: effective?.faction || station?.faction || 'independents',
            control: effective?.control || null,
            major: Boolean(station?.major),
            rooms: pieces.rooms,
            corridors: pieces.corridors || [],
            walkZones: pieces.walkZones || [],
            blockedZones: pieces.blockedZones || [],
            walkRects: pieces.rooms.concat(pieces.corridors || []),
            spawn: pieces.spawn,
            ship: pieces.ship,
            services: servicePositions(archetype, pieces)
        };
    }

    function create(state, station) {
        const layout = layoutFor(state, station);
        return { stationId: station.id, layout, pilot: { x: layout.spawn.x, y: layout.spawn.y, angle: -Math.PI / 2, radius: 15 }, lastPrompt: null };
    }

    function currentStation(state) {
        if (!state?.dockedAt) return null;
        return ns.Galaxies.availableLandmarks(state).find(item => item.type === 'station' && item.id === state.dockedAt) || null;
    }

    function ensure(game) {
        const station = currentStation(game.state);
        if (!station) { game.stationInterior = null; return null; }
        if (!game.stationInterior || game.stationInterior.stationId !== station.id) game.stationInterior = create(game.state, station);
        return game.stationInterior;
    }

    function canWalk(layout, point) {
        return (layout.walkZones || []).some(zone => pointInZone(point, zone, 2)) && !(layout.blockedZones || []).some(zone => pointInZone(point, zone, 2));
    }
    function serviceReachable(layout, service) {
        if (canWalk(layout, service)) return true;
        const reach = (service.radius || 42) + 18;
        for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
            if (canWalk(layout, { x: service.x + Math.cos(angle) * reach, y: service.y + Math.sin(angle) * reach })) return true;
        }
        return false;
    }

    function move(game, interior, dt) {
        if (game.ui?.panel?.classList.contains('active')) return;
        const input = game.input, pilot = interior.pilot;
        let dx = (input.down('d', 'ArrowRight') ? 1 : 0) - (input.down('a', 'ArrowLeft') ? 1 : 0);
        let dy = (input.down('s', 'ArrowDown') ? 1 : 0) - (input.down('w', 'ArrowUp') ? 1 : 0);
        const mag = Math.hypot(dx, dy);
        if (mag > 0) { dx /= mag; dy /= mag; pilot.angle = Math.atan2(dy, dx); }
        const speed = 255, next = { x: pilot.x + dx * speed * dt, y: pilot.y + dy * speed * dt };
        const xOnly = { x: next.x, y: pilot.y }, yOnly = { x: pilot.x, y: next.y };
        if (canWalk(interior.layout, next)) { pilot.x = next.x; pilot.y = next.y; }
        else {
            if (canWalk(interior.layout, xOnly)) pilot.x = xOnly.x;
            if (canWalk(interior.layout, yOnly)) pilot.y = yOnly.y;
        }
        pilot.x = clamp(pilot.x, 0, interior.layout.width);
        pilot.y = clamp(pilot.y, 0, interior.layout.height);
    }

    function nearestService(game) {
        const interior = ensure(game);
        if (!interior) return null;
        const services = interior.layout.services.map(item => {
            const locked = item.def.lock ? item.def.lock(game.state, item, interior.layout) : '';
            return Object.assign({}, item, { locked, distance: distance(interior.pilot, item) });
        }).filter(item => item.distance <= item.radius + 18).sort((a, b) => a.distance - b.distance);
        return services[0] || null;
    }

    function availableInteraction(game) {
        const service = nearestService(game);
        if (!service) return null;
        return { target: service, source: 'stationInterior', verb: service.locked ? 'LOCKED' : 'USE' };
    }

    function openStationTerminal(game, serviceId) {
        const service = ensure(game)?.layout.services.find(item => item.id === serviceId);
        const def = service?.def || SERVICE_DEFS[serviceId];
        if (!def) return false;
        const lock = def.lock ? def.lock(game.state, service, game.stationInterior?.layout) : '';
        if (lock) { game.notify(`${def.room.toUpperCase()} LOCKED // ${lock}`); return false; }
        if (def.kind === 'ship') { game.undock(); return true; }
        if (def.navigationView) game.ui.navigationView = def.navigationView;
        game.ui.openStationTerminalPanel(game, serviceId);
        game.notify(`${def.room.toUpperCase()} TERMINAL LINKED`);
        return true;
    }

    function interact(game) {
        const service = nearestService(game);
        if (!service) { game.notify('NO STATION SERVICE IN RANGE'); return false; }
        return openStationTerminal(game, service.id);
    }

    function enter(game, station) {
        game.stationInterior = create(game.state, station);
        game.paused = true;
        game.ui?.closePanel?.();
        return game.stationInterior;
    }

    function exit(game) { game.stationInterior = null; }

    function update(game, dt) {
        const interior = ensure(game);
        if (!interior) return;
        move(game, interior, dt);
        if (!game.ui?.panel?.classList.contains('active') && game.input.consume('f')) interact(game);
        interior.lastPrompt = nearestService(game);
    }

    ns.StationInterior = { SERVICE_DEFS, STATION_LAYOUT_V2, layoutVariants, variantFor, layoutFor, create, ensure, enter, exit, update, interact, availableInteraction, openStationTerminal, gateLockReason, canWalk, serviceReachable, pointInZone };
})(window.FrontierWayfarer);
