(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  class ArcaneCoreDefenseGame {
    constructor(documentRef, windowRef) {
      this.document = documentRef;
      this.window = windowRef || global;
      this.dom = this.queryDom();
      this.state = acd.createRun(Date.now());
      this.renderer = new acd.Renderer(this.dom.canvas, this.window);
      this.audio = new acd.ArcaneAudio(this.window);
      this.input = new acd.InputController(this);
      this.rafId = 0;
      this.lastTime = 0;
      this.boundFrame = time => this.frame(time);
      this.boundResize = () => this.resize();
      this.boundPrimary = () => this.handlePrimary();
      this.boundSecondary = () => this.toggleMute();
      this.boundCardClick = event => this.handleCardClick(event);
      this.previousMode = this.state.mode;
      this.previousKills = 0;
      this.previousBosses = 0;
    }

    queryDom() {
      return {
        canvas: this.document.getElementById('game'),
        overlay: this.document.getElementById('overlay'),
        overlayTitle: this.document.getElementById('overlayTitle'),
        overlayText: this.document.getElementById('overlayText'),
        overlayStats: this.document.getElementById('overlayStats'),
        upgradeCards: this.document.getElementById('upgradeCards'),
        primaryBtn: this.document.getElementById('primaryBtn'),
        secondaryBtn: this.document.getElementById('secondaryBtn'),
        buildTitle: this.document.getElementById('buildTitle'),
        hpMeter: this.document.getElementById('hpMeter'),
        shieldMeter: this.document.getElementById('shieldMeter'),
        xpMeter: this.document.getElementById('xpMeter'),
        runStats: this.document.getElementById('runStats'),
        mutationStrip: this.document.getElementById('mutationStrip')
      };
    }

    init() {
      this.dom.primaryBtn.addEventListener('click', this.boundPrimary);
      this.dom.secondaryBtn.addEventListener('click', this.boundSecondary);
      this.dom.upgradeCards.addEventListener('click', this.boundCardClick);
      this.window.addEventListener('resize', this.boundResize);
      this.input.bind();
      this.resize();
      acd.updateHud(this);
      acd.renderOverlay(this);
      this.rafId = this.window.requestAnimationFrame(this.boundFrame);
      return this;
    }

    resize() {
      this.renderer.resize();
    }

    startRun(seed) {
      this.state = acd.createRun(seed || Date.now());
      this.state.mode = 'playing';
      this.previousMode = 'playing';
      this.previousKills = 0;
      this.previousBosses = 0;
      this.audio.event('choose');
      acd.updateHud(this);
      acd.renderOverlay(this);
    }

    pause() {
      if (this.state.mode === 'playing') {
        this.state.mode = 'paused';
        acd.renderOverlay(this);
      }
    }

    resume() {
      if (this.state.mode === 'paused') {
        this.state.mode = 'playing';
        acd.renderOverlay(this);
      }
    }

    togglePause() {
      if (this.state.mode === 'playing') this.pause();
      else if (this.state.mode === 'paused') this.resume();
    }

    toggleMute() {
      this.audio.toggleMute();
      acd.renderOverlay(this);
    }

    handlePrimary() {
      if (this.state.mode === 'menu' || this.state.mode === 'gameOver') this.startRun();
      else if (this.state.mode === 'paused') this.resume();
    }

    handleCardClick(event) {
      const card = event.target.closest ? event.target.closest('[data-upgrade-id]') : null;
      if (!card) return;
      if (acd.chooseUpgrade(this.state, card.dataset.upgradeId)) {
        this.audio.event('choose');
        acd.updateHud(this);
        acd.renderOverlay(this);
      }
    }

    playStateSounds() {
      if (this.state.mode !== this.previousMode) {
        if (this.state.mode === 'levelUp') this.audio.event('level');
        if (this.state.mode === 'gameOver') this.audio.event('over');
      }
      if (this.state.kills > this.previousKills) this.audio.event('kill');
      if (this.state.bossesDefeated > this.previousBosses) this.audio.event('boss');
      this.previousMode = this.state.mode;
      this.previousKills = this.state.kills;
      this.previousBosses = this.state.bossesDefeated;
    }

    frame(time) {
      const seconds = time ? time / 1000 : 0;
      const dt = this.lastTime ? seconds - this.lastTime : 0;
      this.lastTime = seconds;
      acd.updateCombat(this.state, dt);
      this.playStateSounds();
      acd.updateHud(this);
      acd.renderOverlay(this);
      this.renderer.render(this.state);
      this.rafId = this.window.requestAnimationFrame(this.boundFrame);
    }

    cleanup() {
      if (this.rafId) this.window.cancelAnimationFrame(this.rafId);
      this.input.unbind();
      this.window.removeEventListener('resize', this.boundResize);
      this.dom.primaryBtn.removeEventListener('click', this.boundPrimary);
      this.dom.secondaryBtn.removeEventListener('click', this.boundSecondary);
      this.dom.upgradeCards.removeEventListener('click', this.boundCardClick);
    }
  }

  acd.ArcaneCoreDefenseGame = ArcaneCoreDefenseGame;
})(typeof window !== 'undefined' ? window : globalThis);
