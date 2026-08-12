(function initAtcSimInput(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // All event wiring in one place.
  //
  // Every listener is registered here and returned in a disposer, because the game runs inside
  // the GameHub iframe and a game that leaks listeners degrades the whole platform. Nothing in
  // this file makes gameplay decisions - it translates events into calls on the game object.

  function wireControls(doc, game, tutorial) {
    const disposers = [];

    function on(target, type, handler, options) {
      if (!target) return;
      target.addEventListener(type, handler, options);
      disposers.push(() => target.removeEventListener(type, handler, options));
    }

    const commandInput = doc.getElementById('command-input');

    function typingInInput() {
      return doc.activeElement === commandInput;
    }

    // ---- Scope --------------------------------------------------------------------------

    on(game.canvas, 'pointerdown', event => {
      event.preventDefault();
      const bounds = game.canvas.getBoundingClientRect();
      game.selectAtCanvasPoint(event.clientX - bounds.left, event.clientY - bounds.top);
      game.commandBar.setFeedback('');
    });

    // Mouse wheel / trackpad scroll over the scope zooms the view - deltaY < 0 is scroll-up
    // ("away from you"), the conventional zoom-in direction. Passive: false so preventDefault
    // can stop the page itself from scrolling while the cursor is over the canvas.
    on(game.canvas, 'wheel', event => {
      event.preventDefault();
      if (event.deltaY < 0) game.zoomIn(); else if (event.deltaY > 0) game.zoomOut();
    }, { passive: false });

    on(doc.getElementById('zoom-in-btn'), 'click', () => game.zoomIn());
    on(doc.getElementById('zoom-out-btn'), 'click', () => game.zoomOut());
    on(doc.getElementById('zoom-reset-btn'), 'click', () => game.resetZoom());

    // ---- Flight strips ---------------------------------------------------------------------

    on(doc.getElementById('strip-board'), 'click', event => {
      const strip = event.target.closest ? event.target.closest('.strip') : null;
      if (!strip) return;
      game.selectByCallsign(strip.getAttribute('data-callsign'));
    });

    // ---- Read-back review -----------------------------------------------------------------

    on(doc.getElementById('readback-panel'), 'click', event => {
      const button = event.target.closest ? event.target.closest('[data-action]') : null;
      if (!button) return;
      const id = Number(button.getAttribute('data-transmission-id'));
      const action = button.getAttribute('data-action');
      game.reviewReadback(id, action);
    });

    // ---- Command bar --------------------------------------------------------------------------

    on(doc.getElementById('command-buttons'), 'click', event => {
      game.commandBar.handleButtonClick(event);
    });

    on(doc.getElementById('command-args'), 'click', event => {
      game.commandBar.handleArgClick(event);
    });

    on(commandInput, 'keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        game.commandBar.submitTyped();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        commandInput.value = '';
        commandInput.blur();
      }
      // Keep every other keystroke inside the box - Tab and Space mean something different when
      // the player is mid-instruction.
      event.stopPropagation();
    });

    // ---- Screens and chrome --------------------------------------------------------------------

    on(doc.getElementById('start-shift-btn'), 'click', () => game.beginShift());
    on(doc.getElementById('pause-btn'), 'click', () => game.togglePause());
    on(doc.getElementById('speed-btn'), 'click', () => game.cycleSpeed());
    // Advances to whatever shift career/shiftPlan.js says is next, rather than re-showing the
    // scenario the player just flew - the debrief screen is a stop on the way to the next shift,
    // not a dead end that always led back to the same one.
    on(doc.getElementById('debrief-close-btn'), 'click', () => {
      AtcSim.boot(AtcSim.ShiftPlan.currentScenarioId(game.career));
    });
    on(doc.getElementById('debrief-review-incident-btn'), 'click', () => {
      game.incidentReview.render();
      game.showScreen('incident');
    });
    on(doc.getElementById('incident-close-btn'), 'click', () => game.showScreen('debrief'));
    on(doc.getElementById('debrief-new-career-btn'), 'click', () => {
      const resetRecord = AtcSim.Career.resetCareer(game.career);
      AtcSim.Career.save(root, resetRecord);
      AtcSim.boot(AtcSim.ShiftPlan.currentScenarioId(resetRecord));
    });

    // ---- Job board --------------------------------------------------------------------------

    on(doc.getElementById('jobs-btn'), 'click', () => {
      game.jobBoard.render();
      game.showScreen('jobs');
    });
    on(doc.getElementById('jobs-close-btn'), 'click', () => game.showScreen('briefing'));

    // Event delegation, same reasoning as strip-board/readback-panel above: the postings are
    // rebuilt on every render(), so listeners belong on the container, not on each button.
    on(doc.getElementById('job-board-list'), 'click', event => {
      const button = event.target.closest ? event.target.closest('[data-airport]') : null;
      if (!button || button.disabled) return;

      const { record: next, error } = AtcSim.ShiftPlan.applyForJob(game.career, button.getAttribute('data-airport'));
      if (error) {
        game.hud.toast(error, 'error');
        return;
      }
      AtcSim.Career.save(root, next);
      AtcSim.boot(AtcSim.ShiftPlan.currentScenarioId(next));
    });

    // ---- Sandbox mode ---------------------------------------------------------------------

    on(doc.getElementById('sandbox-btn'), 'click', () => {
      // A background shift keeps stepping while a screen other than 'play' is shown (screens
      // are just visibility, not a pause) - freeze it so it cannot silently complete (and record
      // a career outcome) while the player is in the sandbox menu.
      if (game.running && game.clock && !game.clock.paused) game.togglePause();
      game.showScreen('sandbox');
    });

    on(doc.getElementById('sandbox-cancel-btn'), 'click', () => game.showScreen('briefing'));

    on(doc.getElementById('sandbox-launch-btn'), 'click', () => {
      const directionInput = doc.getElementById('sandbox-wind-direction');
      const speedInput = doc.getElementById('sandbox-wind-speed');
      const densitySelect = doc.getElementById('sandbox-density');

      AtcSim.Scenarios.register(AtcSim.Sandbox.build({
        wind: {
          directionDeg: Number(directionInput && directionInput.value),
          speedKt: Number(speedInput && speedInput.value)
        },
        density: densitySelect && densitySelect.value
      }));
      AtcSim.boot('sandbox');
    });

    on(doc.getElementById('exit-sandbox-btn'), 'click', () => {
      AtcSim.boot(AtcSim.ShiftPlan.currentScenarioId(AtcSim.Career.load(root)));
    });

    const helpPanel = doc.getElementById('help-panel');

    function toggleHelp(force) {
      if (!helpPanel) return;
      const show = force === undefined ? helpPanel.hasAttribute('hidden') : force;
      if (show) helpPanel.removeAttribute('hidden');
      else helpPanel.setAttribute('hidden', '');
    }

    on(doc.getElementById('help-btn'), 'click', () => toggleHelp());
    on(doc.getElementById('help-close-btn'), 'click', () => toggleHelp(false));

    // ---- Tutorial -----------------------------------------------------------------------------

    on(doc.getElementById('tutorial-btn'), 'click', () => { if (tutorial) tutorial.start(); });
    on(doc.getElementById('tutorial-next-btn'), 'click', () => { if (tutorial) tutorial.advance(); });
    on(doc.getElementById('tutorial-skip-btn'), 'click', () => { if (tutorial) tutorial.skip(); });

    // ---- Keyboard -------------------------------------------------------------------------------

    on(doc, 'keydown', event => {
      if (typingInInput()) return;

      switch (event.key) {
        case 'Tab':
          event.preventDefault();
          game.cycleSelection(event.shiftKey ? -1 : 1);
          break;
        case 'Escape':
          event.preventDefault();
          if (tutorial && tutorial.active) tutorial.skip();
          else if (helpPanel && !helpPanel.hasAttribute('hidden')) toggleHelp(false);
          else { game.commandBar.collapse(); game.select(null); }
          break;
        case ' ':
          event.preventDefault();
          game.togglePause();
          break;
        case '/':
          // Same convention as every chat box: slash jumps to the command line.
          event.preventDefault();
          if (commandInput) commandInput.focus();
          break;
        case '?':
          event.preventDefault();
          toggleHelp();
          break;
        case 's':
        case 'S':
          game.cycleSpeed();
          break;
        // '=' is the unshifted key under '+' on a standard layout, so both zoom in - the same
        // "don't make the player hold Shift" convention as most map/scope zoom shortcuts.
        case '+':
        case '=':
          event.preventDefault();
          game.zoomIn();
          break;
        case '-':
        case '_':
          event.preventDefault();
          game.zoomOut();
          break;
        case '0':
          event.preventDefault();
          game.resetZoom();
          break;
        default:
          break;
      }
    });

    // ---- Layout -----------------------------------------------------------------------------------

    on(root, 'resize', () => {
      game.resize();
      if (tutorial) tutorial.reposition();
    });

    // Populates the help panel from the vocabulary, so it can never drift out of step with what
    // the parser actually accepts.
    function renderHelp() {
      const list = doc.getElementById('help-list');
      if (!list) return;
      list.innerHTML = '';
      AtcSim.Parser.helpLines().forEach(line => {
        const item = doc.createElement('li');

        const syntax = doc.createElement('code');
        syntax.className = 'help-syntax';
        syntax.textContent = line.syntax;

        const label = doc.createElement('span');
        label.className = 'help-label';
        label.textContent = line.label;

        item.appendChild(syntax);
        item.appendChild(label);
        list.appendChild(item);
      });
    }

    renderHelp();

    return {
      renderHelp,
      dispose() {
        disposers.forEach(fn => fn());
        disposers.length = 0;
      }
    };
  }

  AtcSim.Input = { wireControls };
})(typeof window !== 'undefined' ? window : globalThis);
