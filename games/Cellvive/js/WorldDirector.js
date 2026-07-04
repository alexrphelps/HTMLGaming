/**
 * WorldDirector coordinates Cellvive's regional ecosystem, run objectives,
 * spawn pressure, and regional events.
 */
class WorldDirector {
    constructor(gameOrOptions = {}) {
        this.game = this.looksLikeGame(gameOrOptions) ? gameOrOptions : null;
        const options = this.game ? {} : gameOrOptions;
        const config = this.game?.config || options;

        this.worldWidth = config.worldWidth || config.width || CELLVIVE_CONSTANTS.WORLD?.BASE_WIDTH || 8000;
        this.worldHeight = config.worldHeight || config.height || CELLVIVE_CONSTANTS.WORLD?.BASE_HEIGHT || 6000;
        this.seed = options.seed || CELLVIVE_CONSTANTS.WORLD_DIRECTOR?.SEED || 'cellvive-ecosystem-v1';
        this.random = this.createSeededRandom(this.seed);

        this.elapsedMs = 0;
        this.currentRegion = null;
        this.lastRegionId = null;
        this.discoveredRegionIds = new Set();
        this.completedRegionIds = new Set();
        this.objectivesCompleted = 0;
        this.apexSurvivalMs = 0;
        this.bestRegionDepth = 0;
        this.activeEvent = null;
        this.nextEventAt = 28000;

        this.lastStats = {
            sporesCollected: this.game?.stats?.sporesCollected || 0,
            enemiesEaten: this.game?.stats?.enemiesEaten || 0
        };

        this.regions = this.generateRegions();
        this.currentObjective = null;
        this.updateCurrentRegion();
        this.ensureObjectiveForCurrentRegion();
    }

    looksLikeGame(value) {
        return value && typeof value === 'object' && value.config && Array.isArray(value.cells) && Array.isArray(value.enemies);
    }

    createSeededRandom(seed) {
        let hash = 2166136261;
        String(seed).split('').forEach(char => {
            hash ^= char.charCodeAt(0);
            hash = Math.imul(hash, 16777619);
        });

        return () => {
            hash += 0x6D2B79F5;
            let t = hash;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    generateRegions() {
        const cx = this.worldWidth / 2;
        const cy = this.worldHeight / 2;
        const baseRadius = Math.max(640, Math.min(this.worldWidth, this.worldHeight) * 0.115);
        const ringRadius = Math.min(this.worldWidth, this.worldHeight) * 0.32;
        const templates = [
            {
                id: 'safe_nursery',
                name: 'Safe Nursery',
                kind: 'nursery',
                depth: 0,
                angle: 0,
                distance: 0,
                radius: baseRadius * 1.05,
                color: '#84d48f',
                danger: 0,
                objective: { type: 'harvest', target: 12, label: 'Harvest 12 spores to establish your first nutrient trail.' },
                sporeWeights: { green: 0.78, yellow: 0.18, orange: 0.04 },
                enemyWeights: { amoeba: 0.9, virus: 0.1 },
                biomeWeights: { nutrient: 0.7, neutral: 0.3 },
                budgets: { cells: 1.3, enemies: 0.15, hazards: 0.1, currents: 0.25, spawners: 1.4 },
                events: ['spore_storm', 'nutrient_bloom']
            },
            {
                id: 'nutrient_garden',
                name: 'Nutrient Garden',
                kind: 'garden',
                depth: 1,
                angle: -0.35,
                distance: ringRadius * 0.68,
                radius: baseRadius * 1.2,
                color: '#a8e06a',
                danger: 1,
                objective: { type: 'nest', target: 14000, label: 'Defend a colony for 14 seconds to seed a permanent garden.' },
                sporeWeights: { green: 0.68, yellow: 0.22, orange: 0.1 },
                enemyWeights: { amoeba: 0.78, virus: 0.22 },
                biomeWeights: { nutrient: 0.62, energy: 0.18, neutral: 0.2 },
                budgets: { cells: 1.35, enemies: 0.55, hazards: 0.25, currents: 0.35, spawners: 1.55 },
                events: ['nutrient_bloom', 'spore_storm', 'predator_migration']
            },
            {
                id: 'toxic_reef',
                name: 'Toxic Reef',
                kind: 'reef',
                depth: 2,
                angle: 0.82,
                distance: ringRadius * 0.88,
                radius: baseRadius * 1.1,
                color: '#d84f6a',
                danger: 2,
                objective: { type: 'purge', target: 16000, label: 'Survive the reef for 16 seconds to purge toxin blooms.' },
                sporeWeights: { green: 0.48, yellow: 0.27, orange: 0.25 },
                enemyWeights: { amoeba: 0.35, virus: 0.65 },
                biomeWeights: { toxic: 0.58, nutrient: 0.12, slow: 0.15, neutral: 0.15 },
                budgets: { cells: 0.85, enemies: 0.95, hazards: 1.45, currents: 0.55, spawners: 0.8 },
                events: ['toxic_bloom', 'predator_migration', 'spore_storm']
            },
            {
                id: 'current_trench',
                name: 'Current Trench',
                kind: 'trench',
                depth: 2,
                angle: 2.08,
                distance: ringRadius * 0.98,
                radius: baseRadius,
                color: '#59c7de',
                danger: 2,
                objective: { type: 'escape', target: 1, label: 'Ride the currents back to a safer region.' },
                sporeWeights: { green: 0.5, yellow: 0.34, orange: 0.16 },
                enemyWeights: { amoeba: 0.44, virus: 0.56 },
                biomeWeights: { slow: 0.35, energy: 0.2, neutral: 0.25, toxic: 0.2 },
                budgets: { cells: 0.95, enemies: 0.75, hazards: 0.55, currents: 1.7, spawners: 0.85 },
                events: ['current_surge', 'spore_storm', 'predator_migration']
            },
            {
                id: 'fungal_web',
                name: 'Fungal Web',
                kind: 'web',
                depth: 3,
                angle: 3.25,
                distance: ringRadius * 1.04,
                radius: baseRadius * 1.18,
                color: '#f08a3e',
                danger: 3,
                objective: { type: 'purge', target: 18000, label: 'Hold inside the web for 18 seconds before it spreads.' },
                sporeWeights: { green: 0.42, yellow: 0.23, orange: 0.35 },
                enemyWeights: { amoeba: 0.5, virus: 0.5 },
                biomeWeights: { aggressive: 0.46, toxic: 0.26, nutrient: 0.08, neutral: 0.2 },
                budgets: { cells: 0.82, enemies: 1.05, hazards: 1.05, currents: 0.45, spawners: 0.7 },
                events: ['toxic_bloom', 'predator_migration', 'current_surge']
            },
            {
                id: 'predator_bloom',
                name: 'Predator Bloom',
                kind: 'predator',
                depth: 4,
                angle: 4.28,
                distance: ringRadius * 1.13,
                radius: baseRadius * 1.08,
                color: '#ff6b7a',
                danger: 4,
                objective: { type: 'hunt', target: 3, label: 'Defeat 3 regional rivals to break the migration.' },
                sporeWeights: { green: 0.36, yellow: 0.24, orange: 0.4 },
                enemyWeights: { amoeba: 0.28, virus: 0.72 },
                biomeWeights: { aggressive: 0.42, toxic: 0.22, slow: 0.16, neutral: 0.2 },
                budgets: { cells: 0.72, enemies: 1.45, hazards: 0.9, currents: 0.7, spawners: 0.58 },
                events: ['predator_migration', 'toxic_bloom', 'current_surge']
            },
            {
                id: 'apex_basin',
                name: 'Apex Basin',
                kind: 'apex',
                depth: 5,
                angle: 5.24,
                distance: ringRadius * 1.22,
                radius: baseRadius * 1.28,
                color: '#c568ff',
                danger: 5,
                objective: { type: 'apex', target: 30000, label: 'Survive 30 seconds in the basin to mark an apex run.' },
                sporeWeights: { green: 0.32, yellow: 0.22, orange: 0.46 },
                enemyWeights: { amoeba: 0.24, virus: 0.76 },
                biomeWeights: { toxic: 0.28, aggressive: 0.34, energy: 0.12, slow: 0.12, neutral: 0.14 },
                budgets: { cells: 0.7, enemies: 1.7, hazards: 1.25, currents: 1.1, spawners: 0.55 },
                events: ['predator_migration', 'toxic_bloom', 'current_surge', 'spore_storm']
            }
        ];

        return templates.map((template, index) => {
            const jitterAngle = template.distance === 0 ? 0 : (this.random() - 0.5) * 0.32;
            const jitterDistance = template.distance === 0 ? 0 : (this.random() - 0.5) * baseRadius * 0.45;
            const angle = template.angle + jitterAngle;
            const distance = template.distance + jitterDistance;
            const radius = template.radius * (0.92 + this.random() * 0.16);
            const x = this.clamp(cx + Math.cos(angle) * distance, radius, this.worldWidth - radius);
            const y = this.clamp(cy + Math.sin(angle) * distance, radius, this.worldHeight - radius);

            return {
                ...template,
                order: index,
                x,
                y,
                radius,
                bounds: {
                    left: x - radius,
                    right: x + radius,
                    top: y - radius,
                    bottom: y + radius
                },
                recovery: 0,
                discovered: index === 0
            };
        });
    }

    clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    update(deltaTime = 16) {
        this.elapsedMs += deltaTime;
        this.updateCurrentRegion();
        this.ensureObjectiveForCurrentRegion();
        this.updateObjective(deltaTime);
        this.updateRegionalEvent(deltaTime);
        this.updateBestRegionDepth();
    }

    updateCurrentRegion() {
        const player = this.game?.player;
        const fallback = this.regions[0] || null;
        const nextRegion = player ? this.getRegionAt(player.x, player.y) : fallback;

        if (this.currentObjective?.type === 'escape' &&
            this.currentObjective.status === 'active' &&
            nextRegion &&
            nextRegion.id !== this.currentObjective.regionId &&
            nextRegion.danger <= 1) {
            this.currentObjective.progress = this.currentObjective.target;
            this.completeObjective(this.currentObjective);
        }

        this.currentRegion = nextRegion || fallback;
        if (!this.currentRegion) return;

        this.currentRegion.discovered = true;
        this.discoveredRegionIds.add(this.currentRegion.id);

        if (this.lastRegionId !== this.currentRegion.id) {
            this.lastRegionId = this.currentRegion.id;
            this.currentObjective = null;
            this.game?.recordDiscovery?.(`region_${this.currentRegion.id}`);
            this.game?.enhancedUI?.addNotification?.(this.currentRegion.name, this.currentRegion.color);
        }
    }

    ensureObjectiveForCurrentRegion() {
        if (!this.currentRegion) return null;
        if (this.currentObjective?.regionId === this.currentRegion.id && this.currentObjective.status === 'active') {
            return this.currentObjective;
        }
        if (this.completedRegionIds.has(this.currentRegion.id)) {
            this.currentObjective = {
                regionId: this.currentRegion.id,
                type: 'complete',
                label: `${this.currentRegion.name} stabilized.`,
                progress: 1,
                target: 1,
                status: 'complete'
            };
            return this.currentObjective;
        }

        const objective = this.currentRegion.objective || { type: 'harvest', target: 8, label: 'Harvest spores.' };
        this.currentObjective = {
            regionId: this.currentRegion.id,
            type: objective.type,
            label: objective.label,
            target: objective.target,
            progress: 0,
            status: 'active',
            startedAt: this.elapsedMs,
            baselineSpores: this.game?.stats?.sporesCollected || 0,
            baselineEnemies: this.game?.stats?.enemiesEaten || 0,
            insideMs: 0
        };
        return this.currentObjective;
    }

    updateObjective(deltaTime) {
        const objective = this.currentObjective;
        if (!objective || objective.status !== 'active') return;

        switch (objective.type) {
            case 'harvest':
                objective.progress = Math.max(0, (this.game?.stats?.sporesCollected || 0) - objective.baselineSpores);
                break;
            case 'hunt':
                objective.progress = Math.max(0, (this.game?.stats?.enemiesEaten || 0) - objective.baselineEnemies);
                break;
            case 'purge':
            case 'nest':
            case 'apex':
                objective.insideMs += deltaTime;
                objective.progress = objective.insideMs;
                if (objective.type === 'apex') this.apexSurvivalMs += deltaTime;
                break;
            case 'escape':
                objective.progress = this.currentRegion && this.currentRegion.danger <= 1 ? 1 : 0;
                break;
        }

        if (objective.progress >= objective.target) {
            this.completeObjective(objective);
        }
    }

    completeObjective(objective) {
        if (!objective || objective.status === 'complete') return false;
        objective.status = 'complete';
        objective.progress = objective.target;
        this.completedRegionIds.add(objective.regionId);
        this.objectivesCompleted++;

        const region = this.getRegionById(objective.regionId);
        if (region) {
            region.recovery = Math.min(1, (region.recovery || 0) + 0.5);
            this.game?.recordDiscovery?.(`objective_${region.id}_${objective.type}`);
            this.game?.enhancedUI?.addNotification?.(`${region.name} stabilized`, region.color);
        }

        this.grantObjectiveReward(objective, region);
        return true;
    }

    grantObjectiveReward(objective, region) {
        if (!this.game) return;
        if (objective.type === 'hunt' || objective.type === 'apex') {
            this.game.talentSystem?.addTalentPoints?.(1);
        }
        if (objective.type === 'nest' && this.game.environmentManager && region) {
            const spawner = this.game.environmentManager.createFoodSpawnerInRegion?.(region.id);
            if (spawner) this.game.environmentManager.foodSpawners.push(spawner);
        }
        if (this.game.spawnManager) {
            for (let i = 0; i < 4; i++) {
                this.game.spawnManager.spawnRandomSpore({ regionId: region?.id });
            }
        }
        this.game.score += 250 + (region?.depth || 0) * 120;
    }

    updateRegionalEvent(deltaTime) {
        if (this.activeEvent) {
            this.activeEvent.remainingMs = Math.max(0, this.activeEvent.endsAt - this.elapsedMs);
            if (this.activeEvent.remainingMs <= 0) {
                this.activeEvent = null;
                this.nextEventAt = this.elapsedMs + 35000 + this.random() * 38000;
            }
            return;
        }

        if (!this.currentRegion || this.elapsedMs < this.nextEventAt) return;
        this.triggerRegionalEvent();
    }

    triggerRegionalEvent(type = null, regionId = null) {
        const region = this.getRegionById(regionId) || this.currentRegion || this.regions[0];
        if (!region) return null;
        const eventTypes = region.events || ['spore_storm'];
        const selectedType = type || eventTypes[Math.floor(this.random() * eventTypes.length)] || 'spore_storm';
        const config = this.getEventConfig(selectedType);
        const duration = CELLVIVE_CONSTANTS.ENVIRONMENT?.EVENTS?.DURATION || 18000;

        this.activeEvent = {
            type: selectedType,
            name: `${region.name}: ${config.NAME}`,
            color: config.COLOR,
            regionId: region.id,
            regionName: region.name,
            startedAt: this.elapsedMs,
            endsAt: this.elapsedMs + duration,
            duration,
            remainingMs: duration
        };

        this.game?.recordDiscovery?.(`event_${selectedType}`);
        this.game?.environmentManager?.applyEventBurst?.(selectedType, region.id);
        this.game?.enhancedUI?.addNotification?.(config.NAME, config.COLOR);
        return this.activeEvent;
    }

    getEventConfig(type) {
        const configured = Object.values(CELLVIVE_CONSTANTS.ENVIRONMENT?.EVENTS?.TYPES || {})
            .find(eventType => eventType.TYPE === type);
        const fallback = {
            nutrient_bloom: { NAME: 'Nutrient Bloom', COLOR: '#90EE90' },
            toxic_bloom: { NAME: 'Toxic Bloom', COLOR: '#7CFC00' },
            current_surge: { NAME: 'Current Surge', COLOR: '#00FFFF' },
            spore_storm: { NAME: 'Spore Storm', COLOR: '#FFD700' },
            predator_migration: { NAME: 'Predator Migration', COLOR: '#FF6B6B' }
        };
        return configured || { TYPE: type, ...(fallback[type] || { NAME: 'Regional Event', COLOR: '#FFD700' }) };
    }

    updateBestRegionDepth() {
        if (!this.currentRegion) return;
        this.bestRegionDepth = Math.max(this.bestRegionDepth, this.currentRegion.depth || 0);
    }

    getRegionById(id) {
        return this.regions.find(region => region.id === id) || null;
    }

    getRegionAt(x, y) {
        let nearest = null;
        let nearestScore = Infinity;

        for (const region of this.regions) {
            const distance = Math.hypot(x - region.x, y - region.y);
            if (distance <= region.radius) return region;
            const score = distance - region.radius;
            if (score < nearestScore) {
                nearest = region;
                nearestScore = score;
            }
        }

        return nearest;
    }

    pickWeighted(weights, fallback) {
        const entries = Object.entries(weights || {}).filter(([, weight]) => weight > 0);
        if (entries.length === 0) return fallback;
        const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
        let roll = Math.random() * total;
        for (const [key, weight] of entries) {
            roll -= weight;
            if (roll <= 0) return key;
        }
        return entries[entries.length - 1][0];
    }

    createPositionInRegion(regionId = null, radius = 0) {
        const region = this.getRegionById(regionId) || this.currentRegion || this.regions[0];
        if (!region) {
            return { x: this.worldWidth / 2, y: this.worldHeight / 2 };
        }

        const angle = Math.random() * Math.PI * 2;
        const distance = Math.sqrt(Math.random()) * Math.max(0, region.radius - radius - 30);
        return {
            x: this.clamp(region.x + Math.cos(angle) * distance, Math.max(50, radius), this.worldWidth - Math.max(50, radius)),
            y: this.clamp(region.y + Math.sin(angle) * distance, Math.max(50, radius), this.worldHeight - Math.max(50, radius))
        };
    }

    getSimulationProfileForRegion(regionOrId) {
        const region = typeof regionOrId === 'string' ? this.getRegionById(regionOrId) : regionOrId;
        if (!region || !this.currentRegion) {
            return { level: 'dormant', budgetMultiplier: 0.25 };
        }

        if (region.id === this.currentRegion.id) {
            return { level: 'active', budgetMultiplier: 1 };
        }

        const distance = Math.hypot(region.x - this.currentRegion.x, region.y - this.currentRegion.y);
        if (distance < region.radius + this.currentRegion.radius + 850) {
            return { level: 'neighbor', budgetMultiplier: 0.52 };
        }

        return { level: 'dormant', budgetMultiplier: 0.18 };
    }

    getSpawnProfile(regionId = null) {
        const region = this.getRegionById(regionId) || this.currentRegion || this.regions[0];
        const simulation = this.getSimulationProfileForRegion(region);
        const event = this.activeEvent?.regionId === region?.id ? this.activeEvent : null;
        const eventMultipliers = this.getEventMultipliers(event?.type);
        const recovery = region?.recovery || 0;
        const phaseId = this.game?.progression?.phase?.ID || this.game?.progression?.phase?.id || 'seedling';
        const phaseEnemyBonus = phaseId === 'apex' ? 1.28 : phaseId === 'predator' ? 1.14 : 1;

        return {
            region,
            simulation,
            cells: {
                maxCount: Math.max(30, Math.round((this.game?.config?.maxCells || CELLVIVE_CONSTANTS.CELLS?.MAX_COUNT || 250) * simulation.budgetMultiplier)),
                rateMultiplier: (region?.budgets?.cells || 1) * eventMultipliers.cells * (1 + recovery * 0.2),
                sporeWeights: region?.sporeWeights || null
            },
            enemies: {
                maxCount: Math.max(4, Math.round((this.game?.config?.maxEnemies || CELLVIVE_CONSTANTS.ENEMIES?.MAX_COUNT || 40) * simulation.budgetMultiplier)),
                rateMultiplier: (region?.budgets?.enemies || 1) * eventMultipliers.enemies * phaseEnemyBonus * Math.max(0.35, 1 - recovery * 0.35),
                typeWeights: region?.enemyWeights || null,
                forceDanger: (region?.danger || 0) >= 4 || event?.type === 'predator_migration'
            },
            regionId: region?.id || null
        };
    }

    getEnvironmentProfile(regionId = null) {
        const region = this.getRegionById(regionId) || this.currentRegion || this.regions[0];
        const simulation = this.getSimulationProfileForRegion(region);
        const event = this.activeEvent?.regionId === region?.id ? this.activeEvent : null;
        const eventMultipliers = this.getEventMultipliers(event?.type);
        const recovery = region?.recovery || 0;

        return {
            region,
            simulation,
            activeEvent: event,
            biomeWeights: region?.biomeWeights || null,
            budgets: {
                biomes: (region?.budgets?.biomes || 1) * simulation.budgetMultiplier,
                spawners: (region?.budgets?.spawners || 1) * simulation.budgetMultiplier * (1 + recovery * 0.4),
                hazards: (region?.budgets?.hazards || 1) * simulation.budgetMultiplier * eventMultipliers.hazards * Math.max(0.25, 1 - recovery * 0.45),
                currents: (region?.budgets?.currents || 1) * simulation.budgetMultiplier * eventMultipliers.currents
            },
            multipliers: eventMultipliers
        };
    }

    getEventMultipliers(type) {
        const multipliers = { cells: 1, enemies: 1, hazards: 1, currents: 1 };
        switch (type) {
            case 'nutrient_bloom':
            case 'spore_storm':
                multipliers.cells = 2.3;
                break;
            case 'predator_migration':
                multipliers.enemies = 2.35;
                break;
            case 'toxic_bloom':
                multipliers.hazards = 2.5;
                break;
            case 'current_surge':
                multipliers.currents = 2.4;
                break;
        }
        return multipliers;
    }

    getCurrentObjective() {
        return this.currentObjective;
    }

    getRenderState() {
        return {
            regions: this.regions.map(region => ({
                id: region.id,
                name: region.name,
                kind: region.kind,
                x: region.x,
                y: region.y,
                radius: region.radius,
                color: region.color,
                danger: region.danger,
                depth: region.depth,
                discovered: this.discoveredRegionIds.has(region.id) || region.discovered,
                current: this.currentRegion?.id === region.id,
                completed: this.completedRegionIds.has(region.id),
                simulation: this.getSimulationProfileForRegion(region).level,
                recovery: region.recovery || 0
            })),
            currentRegion: this.currentRegion ? {
                id: this.currentRegion.id,
                name: this.currentRegion.name,
                danger: this.currentRegion.danger,
                depth: this.currentRegion.depth,
                color: this.currentRegion.color
            } : null,
            objective: this.currentObjective ? { ...this.currentObjective } : null,
            activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
            objectivesCompleted: this.objectivesCompleted,
            apexSurvivalMs: this.apexSurvivalMs,
            bestRegionDepth: this.bestRegionDepth
        };
    }

    getStats() {
        return {
            objectivesCompleted: this.objectivesCompleted,
            apexSurvivalMs: this.apexSurvivalMs,
            bestRegionDepth: this.bestRegionDepth,
            discoveredRegions: this.discoveredRegionIds.size
        };
    }
}

window.WorldDirector = WorldDirector;
