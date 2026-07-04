// World class manages the infinite side-scrolling world
// Handles procedural generation, cleanup, and world bounds

class StickpersonRunDirector {
  getProfile(distanceFromStart) {
    const settings = GAME_CONSTANTS.DIRECTOR;
    const rawProgress = (distanceFromStart - settings.WARMUP_DISTANCE) /
      (settings.MAX_INTENSITY_DISTANCE - settings.WARMUP_DISTANCE);
    const progress = Math.max(0, Math.min(1, rawProgress));
    const warmupScale = distanceFromStart < settings.WARMUP_DISTANCE ? 0.25 : 1;
    const biomes = ['meadow', 'windfield', 'scrapyard'];
    const biomeIndex = Math.floor(distanceFromStart / settings.BIOME_LENGTH) % biomes.length;

    return {
      biome: biomes[biomeIndex],
      intensity: progress,
      hazardMultiplier: warmupScale * (1 + progress * (settings.HAZARD_MULTIPLIER_MAX - 1)),
      rewardMultiplier: 1 + progress * (settings.REWARD_MULTIPLIER_MAX - 1),
      airCollectibleChance: 0.55 + progress * 0.25,
      itemLaneSpacing: 72 - progress * 16
    };
  }
}

class World {
  constructor(camera, game) {
    this.camera = camera;
    this.game = game;
    this.obstacles = []; // Array of all active obstacles
    this.collectibles = []; // Array of all active collectibles
    this.hazards = []; // Array of all active hazards
    this.movingPlatforms = []; // Array of all active moving platforms
    this.powerUps = []; // Array of all active power-ups
    this.ufos = []; // Array of all active UFOs
    this.bombs = []; // Array of all active bombs
    
    // Track generated world chunks
    this.generatedChunks = new Set(); // Track which chunks have been generated
    this.lastPlayerChunk = 0; // Last chunk the player was in
    
    // World generation settings
    this.chunkSize = GAME_CONSTANTS.WORLD.CHUNK_SIZE;
    this.generationDistance = GAME_CONSTANTS.WORLD.GENERATION_DISTANCE;
    this.cleanupDistance = GAME_CONSTANTS.WORLD.CLEANUP_DISTANCE;
    this.director = new StickpersonRunDirector();
    
    // Initial world generation will be called by Game after player is created
  }

  /**
   * Generate initial world content around spawn point
   */
  generateInitialWorld() {
    // Generate a few chunks around the starting position
    for (let chunkIndex = -2; chunkIndex <= 2; chunkIndex++) {
      this.generateChunk(chunkIndex);
    }
  }

  /**
   * Update world based on player position
   * Generates new content ahead and cleans up content behind
   * @param {number} playerWorldX - Player's world X position
   */
  update(playerWorldX) {
    const currentChunk = Math.floor(playerWorldX / this.chunkSize);
    
    // Generate new chunks ahead of player
    const chunksAhead = Math.ceil(this.generationDistance / this.chunkSize);
    for (let i = 0; i <= chunksAhead; i++) {
      const chunkIndex = currentChunk + i;
      if (!this.generatedChunks.has(chunkIndex)) {
        this.generateChunk(chunkIndex);
      }
    }
    
    // Generate chunks behind player (for backtracking)
    const chunksBehind = Math.ceil(this.generationDistance / this.chunkSize);
    for (let i = 1; i <= chunksBehind; i++) {
      const chunkIndex = currentChunk - i;
      if (!this.generatedChunks.has(chunkIndex)) {
        this.generateChunk(chunkIndex);
      }
    }
    
    // Clean up distant chunks to save memory
    this.cleanupDistantContent(playerWorldX);
    
    this.lastPlayerChunk = currentChunk;
  }

  /**
   * Generate content for a specific world chunk
   * @param {number} chunkIndex - Index of chunk to generate
   */
  generateChunk(chunkIndex) {
    if (this.generatedChunks.has(chunkIndex)) return; // Already generated
    
    const chunkStartX = chunkIndex * this.chunkSize;
    const chunkEndX = chunkStartX + this.chunkSize;
    const chunkMidpoint = (chunkStartX + chunkEndX) / 2;
    const distanceFromStart = Math.abs(chunkMidpoint - GAME_CONSTANTS.PLAYER.INITIAL_X);
    const profile = this.director.getProfile(distanceFromStart);
    
    for (const generator of this.getChunkGenerators()) {
      generator(chunkStartX, chunkEndX, profile);
    }
    
    // Mark chunk as generated
    this.generatedChunks.add(chunkIndex);
  }

  /**
   * Generate obstacles within a chunk
   * @param {number} startX - Chunk start X position
   * @param {number} endX - Chunk end X position
   */
  generateObstaclesInChunk(startX, endX) {
    this.spawnAlongChunk(startX, endX, {
      minSpacing: GAME_CONSTANTS.OBSTACLES.MIN_SPACING,
      randomSpacing: GAME_CONSTANTS.OBSTACLES.MAX_SPACING - GAME_CONSTANTS.OBSTACLES.MIN_SPACING,
      spawnChance: GAME_CONSTANTS.OBSTACLES.SPAWN_CHANCE,
      create: (x) => this.createObstacle(x, 'platform'),
      add: (obstacle) => this.obstacles.push(obstacle),
      advanceBy: (obstacle) => obstacle.width
    });
  }

  /**
   * Generate collectibles within a chunk
   * @param {number} startX - Chunk start X position
   * @param {number} endX - Chunk end X position
   */
  generateCollectiblesInChunk(startX, endX, profile = this.director.getProfile(0)) {
    const maxBonus = Math.round(profile.rewardMultiplier);
    const collectibleCount = Math.floor(Math.random() * (4 + maxBonus)) + 2;

    this.spawnPlatformRewardArcs(startX, endX, profile);
    
    for (let i = 0; i < collectibleCount; i++) {
      const x = startX + Math.random() * (endX - startX);
      
      // Randomly place on ground, on platforms, or in air
      let y;
      const placement = Math.random();
      
      if (placement < 0.1) {
        // On ground (reduced from 40% to 10%)
        y = GAME_CONSTANTS.CANVAS.GROUND_Y - GAME_CONSTANTS.COLLECTIBLES.RADIUS;
      } else if (placement < 1 - profile.airCollectibleChance) {
        // On a platform (reduced from 30% to 20%)
        const nearbyPlatform = this.findNearbyPlatform(x);
        if (nearbyPlatform) {
          y = nearbyPlatform.y - GAME_CONSTANTS.COLLECTIBLES.RADIUS;
        } else {
          // If no platform nearby, spawn in air instead
          y = GAME_CONSTANTS.COLLECTIBLES.MIN_Y + 
            Math.random() * (GAME_CONSTANTS.CANVAS.GROUND_Y - GAME_CONSTANTS.COLLECTIBLES.MAX_Y_OFFSET - GAME_CONSTANTS.COLLECTIBLES.MIN_Y);
        }
      } else {
        // In air (increased from 30% to 70%)
        y = GAME_CONSTANTS.COLLECTIBLES.MIN_Y + 
          Math.random() * (GAME_CONSTANTS.CANVAS.GROUND_Y - GAME_CONSTANTS.COLLECTIBLES.MAX_Y_OFFSET - GAME_CONSTANTS.COLLECTIBLES.MIN_Y);
      }
      
      const collectible = this.createCollectibleItem(x, y, profile);
      this.addEntityIfClear('collectibles', collectible, GAME_CONSTANTS.DIRECTOR.SPAWN_EXCLUSION_RADIUS * 0.7);
    }
  }

  spawnPlatformRewardArcs(startX, endX, profile) {
    const platforms = this.obstacles.filter(obstacle =>
      obstacle.type === 'platform' &&
      obstacle.x >= startX &&
      obstacle.x < endX &&
      Math.random() < GAME_CONSTANTS.DIRECTOR.PLATFORM_REWARD_ARC_CHANCE * profile.rewardMultiplier
    );

    for (const platform of platforms) {
      const count = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const x = platform.x + 20 + t * Math.max(20, platform.width - 40);
        const arc = Math.sin(t * Math.PI) * 42;
        const y = platform.y - 34 - arc;
        const variant = i === Math.floor(count / 2) && Math.random() < 0.35 ? 'star' : null;
        const collectible = this.createCollectibleItem(x, y, profile, variant);
        this.addEntityIfClear('collectibles', collectible, 48);
      }
    }
  }

  createCollectibleItem(x, y, profile = null, variant = null) {
    if (variant && typeof WorldCollectible === 'function') {
      return new WorldCollectible(x, y, variant);
    }
    if (typeof WorldCollectible.createRandomItem === 'function') {
      return WorldCollectible.createRandomItem(x, y, profile);
    }
    return WorldCollectible.createRandomApple(x, y);
  }

  /**
   * Generate hazards within a chunk
   * @param {number} startX - Chunk start X position
   * @param {number} endX - Chunk end X position
   */
  generateHazardsInChunk(startX, endX, profile = this.director.getProfile(0)) {
    this.spawnAlongChunk(startX, endX, {
      minSpacing: GAME_CONSTANTS.HAZARDS.HAZARD_MIN_SPACING,
      randomSpacing: 200,
      spawnChance: GAME_CONSTANTS.HAZARDS.HAZARD_SPAWN_CHANCE * profile.hazardMultiplier,
      create: (x) => Hazard.createRandomHazard(x, GAME_CONSTANTS.CANVAS.GROUND_Y, this.game, profile),
      add: (hazard) => this.addEntityIfClear('hazards', hazard, GAME_CONSTANTS.DIRECTOR.SPAWN_EXCLUSION_RADIUS),
      advanceBy: (hazard) => hazard.width || 100
    });
  }

  /**
   * Generate moving platforms within a chunk
   * @param {number} startX - Chunk start X position
   * @param {number} endX - Chunk end X position
   */
  generateMovingPlatformsInChunk(startX, endX, profile = this.director.getProfile(0)) {
    this.spawnAlongChunk(startX, endX, {
      minSpacing: GAME_CONSTANTS.MOVING_PLATFORMS.MIN_SPACING,
      randomSpacing: 200,
      spawnChance: GAME_CONSTANTS.MOVING_PLATFORMS.SPAWN_CHANCE * profile.rewardMultiplier,
      create: (x) => {
        const y = GAME_CONSTANTS.CANVAS.GROUND_Y - 100 - Math.random() * 200;
        return MovingPlatform.createRandomMovingPlatform(x, y, this.game);
      },
      add: (platform) => this.movingPlatforms.push(platform),
      advanceBy: (platform) => platform.width
    });
  }

  /**
   * Generate power-ups within a chunk
   * @param {number} startX - Chunk start X position
   * @param {number} endX - Chunk end X position
   */
  generatePowerUpsInChunk(startX, endX, profile = this.director.getProfile(0)) {
    this.spawnAlongChunk(startX, endX, {
      minSpacing: GAME_CONSTANTS.POWER_UPS.POWER_UP_MIN_SPACING,
      randomSpacing: 300,
      spawnChance: GAME_CONSTANTS.POWER_UPS.POWER_UP_SPAWN_CHANCE * profile.rewardMultiplier,
      create: (x) => {
        const y = GAME_CONSTANTS.CANVAS.GROUND_Y - 50 - Math.random() * 150;
        return PowerUp.createRandomPowerUp(x, y, this.game);
      },
      add: (powerUp) => this.addEntityIfClear('powerUps', powerUp, GAME_CONSTANTS.DIRECTOR.SPAWN_EXCLUSION_RADIUS * 0.8),
      advanceBy: () => 100
    });
  }

  /**
   * Generate UFOs within a chunk with progressive difficulty
   * @param {number} startX - Chunk start X position
   * @param {number} endX - Chunk end X position
   * @param {number} playerWorldX - Player's current world X position
   */
  generateUFOsInChunk(startX, endX, profile = this.director.getProfile(0)) {
    this.spawnAlongChunk(startX, endX, {
      minSpacing: GAME_CONSTANTS.UFO.MIN_SPACING,
      randomSpacing: 400,
      getSpawnChance: (x) => this.calculateUFOSpawnChance(Math.abs(x - GAME_CONSTANTS.PLAYER.INITIAL_X)) * profile.hazardMultiplier,
      create: (x) => {
        const y = GAME_CONSTANTS.CANVAS.GROUND_Y -
          GAME_CONSTANTS.UFO.MIN_HEIGHT -
          Math.random() * (GAME_CONSTANTS.UFO.MAX_HEIGHT - GAME_CONSTANTS.UFO.MIN_HEIGHT);
        return UFO.createRandomUFO(x, y, this.game);
      },
      add: (ufo) => this.addEntityIfClear('ufos', ufo, GAME_CONSTANTS.DIRECTOR.SPAWN_EXCLUSION_RADIUS),
      advanceBy: () => 200
    });
  }
  
  /**
   * Calculate UFO spawn chance based on distance from starting point
   * @param {number} distanceFromStart - Distance from starting position
   * @returns {number} Spawn chance (0.0 to 1.0)
   */
  calculateUFOSpawnChance(distanceFromStart) {
    const startDistance = GAME_CONSTANTS.UFO.DIFFICULTY_START_DISTANCE;
    const maxDistance = GAME_CONSTANTS.UFO.DIFFICULTY_MAX_DISTANCE;
    const curve = GAME_CONSTANTS.UFO.DIFFICULTY_CURVE;
    
    // If we're before the start distance, use base spawn chance
    if (distanceFromStart < startDistance) {
      return GAME_CONSTANTS.UFO.BASE_SPAWN_CHANCE;
    }
    
    // If we're beyond max distance, use max spawn chance
    if (distanceFromStart >= maxDistance) {
      return GAME_CONSTANTS.UFO.MAX_SPAWN_CHANCE;
    }
    
    // Calculate difficulty progression using a power curve
    const progress = (distanceFromStart - startDistance) / (maxDistance - startDistance);
    const difficultyMultiplier = Math.pow(progress, curve);
    
    // Interpolate between base and max spawn chance
    const baseChance = GAME_CONSTANTS.UFO.BASE_SPAWN_CHANCE;
    const maxChance = GAME_CONSTANTS.UFO.MAX_SPAWN_CHANCE;
    
    return baseChance + (maxChance - baseChance) * difficultyMultiplier;
  }

  /**
   * Generate bombs within a chunk
   * @param {number} startX - Chunk start X position
   * @param {number} endX - Chunk end X position
   */
  generateBombsInChunk(startX, endX, profile = this.director.getProfile(0)) {
    let currentX = startX;
    
    while (currentX < endX) {
      // Check if we should spawn a bomb
      if (Math.random() < GAME_CONSTANTS.BOMB.SPAWN_CHANCE * profile.hazardMultiplier) {
        // Check minimum spacing from other bombs
        const tooClose = this.bombs.some(bomb => 
          Math.abs(bomb.x - currentX) < GAME_CONSTANTS.BOMB.MIN_SPACING
        );
        
        if (!tooClose) {
          // Spawn bomb on ground level (bottom edge at ground)
          const bombX = currentX + Math.random() * 200; // Random position within chunk
          const bombY = GAME_CONSTANTS.CANVAS.GROUND_Y - GAME_CONSTANTS.BOMB.BODY_HEIGHT / 2; // Bottom edge at ground
          
          const bomb = new Bomb(bombX, bombY);
          this.addEntityIfClear('bombs', bomb, GAME_CONSTANTS.DIRECTOR.SPAWN_EXCLUSION_RADIUS);
        }
      }
      
      // Move to next potential spawn location
      currentX += GAME_CONSTANTS.BOMB.MIN_SPACING;
    }
  }

  /**
   * Create an obstacle of specified type
   * @param {number} x - X position
   * @param {string} type - 'platform' or 'overhead'
   * @returns {Obstacle} Created obstacle
   */
  createObstacle(x, type) {
    const obstacle = new Obstacle(x, type);
    return obstacle;
  }

  getChunkGenerators() {
    return [
      (startX, endX, profile) => this.generateObstaclesInChunk(startX, endX, profile),
      (startX, endX, profile) => this.generateMovingPlatformsInChunk(startX, endX, profile),
      (startX, endX, profile) => this.generateCollectiblesInChunk(startX, endX, profile),
      (startX, endX, profile) => this.generateHazardsInChunk(startX, endX, profile),
      (startX, endX, profile) => this.generatePowerUpsInChunk(startX, endX, profile),
      (startX, endX, profile) => this.generateUFOsInChunk(startX, endX, profile),
      (startX, endX, profile) => this.generateBombsInChunk(startX, endX, profile)
    ];
  }

  getEntityCenter(entity) {
    const width = entity.width || entity.radius * 2 || 40;
    const height = entity.height || entity.radius * 2 || 40;
    return {
      x: entity.x + (entity.anchor === 'top-left' ? width / 2 : 0),
      y: entity.y - (entity.anchor === 'bottom-left' ? height / 2 : 0)
    };
  }

  isSpawnAreaClear(entity, radius = GAME_CONSTANTS.DIRECTOR.SPAWN_EXCLUSION_RADIUS) {
    const center = this.getEntityCenter(entity);
    const groups = [this.collectibles, this.hazards, this.powerUps, this.bombs];

    return groups.every(group => group.every(other => {
      const otherCenter = this.getEntityCenter(other);
      const xGap = Math.abs(center.x - otherCenter.x);
      const yGap = Math.abs(center.y - otherCenter.y);
      return xGap > radius || yGap > radius * 0.8;
    }));
  }

  addEntityIfClear(groupName, entity, radius = GAME_CONSTANTS.DIRECTOR.SPAWN_EXCLUSION_RADIUS) {
    if (this.isSpawnAreaClear(entity, radius)) {
      this[groupName].push(entity);
      return true;
    }
    return false;
  }

  spawnAlongChunk(startX, endX, config) {
    let currentX = startX;

    while (currentX < endX) {
      currentX += config.minSpacing + Math.random() * config.randomSpacing;

      const spawnChance = typeof config.getSpawnChance === 'function'
        ? config.getSpawnChance(currentX)
        : config.spawnChance;

      if (Math.random() < spawnChance && currentX < endX) {
        const entity = config.create(currentX);
        config.add(entity);
        currentX += config.advanceBy(entity);
      }
    }
  }

  getContentGroups() {
    return [
      { items: this.obstacles, width: item => item.width, draw: item => item.draw },
      { items: this.collectibles, width: item => item.radius * 2, draw: item => item.draw },
      { items: this.hazards, width: item => item.width || 100, draw: item => item.draw },
      { items: this.movingPlatforms, width: item => item.width, draw: item => item.draw },
      { items: this.powerUps, width: item => item.radius * 2, draw: item => item.draw },
      { items: this.ufos, width: item => item.width, draw: item => item.draw },
      { items: this.bombs, width: item => item.width, draw: item => item.draw }
    ];
  }

  reset() {
    this.obstacles = [];
    this.collectibles = [];
    this.hazards = [];
    this.movingPlatforms = [];
    this.powerUps = [];
    this.ufos = [];
    this.bombs = [];
    this.generatedChunks.clear();
    this.lastPlayerChunk = 0;
    this.generateInitialWorld();
  }

  /**
   * Find platform near a given X position
   * @param {number} x - X position to search near
   * @returns {Obstacle|null} Nearby platform or null
   */
  findNearbyPlatform(x) {
    return this.obstacles.find(obstacle => 
      obstacle.type === 'platform' && 
      Math.abs(obstacle.x - x) < 100
    ) || null;
  }

  /**
   * Clean up content that's too far from player
   * @param {number} playerWorldX - Player's world X position
   */
  cleanupDistantContent(playerWorldX) {
    for (const key of ['obstacles', 'collectibles', 'hazards', 'movingPlatforms', 'powerUps', 'ufos', 'bombs']) {
      this[key] = this[key].filter(item => Math.abs(item.x - playerWorldX) < this.cleanupDistance);
    }
    
    // Clean up chunk tracking for very distant chunks
    const currentChunk = Math.floor(playerWorldX / this.chunkSize);
    const maxChunkDistance = Math.ceil(this.cleanupDistance / this.chunkSize);
    
    for (const chunkIndex of this.generatedChunks) {
      if (Math.abs(chunkIndex - currentChunk) > maxChunkDistance) {
        this.generatedChunks.delete(chunkIndex);
      }
    }
  }

  /**
   * Draw the infinite ground
   * @param {CanvasRenderingContext2D} ctx - Canvas context
   */
  drawGround(ctx) {
    const bounds = this.camera.getBounds();
    
    // Draw ground line across the visible area
    ctx.strokeStyle = GAME_CONSTANTS.COLORS.FLOOR;
    ctx.lineWidth = GAME_CONSTANTS.DRAWING.FLOOR_LINE_WIDTH;
    ctx.beginPath();
    ctx.moveTo(0, GAME_CONSTANTS.CANVAS.GROUND_Y);
    ctx.lineTo(GAME_CONSTANTS.CANVAS.WIDTH, GAME_CONSTANTS.CANVAS.GROUND_Y);
    ctx.stroke();
  }

  /**
   * Draw all world objects (obstacles and collectibles)
   * @param {CanvasRenderingContext2D} ctx - Canvas context
   */
  draw(ctx) {
    // Draw ground
    this.drawGround(ctx);
    
    for (const group of this.getContentGroups()) {
      group.items.forEach(item => {
        if (this.camera.isVisible(item.x, group.width(item)) && typeof group.draw(item) === 'function') {
          item.draw(ctx, this.camera);
        }
      });
    }
  }

  /**
   * Get all obstacles for collision detection
   * @returns {Array} Array of obstacles
   */
  getObstacles() {
    return this.obstacles;
  }

  /**
   * Get all collectibles for collision detection
   * @returns {Array} Array of collectibles
   */
  getCollectibles() {
    return this.collectibles;
  }

  /**
   * Get all hazards for collision detection
   * @returns {Array} Array of hazards
   */
  getHazards() {
    return this.hazards;
  }

  /**
   * Get all moving platforms for collision detection
   * @returns {Array} Array of moving platforms
   */
  getMovingPlatforms() {
    return this.movingPlatforms;
  }

  /**
   * Get all power-ups for collision detection
   * @returns {Array} Array of power-ups
   */
  getPowerUps() {
    return this.powerUps;
  }

  /**
   * Get all UFOs for collision detection
   * @returns {Array} Array of UFOs
   */
  getUFOs() {
    return this.ufos;
  }

  /**
   * Get all bombs for collision detection
   * @returns {Array} Array of bombs
   */
  getBombs() {
    return this.bombs;
  }

  /**
   * Remove a collectible from the world (when collected)
   * @param {WorldCollectible} collectible - Collectible to remove
   */
  removeCollectible(collectible) {
    const index = this.collectibles.indexOf(collectible);
    if (index > -1) {
      this.collectibles.splice(index, 1);
    }
  }

  /**
   * Remove a power-up from the world (when collected)
   * @param {PowerUp} powerUp - Power-up to remove
   */
  removePowerUp(powerUp) {
    const index = this.powerUps.indexOf(powerUp);
    if (index > -1) {
      this.powerUps.splice(index, 1);
    }
  }
}
