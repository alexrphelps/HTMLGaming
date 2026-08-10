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
    on(doc.getElementById('debrief-close-btn'), 'click', () => game.showScreen('briefing'));
    on(doc.getElementById('debrief-new-career-btn'), 'click', () => {
      game.career = AtcSim.Career.resetCareer(game.career);
      game.careerNarrative = null;
      AtcSim.Career.save(root, game.career);
      game.debrief.renderCareer();
      game.showScreen('briefing');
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
