(function installNeonArcaneCoreDefenseGame(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;
  const HUD_INTERVAL = 0.08;

  class NeonArcaneCoreDefenseGame {
    constructor(documentRef, hostWindow) {
      this.document = documentRef;
      this.window = hostWindow || global;
      this.canvas = this.document.getElementById('game');
      this.renderer = acd.createRenderer(this.canvas, this.window);
      this.hud = acd.getHudDom(this.document);
      this.dom = acd.getOverlayDom(this.document);
      this.audio = acd.createAudio(this.window);
      this.state = null;
      this.rafId = null;
      this.lastFrame = 0;
      this.lastMode = null;
      this.hudAccum = 0;
      this.needsIdleDraw = true;
      this.unbindInput = null;
      this.handleResize = () => {
        this.renderer.resize(this.state);
        this.needsIdleDraw = true;
      };
      this.handleVisibilityChange = () => {
        if (!this.document.hidden) {
          this.lastFrame = this.window.performance && this.window.performance.now ? this.window.performance.now() : 0;
          this.needsIdleDraw = true;
        }
      };
    }

    init() {
      this.renderer.resize(this.state);
      this.unbindInput = acd.bindInput(this);
      this.window.addEventListener('resize', this.handleResize);
      if (this.document && this.document.addEventListener) {
        this.document.addEventListener('visibilitychange', this.handleVisibilityChange);
      }
      this.startLoop();
      return this;
    }

    startRun(seed, starterId) {
      let runSeed = seed;
      let selectedStarter = starterId;
      if (typeof seed === 'string') {
        selectedStarter = seed;
        runSeed = undefined;
      }
      this.state = acd.createRun(runSeed, {
        width: this.window.innerWidth || 960,
        height: this.window.innerHeight || 640
      }, selectedStarter || 'railgun');
      this.state.audio = this.audio;
      this.audio.ensureContext();
      this.audio.play('start');
      acd.syncDrones(this.state);
      acd.hideAllOverlays(this.dom);
      this.lastFrame = this.window.performance && this.window.performance.now ? this.window.performance.now() : 0;
      this.lastMode = this.state.mode;
      this.hudAccum = 0;
      this.needsIdleDraw = true;
      this.renderer.resize(this.state);
      acd.updateHud(this.state, this.hud);
    }

    chooseUpgrade(upgradeId) {
      if (!this.state || !acd.chooseUpgrade(this.state, upgradeId)) return false;
      this.audio.play('upgrade');
      this.dom.upgradeOverlay.classList.remove('show');
      this.hudAccum = 0;
      this.needsIdleDraw = true;
      acd.updateHud(this.state, this.hud);
      this.lastMode = this.state.mode;
      return true;
    }

    purchaseTalent(familyId, branchId) {
      if (!this.state || !acd.purchaseTalent(this.state, familyId, branchId)) return false;
      this.audio.play('upgrade');
      acd.renderUpgradeOverlay(this.state, this.dom, upgradeId => this.chooseUpgrade(upgradeId), (family, branch) => this.purchaseTalent(family, branch));
      this.hudAccum = 0;
      this.needsIdleDraw = true;
      acd.updateHud(this.state, this.hud);
      return true;
    }

    togglePause() {
      if (!this.state) return;
      if (this.state.mode === 'playing') {
        this.state.mode = 'paused';
        acd.addFloatText(this.state, this.state.center.x, this.state.center.y - 105, 'PAUSED', '#ffd166', 18);
      } else if (this.state.mode === 'paused') {
        this.state.mode = 'playing';
        this.lastFrame = this.window.performance && this.window.performance.now ? this.window.performance.now() : 0;
      }
      this.needsIdleDraw = true;
      this.lastMode = this.state.mode;
    }

    hasActiveAmbientMotion() {
      if (!this.state) return false;
      return (
        this.state.particles.length > 0 ||
        this.state.floatTexts.length > 0 ||
        this.state.shardOrbs.length > 0 ||
        (this.state.shakePower || 0) > 0.1
      );
    }

    startLoop() {
      if (this.rafId) return;
      const tick = now => {
        if (this.document && this.document.hidden) {
          this.lastFrame = now;
          this.rafId = this.window.requestAnimationFrame(tick);
          return;
        }

        const dt = this.state ? Math.max(0, (now - this.lastFrame) / 1000) : 0;
        if (this.state) this.lastFrame = now;

        if (!this.state) {
          if (this.needsIdleDraw) {
            this.renderer.draw(null);
            this.needsIdleDraw = false;
          }
          this.rafId = this.window.requestAnimationFrame(tick);
          return;
        }

        const isPlaying = this.state.mode === 'playing';
        const hasMotion = isPlaying || this.hasActiveAmbientMotion();

        if (hasMotion) {
          acd.updateCombat(this.state, dt);
        }
        const modeChanged = this.handleModeChange();

        this.hudAccum += dt;
        if (modeChanged || (isPlaying && this.hudAccum >= HUD_INTERVAL)) {
          this.hudAccum = 0;
          acd.updateHud(this.state, this.hud);
        } else if (!isPlaying && hasMotion && this.hudAccum >= HUD_INTERVAL) {
          this.hudAccum = 0;
          acd.updateHud(this.state, this.hud);
        }

        if (hasMotion || modeChanged || this.needsIdleDraw) {
          this.renderer.draw(this.state);
          this.needsIdleDraw = false;
        }

        this.rafId = this.window.requestAnimationFrame(tick);
      };
      this.rafId = this.window.requestAnimationFrame(tick);
    }

    handleModeChange() {
      if (!this.state || this.state.mode === this.lastMode) return false;

      if (this.state.mode === 'levelUp') {
        acd.renderUpgradeOverlay(this.state, this.dom, upgradeId => this.chooseUpgrade(upgradeId), (family, branch) => this.purchaseTalent(family, branch));
      } else if (this.state.mode === 'gameOver') {
        acd.renderGameOver(this.state, this.dom);
      }

      this.lastMode = this.state.mode;
      this.needsIdleDraw = true;
      return true;
    }

    destroy() {
      if (this.rafId) {
        this.window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.unbindInput) this.unbindInput();
      this.window.removeEventListener('resize', this.handleResize);
      if (this.document && this.document.removeEventListener) {
        this.document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      }
      if (this.window.NeonArcaneCoreDefenseApp === this) {
        this.window.NeonArcaneCoreDefenseApp = null;
      }
    }
  }

  acd.NeonArcaneCoreDefenseGame = NeonArcaneCoreDefenseGame;
})(typeof window !== 'undefined' ? window : globalThis);
