(function (window) {
    'use strict';

    const GSM = window.GoblinStockMarket;
    const CONFIG = GSM.CONFIG;
    const NEWS_LIMIT = 10;

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function roundGold(value) {
        return Math.round((value + Number.EPSILON) * 100) / 100;
    }

    function clonePlain(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function seedToNumber(seed) {
        const text = String(seed || 'goblin-opening-bell');
        let hash = 2166136261;
        for (let i = 0; i < text.length; i++) {
            hash ^= text.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
    }

    function random(state) {
        let value = (state.rngState += 0x6D2B79F5);
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    }

    function pick(state, items) {
        return items[Math.floor(random(state) * items.length)];
    }

    function normalizeQuantity(quantity) {
        const value = Number(quantity);
        if (!Number.isFinite(value)) return null;
        const rounded = Math.floor(value);
        return rounded > 0 ? rounded : null;
    }

    function getGoodDef(goodId) {
        return CONFIG.goods.find(good => good.id === goodId);
    }

    function getEventDef(eventId) {
        return CONFIG.events.find(event => event.id === eventId);
    }

    function getCrisisDef(crisisId) {
        return CONFIG.crises.find(crisis => crisis.id === crisisId);
    }

    function getFactionDef(factionId) {
        return CONFIG.factions.find(faction => faction.id === factionId);
    }

    function getCurrentPhase(state) {
        return CONFIG.phases.reduce((current, phase) => (
            phase.startDay <= state.day && phase.startDay >= current.startDay ? phase : current
        ), CONFIG.phases[0]);
    }

    function createInitialGoods() {
        return CONFIG.goods.reduce((goods, def) => {
            goods[def.id] = {
                id: def.id,
                price: def.basePrice,
                previousPrice: def.basePrice,
                supply: def.supply,
                demand: def.demand,
                owned: 0,
                costBasis: 0,
                history: [def.basePrice],
                trend: 'steady',
                storageIncidents: 0,
                lastReason: 'Opening stall price. Watch how news changes supply and demand.'
            };
            return goods;
        }, {});
    }

    function createInitialReputation() {
        return CONFIG.factions.reduce((reputation, faction) => {
            reputation[faction.id] = faction.id === 'royal-bank' ? 8 : 0;
            return reputation;
        }, {});
    }

    function createInitialRivals() {
        return CONFIG.rivals.reduce((rivals, rival) => {
            rivals[rival.id] = {
                id: rival.id,
                pressure: 0,
                mood: 'watching',
                lastMove: 'Waiting for your company to become worth bothering.'
            };
            return rivals;
        }, {});
    }

    function createInitialState(seed) {
        const state = {
            seed: seed || 'goblin-opening-bell',
            rngState: seedToNumber(seed),
            day: 1,
            maxDays: CONFIG.maxDays,
            gold: CONFIG.startingGold,
            capacity: CONFIG.startingCapacity,
            panicUses: CONFIG.panicUses,
            selectedGoodId: CONFIG.goods[0].id,
            selectedRumorId: null,
            tutorialEnabled: true,
            finished: false,
            retired: false,
            cleanRun: true,
            blackMarketUsed: false,
            manipulationCount: 0,
            crisisCount: 0,
            chaosEvents: 0,
            legalHeat: 0,
            finesPaid: 0,
            goods: createInitialGoods(),
            unlockedGoodIds: CONFIG.goods.filter(good => good.unlockDay <= 1 && !good.blackMarket).map(good => good.id),
            offeredContracts: [],
            activeContracts: [],
            purchasedUpgrades: {},
            reputation: createInitialReputation(),
            rivals: createInitialRivals(),
            newsLog: [],
            crisisLog: [],
            storageLog: [],
            ledger: [],
            bestTrade: null,
            lastSnapshot: null,
            lastEventId: null,
            lastCrisisId: null,
            summary: null
        };

        state.availableRumors = generateRumors(state);
        state.offeredContracts = generateContracts(state);
        logNews(state, 'The bell rings under suspicious circumstances.', 'Start with cheap goods, watch the news, and keep enough gold for tomorrow.');
        return state;
    }

    function isGoodUnlocked(state, goodId) {
        return state.unlockedGoodIds.includes(goodId);
    }

    function getVisibleGoods(state) {
        return CONFIG.goods.filter(good => isGoodUnlocked(state, good.id));
    }

    function getAvailableUpgrades(state) {
        return CONFIG.upgrades.filter(upgrade => (upgrade.unlockDay || 1) <= state.day);
    }

    function getInventoryUsed(state) {
        return Object.values(state.goods).reduce((total, good) => total + good.owned, 0);
    }

    function estimateNetWorth(state) {
        const inventoryValue = Object.values(state.goods).reduce((total, good) => total + good.owned * good.price, 0);
        return roundGold(state.gold + inventoryValue);
    }

    function getUnlockedSystems(state) {
        return {
            company: state.day >= 9,
            rivals: state.day >= CONFIG.rivalUnlockDay,
            blackMarket: state.day >= CONFIG.blackMarketUnlockDay,
            crises: state.day >= CONFIG.crisisUnlockDay,
            domination: state.day >= CONFIG.marketActions.artificialScarcity.unlockDay,
            dumping: state.day >= CONFIG.marketActions.dumping.unlockDay
        };
    }

    function getMarketShare(state, goodId) {
        const good = state.goods[goodId];
        if (!good) return 0;
        return good.owned / Math.max(1, good.owned + good.supply);
    }

    function getDominationStatus(state, goodId) {
        const share = getMarketShare(state, goodId);
        return {
            goodId,
            share,
            percent: Math.round(share * 100),
            hasHoardControl: share >= CONFIG.marketActions.hoardThreshold,
            hasMonopoly: share >= CONFIG.retirement.monopolyTarget
        };
    }

    function getBestMonopoly(state) {
        return getVisibleGoods(state)
            .map(def => Object.assign({ name: def.name }, getDominationStatus(state, def.id)))
            .sort((a, b) => b.share - a.share)[0] || null;
    }

    function getTopReputation(state) {
        return Object.keys(state.reputation).reduce((best, factionId) => {
            const value = state.reputation[factionId];
            return value > best.value ? { factionId, value } : best;
        }, { factionId: CONFIG.factions[0].id, value: state.reputation[CONFIG.factions[0].id] || 0 });
    }

    function adjustReputation(state, factionId, amount) {
        if (!factionId || state.reputation[factionId] === undefined) return;
        state.reputation[factionId] = clamp(state.reputation[factionId] + amount, -100, 100);
    }

    function addLegalHeat(state, amount) {
        const hasLegal = state.purchasedUpgrades['legal-ish-department'];
        const multiplier = hasLegal ? CONFIG.upgrades.find(upgrade => upgrade.id === 'legal-ish-department').legalHeatReduction : 1;
        state.legalHeat = clamp(Math.round(state.legalHeat + amount * multiplier), 0, 100);
    }

    function applyFine(state, amount, reason) {
        let fine = amount;
        if (state.purchasedUpgrades['legal-ish-department']) fine *= 0.65;
        if (state.purchasedUpgrades['witch-accountant']) fine *= 0.65;
        fine = Math.max(1, Math.round(fine));
        state.gold = roundGold(Math.max(0, state.gold - fine));
        state.finesPaid = roundGold(state.finesPaid + fine);
        logNews(state, 'Fine paid from the company jar.', `${reason} Paid ${fine}g. Legal heat is ${state.legalHeat}.`);
        return fine;
    }

    function getTutorial(state) {
        if (!state.tutorialEnabled) return null;
        if (state.day <= 1) {
            return {
                title: 'Buy low, then wait for weird news',
                body: 'A low price means one item is cheap today. If later news makes buyers want it, you can sell for more gold.',
                hint: 'Try buying 1 or 2 Cursed Socks. They are cheap enough for a first mistake.'
            };
        }
        if (state.day === 2) {
            return {
                title: 'Demand means how badly buyers want a good',
                body: 'When demand rises, more buyers compete for the same goods. Sellers can ask for more gold.',
                hint: 'Compare yesterday price and today price before you sell.'
            };
        }
        if (state.day === 3) {
            return {
                title: 'Do not put every coin in one sack',
                body: 'Different goods react to different news. Owning a mix means one bad headline hurts less.',
                hint: 'Keep some gold free so you can buy bargains after a price drop.'
            };
        }
        if (state.day === 9) {
            return {
                title: 'Your stall is now a company, unfortunately',
                body: 'Company upgrades, rivals, and market share appear now. Market share means how much of one good you control.',
                hint: 'Owning 30% of a good unlocks Hoard Control. That is powerful, risky, and not very polite.'
            };
        }
        if (state.day === CONFIG.blackMarketUnlockDay) {
            return {
                title: 'Black market goods are high reward and high trouble',
                body: 'Illegal goods can jump in price, but inspections, fines, and confiscation can eat your profit.',
                hint: 'Clean Victory stays available only if you avoid black market trades, loans, and manipulation.'
            };
        }
        return {
            title: 'Supply is how much shows up for sale',
            body: 'When supply floods the bazaar, buyers have more choices and prices often fall. Shortages usually do the opposite.',
            hint: 'Late game lets you create shortages yourself, but rivals and inspectors notice.'
        };
    }

    function logNews(state, title, body) {
        state.newsLog.unshift({
            title,
            body,
            day: state.day
        });
        state.newsLog = state.newsLog.slice(0, NEWS_LIMIT);
    }

    function eventIsAvailable(state, event) {
        if (event.minDay && event.minDay > state.day) return false;
        return event.effects.some(effect => isGoodUnlocked(state, effect.goodId));
    }

    function generateRumors(state) {
        const eventPool = CONFIG.events.filter(event => eventIsAvailable(state, event));
        const source = eventPool.length >= 3 ? eventPool : CONFIG.events.filter(event => !event.minDay || event.minDay <= state.day);
        const rumors = [];
        const used = new Set();
        const rumorBoost = state.purchasedUpgrades['rumor-ferret']
            ? CONFIG.upgrades.find(upgrade => upgrade.id === 'rumor-ferret').rumorBoost
            : 0;

        while (rumors.length < Math.min(3, source.length)) {
            const event = pick(state, source);
            if (used.has(event.id)) continue;
            used.add(event.id);
            const reliability = clamp(60 + Math.floor(random(state) * 26) + rumorBoost, 60, 95);
            rumors.push({
                id: `rumor-${state.day}-${event.id}`,
                eventId: event.id,
                text: event.rumor,
                reliability,
                tag: event.tag,
                crisisAdjacent: Boolean(state.purchasedUpgrades['rumor-ferret'] && CONFIG.crises.some(crisis => crisis.triggerGoodId && event.effects.some(effect => effect.goodId === crisis.triggerGoodId)))
            });
        }
        return rumors;
    }

    function generateContracts(state) {
        const goods = getVisibleGoods(state).filter(good => !good.blackMarket || state.blackMarketUsed);
        if (!goods.length) return [];
        const def = pick(state, goods);
        const good = state.goods[def.id];
        const biggerContracts = state.day >= 9 ? 2 : 0;
        const quantity = 2 + biggerContracts + Math.floor(random(state) * (state.day >= 19 ? 5 : 3));
        const offerPrice = Math.max(good.price + 1, Math.round(good.price * (1.14 + random(state) * (state.day >= 19 ? 0.34 : 0.24))));

        return [
            {
                id: `contract-${state.day}-${def.id}`,
                goodId: def.id,
                quantity,
                offerPrice,
                dueDay: Math.min(state.maxDays, state.day + 3),
                status: 'offered'
            }
        ];
    }

    function chooseRumor(state, rumorId) {
        if (!state.availableRumors.some(rumor => rumor.id === rumorId)) {
            return { ok: false, message: 'That rumor has already crawled away.' };
        }
        state.selectedRumorId = rumorId;
        return { ok: true, message: 'Rumor marked for tomorrow.' };
    }

    function createUndoSnapshot(state) {
        const snapshot = clonePlain(state);
        snapshot.lastSnapshot = null;
        return snapshot;
    }

    function selectNewsEvent(state, options) {
        if (options && options.forcedEventId) {
            return getEventDef(options.forcedEventId) || pick(state, CONFIG.events);
        }

        const selectedRumor = state.availableRumors.find(rumor => rumor.id === state.selectedRumorId);
        if (selectedRumor && random(state) <= selectedRumor.reliability / 100) {
            return getEventDef(selectedRumor.eventId);
        }

        const eventPool = CONFIG.events.filter(event => eventIsAvailable(state, event));
        return pick(state, eventPool.length ? eventPool : CONFIG.events.filter(event => !event.minDay || event.minDay <= state.day));
    }

    function applyUpgradeProtection(state, goodDef, effect) {
        if (!goodDef.guardUpgrade || !state.purchasedUpgrades[goodDef.guardUpgrade]) return effect;
        const upgrade = CONFIG.upgrades.find(item => item.id === goodDef.guardUpgrade);
        if (!upgrade) return effect;

        const protectedEffect = Object.assign({}, effect);
        const badForPrice = (effect.demand || 0) < 0 || (effect.supply || 0) > 0;
        if (badForPrice) {
            protectedEffect.demand = Math.round((effect.demand || 0) * upgrade.badNewsMultiplier);
            protectedEffect.supply = Math.round((effect.supply || 0) * upgrade.badNewsMultiplier);
        }
        return protectedEffect;
    }

    function getVolatilityMultiplier(state, goodDef) {
        if (!state.purchasedUpgrades['smell-analytics']) return 1;
        const isFoodOrCurse = goodDef.faction === 'witches' || goodDef.id.includes('cheese') || goodDef.id.includes('socks');
        if (!isFoodOrCurse) return 1;
        return CONFIG.upgrades.find(upgrade => upgrade.id === 'smell-analytics').foodVolatilityMultiplier;
    }

    function updateGoodPrice(state, goodDef, effect) {
        const good = state.goods[goodDef.id];
        const appliedEffect = effect ? applyUpgradeProtection(state, goodDef, effect) : null;

        good.previousPrice = good.price;
        if (appliedEffect) {
            good.supply = clamp(good.supply + (appliedEffect.supply || 0), 1, 180);
            good.demand = clamp(good.demand + (appliedEffect.demand || 0), 2, 180);
            good.lastReason = appliedEffect.lesson;
        } else {
            const driftSize = Math.max(1, Math.round(4 * getVolatilityMultiplier(state, goodDef)));
            good.supply = clamp(good.supply + Math.round(random(state) * driftSize * 2 - driftSize), 1, 180);
            good.demand = clamp(good.demand + Math.round(random(state) * driftSize * 2 - driftSize), 2, 180);
            good.lastReason = 'Ordinary stall gossip made a small supply and demand wiggle.';
        }

        const pressure = clamp(good.demand / Math.max(1, good.supply), 0.24, 3.1);
        const wobble = (random(state) - 0.5) * goodDef.volatility * getVolatilityMultiplier(state, goodDef);
        const rawPrice = goodDef.basePrice * (0.42 + pressure * 0.58) * (1 + wobble);
        const minPrice = Math.max(1, Math.floor(goodDef.basePrice * 0.22));
        const maxPrice = Math.max(minPrice + 1, Math.ceil(goodDef.basePrice * 3.6));
        good.price = clamp(Math.round(rawPrice), minPrice, maxPrice);
        good.trend = good.price > good.previousPrice ? 'up' : good.price < good.previousPrice ? 'down' : 'steady';
        good.history.push(good.price);
        if (good.history.length > 20) good.history.shift();
    }

    function applyNewsEvent(state, event) {
        const effectsByGood = event.effects.reduce((lookup, effect) => {
            lookup[effect.goodId] = effect;
            return lookup;
        }, {});

        CONFIG.goods.forEach(goodDef => {
            if (isGoodUnlocked(state, goodDef.id)) {
                updateGoodPrice(state, goodDef, effectsByGood[goodDef.id]);
            }
        });

        state.lastEventId = event.id;
        logNews(state, event.headline, `${event.explanation} ${event.tag}: ${event.effects.map(effect => getGoodDef(effect.goodId).name).join(', ')} moved.`);
    }

    function unlockGoodsForDay(state) {
        CONFIG.goods.forEach(good => {
            const blackMarketAllowed = !good.blackMarket || state.day >= CONFIG.blackMarketUnlockDay;
            if (good.unlockDay <= state.day && blackMarketAllowed && !state.unlockedGoodIds.includes(good.id)) {
                state.unlockedGoodIds.push(good.id);
                const market = good.blackMarket ? 'The black market opens a dirty curtain.' : `${good.name} joins the bazaar.`;
                logNews(state, market, good.blackMarket ? `${good.name} is risky, expensive, and absolutely not on the royal form.` : 'A new good gives you another way to spread risk.');
            }
        });
    }

    function expireContracts(state) {
        const stillActive = [];
        state.activeContracts.forEach(contract => {
            if (contract.dueDay < state.day) {
                const good = getGoodDef(contract.goodId);
                logNews(state, `${good.name} contract expired.`, 'No penalty. The buyer simply wandered into a different alley.');
            } else {
                stillActive.push(contract);
            }
        });
        state.activeContracts = stillActive;
    }

    function resolveStorageRisks(state, options) {
        if (state.day < 9 || (options && options.skipStorage)) return [];
        const incidents = [];
        const guard = state.purchasedUpgrades['warehouse-guard']
            ? CONFIG.upgrades.find(upgrade => upgrade.id === 'warehouse-guard').storageLossMultiplier
            : 1;

        CONFIG.goods.forEach(def => {
            const good = state.goods[def.id];
            if (!good.owned || !def.storageRisk) return;
            const chance = def.storageRisk.chance * guard;
            if (random(state) > chance) return;

            if (def.storageRisk.type === 'rot-or-multiply' && random(state) > 0.58 && getInventoryUsed(state) < state.capacity) {
                good.owned += 1;
                good.costBasis = roundGold(good.costBasis + good.price * 0.3);
                incidents.push(`${def.name} multiplied in storage. This is somehow inventory management.`);
            } else {
                const lost = Math.max(1, Math.min(good.owned, Math.ceil(good.owned * def.storageRisk.lossRate)));
                const averageCost = good.owned > 0 ? good.costBasis / good.owned : 0;
                good.owned -= lost;
                good.costBasis = roundGold(Math.max(0, good.costBasis - averageCost * lost));
                good.storageIncidents += 1;
                incidents.push(`${def.name} storage problem: lost ${lost}.`);
            }
        });

        incidents.forEach(body => logNews(state, 'Warehouse incident.', body));
        state.storageLog = incidents.concat(state.storageLog).slice(0, 6);
        return incidents;
    }

    function runInternTraders(state, options) {
        if (!state.purchasedUpgrades['intern-traders'] || (options && options.skipInterns)) return null;
        if (state.finished || getInventoryUsed(state) >= state.capacity) return null;
        const dipped = getVisibleGoods(state)
            .filter(def => !def.blackMarket && state.goods[def.id].trend === 'down' && state.goods[def.id].price <= state.gold)
            .sort((a, b) => state.goods[a.id].price - state.goods[b.id].price)[0];
        if (!dipped) return null;
        const result = buyGood(state, dipped.id, 1, { suppressBlackMarketRisk: true, source: 'intern' });
        if (result.ok) logNews(state, 'Intern traders bought a dip.', `One ${dipped.name} was purchased because the price looked low.`);
        return result;
    }

    function applyRivalMove(state, forcedRivalId) {
        if (state.day < CONFIG.rivalUnlockDay) return { ok: false, message: 'Rivals have not noticed you yet.' };
        const rivalDef = forcedRivalId
            ? CONFIG.rivals.find(rival => rival.id === forcedRivalId)
            : CONFIG.rivals[state.day % CONFIG.rivals.length];
        if (!rivalDef) return { ok: false, message: 'No rival found.' };

        const targetGoodId = isGoodUnlocked(state, rivalDef.targetGoodId) ? rivalDef.targetGoodId : rivalDef.fallbackGoodId;
        if (!targetGoodId || !isGoodUnlocked(state, targetGoodId)) return { ok: false, message: `${rivalDef.name} waits for a favorite market to open.` };

        const targetDef = getGoodDef(targetGoodId);
        const effect = {
            demand: rivalDef.move.demand,
            supply: rivalDef.move.supply,
            lesson: `${rivalDef.name} interfered. Rival moves change demand or supply even when you do nothing.`
        };
        updateGoodPrice(state, targetDef, effect);
        addLegalHeat(state, rivalDef.move.legalHeat || 0);
        if (rivalDef.move.chaos) state.chaosEvents += rivalDef.move.chaos;
        state.rivals[rivalDef.id].pressure = clamp(state.rivals[rivalDef.id].pressure + 12, 0, 100);
        state.rivals[rivalDef.id].mood = getMarketShare(state, targetGoodId) > CONFIG.marketActions.hoardThreshold ? 'hostile' : 'scheming';
        state.rivals[rivalDef.id].lastMove = `${targetDef.name}: ${effect.lesson}`;
        adjustReputation(state, targetDef.faction, -2);

        if (rivalDef.move.theftChance && random(state) < rivalDef.move.theftChance && !state.purchasedUpgrades['warehouse-guard']) {
            const ownedGoods = getVisibleGoods(state).filter(def => state.goods[def.id].owned > 0);
            if (ownedGoods.length) {
                const stolenDef = pick(state, ownedGoods);
                state.goods[stolenDef.id].owned -= 1;
                logNews(state, `${rivalDef.name} staged a warehouse nuisance.`, `Lost 1 ${stolenDef.name}. Warehouse Guard would reduce this risk.`);
            }
        }

        logNews(state, `${rivalDef.name} makes a move.`, `${rivalDef.style} ${targetDef.name} shifted.`);
        return { ok: true, rival: rivalDef, goodId: targetGoodId };
    }

    function applyCrisis(state, crisisId) {
        const crisis = getCrisisDef(crisisId);
        if (!crisis) return { ok: false, message: 'Unknown crisis.' };

        crisis.effects.forEach(effect => {
            if (isGoodUnlocked(state, effect.goodId)) {
                updateGoodPrice(state, getGoodDef(effect.goodId), effect);
            }
        });
        state.lastCrisisId = crisis.id;
        state.crisisCount += 1;
        state.chaosEvents += 1;
        if (crisis.legalHeat) addLegalHeat(state, crisis.legalHeat);
        state.crisisLog.unshift({ id: crisis.id, name: crisis.name, day: state.day });
        state.crisisLog = state.crisisLog.slice(0, 6);
        logNews(state, crisis.headline, crisis.explanation);
        return { ok: true, crisis };
    }

    function maybeTriggerCrisis(state, options) {
        if (options && options.forcedCrisisId) return applyCrisis(state, options.forcedCrisisId);
        if (state.day < CONFIG.crisisUnlockDay) return { ok: false, message: 'No crisis pressure yet.' };
        const heatChance = state.legalHeat >= 70 ? 0.34 : 0.13;
        if (random(state) > heatChance) return { ok: false, message: 'No crisis today.' };
        const available = CONFIG.crises.filter(crisis => !crisis.effects || crisis.effects.some(effect => isGoodUnlocked(state, effect.goodId)));
        return applyCrisis(state, pick(state, available).id);
    }

    function resolveBlackMarketRisk(state, goodDef, quantity, options) {
        if (!goodDef.blackMarket || (options && options.suppressBlackMarketRisk)) return null;
        const forced = options && options.forcedRisk;
        const riskRoll = forced || (random(state) < 0.22 ? pick(state, ['fine', 'confiscation', 'curse']) : null);
        if (!riskRoll) return null;

        addLegalHeat(state, 12 + quantity * 2);
        if (riskRoll === 'fine') {
            const fine = applyFine(state, 25 + goodDef.basePrice * 0.35, `${goodDef.name} paperwork was described as "ambitious."`);
            return `Black market fine: ${fine}g.`;
        }
        if (riskRoll === 'confiscation') {
            const good = state.goods[goodDef.id];
            const lost = Math.min(good.owned, Math.max(1, Math.ceil(quantity / 2)));
            good.owned -= lost;
            return `Inspection confiscated ${lost} ${goodDef.name}.`;
        }
        state.legalHeat = clamp(state.legalHeat + 8, 0, 100);
        return `${goodDef.name} caused curse contamination. Legal heat rose.`;
    }

    function applyArtificialScarcity(state, goodId, options) {
        const systems = getUnlockedSystems(state);
        if (!systems.domination) return { ok: false, message: 'Company actions unlock on Day 9.' };
        if (state.finished) return { ok: false, message: 'The market is closed.' };
        const def = getGoodDef(goodId);
        if (!def || !isGoodUnlocked(state, goodId)) return { ok: false, message: 'That good is not available.' };
        const status = getDominationStatus(state, goodId);
        if (!status.hasHoardControl) return { ok: false, message: 'Own about 30% of this market before hiding goods in caves.' };

        const action = CONFIG.marketActions.artificialScarcity;
        const cost = action.cost + Math.round(state.goods[goodId].price * 2);
        if (state.gold < cost) return { ok: false, message: `Artificial scarcity costs ${cost}g.` };

        state.gold = roundGold(state.gold - cost);
        state.cleanRun = false;
        state.manipulationCount += 1;
        addLegalHeat(state, action.legalHeat);
        updateGoodPrice(state, def, {
            demand: action.demand,
            supply: action.supply,
            lesson: `You paid workers to hide ${def.name}. Lower visible supply made buyers nervous and pushed price upward.`
        });
        adjustReputation(state, 'goblin-merchants', 6);
        adjustReputation(state, 'royal-bank', -8);
        adjustReputation(state, def.faction, 4);

        const investigated = options && options.forceInvestigation
            ? true
            : random(state) < action.investigationChance && !state.purchasedUpgrades['legal-ish-department'];
        if (investigated) {
            applyFine(state, cost * 0.45, 'Inspectors found a cave full of suspiciously labeled crates.');
        }
        logNews(state, 'Artificial scarcity attempt.', `${def.name} price is now easier to manipulate. Legal heat is ${state.legalHeat}.`);
        return { ok: true, message: `${def.name} scarcity created.`, investigated };
    }

    function dumpGoods(state, goodId, quantity) {
        const qty = normalizeQuantity(quantity);
        if (!qty) return { ok: false, message: 'Choose at least 1 item to dump.' };
        if (state.day < CONFIG.marketActions.dumping.unlockDay) return { ok: false, message: 'Dumping unlocks in the Market Menace phase.' };
        if (state.finished) return { ok: false, message: 'The market is closed.' };
        const def = getGoodDef(goodId);
        if (!def || !isGoodUnlocked(state, goodId)) return { ok: false, message: 'That good is not available.' };
        const good = state.goods[goodId];
        if (qty > good.owned) return { ok: false, message: `You only own ${good.owned}.` };

        const beforePrice = good.price;
        const revenue = roundGold(good.price * qty * CONFIG.marketActions.dumping.revenueMultiplier);
        const averageCost = good.owned > 0 ? good.costBasis / good.owned : 0;
        good.owned -= qty;
        good.costBasis = roundGold(Math.max(0, good.costBasis - averageCost * qty));
        state.gold = roundGold(state.gold + revenue);
        state.cleanRun = false;
        state.manipulationCount += 1;
        addLegalHeat(state, CONFIG.marketActions.dumping.legalHeat);
        updateGoodPrice(state, def, {
            demand: CONFIG.marketActions.dumping.demand,
            supply: qty * CONFIG.marketActions.dumping.supplyPerUnit,
            lesson: `You dumped stored ${def.name}. More visible supply gave buyers choices and pushed price downward.`
        });
        const crashRatio = beforePrice > 0 ? (beforePrice - good.price) / beforePrice : 0;
        if (crashRatio >= 0.2) {
            state.chaosEvents += 1;
            logNews(state, `${def.name} price crash.`, 'Your dumping caused a market crash. This helps Chaos Victory but ruins polite dinner conversation.');
        }
        adjustReputation(state, 'goblin-merchants', 8);
        adjustReputation(state, 'royal-bank', -5);
        logNews(state, 'Dumping operation complete.', `Sold ${qty} ${def.name} fast for ${revenue}g and damaged the price.`);
        return { ok: true, message: `Dumped ${qty} ${def.name}.`, revenue, crashRatio };
    }

    function buyGood(state, goodId, quantity, options) {
        const qty = normalizeQuantity(quantity);
        if (!qty) return { ok: false, message: 'Choose at least 1 item.' };
        if (state.finished) return { ok: false, message: 'The market is closed.' };
        if (!isGoodUnlocked(state, goodId)) return { ok: false, message: 'That stall is not open yet.' };

        const good = state.goods[goodId];
        const def = getGoodDef(goodId);
        const cost = good.price * qty;
        const freeSpace = state.capacity - getInventoryUsed(state);
        if (qty > freeSpace) return { ok: false, message: `Your satchel only has room for ${freeSpace} more.` };
        if (cost > state.gold) return { ok: false, message: `You need ${cost}g but only have ${state.gold}g.` };

        state.gold = roundGold(state.gold - cost);
        good.owned += qty;
        good.costBasis = roundGold(good.costBasis + cost);
        state.ledger.push({ day: state.day, type: 'buy', goodId, qty, price: good.price, source: options && options.source });
        adjustReputation(state, def.faction, def.blackMarket ? 3 : 1);
        if (def.blackMarket) {
            state.blackMarketUsed = true;
            state.cleanRun = false;
            addLegalHeat(state, 4 * qty);
            adjustReputation(state, 'smugglers', 5);
        }
        const riskMessage = resolveBlackMarketRisk(state, def, qty, options || {});
        return {
            ok: true,
            message: `Bought ${qty} ${def.name} for ${cost}g.${riskMessage ? ` ${riskMessage}` : ''}`,
            riskMessage
        };
    }

    function sellGood(state, goodId, quantity, fixedPrice, options) {
        const qty = normalizeQuantity(quantity);
        if (!qty) return { ok: false, message: 'Choose at least 1 item.' };
        if (state.finished) return { ok: false, message: 'The market is closed.' };
        if (!isGoodUnlocked(state, goodId)) return { ok: false, message: 'That stall is not open yet.' };

        const good = state.goods[goodId];
        const def = getGoodDef(goodId);
        if (qty > good.owned) return { ok: false, message: `You only own ${good.owned}.` };

        const price = fixedPrice || good.price;
        const revenue = price * qty;
        const averageCost = good.owned > 0 ? good.costBasis / good.owned : 0;
        const basisSold = averageCost * qty;
        const profit = roundGold(revenue - basisSold);

        state.gold = roundGold(state.gold + revenue);
        good.owned -= qty;
        good.costBasis = roundGold(Math.max(0, good.costBasis - basisSold));
        state.ledger.push({ day: state.day, type: 'sell', goodId, qty, price, profit });
        adjustReputation(state, def.faction, profit >= 0 ? 2 : -1);

        if (def.blackMarket) {
            state.blackMarketUsed = true;
            state.cleanRun = false;
            addLegalHeat(state, 3 * qty);
            adjustReputation(state, 'smugglers', 4);
        }

        if (!state.bestTrade || profit > state.bestTrade.profit) {
            state.bestTrade = {
                goodName: def.name,
                qty,
                price,
                profit
            };
        }

        const riskMessage = resolveBlackMarketRisk(state, def, qty, options || {});
        return {
            ok: true,
            message: `Sold ${qty} ${def.name} for ${revenue}g. Profit estimate: ${profit}g.${riskMessage ? ` ${riskMessage}` : ''}`,
            riskMessage
        };
    }

    function acceptContract(state, contractId) {
        if (state.finished) return { ok: false, message: 'The market is closed.' };
        const contract = state.offeredContracts.find(item => item.id === contractId);
        if (!contract) return { ok: false, message: 'That contract is no longer available.' };
        if (state.activeContracts.length >= 2) return { ok: false, message: 'Finish a contract before accepting another.' };

        state.offeredContracts = state.offeredContracts.filter(item => item.id !== contractId);
        state.activeContracts.push(Object.assign({}, contract, { status: 'active' }));
        const good = getGoodDef(contract.goodId);
        adjustReputation(state, good.faction, 2);
        return { ok: true, message: `Accepted a fixed-price order for ${good.name}.` };
    }

    function fulfillContract(state, contractId) {
        const contract = state.activeContracts.find(item => item.id === contractId);
        if (!contract) return { ok: false, message: 'That contract is not active.' };
        const result = sellGood(state, contract.goodId, contract.quantity, contract.offerPrice, { suppressBlackMarketRisk: true });
        if (!result.ok) return result;
        state.activeContracts = state.activeContracts.filter(item => item.id !== contractId);
        return { ok: true, message: `Contract fulfilled at ${contract.offerPrice}g each.` };
    }

    function buyUpgrade(state, upgradeId) {
        if (state.finished) return { ok: false, message: 'The market is closed.' };
        const upgrade = CONFIG.upgrades.find(item => item.id === upgradeId);
        if (!upgrade) return { ok: false, message: 'Unknown upgrade.' };
        if ((upgrade.unlockDay || 1) > state.day) return { ok: false, message: `${upgrade.name} unlocks later.` };
        if (state.purchasedUpgrades[upgradeId]) return { ok: false, message: 'You already bought that.' };
        if (state.gold < upgrade.cost) return { ok: false, message: `You need ${upgrade.cost}g for that upgrade.` };

        state.gold = roundGold(state.gold - upgrade.cost);
        state.purchasedUpgrades[upgradeId] = true;
        if (upgrade.capacityBonus) state.capacity += upgrade.capacityBonus;
        if (upgrade.unlockGoodId && !state.unlockedGoodIds.includes(upgrade.unlockGoodId)) {
            state.unlockedGoodIds.push(upgrade.unlockGoodId);
        }
        if (upgrade.reputationBonus) {
            Object.keys(state.reputation).forEach(factionId => adjustReputation(state, factionId, upgrade.reputationBonus));
        }
        return { ok: true, message: `${upgrade.name} purchased.` };
    }

    function usePanicButton(state) {
        if (!state.lastSnapshot) return { ok: false, message: 'No previous market day to undo.' };
        if (state.panicUses <= 0) return { ok: false, message: 'The panic button is out of panic.' };
        const remainingUses = state.panicUses - 1;
        const restored = clonePlain(state.lastSnapshot);
        Object.keys(state).forEach(key => delete state[key]);
        Object.assign(state, restored, {
            panicUses: remainingUses,
            lastSnapshot: null
        });
        logNews(state, 'Panic undo spent.', 'Yesterday has been stuffed back into the ledger. The lesson remains yours.');
        return { ok: true, message: 'Undid the last market day.' };
    }

    function getRetirementProgress(state) {
        const netWorth = estimateNetWorth(state);
        const profit = roundGold(netWorth - CONFIG.startingGold);
        const monopoly = getBestMonopoly(state);
        const topReputation = getTopReputation(state);
        const cleanEligible = state.day >= state.maxDays && state.cleanRun && !state.blackMarketUsed && state.manipulationCount === 0 && state.legalHeat < 30 && profit >= 0;

        return [
            {
                id: 'wealth',
                label: 'Wealth Victory',
                detail: `${netWorth}g / ${CONFIG.retirement.wealthTarget}g net worth`,
                progress: clamp(netWorth / CONFIG.retirement.wealthTarget, 0, 1),
                eligible: netWorth >= CONFIG.retirement.wealthTarget,
                ending: 'Market Goblin Supreme'
            },
            {
                id: 'monopoly',
                label: 'Monopoly Victory',
                detail: monopoly ? `${monopoly.name}: ${monopoly.percent}% controlled` : 'No market controlled yet',
                progress: monopoly ? clamp(monopoly.share / CONFIG.retirement.monopolyTarget, 0, 1) : 0,
                eligible: Boolean(monopoly && monopoly.share >= CONFIG.retirement.monopolyTarget),
                ending: monopoly && monopoly.goodId === 'cursed-socks' ? 'Sock Emperor' : 'Commodity Tyrant'
            },
            {
                id: 'reputation',
                label: 'Reputation Victory',
                detail: `${getFactionDef(topReputation.factionId).name}: ${topReputation.value} / ${CONFIG.retirement.reputationTarget}`,
                progress: clamp(topReputation.value / CONFIG.retirement.reputationTarget, 0, 1),
                eligible: topReputation.value >= CONFIG.retirement.reputationTarget,
                ending: `${getFactionDef(topReputation.factionId).name} Broker`
            },
            {
                id: 'chaos',
                label: 'Chaos Victory',
                detail: `${state.chaosEvents} / ${CONFIG.retirement.chaosTarget} crises or crashes while profitable`,
                progress: clamp(state.chaosEvents / CONFIG.retirement.chaosTarget, 0, 1),
                eligible: state.chaosEvents >= CONFIG.retirement.chaosTarget && profit > 0,
                ending: 'Tax Evasion Legend'
            },
            {
                id: 'clean',
                label: 'Clean Victory',
                detail: cleanEligible ? 'No illegal trades, manipulation, or serious heat' : 'Stay legal, clean, and profitable through Day 30',
                progress: cleanEligible ? 1 : clamp(state.day / state.maxDays, 0, 0.95),
                eligible: cleanEligible,
                ending: 'Legal Business Goblin'
            }
        ];
    }

    function chooseEnding(state) {
        const progress = getRetirementProgress(state);
        const eligible = progress.filter(track => track.eligible);
        if (eligible.length) return eligible[0];
        if (estimateNetWorth(state) < CONFIG.startingGold && state.chaosEvents > 0) {
            return {
                id: 'bankrupt-famous',
                label: 'Bankrupt but Famous',
                ending: 'Bankrupt but Famous',
                detail: 'Lost money loudly enough that everyone noticed.'
            };
        }
        return {
            id: 'ordinary',
            label: 'Retired Stall Owner',
            ending: 'Retired Stall Owner',
            detail: 'Survived the bazaar with most fingers and some lessons.'
        };
    }

    function createRunSummary(state) {
        const finalNetWorth = estimateNetWorth(state);
        const profit = roundGold(finalNetWorth - CONFIG.startingGold);
        const bestTrade = state.bestTrade
            ? `${state.bestTrade.goodName}: ${state.bestTrade.profit}g`
            : 'No profitable sale recorded';
        const riskiest = getVisibleGoods(state)
            .map(def => state.goods[def.id])
            .filter(good => good.owned > 0)
            .sort((a, b) => getGoodDef(b.id).volatility - getGoodDef(a.id).volatility)[0];
        const ending = chooseEnding(state);

        return {
            finalNetWorth,
            profit,
            bestTrade,
            endingName: ending.ending,
            endingDetail: ending.detail,
            eligibleEndings: getRetirementProgress(state).filter(track => track.eligible).map(track => track.ending),
            riskiestHoard: riskiest ? `${riskiest.owned} ${getGoodDef(riskiest.id).name}` : 'No goods left in the satchel',
            lesson: profit >= 0
                ? 'You grew your pile by noticing how news changed demand, supply, and price.'
                : 'You lost gold, but you saw the big rule: price moves when buyers want more or when stalls have too much.'
        };
    }

    function retire(state, trackId) {
        if (state.finished) return { ok: false, message: 'The final report is already written.' };
        const tracks = getRetirementProgress(state);
        const chosenTrack = trackId
            ? tracks.find(track => track.id === trackId && track.eligible)
            : tracks.find(track => track.eligible);
        if (!chosenTrack && state.day < state.maxDays) {
            return { ok: false, message: 'No retirement ending is ready yet.' };
        }

        state.finished = true;
        state.retired = true;
        state.summary = createRunSummary(state);
        if (chosenTrack) {
            state.summary.endingName = chosenTrack.ending;
            state.summary.endingDetail = chosenTrack.detail;
        }
        logNews(state, 'Retirement ledger stamped.', `${state.summary.endingName}: ${state.summary.endingDetail}`);
        return { ok: true, summary: state.summary, message: `Retired as ${state.summary.endingName}.` };
    }

    function advanceDay(state, options) {
        options = options || {};
        if (state.finished) {
            return { ok: false, message: 'The final report is already written.' };
        }

        if (state.day >= state.maxDays) {
            state.finished = true;
            state.summary = createRunSummary(state);
            logNews(state, 'The market shutters slam closed.', `${state.summary.endingName}: ${state.summary.lesson}`);
            return { ok: true, finished: true, summary: state.summary };
        }

        state.lastSnapshot = createUndoSnapshot(state);
        const event = selectNewsEvent(state, options);
        applyNewsEvent(state, event);
        if (!options.skipRivals && state.day >= CONFIG.rivalUnlockDay) {
            applyRivalMove(state, options.forcedRivalId);
        }
        if (state.day >= CONFIG.crisisUnlockDay) {
            maybeTriggerCrisis(state, options);
        }
        resolveStorageRisks(state, options);
        runInternTraders(state, options);
        state.day += 1;
        unlockGoodsForDay(state);
        expireContracts(state);
        state.availableRumors = generateRumors(state);
        state.selectedRumorId = null;
        state.offeredContracts = generateContracts(state);
        return { ok: true, event, message: event.headline };
    }

    Object.assign(GSM, {
        createInitialState,
        getCurrentPhase,
        getUnlockedSystems,
        getVisibleGoods,
        getAvailableUpgrades,
        getGoodDef,
        getFactionDef,
        getTutorial,
        getInventoryUsed,
        estimateNetWorth,
        getMarketShare,
        getDominationStatus,
        getBestMonopoly,
        getRetirementProgress,
        chooseRumor,
        advanceDay,
        applyNewsEvent,
        applyRivalMove,
        applyCrisis,
        maybeTriggerCrisis,
        applyArtificialScarcity,
        dumpGoods,
        retire,
        buyGood,
        sellGood,
        acceptContract,
        fulfillContract,
        buyUpgrade,
        usePanicButton,
        createRunSummary
    });
})(window);
