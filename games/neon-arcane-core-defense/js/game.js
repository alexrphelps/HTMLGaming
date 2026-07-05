(function installNeonArcaneCoreDefenseGame(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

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
      this.unbindInput = null;
      this.handleResize = () => this.renderer.resize(this.state);
    }

    init() {
      this.renderer.resize(this.state);
      this.unbindInput = acd.bindInput(this);
      this.window.addEventListener('resize', this.handleResize);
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
      this.renderer.resize(this.state);
      acd.updateHud(this.state, this.hud);
    }

    chooseUpgrade(upgradeId) {
      if (!this.state || !acd.chooseUpgrade(this.state, upgradeId)) return false;
      this.audio.play('upgrade');
      this.dom.upgradeOverlay.classList.remove('show');
      acd.updateHud(this.state, this.hud);
      this.lastMode = this.state.mode;
      return true;
    }

    purchaseTalent(familyId, branchId) {
      if (!this.state || !acd.purchaseTalent(this.state, familyId, branchId)) return false;
      this.audio.play('upgrade');
      acd.renderUpgradeOverlay(this.state, this.dom, upgradeId => this.chooseUpgrade(upgradeId), (family, branch) => this.purchaseTalent(family, branch));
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
      }
      this.lastMode = this.state.mode;
    }

    startLoop() {
      if (this.rafId) return;
      const tick = now => {
        const dt = this.state ? (now - this.lastFrame) / 1000 : 0;
        if (this.state) this.lastFrame = now;

        acd.updateCombat(this.state, dt);
        this.handleModeChange();
        acd.updateHud(this.state, this.hud);
        this.renderer.draw(this.state);
        this.rafId = this.window.requestAnimationFrame(tick);
      };
      this.rafId = this.window.requestAnimationFrame(tick);
    }

    handleModeChange() {
      if (!this.state || this.state.mode === this.lastMode) return;

      if (this.state.mode === 'levelUp') {
        acd.renderUpgradeOverlay(this.state, this.dom, upgradeId => this.chooseUpgrade(upgradeId), (family, branch) => this.purchaseTalent(family, branch));
      } else if (this.state.mode === 'gameOver') {
        acd.renderGameOver(this.state, this.dom);
      }

      this.lastMode = this.state.mode;
    }

    destroy() {
      if (this.rafId) {
        this.window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.unbindInput) this.unbindInput();
      this.window.removeEventListener('resize', this.handleResize);
      if (this.window.NeonArcaneCoreDefenseApp === this) {
        this.window.NeonArcaneCoreDefenseApp = null;
      }
    }
  }

  acd.NeonArcaneCoreDefenseGame = NeonArcaneCoreDefenseGame;
})(typeof window !== 'undefined' ? window : globalThis);
