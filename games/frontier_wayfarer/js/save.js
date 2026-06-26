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
                contract.escort.end = { x: landmark?.x ?? contract.escort.end?.x ?? contract.target.x, y: landmark?.y ?? contract.escort.end?.y ?? contract.target.y };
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
        data.contracts = Object.assign({ board: [], active: null, completed: 0, history: [], boardRevision: 0, boardStationId: null, lastManualRefreshAt: 0 }, data.contracts);
        data.contracts.boardStationId = typeof data.contracts.boardStationId === 'string' ? data.contracts.boardStationId : null;
        return data.contracts;
    }
    function normalizeRoamingThreats(data) {
        const progression = data.progression = Object.assign({ tutorialStep: 0, legacyCareer: false, legacyShield: false, pendingDebrief: null, serviceDiscount: null, bossesDefeated: {}, roamingThreat: null, roamingThreats: {}, nextRoamingThreatAt: 0, roamingThreatCooldowns: {} }, data.progression);
        progression.bossesDefeated = progression.bossesDefeated && typeof progression.bossesDefeated === 'object' ? progression.bossesDefeated : {};
        progression.roamingThreats = progression.roamingThreats && typeof progression.roamingThreats === 'object' ? progression.roamingThreats : {};
        progression.roamingThreatCooldowns = progression.roamingThreatCooldowns && typeof progression.roamingThreatCooldowns === 'object' ? progression.roamingThreatCooldowns : {};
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
            refreshContractTargets(data); normalizeStationServices(data); data.schemaVersion = 13;
        }
        if (data.schemaVersion === 13) {
            ns.Wallet.ensure(data); delete data.ship.lightSpeed; ns.Galaxies.ensureState(data); normalizeFactionState(data); ns.Objectives.ensure(data); ns.StationWar.ensure(data); normalizeStationServices(data);
            normalizeRoamingThreats(data);
            ensureContracts(data);
            data.contracts.board = data.contracts.board.filter(contract => contract?.status !== 'complete').map(contract => { if (contract.status === 'active' || contract.status === 'failed') contract.status = 'offered'; return contract; });
            refreshContractTargets(data); return data;
        }
        return null;
    }
    function validate(data) {
        return Boolean(data && data.schemaVersion === 13 && data.pilot?.wallet && data.ship && data.reputations && data.mapObjectives && data.stationControl && data.stationServices && ns.Data.GALAXIES.some(galaxy => galaxy.id === data.galaxyId) && Number.isFinite(data.ship.x) && Number.isFinite(data.ship.y));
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
