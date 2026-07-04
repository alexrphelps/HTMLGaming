// Game class manages state, rendering, scoring, missions, and the update loop.

class Game {
  constructor() {
    this.width = GAME_CONSTANTS.CANVAS.WIDTH;
    this.height = GAME_CONSTANTS.CANVAS.HEIGHT;
    this.groundY = GAME_CONSTANTS.CANVAS.GROUND_Y;

    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.pointerStartHandler = () => {
      if (this.gameState === GAME_CONSTANTS.GAME_STATES.READY || this.gameState === GAME_CONSTANTS.GAME_STATES.GAME_OVER) {
        this.startRun();
      }
    };
    this.canvas.addEventListener('pointerdown', this.pointerStartHandler);
    this.responsiveCanvas = new StickpersonResponsiveCanvas(this.canvas, document.getElementById('gameShell'));
    this.resizeHandler = () => this.responsiveCanvas.apply();
    window.addEventListener('resize', this.resizeHandler);
    this.responsiveCanvas.apply();

    this.camera = new Camera();
    this.world = new World(this.camera, this);
    this.input = new InputHandler();
    this.player = new Player(this);
    this.score = new Score();
    this.runStats = new StickpersonRunStats();
    this.missions = new StickpersonMissionSystem(this.runStats);
    this.pickupText = new StickpersonPickupText();

    this.gameState = GAME_CONSTANTS.GAME_STATES.READY;
    this.ashPile = null;
    this.deathTime = 0;
    this.showGameOver = false;
    this.gameOverAlpha = 0;
    this.deathCause = null;
    this.slowMotionTimer = 0;
    this.pauseKeyWasPressed = false;

    this.isRunning = false;
    this.animationFrameId = null;
    this.lastFrameTimestamp = 0;

    this.player.resetForRun(this.groundY);
    this.world.generateInitialWorld();
    this.camera.setPosition(this.player.worldX - GAME_CONSTANTS.WORLD.CAMERA_OFFSET_X);
  }

  update(deltaMs = GAME_CONSTANTS.PERFORMANCE.FRAME_TIME) {
    this.handleGlobalInput();

    if (this.gameState === GAME_CONSTANTS.GAME_STATES.READY) {
      this.pickupText.update(deltaMs);
      return;
    }

    if (this.gameState === GAME_CONSTANTS.GAME_STATES.PAUSED) {
      return;
    }

    if (this.gameState === GAME_CONSTANTS.GAME_STATES.PLAYING) {
      const worldDelta = this.getWorldDelta(deltaMs);

      this.player.update(this.input, deltaMs);
      this.player.updatePowerUps(deltaMs);
      this.handleCollisions(deltaMs);
      this.camera.update(this.player.worldX, this.player.direction);
      this.player.updateScreenPosition(this.camera);
      this.world.update(this.player.worldX);

      this.world.getCollectibles().forEach(collectible => collectible.update(worldDelta));
      this.world.getHazards().forEach(hazard => hazard.update(worldDelta));
      this.world.getMovingPlatforms().forEach(platform => platform.update(worldDelta));
      this.world.getPowerUps().forEach(powerUp => powerUp.update(deltaMs));
      this.world.getUFOs().forEach(ufo => ufo.update(worldDelta));
      this.world.getBombs().forEach(bomb => bomb.update(worldDelta));
      this.pickupText.update(deltaMs);

      if (this.slowMotionTimer > 0) {
        this.slowMotionTimer = Math.max(0, this.slowMotionTimer - deltaMs);
      }

      const profile = this.world.director.getProfile(Math.abs(this.player.worldX - GAME_CONSTANTS.PLAYER.INITIAL_X));
      this.runStats.update(deltaMs, this.player.worldX);
      this.missions.updateRunState(profile);
      this.score.currentScore = this.runStats.score;
    } else if (this.gameState === GAME_CONSTANTS.GAME_STATES.GAME_OVER) {
      if (this.ashPile) {
        this.ashPile.update(deltaMs);
      }
      this.pickupText.update(deltaMs);
      this.updateDeathAnimation();
      this.handleGameOverInput();
    }
  }

  getWorldDelta(deltaMs) {
    return this.slowMotionTimer > 0
      ? deltaMs * GAME_CONSTANTS.ITEMS.SLOW_MOTION_SCALE
      : deltaMs;
  }

  handleGlobalInput() {
    const pausePressed = GAME_CONSTANTS.CONTROLS.PAUSE.some(key => this.input.keys[key]);
    if (pausePressed && !this.pauseKeyWasPressed) {
      if (this.gameState === GAME_CONSTANTS.GAME_STATES.PLAYING) {
        this.gameState = GAME_CONSTANTS.GAME_STATES.PAUSED;
      } else if (this.gameState === GAME_CONSTANTS.GAME_STATES.PAUSED) {
        this.gameState = GAME_CONSTANTS.GAME_STATES.PLAYING;
      }
    }
    this.pauseKeyWasPressed = pausePressed;

    const startPressed = this.input.keys[' '] || this.input.keys['r'] || this.input.keys['R'];
    if (this.gameState === GAME_CONSTANTS.GAME_STATES.READY && startPressed) {
      this.startRun();
    }
  }

  startRun() {
    this.resetRunState();
    this.gameState = GAME_CONSTANTS.GAME_STATES.PLAYING;
  }

  handleCollisions(deltaMs = GAME_CONSTANTS.PERFORMANCE.FRAME_TIME) {
    this.player.handleGroundCollision();

    for (const obstacle of this.world.getObstacles()) {
      const collision = obstacle.checkCollision(this.player);
      if (!collision) continue;

      if (collision.direction === 'top' && obstacle.type === 'platform' && this.player.vy >= 0) {
        this.player.handlePlatformCollision(obstacle);
      } else if (collision.direction === 'bottom' && obstacle.type === 'platform' && this.player.vy < 0) {
        this.player.vy = 0;
        const playerHeight = StickpersonGeometry.getPlayerHeight(this.player);
        this.player.y = obstacle.y + obstacle.height + playerHeight;
      } else if ((collision.direction === 'left' || collision.direction === 'right') && obstacle.type === 'platform') {
        this.player.worldX = collision.direction === 'left'
          ? obstacle.x - this.player.width / 2
          : obstacle.x + obstacle.width + this.player.width / 2;
        this.player.vx = 0;
      }
    }

    this.clearExpiredPlatformCarry();
    this.handleCollectibleCollisions();
    this.handleHazardCollisions();
    this.handleMovingPlatformCollisions();
    this.handlePowerUpCollisions();

    if (this.player.magnetActive) {
      this.handleMagnetEffect(deltaMs);
    }

    for (const ufo of this.world.getUFOs()) {
      if (ufo.checkCollision(this.player)) {
        if (this.absorbHit('Shield blocked UFO')) break;
        this.triggerGameOver('ufo');
        break;
      }
    }

    for (const bomb of this.world.getBombs()) {
      if (bomb.checkCollision(this.player)) {
        bomb.explode();
        if (this.absorbHit('Shield blocked bomb')) break;
        this.triggerGameOver('bomb');
        break;
      }
    }
  }

  clearExpiredPlatformCarry() {
    if (!this.player.isGrounded || !this.player.standingOnPlatform) return;

    const platform = this.player.standingOnPlatform;
    const playerLeft = this.player.worldX - this.player.width / 2;
    const playerRight = this.player.worldX + this.player.width / 2;

    if (playerRight <= platform.x || playerLeft >= platform.x + platform.width) {
      this.player.isGrounded = false;
      platform.playerOnPlatform = false;
      this.player.standingOnPlatform = null;
    }
  }

  handleCollectibleCollisions() {
    for (const collectible of [...this.world.getCollectibles()]) {
      if (collectible.checkCollision(this.player)) {
        this.collectWorldItem(collectible);
        this.world.removeCollectible(collectible);
      }
    }
  }

  handleHazardCollisions() {
    let touchingQuicksand = false;
    let touchingWind = false;

    for (const hazard of this.world.getHazards()) {
      const collision = hazard.checkCollision(this.player);
      if (!collision) continue;

      if (collision.type === 'damage') {
        this.handlePlayerDamage(collision.damage);
      } else if (collision.type === 'platform') {
        this.player.handlePlatformCollision(collision.platform);
      } else if (collision.type === 'quicksand') {
        this.player.applyHazardEffect('quicksand', collision.hazard);
        touchingQuicksand = true;
      } else if (collision.type === 'wind') {
        this.player.applyHazardEffect('wind', collision);
        touchingWind = true;
      }
    }

    if (!touchingQuicksand) this.player.removeHazardEffect('quicksand');
    if (!touchingWind) this.player.removeHazardEffect('wind');
  }

  handleMovingPlatformCollisions() {
    for (const platform of this.world.getMovingPlatforms()) {
      const collision = platform.checkCollision(this.player);
      if (collision) {
        if (collision.direction === 'top' && this.player.vy >= 0) {
          this.player.handlePlatformCollision(platform);
          platform.playerOnPlatform = true;
        } else if (collision.direction === 'bottom' && this.player.vy < 0) {
          this.player.vy = 0;
          this.player.y = platform.y + platform.height;
        } else if (collision.direction === 'left' || collision.direction === 'right') {
          this.player.worldX = collision.direction === 'left'
            ? platform.x - this.player.width / 2
            : platform.x + platform.width + this.player.width / 2;
          this.player.vx = 0;
        }
      } else {
        platform.playerOnPlatform = false;
      }
    }
  }

  handlePowerUpCollisions() {
    for (const powerUp of [...this.world.getPowerUps()]) {
      if (powerUp.checkCollision(this.player)) {
        const powerUpType = powerUp.collect();
        this.applyPowerUpReward(powerUpType, powerUp.x, powerUp.y);
        this.world.removePowerUp(powerUp);
      }
    }
  }

  collectWorldItem(collectible) {
    if (collectible.collected) return;
    collectible.collected = true;

    const multiplier = this.player.scoreDoublerActive ? GAME_CONSTANTS.POWER_UPS.SCORE_DOUBLER_MULTIPLIER : 1;
    const scored = this.runStats.recordPickup(collectible.variant, collectible.scoreValue, {
      multiplier,
      comboBonus: collectible.comboBonus
    });

    this.applyCollectibleEffect(collectible);
    this.missions.recordEvent('collect', { variant: collectible.variant });
    this.missions.recordEvent('combo', { combo: this.runStats.combo });
    this.score.currentScore = this.runStats.score;

    const sign = scored >= 0 ? '+' : '';
    this.pickupText.add(`${collectible.label} ${sign}${scored}`, collectible.x, collectible.y - 24, collectible.color);
  }

  applyCollectibleEffect(collectible) {
    if (collectible.effect === 'slow') {
      this.slowMotionTimer = GAME_CONSTANTS.ITEMS.SLOW_MOTION_DURATION;
    } else if (collectible.effect === 'shield') {
      this.applyPowerUpReward('shield', collectible.x, collectible.y, false);
    } else if (collectible.effect === 'mystery') {
      const rewards = ['doubler', 'glide', 'shield', 'dash', 'magnet'];
      const reward = rewards[Math.floor(Math.random() * rewards.length)];
      this.applyPowerUpReward(reward, collectible.x, collectible.y, false);
      this.pickupText.add(`Mystery: ${this.getPowerUpLabel(reward)}`, collectible.x, collectible.y - 48, GAME_CONSTANTS.HUD.WARNING);
    }
  }

  applyPowerUpReward(powerUpType, x, y, addScore = true) {
    this.player.applyPowerUp(powerUpType);
    this.runStats.recordPowerUp();
    this.missions.recordEvent('powerup', { powerUpType });
    if (addScore) {
      this.runStats.addScore(1, { multiplier: this.player.scoreDoublerActive ? 2 : 1 });
      this.score.currentScore = this.runStats.score;
    }
    this.pickupText.add(this.getPowerUpLabel(powerUpType), x, y - 26, GAME_CONSTANTS.HUD.ACCENT);
  }

  getPowerUpLabel(powerUpType) {
    const labels = {
      speed: 'Speed Boots',
      magnet: 'Magnet',
      shrink: 'Shrink',
      grow: 'Grow',
      shield: 'Shield',
      glide: 'Glide Cape',
      doubler: 'Score Doubler',
      dash: 'Dash Charge'
    };
    return labels[powerUpType] || 'Power-up';
  }

  handlePlayerDamage() {
    if (this.absorbHit('Shield blocked hazard')) return;
    if (!this.player.takeDamage(1)) return;

    const invincibilityTimer = this.player.invincibilityTimer;
    this.player.resetForRun(this.groundY);
    this.player.invincible = true;
    this.player.invincibilityTimer = invincibilityTimer;
    this.pickupText.add('Ouch! Back to start', this.player.worldX, this.player.y - 90, GAME_CONSTANTS.HUD.DANGER);
  }

  absorbHit(message) {
    if (!this.player.consumeShield()) return false;
    this.pickupText.add(message, this.player.worldX, this.player.y - 110, GAME_CONSTANTS.HUD.ACCENT);
    return true;
  }

  handleMagnetEffect(deltaMs = GAME_CONSTANTS.PERFORMANCE.FRAME_TIME) {
    const playerBounds = StickpersonGeometry.getPlayerBounds(this.player);
    for (const collectible of this.world.getCollectibles()) {
      const distance = StickpersonGeometry.distance(collectible.x, collectible.y, playerBounds.centerX, playerBounds.centerY);
      if (distance <= GAME_CONSTANTS.POWER_UPS.MAGNET_RANGE && distance > 0) {
        const moveDistance = GAME_CONSTANTS.POWER_UPS.MAGNET_FORCE * StickpersonGeometry.getFrameScale(deltaMs);
        collectible.x += ((playerBounds.centerX - collectible.x) / distance) * moveDistance;
        collectible.y += ((playerBounds.centerY - collectible.y) / distance) * moveDistance;
      }
    }
  }

  triggerGameOver(deathCause = 'bomb') {
    this.gameState = GAME_CONSTANTS.GAME_STATES.GAME_OVER;
    this.deathTime = Date.now();
    this.showGameOver = false;
    this.gameOverAlpha = 0;
    this.deathCause = deathCause;
    this.runStats.finalizeRun();

    this.ashPile = deathCause === 'ufo'
      ? new UFOAshPile(this.player.worldX, this.player.y)
      : new AshPile(this.player.worldX, this.player.y);
  }

  updateDeathAnimation() {
    const timeSinceDeath = Date.now() - this.deathTime;
    if (timeSinceDeath >= GAME_CONSTANTS.GAME_OVER.DEATH_DELAY) {
      this.showGameOver = true;
      const fadeProgress = Math.min((timeSinceDeath - GAME_CONSTANTS.GAME_OVER.DEATH_DELAY) / GAME_CONSTANTS.GAME_OVER.FADE_DURATION, 1);
      this.gameOverAlpha = GAME_CONSTANTS.GAME_OVER.FADE_START_ALPHA +
        (GAME_CONSTANTS.GAME_OVER.FADE_END_ALPHA - GAME_CONSTANTS.GAME_OVER.FADE_START_ALPHA) * fadeProgress;
    }
  }

  handleGameOverInput() {
    if (this.input.keys[' '] || this.input.keys['r'] || this.input.keys['R']) {
      this.startRun();
    }
  }

  resetRunState() {
    this.ashPile = null;
    this.deathTime = 0;
    this.showGameOver = false;
    this.gameOverAlpha = 0;
    this.deathCause = null;
    this.slowMotionTimer = 0;
    this.pickupText.reset();
    this.runStats.resetRun();
    this.missions.reset();
    this.score.reset();
    this.player.resetForRun(this.groundY);
    this.world.reset();
    this.camera.setPosition(this.player.worldX - GAME_CONSTANTS.WORLD.CAMERA_OFFSET_X);
  }

  restartGame() {
    this.startRun();
  }

  draw() {
    this.drawBackground();
    this.world.draw(this.ctx);

    if (this.gameState !== GAME_CONSTANTS.GAME_STATES.GAME_OVER) {
      this.player.draw(this.ctx);
    }

    if (this.gameState === GAME_CONSTANTS.GAME_STATES.GAME_OVER && this.ashPile) {
      this.ashPile.draw(this.ctx, this.camera);
    }

    this.pickupText.draw(this.ctx, this.camera);
    this.drawHUD();

    if (this.gameState === GAME_CONSTANTS.GAME_STATES.READY) {
      this.drawReadyOverlay();
    } else if (this.gameState === GAME_CONSTANTS.GAME_STATES.PAUSED) {
      this.drawPauseOverlay();
    } else if (this.gameState === GAME_CONSTANTS.GAME_STATES.GAME_OVER) {
      this.drawGameOverScreen();
    }
  }

  drawBackground() {
    const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
    gradient.addColorStop(0, GAME_CONSTANTS.COLORS.SKY_TOP);
    gradient.addColorStop(1, GAME_CONSTANTS.COLORS.SKY_BOTTOM);
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, this.width, this.height);

    this.ctx.strokeStyle = 'rgba(127, 255, 212, 0.08)';
    this.ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      const y = 90 + i * 56;
      this.ctx.beginPath();
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(this.width, y + Math.sin(i) * 22);
      this.ctx.stroke();
    }
  }

  drawHUD() {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `bold 22px ${GAME_CONSTANTS.HUD.FONT_FAMILY}`;
    ctx.textBaseline = 'top';
    this.drawPanel(18, 18, 360, 124);
    ctx.fillStyle = GAME_CONSTANTS.HUD.PRIMARY;
    ctx.fillText(`Score ${this.runStats.score}`, 38, 34);
    ctx.fillStyle = GAME_CONSTANTS.HUD.ACCENT;
    ctx.fillText(`${this.runStats.distance}m`, 38, 66);
    ctx.fillStyle = this.runStats.combo > 1 ? GAME_CONSTANTS.HUD.WARNING : GAME_CONSTANTS.HUD.MUTED;
    ctx.fillText(`Combo x${this.runStats.combo || 0}`, 160, 66);
    ctx.fillStyle = GAME_CONSTANTS.HUD.MUTED;
    ctx.font = `16px ${GAME_CONSTANTS.HUD.FONT_FAMILY}`;
    ctx.fillText(`Best ${this.runStats.best.bestScore} / ${this.runStats.best.bestDistance}m`, 38, 102);

    this.drawPanel(this.width - 430, 18, 412, 142);
    ctx.fillStyle = GAME_CONSTANTS.HUD.PRIMARY;
    ctx.font = `bold 18px ${GAME_CONSTANTS.HUD.FONT_FAMILY}`;
    ctx.fillText('Run Missions', this.width - 408, 34);
    ctx.font = `15px ${GAME_CONSTANTS.HUD.FONT_FAMILY}`;
    this.missions.getMissions().forEach((mission, index) => {
      const y = 64 + index * 28;
      const state = mission.completed ? '[done]' : mission.failed ? '[miss]' : `[${Math.floor(mission.progress)}/${mission.target}]`;
      ctx.fillStyle = mission.completed ? GAME_CONSTANTS.HUD.ACCENT : mission.failed ? GAME_CONSTANTS.HUD.DANGER : GAME_CONSTANTS.HUD.MUTED;
      ctx.fillText(`${state} ${mission.label}`, this.width - 408, y);
    });

    this.drawActiveEffects(ctx);
    ctx.restore();
  }

  drawActiveEffects(ctx) {
    const effects = [];
    if (this.player.speedMultiplier > 1) effects.push(`Speed ${Math.ceil(this.player.powerUpTimers.speed / 1000)}s`);
    if (this.player.magnetActive) effects.push(`Magnet ${Math.ceil(this.player.powerUpTimers.magnet / 1000)}s`);
    if (this.player.shieldActive) effects.push(`Shield ${Math.ceil(this.player.powerUpTimers.shield / 1000)}s`);
    if (this.player.glideActive) effects.push(`Glide ${Math.ceil(this.player.powerUpTimers.glide / 1000)}s`);
    if (this.player.scoreDoublerActive) effects.push(`2x ${Math.ceil(this.player.powerUpTimers.doubler / 1000)}s`);
    if (this.player.dashCharges > 0) effects.push(`Dash ${this.player.dashCharges}`);
    if (this.slowMotionTimer > 0) effects.push(`Slow ${Math.ceil(this.slowMotionTimer / 1000)}s`);

    if (effects.length === 0) return;
    this.drawPanel(18, 154, 360, 42);
    ctx.fillStyle = GAME_CONSTANTS.HUD.ACCENT;
    ctx.font = `15px ${GAME_CONSTANTS.HUD.FONT_FAMILY}`;
    ctx.fillText(effects.join('  |  '), 38, 168);
  }

  drawPanel(x, y, width, height) {
    this.ctx.fillStyle = GAME_CONSTANTS.HUD.PANEL_COLOR;
    this.ctx.strokeStyle = GAME_CONSTANTS.HUD.PANEL_STROKE;
    this.ctx.lineWidth = 1;
    this.ctx.beginPath();
    this.ctx.roundRect(x, y, width, height, 8);
    this.ctx.fill();
    this.ctx.stroke();
  }

  drawReadyOverlay() {
    this.drawCenterOverlay('Stickman Arcade Runner', [
      'Collect chains of pickups, finish missions, and survive the weird stuff.',
      'Move: A/D or arrows   Jump: Space/W   Crouch: S/Down',
      'Shift uses dash charges. P or Esc pauses.',
      'Press Space or click to start'
    ], GAME_CONSTANTS.HUD.ACCENT);
  }

  drawPauseOverlay() {
    this.drawCenterOverlay('Paused', ['Press P or Esc to resume'], GAME_CONSTANTS.HUD.WARNING);
  }

  drawGameOverScreen() {
    if (!this.showGameOver) return;
    this.ctx.save();
    this.ctx.globalAlpha = this.gameOverAlpha;
    this.ctx.fillStyle = GAME_CONSTANTS.GAME_OVER.OVERLAY_COLOR;
    this.ctx.fillRect(0, 0, this.width, this.height);
    this.ctx.globalAlpha = 1;
    this.drawCenterOverlay('Run Over', [
      `Score ${this.runStats.score}   Distance ${this.runStats.distance}m`,
      `Best ${this.runStats.best.bestScore}   Best Distance ${this.runStats.best.bestDistance}m`,
      `Missions completed this run: ${this.runStats.missionsCompletedThisRun}`,
      'Press Space, R, or click to restart'
    ], GAME_CONSTANTS.HUD.DANGER);
    this.ctx.restore();
  }

  drawCenterOverlay(title, lines, accent) {
    const panelWidth = 760;
    const panelHeight = 270;
    const x = (this.width - panelWidth) / 2;
    const y = (this.height - panelHeight) / 2;
    this.drawPanel(x, y, panelWidth, panelHeight);

    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillStyle = accent;
    this.ctx.font = `bold 44px ${GAME_CONSTANTS.HUD.FONT_FAMILY}`;
    this.ctx.fillText(title, this.width / 2, y + 58);

    this.ctx.font = `20px ${GAME_CONSTANTS.HUD.FONT_FAMILY}`;
    lines.forEach((line, index) => {
      this.ctx.fillStyle = index === lines.length - 1 ? GAME_CONSTANTS.HUD.PRIMARY : GAME_CONSTANTS.HUD.MUTED;
      this.ctx.fillText(line, this.width / 2, y + 112 + index * 34);
    });

    this.ctx.textAlign = 'left';
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastFrameTimestamp = 0;
    this.animationFrameId = requestAnimationFrame((timestamp) => this.loop(timestamp));
  }

  stop() {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  destroy() {
    this.stop();
    this.input.destroy();
    this.canvas.removeEventListener('pointerdown', this.pointerStartHandler);
    window.removeEventListener('resize', this.resizeHandler);
  }

  loop(timestamp = 0) {
    if (!this.isRunning) return;

    if (!this.lastFrameTimestamp) {
      this.lastFrameTimestamp = timestamp;
    }
    const rawDelta = timestamp - this.lastFrameTimestamp;
    const deltaMs = Math.min(
      rawDelta || GAME_CONSTANTS.PERFORMANCE.FRAME_TIME,
      GAME_CONSTANTS.PERFORMANCE.MAX_DELTA_TIME
    );
    this.lastFrameTimestamp = timestamp;

    this.update(deltaMs);
    this.draw();
    this.animationFrameId = requestAnimationFrame((nextTimestamp) => this.loop(nextTimestamp));
  }
}
