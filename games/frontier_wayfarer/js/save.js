(function (ns) {
    function refreshContractTargets(data) {
        const contracts = [data.contracts?.active, ...(data.contracts?.board || []), ...(data.contracts?.history || [])].filter(Boolean);
        contracts.forEach(contract => {
            const landmark = ns.Data.LANDMARKS.find(item => item.id === contract.destination);
            const hadStages = Array.isArray(contract.stages) && contract.stages.length > 0;
            if (!hadStages && landmark && contract.type !== 'escort') contract.target = { x: landmark.x, y: landmark.y };
            if (landmark && contract.type === 'escort' && !contract.escort && !['complete', 'failed'].includes(contract.status)) {
                const angle = ns.MathUtil.hash(data.worldSeed || 0, landmark.x, landmark.y, String(contract.id || '').length) * Math.PI * 2, bounds = ns.World.catalogBounds();
                contract.escort = { phase: 'rendezvous', grace: 8, ambushes: 0, start: { x: ns.MathUtil.clamp(landmark.x + Math.cos(angle) * 1800, bounds.minX + 400, bounds.maxX - 400), y: ns.MathUtil.clamp(landmark.y + Math.sin(angle) * 1800, bounds.minY + 400, bounds.maxY - 400) }, end: { x: landmark.x, y: landmark.y }, convoy: null };
            }
            if (contract.type === 'escort' && contract.escort) {
                contract.escort.end = { x: landmark?.x ?? contract.escort.end?.x ?? contract.target?.x ?? 0, y: landmark?.y ?? contract.escort.end?.y ?? contract.target?.y ?? 0 };
                const tracked = contract.escort.convoy || contract.escort.start;
                if (tracked) contract.target = { x: tracked.x, y: tracked.y };
            }
            const stages = ns.Contracts?.ensureStages ? ns.Contracts.ensureStages(contract) : contract.stages || [];
            stages.forEach(stage => {
                const destination = ns.Data.LANDMARKS.find(item => item.id === stage.destination);
                if (stage.event === 'dock' && destination) stage.target = { x: destination.x, y: destination.y };
                if (Array.isArray(stage.choices)) stage.choices = stage.choices.map(choice => { const station = ns.Data.LANDMARKS.find(item => item.id === choice.destination); return Object.assign({}, choice, station ? { faction: station.faction, name: station.name, target: { x: station.x, y: station.y } } : {}); });
                if (stage.search) { if (!stage.search.revealed) stage.search.radius = 1800; stage.target = { x: (stage.search.revealed ? stage.search.exact : stage.search.center).x, y: (stage.search.revealed ? stage.search.exact : stage.search.center).y }; }
                if (stage.escort) { if (destination) { stage.escort.end = { x: destination.x, y: destination.y }; stage.escort.endRegion = destination.region; stage.escort.endSector = ns.Data.REGIONS.find(region => region.id === destination.region)?.grid || null; } const tracked = stage.escort.convoy || stage.escort.start; if (tracked) stage.target = { x: tracked.x, y: tracked.y }; }
            });
            if (ns.Contracts?.syncContract) ns.Contracts.syncContract(contract);
        });
    }
    function normalizeFactionState(data) {
        data.reputations = data.reputations && typeof data.reputations === 'object' ? data.reputations : {};
        data.quests = data.quests && typeof data.quests === 'object' ? data.quests : {};
        Object.keys(ns.Data.FACTIONS).forEach(id => { data.reputations[id] = ns.MathUtil.clamp(Number(data.reputations[id]) || 0, -100, 100); data.quests[id] = Math.max(0, Math.round(Number(data.quests[id]) || 0)); });
    }
    function ensureContracts(data) {
        data.contracts = Object.assign({ board: [], active: null, completed: 0, history: [], boardRevision: 0, boardStationId: null, lastManualRefreshAt: 0 }, record(data.contracts));
        data.contracts.board = Array.isArray(data.contracts.board) ? data.contracts.board : [];
        data.contracts.history = Array.isArray(data.contracts.history) ? data.contracts.history : [];
        data.contracts.active = data.contracts.active && typeof data.contracts.active === 'object' ? data.contracts.active : null;
        data.contracts.boardStationId = typeof data.contracts.boardStationId === 'string' ? data.contracts.boardStationId : null;
        return data.contracts;
    }
    function normalizeRoamingThreats(data) {
        const progression = data.progression = Object.assign({ tutorialStep: 0, legacyCareer: false, legacyShield: false, pendingDebrief: null, serviceDiscount: null, bossesDefeated: {}, roamingThreat: null, roamingThreats: {}, nextRoamingThreatAt: 0, roamingThreatCooldowns: {}, frontierCharter: { completed: false, completedAt: 0, title: null, completedMissions: [] } }, data.progression);
        progression.bossesDefeated = progression.bossesDefeated && typeof progression.bossesDefeated === 'object' ? progression.bossesDefeated : {};
        progression.roamingThreats = progression.roamingThreats && typeof progression.roamingThreats === 'object' ? progression.roamingThreats : {};
        progression.roamingThreatCooldowns = progression.roamingThreatCooldowns && typeof progression.roamingThreatCooldowns === 'object' ? progression.roamingThreatCooldowns : {};
        progression.frontierCharter = normalizeFrontierCharter(progression.frontierCharter);
        if (progression.roamingThreat && !progression.roamingThreat.galaxyId) progression.roamingThreat.galaxyId = data.galaxyId || 'galaxy_a';
        if (progression.roamingThreat?.galaxyId && !progression.roamingThreats[progression.roamingThreat.galaxyId]) progression.roamingThreats[progression.roamingThreat.galaxyId] = progression.roamingThreat;
        progression.nextRoamingThreatAt = Math.max(0, Number(progression.nextRoamingThreatAt) || 0);
        if (!Number.isFinite(Number(progression.roamingThreatCooldowns[data.galaxyId]))) progression.roamingThreatCooldowns[data.galaxyId] = progression.nextRoamingThreatAt;
        progression.roamingThreat = progression.roamingThreats[data.galaxyId] || null;
        progression.nextRoamingThreatAt = Math.max(0, Number(progression.roamingThreatCooldowns[data.galaxyId]) || 0);
    }
    function normalizeStationServices(data) {
        data.stationServices = data.stationServices && typeof data.stationServices === 'object' ? data.stationServices : {};
        data.stationServices.schema = 1;
        data.stationServices.galaxies = data.stationServices.galaxies && typeof data.stationServices.galaxies === 'object' ? data.stationServices.galaxies : {};
        Object.entries(data.stationServices.galaxies).forEach(([galaxyId, records]) => {
            const bucket = data.stationServices.galaxies[galaxyId] = records && typeof records === 'object' ? records : {};
            Object.entries(bucket).forEach(([stationId, record]) => {
                bucket[stationId] = {
                    visits: Math.max(0, Number(record?.visits) || 0),
                    lastVisitedAt: Math.max(0, Number(record?.lastVisitedAt) || 0),
                    purchasedIntel: Array.isArray(record?.purchasedIntel) ? record.purchasedIntel.filter(id => typeof id === 'string') : [],
                    notes: record?.notes && typeof record.notes === 'object' ? record.notes : {}
                };
            });
        });
        return data.stationServices;
    }
    function normalizeStationLayouts(data) {
        const valid = new Set((ns.StationLayouts?.variants || []).map(variant => variant.id));
        data.stationLayouts = data.stationLayouts && typeof data.stationLayouts === 'object' ? data.stationLayouts : {};
        data.stationLayouts.schema = 1;
        data.stationLayouts.galaxies = data.stationLayouts.galaxies && typeof data.stationLayouts.galaxies === 'object' ? data.stationLayouts.galaxies : {};
        Object.entries(data.stationLayouts.galaxies).forEach(([galaxyId, records]) => {
            const bucket = data.stationLayouts.galaxies[galaxyId] = records && typeof records === 'object' ? records : {};
            Object.entries(bucket).forEach(([stationId, variantId]) => {
                if (typeof variantId !== 'string' || !valid.has(variantId)) delete bucket[stationId];
            });
        });
        return data.stationLayouts;
    }
    function record(value) { return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
    function normalizeFrontierCharter(value) {
        value = record(value);
        return {
            completed: Boolean(value.completed),
            completedAt: Math.max(0, Number(value.completedAt) || 0),
            title: typeof value.title === 'string' ? value.title : null,
            completedMissions: stringList(value.completedMissions).filter((id, index, all) => all.indexOf(id) === index)
        };
    }
    function stringList(value) { return Array.isArray(value) ? value.filter(id => typeof id === 'string') : []; }
    function finite(value, fallback) { const number = Number(value); return Number.isFinite(number) ? number : fallback; }
    function point(value, fallback) {
        value = record(value); fallback = fallback || { x: 0, y: 0 };
        return { x: finite(value.x, fallback.x), y: finite(value.y, fallback.y) };
    }
    function normalizeProgression(data) {
        const defaults = ns.State.createState(0).progression;
        data.progression = Object.assign({}, defaults, record(data.progression));
        data.progression.bossesDefeated = record(data.progression.bossesDefeated);
        data.progression.serviceDiscount = data.progression.serviceDiscount && typeof data.progression.serviceDiscount === 'object' ? data.progression.serviceDiscount : null;
        data.progression.pendingDebrief = typeof data.progression.pendingDebrief === 'string' ? data.progression.pendingDebrief : null;
        data.progression.frontierCharter = normalizeFrontierCharter(data.progression.frontierCharter);
    }
    function normalizeShip(data) {
        const defaults = ns.State.createState(0).ship;
        data.ship = Object.assign({}, defaults, record(data.ship));
        data.ship.x = finite(data.ship.x, defaults.x); data.ship.y = finite(data.ship.y, defaults.y);
        data.ship.vx = finite(data.ship.vx, 0); data.ship.vy = finite(data.ship.vy, 0); data.ship.angle = finite(data.ship.angle, defaults.angle);
        data.ship.hull = Math.max(0, finite(data.ship.hull, defaults.hull)); data.ship.shield = Math.max(0, finite(data.ship.shield, defaults.shield)); data.ship.overshield = Math.max(0, finite(data.ship.overshield, 0));
        data.ship.energy = Math.max(0, finite(data.ship.energy, defaults.energy)); data.ship.heat = ns.MathUtil.clamp(finite(data.ship.heat, 0), 0, 100);
        data.ship.damageSerial = Math.max(0, Math.round(finite(data.ship.damageSerial, 0)));
        data.ship.activeHullId = ns.Data.HULLS[data.ship.activeHullId] ? data.ship.activeHullId : 'wayfarer';
        data.ship.ownedHullIds = stringList(data.ship.ownedHullIds).filter(id => ns.Data.HULLS[id]);
        if (!data.ship.ownedHullIds.length) data.ship.ownedHullIds = ['wayfarer'];
        if (!data.ship.ownedHullIds.includes(data.ship.activeHullId)) data.ship.ownedHullIds.push(data.ship.activeHullId);
        data.ship.name = ns.Data.HULLS[data.ship.activeHullId].name;
        data.ship.chassis = Object.assign({}, defaults.chassis, record(data.ship.chassis));
        data.ship.chassis.level = ns.MathUtil.clamp(Math.round(finite(data.ship.chassis.level, 1)), 1, 7);
        data.ship.chassis.integrity = Math.max(0, finite(data.ship.chassis.integrity, defaults.chassis.integrity));
        data.ship.chassis.reactorBonus = Math.max(0, finite(data.ship.chassis.reactorBonus, 0));
        data.ship.chassis.cargoBonus = Math.max(0, finite(data.ship.chassis.cargoBonus, 0));
        data.ship.chassis.massLimit = Math.max(1, finite(data.ship.chassis.massLimit, defaults.chassis.massLimit));
        data.ship.ownedModules = stringList(data.ship.ownedModules).filter(id => ns.Data.MODULES[id]).filter((id, index, all) => all.indexOf(id) === index);
        if (!data.ship.ownedModules.length) data.ship.ownedModules = defaults.ownedModules.slice();
        data.ship.slots = Object.assign({}, defaults.slots, record(data.ship.slots));
        Object.keys(defaults.slots).forEach(slot => { if (!ns.Data.MODULES[data.ship.slots[slot]]) data.ship.slots[slot] = null; else if (!data.ship.ownedModules.includes(data.ship.slots[slot])) data.ship.ownedModules.push(data.ship.slots[slot]); });
        Object.keys(data.ship.slots).forEach(slot => { if (!(slot in defaults.slots)) delete data.ship.slots[slot]; });
        data.ship.moduleDamage = record(data.ship.moduleDamage);
        data.ship.abilityCooldowns = record(data.ship.abilityCooldowns);
        data.ship.abilityEffects = record(data.ship.abilityEffects);
        data.ship.cargo = record(data.ship.cargo);
        data.ship.insured = Boolean(data.ship.insured);
        delete data.ship.lightSpeed;
    }
    function normalizeContract(contract) {
        if (!contract || typeof contract !== 'object') return null;
        contract.id = String(contract.id || 'contract:recovered');
        contract.type = String(contract.type || 'haul');
        contract.name = String(contract.name || 'Contract');
        contract.description = String(contract.description || '');
        contract.issuer = ns.Data.FACTIONS[contract.issuer] ? contract.issuer : 'independents';
        contract.status = ['offered', 'active', 'complete', 'failed'].includes(contract.status) ? contract.status : 'offered';
        contract.progress = Math.max(0, Math.round(finite(contract.progress, 0)));
        contract.required = Math.max(1, Math.round(finite(contract.required, 1)));
        contract.risk = ns.MathUtil.clamp(Math.round(finite(contract.risk, 1)), 0, 6);
        contract.xp = Math.max(0, Math.round(finite(contract.xp, 0)));
        contract.reward = ns.Wallet.normalize(contract.reward);
        contract.target = contract.target ? point(contract.target, contract.target) : null;
        contract.stages = Array.isArray(contract.stages) ? contract.stages.filter(stage => stage && typeof stage === 'object') : [];
        contract.stages.forEach(stage => {
            stage.id = String(stage.id || `${contract.id}:stage`);
            stage.name = String(stage.name || contract.name);
            stage.event = String(stage.event || contract.type);
            stage.progress = Math.max(0, Math.round(finite(stage.progress, 0)));
            stage.required = Math.max(1, Math.round(finite(stage.required, 1)));
            if (stage.target) stage.target = point(stage.target, stage.target);
            if (Array.isArray(stage.choices)) stage.choices = stage.choices.filter(choice => choice && typeof choice === 'object');
        });
        return contract;
    }
    function normalizeCurrentState(data) {
        const defaults = ns.State.createState(0);
        data.worldSeed = Math.max(0, Math.round(finite(data.worldSeed, defaults.worldSeed)));
        data.galaxyId = ns.Data.GALAXIES.some(galaxy => galaxy.id === data.galaxyId) ? data.galaxyId : 'galaxy_a';
        data.playTime = Math.max(0, finite(data.playTime, 0));
        data.lastStargateTravelAt = Math.max(0, finite(data.lastStargateTravelAt, 0));
        data.pilot = Object.assign({}, defaults.pilot, record(data.pilot));
        data.pilot.level = ns.MathUtil.clamp(Math.round(finite(data.pilot.level, 1)), 1, 30);
        data.pilot.xp = Math.max(0, Math.round(finite(data.pilot.xp, 0)));
        data.pilot.traitPoints = Math.max(0, Math.round(finite(data.pilot.traitPoints, 0)));
        data.pilot.traits = record(data.pilot.traits); data.pilot.achievements = record(data.pilot.achievements);
        data.pilot.allegiance = ns.Data.FACTIONS[data.pilot.allegiance] ? data.pilot.allegiance : null;
        normalizeShip(data); ns.Wallet.ensure(data); normalizeFactionState(data); normalizeProgression(data);
        data.economy = record(data.economy); data.marketInventories = record(data.marketInventories);
        ensureContracts(data);
        data.contracts.board = data.contracts.board.map(normalizeContract).filter(Boolean);
        data.contracts.active = normalizeContract(data.contracts.active);
        data.contracts.history = data.contracts.history.map(normalizeContract).filter(Boolean).slice(0, 20);
        data.contracts.completed = Math.max(0, Math.round(finite(data.contracts.completed, 0)));
        data.contracts.boardRevision = Math.max(0, Math.round(finite(data.contracts.boardRevision, 0)));
        data.contracts.lastManualRefreshAt = Math.max(0, finite(data.contracts.lastManualRefreshAt, 0));
        data.discoveries = stringList(data.discoveries);
        if (!data.discoveries.includes('waypoint_zero')) data.discoveries.push('waypoint_zero');
        data.consumedEntityIds = stringList(data.consumedEntityIds);
        data.visitedRegions = stringList(data.visitedRegions);
        if (!data.visitedRegions.length) data.visitedRegions = defaults.visitedRegions.slice();
        data.visitedGalaxies = stringList(data.visitedGalaxies);
        if (!data.visitedGalaxies.includes(data.galaxyId)) data.visitedGalaxies.push(data.galaxyId);
        data.customWaypoint = data.customWaypoint && Number.isFinite(Number(data.customWaypoint.x)) && Number.isFinite(Number(data.customWaypoint.y)) ? point(data.customWaypoint, data.ship) : null;
        data.dockedAt = typeof data.dockedAt === 'string' ? data.dockedAt : null;
        data.stats = Object.assign({}, defaults.stats, record(data.stats));
        Object.keys(defaults.stats).forEach(key => { data.stats[key] = Math.max(0, Math.round(finite(data.stats[key], defaults.stats[key]))); });
        data.settings = Object.assign({}, defaults.settings, record(data.settings));
        data.settings.volume = ns.MathUtil.clamp(finite(data.settings.volume, defaults.settings.volume), 0, 1);
        data.settings.screenShake = data.settings.screenShake !== false;
        data.settings.radarScale = Math.max(.25, finite(data.settings.radarScale, defaults.settings.radarScale));
        data.mapObjectives = record(data.mapObjectives);
        data.stationControl = record(data.stationControl);
        data.stationServices = record(data.stationServices);
        data.stationLayouts = record(data.stationLayouts);
        data.galaxyCharts = record(data.galaxyCharts);
        return data;
    }
    function serialize(state) {
        const clean = JSON.parse(JSON.stringify(state)); delete clean.ship?.lightSpeed; clean.lastSaveAt = Date.now(); return JSON.stringify(clean);
    }
    function scalePoint(point, factor) {
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
        point.x *= factor; point.y *= factor;
    }
    function scaleWorldCoordinates(data, factor) {
        scalePoint(data.ship, factor);
        const contracts = [data.contracts?.active, ...(data.contracts?.board || []), ...(data.contracts?.history || [])].filter(Boolean);
        contracts.forEach(contract => {
            scalePoint(contract.target, factor);
            if (contract.escort) { scalePoint(contract.escort.start, factor); scalePoint(contract.escort.end, factor); scalePoint(contract.escort.convoy, factor); }
            (contract.stages || []).forEach(stage => {
                scalePoint(stage.target, factor);
                if (stage.search) { scalePoint(stage.search.center, factor); scalePoint(stage.search.exact, factor); }
                if (stage.escort) { scalePoint(stage.escort.start, factor); scalePoint(stage.escort.end, factor); scalePoint(stage.escort.convoy, factor); }
            });
        });
    }
    function migrate(data) {
        if (!data || typeof data !== 'object') return null;
        if (!data.schemaVersion) data.schemaVersion = 1;
        if (data.schemaVersion === 1) {
            const diamonds = Math.max(0, Math.round(Number(data.pilot?.diamonds) || 0));
            data.pilot.wallet = { banked: { aetherium: diamonds, sunshards: 0, helionite: 0 }, unbanked: { aetherium: 0, sunshards: 0, helionite: 0 } };
            delete data.pilot.diamonds;
            const slots = data.ship.slots || {};
            const shieldMap = { shield_mk1: 'shield_balanced', shield_mk2: 'shield_bulwark' };
            const mappedShield = shieldMap[slots.defense] || slots.defense || null;
            if (!slots.primary2 && slots.secondary) slots.primary2 = slots.secondary;
            delete slots.secondary; slots.defense = mappedShield;
            ['abilitySpace', 'abilityQ', 'abilityE', 'abilityShift'].forEach(slot => { if (!(slot in slots)) slots[slot] = null; });
            data.ship.ownedModules = (data.ship.ownedModules || []).map(id => shieldMap[id] || id).filter((id, index, all) => all.indexOf(id) === index);
            if (!data.ship.ownedModules.includes('afterburner')) data.ship.ownedModules.push('afterburner');
            slots.abilityShift = slots.abilityShift || 'afterburner';
            data.ship.overshield = 0; data.ship.shieldRechargeDelay = 0; delete data.ship.boost;
            data.ship.abilityCooldowns = {}; data.ship.abilityEffects = {};
            data.progression = { tutorialStep: 2, legacyCareer: true, legacyShield: Boolean(mappedShield) };
            const contracts = [data.contracts?.active, ...(data.contracts?.board || []), ...(data.contracts?.history || [])].filter(Boolean);
            contracts.forEach(contract => { if (Number.isFinite(contract.reward)) contract.reward = { aetherium: Math.round(contract.reward), sunshards: 0, helionite: 0 }; });
            data.schemaVersion = 2;
        }
        if (data.schemaVersion === 2) {
            ns.Wallet.ensure(data);
            ensureContracts(data);
            data.contracts.boardRevision = Math.max(0, Math.round(Number(data.contracts.boardRevision) || 0));
            data.contracts.lastManualRefreshAt = Math.max(0, Number(data.contracts.lastManualRefreshAt) || 0);
            data.consumedEntityIds = Array.isArray(data.consumedEntityIds) ? data.consumedEntityIds.filter(id => typeof id === 'string') : [];
            data.progression = Object.assign({ tutorialStep: 0, legacyCareer: false, legacyShield: false }, data.progression);
            data.ship.abilityCooldowns = data.ship.abilityCooldowns || {}; data.ship.abilityEffects = data.ship.abilityEffects || {};
            data.ship.damageSerial = Number.isFinite(data.ship.damageSerial) ? data.ship.damageSerial : 0;
            delete data.ship.lightSpeed; refreshContractTargets(data);
            ['abilitySpace', 'abilityQ', 'abilityE', 'abilityShift'].forEach(slot => { if (!(slot in data.ship.slots)) data.ship.slots[slot] = null; });
            if (!('utility4' in data.ship.slots)) data.ship.slots.utility4 = null;
            data.marketInventories = data.marketInventories || {};
            data.schemaVersion = 3;
        }
        if (data.schemaVersion === 3) {
            ns.Wallet.ensure(data);
            ensureContracts(data);
            data.marketInventories = data.marketInventories || {};
            data.ship.slots = data.ship.slots || {};
            if (!('utility4' in data.ship.slots)) data.ship.slots.utility4 = null;
            data.ship.abilityCooldowns = data.ship.abilityCooldowns || {}; data.ship.abilityEffects = data.ship.abilityEffects || {};
            delete data.ship.lightSpeed;
            scaleWorldCoordinates(data, 1.5);
            refreshContractTargets(data);
            data.schemaVersion = 4;
        }
        if (data.schemaVersion === 4) {
            ns.Wallet.ensure(data);
            data.customWaypoint = data.customWaypoint && Number.isFinite(data.customWaypoint.x) && Number.isFinite(data.customWaypoint.y) ? data.customWaypoint : null;
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            data.marketInventories = data.marketInventories || {};
            data.ship.slots = data.ship.slots || {};
            if (!('utility4' in data.ship.slots)) data.ship.slots.utility4 = null;
            data.ship.abilityCooldowns = data.ship.abilityCooldowns || {}; data.ship.abilityEffects = data.ship.abilityEffects || {};
            delete data.ship.lightSpeed;
            refreshContractTargets(data);
            data.ship.activeHullId = ns.Data.HULLS[data.ship.activeHullId] ? data.ship.activeHullId : 'wayfarer';
            data.ship.ownedHullIds = Array.isArray(data.ship.ownedHullIds) ? data.ship.ownedHullIds.filter(id => ns.Data.HULLS[id]) : ['wayfarer'];
            if (!data.ship.ownedHullIds.includes(data.ship.activeHullId)) data.ship.ownedHullIds.push(data.ship.activeHullId);
            data.ship.name = ns.Data.HULLS[data.ship.activeHullId].name;
            data.progression = Object.assign({ tutorialStep: 0, legacyCareer: false, legacyShield: false, pendingDebrief: null, serviceDiscount: null }, data.progression);
            data.schemaVersion = 5;
        }
        if (data.schemaVersion === 5) {
            ns.Wallet.ensure(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            data.marketInventories = data.marketInventories || {};
            delete data.ship.lightSpeed; refreshContractTargets(data);
            data.ship.activeHullId = ns.Data.HULLS[data.ship.activeHullId] ? data.ship.activeHullId : 'wayfarer';
            data.ship.ownedHullIds = Array.isArray(data.ship.ownedHullIds) ? data.ship.ownedHullIds.filter(id => ns.Data.HULLS[id]) : ['wayfarer'];
            if (!data.ship.ownedHullIds.includes(data.ship.activeHullId)) data.ship.ownedHullIds.push(data.ship.activeHullId);
            data.ship.name = ns.Data.HULLS[data.ship.activeHullId].name;
            normalizeRoamingThreats(data);
            data.schemaVersion = 6;
        }
        if (data.schemaVersion === 6) {
            ns.Wallet.ensure(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            data.marketInventories = data.marketInventories || {};
            delete data.ship.lightSpeed; refreshContractTargets(data);
            normalizeRoamingThreats(data);
            data.schemaVersion = 7;
        }
        if (data.schemaVersion === 7) {
            ns.Wallet.ensure(data); delete data.ship.lightSpeed;
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            refreshContractTargets(data); ns.Galaxies.ensureState(data); data.schemaVersion = 8;
        }
        if (data.schemaVersion === 8) {
            ns.Wallet.ensure(data); delete data.ship.lightSpeed; ns.Galaxies.ensureState(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            normalizeFactionState(data); refreshContractTargets(data); data.schemaVersion = 9;
        }
        if (data.schemaVersion === 9) {
            ns.Wallet.ensure(data); delete data.ship.lightSpeed; ns.Galaxies.ensureState(data); normalizeFactionState(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            const timer = data.contracts.active?.timer; if (timer) { timer.duration = Math.max(1, Number(timer.duration) || 1); timer.remaining = ns.MathUtil.clamp(Number(timer.remaining) || 0, 0, timer.duration); timer.started = Boolean(timer.started); timer.missed = Boolean(timer.missed); timer.hard = Boolean(timer.hard); }
            ns.Objectives.ensure(data, true); data.schemaVersion = 10;
        }
        if (data.schemaVersion === 10) {
            ns.Wallet.ensure(data); delete data.ship.lightSpeed; ns.Galaxies.ensureState(data); normalizeFactionState(data); ns.Objectives.ensure(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            const timer = data.contracts.active?.timer; if (timer) { timer.duration = Math.max(1, Number(timer.duration) || 1); timer.remaining = ns.MathUtil.clamp(Number(timer.remaining) || 0, 0, timer.duration); timer.started = Boolean(timer.started); timer.missed = Boolean(timer.missed); timer.hard = Boolean(timer.hard); }
            refreshContractTargets(data); data.schemaVersion = 11;
        }
        if (data.schemaVersion === 11) {
            ns.Wallet.ensure(data); delete data.ship.lightSpeed; ns.Galaxies.ensureState(data); normalizeFactionState(data); ns.Objectives.ensure(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            data.ship.chassis = Object.assign({ level: 1, integrity: 140, reactorBonus: 0, cargoBonus: 0, massLimit: 52 }, data.ship.chassis);
            data.ship.chassis.level = ns.MathUtil.clamp(Math.round(Number(data.ship.chassis.level) || 1), 1, 7);
            const timer = data.contracts.active?.timer; if (timer) { timer.duration = Math.max(1, Number(timer.duration) || 1); timer.remaining = ns.MathUtil.clamp(Number(timer.remaining) || 0, 0, timer.duration); timer.started = Boolean(timer.started); timer.missed = Boolean(timer.missed); timer.hard = Boolean(timer.hard); }
            refreshContractTargets(data); ns.StationWar.ensure(data); data.schemaVersion = 12;
        }
        if (data.schemaVersion === 12) {
            ns.Wallet.ensure(data); delete data.ship.lightSpeed; ns.Galaxies.ensureState(data); normalizeFactionState(data); ns.Objectives.ensure(data); ns.StationWar.ensure(data);
            normalizeRoamingThreats(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            refreshContractTargets(data); normalizeStationServices(data); normalizeStationLayouts(data); data.schemaVersion = 13;
        }
        if (data.schemaVersion === 13) {
            normalizeCurrentState(data);
            ns.Wallet.ensure(data); delete data.ship.lightSpeed; ns.Galaxies.ensureState(data); normalizeFactionState(data); ns.Objectives.ensure(data); ns.StationWar.ensure(data); normalizeStationServices(data); normalizeStationLayouts(data);
            normalizeRoamingThreats(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            refreshContractTargets(data); return data;
        }
        return null;
    }
    function validate(data) {
        const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
        const wallet = data?.pilot?.wallet, contracts = data?.contracts;
        const validWallet = isRecord(wallet?.banked) && isRecord(wallet?.unbanked) && ns.Wallet.KEYS.every(key => Number.isFinite(Number(wallet.banked[key])) && Number.isFinite(Number(wallet.unbanked[key])));
        return Boolean(data && data.schemaVersion === 13 && validWallet && isRecord(data.ship?.slots) && isRecord(data.reputations) && isRecord(data.mapObjectives) && isRecord(data.stationControl) && isRecord(data.stationServices) && isRecord(data.stationServices.galaxies) && isRecord(data.stationLayouts) && isRecord(data.stationLayouts.galaxies) && Array.isArray(data.visitedGalaxies) && Array.isArray(data.discoveries) && Array.isArray(data.visitedRegions) && Array.isArray(data.consumedEntityIds) && isRecord(contracts) && Array.isArray(contracts.board) && Array.isArray(contracts.history) && (!contracts.active || isRecord(contracts.active)) && ns.Data.GALAXIES.some(galaxy => galaxy.id === data.galaxyId) && Number.isFinite(data.ship.x) && Number.isFinite(data.ship.y) && isRecord(data.settings) && Number.isFinite(Number(data.settings.volume)));
    }
    function save(state, storage) {
        try { (storage || localStorage).setItem(ns.SAVE_KEY, serialize(state)); state.lastSaveAt = Date.now(); return true; }
        catch (error) { console.error('Frontier Wayfarer save failed:', error); return false; }
    }
    function load(storage) {
        try {
            const raw = (storage || localStorage).getItem(ns.SAVE_KEY); if (!raw) return null;
            const data = migrate(JSON.parse(raw)); return validate(data) ? data : null;
        } catch (error) { console.warn('Frontier Wayfarer ignored a corrupt save.'); return null; }
    }
    function remove(storage) { try { (storage || localStorage).removeItem(ns.SAVE_KEY); return true; } catch (_) { return false; } }
    ns.Save = { serialize, migrate, validate, save, load, remove, refreshContractTargets };
})(window.FrontierWayfarer);
