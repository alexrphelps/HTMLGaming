(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  class InputController {
    constructor(app) {
      this.app = app;
      this.boundKey = event => this.handleKey(event);
      this.boundVisibility = () => {
        if (this.app.document.visibilityState === 'hidden' && this.app.state.mode === 'playing') {
          this.app.pause();
        }
      };
    }

    bind() {
      this.app.window.addEventListener('keydown', this.boundKey);
      this.app.document.addEventListener('visibilitychange', this.boundVisibility);
    }

    unbind() {
      this.app.window.removeEventListener('keydown', this.boundKey);
      this.app.document.removeEventListener('visibilitychange', this.boundVisibility);
    }

    handleKey(event) {
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault();
        this.app.togglePause();
      } else if (event.key === 'm' || event.key === 'M') {
        this.app.toggleMute();
      } else if (event.key === 'Enter') {
        if (this.app.state.mode === 'menu' || this.app.state.mode === 'gameOver') this.app.startRun();
        else if (this.app.state.mode === 'paused') this.app.resume();
      }
    }
  }

  acd.InputController = InputController;
})(typeof window !== 'undefined' ? window : globalThis);
