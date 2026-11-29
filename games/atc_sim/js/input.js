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

    // ---- Scope (click-select, drag-pan, right/Shift-drag RBL, drag-vectoring) ------------

    let dragState = null;

    function canvasCoords(event) {
      const bounds = game.canvas.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }

    function findNearestFix(worldPoint) {
      if (!game.world.airspace || !game.view) return null;
      const snapRadius = game.view.pixelsToFeet(20);
      const fixes = game.world.airspace.fixes.concat(AtcSim.Airspace.index(game.world.airspace).finals);
      let best = null;
      let bestDist = snapRadius;
      fixes.forEach(fix => {
        const d = AtcSim.Geo.distance(worldPoint.x, worldPoint.y, fix.x, fix.y);
        if (d <= bestDist) { best = fix; bestDist = d; }
      });
      return best;
    }

    on(game.canvas, 'contextmenu', event => event.preventDefault());

    on(game.canvas, 'pointerdown', event => {
      event.preventDefault();
      const pt = canvasCoords(event);
      if (!game.view) return;
      const worldPt = game.view.toWorld(pt.x, pt.y);

      // Right-click or Shift+click starts a Range & Bearing Line (RBL) measurement ruler.
      if (event.button === 2 || event.shiftKey) {
        dragState = { mode: 'rbl', startX: pt.x, startY: pt.y, fromWorld: worldPt };
        game.view.setRbl({ fromWorld: worldPt, toWorld: worldPt });
        return;
      }

      // Middle-click always pans.
      if (event.button === 1) {
        dragState = { mode: 'pan', lastX: pt.x, lastY: pt.y, moved: false };
        return;
      }

      const hit = game.world.findNear(worldPt.x, worldPt.y, game.view.pickRadiusFt());
      if (hit && hit.id === game.selectedId && AtcSim.Aircraft.isAirborne(hit)) {
        // Dragging from an already-selected airborne target previews a vector / DCT fix.
        dragState = { mode: 'vector', aircraft: hit, startX: pt.x, startY: pt.y, moved: false };
      } else if (hit) {
        game.select(hit);
        game.commandBar.setFeedback('');
        dragState = null;
      } else {
        dragState = { mode: 'pan', startX: pt.x, startY: pt.y, lastX: pt.x, lastY: pt.y, moved: false };
      }
    });

    on(root, 'pointermove', event => {
      if (!dragState || !game.view || !game.canvas) return;
      const pt = canvasCoords(event);
      if (dragState.mode === 'pan') {
        const dx = pt.x - dragState.lastX;
        const dy = pt.y - dragState.lastY;
        if (Math.hypot(pt.x - (dragState.startX || pt.x), pt.y - (dragState.startY || pt.y)) > 6) {
          dragState.moved = true;
        }
        if (dragState.moved) game.view.panByPixels(dx, dy);
        dragState.lastX = pt.x;
        dragState.lastY = pt.y;
      } else if (dragState.mode === 'rbl') {
        game.view.setRbl({ fromWorld: dragState.fromWorld, toWorld: game.view.toWorld(pt.x, pt.y) });
      } else if (dragState.mode === 'vector') {
        const distPx = Math.hypot(pt.x - dragState.startX, pt.y - dragState.startY);
        if (distPx > 14) {
          dragState.moved = true;
          const targetWorld = game.view.toWorld(pt.x, pt.y);
          const headingDeg = AtcSim.Geo.bearing(dragState.aircraft.x, dragState.aircraft.y, targetWorld.x, targetWorld.y);
          const snapFix = findNearestFix(targetWorld);
          dragState.headingDeg = headingDeg;
          dragState.snapFix = snapFix;
          game.view.setVectorDrag({
            aircraftId: dragState.aircraft.id,
            toWorld: snapFix ? { x: snapFix.x, y: snapFix.y } : targetWorld,
            headingDeg,
            snapFix: snapFix ? snapFix.id : null
          });
        }
      }
    });

    on(root, 'pointerup', () => {
      if (!dragState || !game.view) return;
      if (dragState.mode === 'rbl') {
        game.view.setRbl(null);
      } else if (dragState.mode === 'pan' && !dragState.moved) {
        game.select(null);
        game.commandBar.setFeedback('');
      } else if (dragState.mode === 'vector') {
        game.view.setVectorDrag(null);
        if (dragState.moved) {
          if (dragState.snapFix && game.world.airspace) {
            game.issue({
              aircraft: dragState.aircraft,
              instruction: AtcSim.Vocabulary.get('directTo'),
              args: { fix: dragState.snapFix.id },
              source: 'drag'
            });
          } else {
            const rounded = Math.round(dragState.headingDeg / 5) * 5;
            game.issue({
              aircraft: dragState.aircraft,
              instruction: AtcSim.Vocabulary.get('flyHeading'),
              args: { heading: AtcSim.Geo.normalizeHeading(rounded) },
              source: 'drag'
            });
          }
        }
      }
      dragState = null;
    });

    // Mouse wheel / trackpad scroll over the scope zooms toward cursor.
    on(game.canvas, 'wheel', event => {
      event.preventDefault();
      if (!game.view) return;
      const pt = canvasCoords(event);
      const step = (game.world.config.view && game.world.config.view.zoomStep) || 1.25;
      const nextZoom = event.deltaY < 0 ? game.view.state.zoom * step : game.view.state.zoom / step;
      if (game.view.setZoomAt) {
        game.view.setZoomAt(nextZoom, pt.x, pt.y);
        game.hud.renderZoom(game.view.state.zoom);
      } else if (event.deltaY < 0) {
        game.zoomIn();
      } else if (event.deltaY > 0) {
        game.zoomOut();
      }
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
    on(doc.getElementById('atis-runway-btn'), 'click', () => game.cycleActiveRunway());
    on(doc.getElementById('ops-deck-btn'), 'click', () => { if (game.opsDeck) game.opsDeck.toggle(); });
    on(doc.getElementById('ops-deck-panel'), 'click', event => {
      const btn = event.target.closest ? event.target.closest('[data-ops-action]') : null;
      if (!btn || !game.opsDeck) return;
      game.opsDeck.handleAction(btn.getAttribute('data-ops-action'), btn.getAttribute('data-pos'));
    });

    const audioBtn = doc.getElementById('audio-btn');
    on(audioBtn, 'click', () => {
      const onState = game.toggleAudio();
      if (audioBtn) audioBtn.textContent = onState ? 'Audio: On' : 'Audio: Mute';
    });
    const voiceBtn = doc.getElementById('voice-btn');
    on(voiceBtn, 'click', () => {
      const onState = game.toggleVoice();
      if (voiceBtn) voiceBtn.textContent = onState ? 'Voice: On' : 'Voice: Off';
    });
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

    // ---- Discipline selection -----------------------------------------------------------------

    // Same delegation reasoning as the job board below - the cards are rebuilt on every render().
    on(doc.getElementById('discipline-list'), 'click', event => {
      const button = event.target.closest ? event.target.closest('[data-discipline]') : null;
      if (!button || button.disabled) return;

      const { record: next, error } = AtcSim.ShiftPlan.chooseDiscipline(
        game.career, button.getAttribute('data-discipline')
      );
      if (error) {
        game.hud.toast(error, 'error');
        return;
      }
      AtcSim.Career.save(root, next);
      AtcSim.boot(AtcSim.ShiftPlan.currentScenarioId(next));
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
      const disciplineSelect = doc.getElementById('sandbox-discipline');
      const airportSelect = doc.getElementById('sandbox-airport');
      const errorRateInput = doc.getElementById('sandbox-error-rate');
      const stormsInput = doc.getElementById('sandbox-storms');
      const emergInput = doc.getElementById('sandbox-emergencies');
      const supInput = doc.getElementById('sandbox-supervisor');

      const opts = {
        discipline: disciplineSelect ? disciplineSelect.value : 'tower',
        airport: airportSelect ? airportSelect.value : 'RDG',
        wind: {
          directionDeg: Number(directionInput && directionInput.value),
          speedKt: Number(speedInput && speedInput.value)
        },
        density: densitySelect && densitySelect.value,
        storms: !!(stormsInput && stormsInput.checked),
        emergencies: !!(emergInput && emergInput.checked),
        supervisorEnabled: !!(supInput && supInput.checked)
      };
      if (errorRateInput && errorRateInput.value !== '') {
        opts.readbackErrorRate = Number(errorRateInput.value) / 100;
      }

      AtcSim.Scenarios.register(AtcSim.Sandbox.build(opts));
      AtcSim.boot('sandbox');
    });

    on(doc.getElementById('exit-sandbox-btn'), 'click', () => {
      AtcSim.boot(AtcSim.ShiftPlan.currentScenarioId(AtcSim.Career.load(root)));
    });

    // ---- Scenario Editor -------------------------------------------------------------------

    on(doc.getElementById('editor-btn'), 'click', () => {
      if (game.running && game.clock && !game.clock.paused) game.togglePause();
      if (game.scenarioEditor) game.scenarioEditor.open();
    });
    on(doc.getElementById('editor-template-btn'), 'click', () => {
      if (game.scenarioEditor) game.scenarioEditor.loadTemplate();
    });
    on(doc.getElementById('editor-validate-btn'), 'click', () => {
      if (game.scenarioEditor) game.scenarioEditor.validateAndParse();
    });
    on(doc.getElementById('editor-launch-btn'), 'click', () => {
      if (game.scenarioEditor) game.scenarioEditor.launchFromEditor();
    });
    on(doc.getElementById('editor-close-btn'), 'click', () => game.showScreen('briefing'));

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
        case 'x':
        case 'X': {
          const pending = game.pipeline && game.pipeline.pending();
          if (pending && pending.length > 0) {
            event.preventDefault();
            game.reviewReadback(pending[0].id, 'challenge');
          }
          break;
        }
        case 'c':
        case 'C': {
          const pending = game.pipeline && game.pipeline.pending();
          if (pending && pending.length > 0) {
            event.preventDefault();
            game.reviewReadback(pending[0].id, 'accept');
          }
          break;
        }
        default:
          if (/^[1-9]$/.test(event.key)) {
            const strips = doc.querySelectorAll('#strip-board .strip');
            const idx = Number(event.key) - 1;
            if (strips && strips[idx]) {
              event.preventDefault();
              game.selectByCallsign(strips[idx].getAttribute('data-callsign'));
            }
          }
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
      AtcSim.Parser.helpLines(game.world).forEach(line => {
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
