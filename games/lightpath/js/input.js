(function initLightpathInput(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const Modes = Lightpath.Modes;

  const STEPS = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    w: [0, -1],
    s: [0, 1],
    a: [-1, 0],
    d: [1, 0]
  };

  function wireControls(doc, game) {
    const canvas = game.canvas;
    let dragging = false;

    function bind(id, handler) {
      const element = doc.getElementById(id);
      if (element) element.addEventListener('click', handler);
      return element;
    }

    function cellFrom(event) {
      return game.cellAtPoint(event.clientX, event.clientY);
    }

    // One delegated listener per list, reading the id off the button that was actually hit.
    // The lists are generated from config, so there is nothing static to bind to.
    function delegate(containerId, attribute, handler) {
      const container = doc.getElementById(containerId);
      if (!container) return;

      container.addEventListener('click', event => {
        const target = event.target && event.target.closest ? event.target.closest('[' + attribute + ']') : null;
        if (!target || !container.contains(target)) return;
        handler(target.getAttribute(attribute));
      });
    }

    // Pointer Events cover mouse, touch and pen in one path. Capture keeps the drag
    // alive when the finger strays outside the canvas mid-stroke.
    if (canvas) {
      canvas.addEventListener('pointerdown', event => {
        const cell = cellFrom(event);
        if (cell < 0) return;
        event.preventDefault();
        dragging = true;
        if (typeof canvas.setPointerCapture === 'function') {
          try {
            canvas.setPointerCapture(event.pointerId);
          } catch (error) {
            // Capture is a convenience; dragging still works without it.
          }
        }
        game.pointAt(cell);
      });

      canvas.addEventListener('pointermove', event => {
        if (!dragging) return;
        const cell = cellFrom(event);
        if (cell < 0) return;
        event.preventDefault();
        game.pointAt(cell);
      });

      const endDrag = () => {
        dragging = false;
      };
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);
    }

    doc.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        game.showScreen(game.screen() === 'play' ? 'mode' : 'play');
        return;
      }

      // Play-screen keys do nothing while a menu is up, or the arrow keys would silently
      // redraw a board the player cannot see.
      if (game.screen() !== 'play') return;

      const step = STEPS[event.key];
      if (step) {
        event.preventDefault();
        game.step(step[0], step[1]);
        return;
      }

      const key = event.key.toLowerCase();

      // Undo, reset and reroll are gated by the mode's own rules rather than by a check per
      // handler, so a mode that removes a control removes its shortcut with it.
      if (key === 'backspace' || key === 'delete' || key === 'z' || key === 'u') {
        event.preventDefault();
        if (Modes.allows(game.state, 'undo')) game.tryRetract();
        return;
      }

      if (key === 'r') {
        event.preventDefault();
        if (Modes.allows(game.state, 'reset')) game.resetLevel();
        return;
      }

      if (key === 'n') {
        event.preventDefault();
        if (Modes.allows(game.state, 'reroll')) game.rerollLevel();
        return;
      }

      if (event.key === 'Enter' || event.key === ' ') {
        // Let a focused button handle its own activation instead of doing it twice.
        const target = event.target;
        if (target && target.tagName === 'BUTTON') return;
        if (game.state.status === 'solved') {
          event.preventDefault();
          game.nextLevel();
        } else if (game.state.status === 'failed') {
          event.preventDefault();
          game.resetLevel();
        }
      }
    });

    bind('undo-btn', () => game.tryRetract());
    bind('reset-btn', () => game.resetLevel());
    bind('reroll-btn', () => game.rerollLevel());
    bind('next-level-btn', () => game.nextLevel());
    bind('retry-btn', () => game.resetLevel());
    bind('play-btn', () => game.showScreen('play'));

    // Any button carrying data-screen navigates, wherever it lives.
    doc.addEventListener('click', event => {
      const target = event.target && event.target.closest ? event.target.closest('[data-screen]') : null;
      if (!target) return;
      game.showScreen(target.getAttribute('data-screen'));
    });

    delegate('mode-list', 'data-mode-id', id => game.setMode(id));
    delegate('tier-list', 'data-tier-id', id => game.setTier(id));

    // Clearing progress is destructive and unrecoverable, so it takes two clicks.
    const clearButton = doc.getElementById('reset-progress-btn');
    if (clearButton) {
      let armed = false;
      let armedTimer = null;

      const disarm = () => {
        armed = false;
        clearButton.textContent = 'Clear Progress';
        clearButton.classList.remove('armed');
      };

      clearButton.addEventListener('click', () => {
        if (armed) {
          if (armedTimer && typeof root.clearTimeout === 'function') root.clearTimeout(armedTimer);
          disarm();
          game.resetProgress();
          return;
        }
        armed = true;
        clearButton.textContent = 'Sure? Click again';
        clearButton.classList.add('armed');
        if (typeof root.setTimeout === 'function') {
          armedTimer = root.setTimeout(disarm, 3000);
        }
      });
    }

    if (typeof root.addEventListener === 'function') {
      root.addEventListener('resize', () => game.resize());
    }
  }

  Lightpath.Input = { wireControls };
})(typeof window !== 'undefined' ? window : globalThis);
