(function initAtcSimHud(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Aircraft = AtcSim.Aircraft;
  const Clock = AtcSim.Clock;
  const EventLog = AtcSim.EventLog;

  // Everything outside the scope canvas: the clock, the flight strips, the selected-aircraft
  // panel and the comms log.
  //
  // The strip board is the real ATC artefact here - a controller's working memory lives on paper
  // strips, and having them on screen from Phase 1 means the later phases (read-back review,
  // position combining, the supervisor's overview) already have a place to hang information.

  // Which log kinds are worth showing the player. Executions are omitted because the read-back
  // already told them it happened; showing both doubles the noise for no information.
  const VISIBLE_KINDS = {
    transmission: 'log-transmission',
    readback: 'log-readback',
    rejection: 'log-rejection',
    flight: 'log-flight',
    note: 'log-note',
    alert: 'log-alert',
    caught: 'log-caught',
    missed: 'log-missed'
  };

  function createHud(doc, game) {
    const elements = {
      clock: doc.getElementById('sim-clock'),
      clockScale: doc.getElementById('clock-scale'),
      atisBtn: doc.getElementById('atis-runway-btn'),
      stripBoard: doc.getElementById('strip-board'),
      selectedPanel: doc.getElementById('selected-panel'),
      commsLog: doc.getElementById('comms-log'),
      toast: doc.getElementById('toast'),
      objectives: doc.getElementById('objective-list'),
      readbackPanel: doc.getElementById('readback-panel'),
      sequenceHeading: doc.getElementById('sequence-heading'),
      sequencePanel: doc.getElementById('sequence-panel'),
      zoomValue: doc.getElementById('zoom-value')
    };

    let toastTimer = null;
    // aircraft.id -> { el, callsign, type, status, detail }. Kept across renderStrips() calls so
    // a tick that changes nothing about a given strip never touches its DOM node - see the note
    // above renderStrips().
    const stripElements = new Map();
    // transmission.id -> { el, text, acceptBtn, challengeBtn }. Same reconciliation-by-id
    // reasoning as stripElements - a card should not flicker out from under the player's cursor
    // just because the panel re-rendered on the next tick.
    const readbackElements = new Map();

    // ---- Clock ---------------------------------------------------------------------------

    function renderClock() {
      if (!elements.clock) return;
      const start = (game.scenario && game.scenario.startTimeSeconds) || 0;
      elements.clock.textContent = Clock.formatClock(game.clock.simTime, start);
      if (elements.clockScale) {
        elements.clockScale.textContent = game.clock.paused ? 'PAUSED' : game.clock.scale + '×';
        elements.clockScale.classList.toggle('is-paused', game.clock.paused);
      }
      if (elements.atisBtn) {
        const showAtis = game.world.discipline !== 'enroute';
        elements.atisBtn.hidden = !showAtis;
        if (showAtis) {
          const end = AtcSim.Airports.getRunwayEnd(game.world.airport, game.world.activeRunway);
          const tw = end ? AtcSim.Geo.tailwindComponent(game.world.wind.directionDeg, game.world.wind.speedKt, end.heading) : 0;
          const xw = end ? AtcSim.Geo.crosswindComponent(game.world.wind.directionDeg, game.world.wind.speedKt, end.heading) : 0;
          const warn = tw >= 8 || xw >= game.world.config.wind.crosswindPenaltyThresholdKt;
          elements.atisBtn.textContent = 'ATIS ' + (game.world.atisCode || 'A') + ' · RWY ' + game.world.activeRunway
            + (tw >= 8 ? ' (TW!)' : (xw >= game.world.config.wind.crosswindPenaltyThresholdKt ? ' (XW!)' : ''));
          elements.atisBtn.classList.toggle('atis-warn', warn);
        }
      }
    }

    // ---- Scope zoom -----------------------------------------------------------------------

    function renderZoom(zoom) {
      if (!elements.zoomValue) return;
      elements.zoomValue.textContent = Math.round(zoom * 100) + '%';
    }

    // ---- Flight strips ---------------------------------------------------------------------

    // Strip ordering rule (arrivals first, then by how soon they need something). A declared
    // emergency or a priority request (Section 8 steps 4/6) bumps an aircraft above every other
    // strip in the same state-based rank, emergency above priority, so the board visibly reflects
    // the request rather than relying on the player to notice a tag.
    function stripPriority(aircraft) {
      const order = {
        approach: 0, goAround: 1, rollout: 2, lineUpWait: 3, holdingShort: 4,
        enteringRunway: 5, takeoffRoll: 6, climbout: 7, cruise: 8,
        taxiOut: 9, taxiIn: 10, parked: 11, arrived: 12
      };
      const rank = order[aircraft.state];
      const base = rank === undefined ? 99 : rank;
      if (aircraft.tags && aircraft.tags.indexOf('emergency') !== -1) return base - 200;
      if (aircraft.tags && aircraft.tags.indexOf('priority') !== -1) return base - 100;
      if (aircraft.handoffState === 'inbound') return base - 60;
      if (aircraft.pendingRequest) return base - 40;
      return base;
    }

    function buildStripEntry(aircraft) {
      const strip = doc.createElement('button');
      strip.type = 'button';
      strip.setAttribute('data-callsign', aircraft.callsign);

      const callsign = doc.createElement('span');
      callsign.className = 'strip-callsign';

      const type = doc.createElement('span');
      type.className = 'strip-type';

      const status = doc.createElement('span');
      status.className = 'strip-status';

      const detail = doc.createElement('span');
      detail.className = 'strip-detail';

      strip.appendChild(callsign);
      strip.appendChild(type);
      strip.appendChild(status);
      strip.appendChild(detail);

      return { el: strip, callsign, type, status, detail };
    }

    // Only touches text/class content that actually changed, so an unchanged strip's DOM node -
    // and any :hover/pending-click state the player has on it - is left completely alone.
    function updateStripEntry(entry, aircraft) {
      const className = 'strip strip-' + aircraft.flight + (aircraft.id === game.selectedId ? ' is-selected' : '');
      if (entry.el.className !== className) entry.el.className = className;

      if (entry.callsign.textContent !== aircraft.callsign) entry.callsign.textContent = aircraft.callsign;
      if (entry.type.textContent !== aircraft.typeId) entry.type.textContent = aircraft.typeId;

      const status = Aircraft.describeState(aircraft);
      if (entry.status.textContent !== status) entry.status.textContent = status;

      const detail = Aircraft.describeIntent(aircraft, game.world);
      if (entry.detail.textContent !== detail) entry.detail.textContent = detail;
    }

    // Reconciled against `stripElements` (keyed by aircraft id) rather than rebuilt from scratch:
    // this runs 5x/second (game.js's frame loop), and destroying/recreating every button on every
    // tick was resetting :hover state (a visible "flash") and occasionally dropping a click whose
    // mousedown/mouseup straddled a rebuild.
    function renderStrips() {
      if (!elements.stripBoard) return;

      const sorted = game.world.aircraft.slice().sort((a, b) => {
        const delta = stripPriority(a) - stripPriority(b);
        return delta !== 0 ? delta : a.callsign.localeCompare(b.callsign);
      });

      if (sorted.length === 0) {
        stripElements.forEach(entry => entry.el.remove());
        stripElements.clear();
        if (!elements.stripBoard.querySelector('.strip-empty')) {
          elements.stripBoard.innerHTML = '';
          const empty = doc.createElement('p');
          empty.className = 'strip-empty';
          empty.textContent = 'No traffic on frequency.';
          elements.stripBoard.appendChild(empty);
        }
        return;
      }

      if (stripElements.size === 0) elements.stripBoard.innerHTML = '';

      const seen = new Set();
      let previousEl = null;
      sorted.forEach(aircraft => {
        seen.add(aircraft.id);
        let entry = stripElements.get(aircraft.id);
        if (!entry) {
          entry = buildStripEntry(aircraft);
          stripElements.set(aircraft.id, entry);
        }
        updateStripEntry(entry, aircraft);

        const expectedNext = previousEl ? previousEl.nextSibling : elements.stripBoard.firstChild;
        if (expectedNext !== entry.el) elements.stripBoard.insertBefore(entry.el, expectedNext);
        previousEl = entry.el;
      });

      stripElements.forEach((entry, id) => {
        if (seen.has(id)) return;
        entry.el.remove();
        stripElements.delete(id);
      });
    }

    // ---- Selected aircraft -------------------------------------------------------------------

    function row(label, value) {
      const item = doc.createElement('div');
      item.className = 'detail-row';

      const key = doc.createElement('span');
      key.className = 'detail-label';
      key.textContent = label;

      const val = doc.createElement('span');
      val.className = 'detail-value';
      val.textContent = value;

      item.appendChild(key);
      item.appendChild(val);
      return item;
    }

    function renderSelected() {
      if (!elements.selectedPanel) return;
      const aircraft = game.selected();

      elements.selectedPanel.innerHTML = '';
      if (!aircraft) {
        const hint = doc.createElement('p');
        hint.className = 'panel-hint';
        hint.textContent = 'Click an aircraft or a strip to select it. Tab cycles.';
        elements.selectedPanel.appendChild(hint);
        return;
      }

      const heading = doc.createElement('h3');
      heading.className = 'panel-title';
      heading.textContent = aircraft.callsign;
      elements.selectedPanel.appendChild(heading);

      const subtitle = doc.createElement('p');
      subtitle.className = 'panel-subtitle';
      subtitle.textContent = aircraft.type.label + ' · ' +
        (aircraft.flight === 'arrival'
          ? 'arriving from ' + (aircraft.origin || 'elsewhere')
          : 'departing for ' + (aircraft.destination || 'elsewhere'));
      elements.selectedPanel.appendChild(subtitle);

      elements.selectedPanel.appendChild(row('Status', Aircraft.describeState(aircraft)));

      if (Aircraft.isAirborne(aircraft)) {
        elements.selectedPanel.appendChild(
          row('Heading', AtcSim.Geo.formatHeading(aircraft.headingDeg) + '°')
        );
        elements.selectedPanel.appendChild(
          row('Altitude', Math.round(aircraft.altitudeFt) + ' ft')
        );
        elements.selectedPanel.appendChild(
          row('Speed', Math.round(aircraft.speedKt) + ' kt')
        );
      } else {
        elements.selectedPanel.appendChild(row('Gate', aircraft.assignedGate || '—'));
        elements.selectedPanel.appendChild(
          row('Ground speed', Math.round(aircraft.speedKt) + ' kt')
        );
        if (aircraft.targetDepartureTime != null) {
          const remaining = aircraft.targetDepartureTime - game.world.simTime;
          const label = remaining >= 0
            ? Clock.formatElapsed(remaining) + ' remaining'
            : Clock.formatElapsed(-remaining) + ' overdue';
          elements.selectedPanel.appendChild(row('Scheduled departure', label));
        }
      }

      elements.selectedPanel.appendChild(row('Runway', aircraft.assignedRunway || '—'));

      const clearances = [];
      if (aircraft.clearances.takeoff) clearances.push('takeoff');
      if (aircraft.clearances.land) clearances.push('landing');
      if (aircraft.clearances.lineUp) clearances.push('line up');
      elements.selectedPanel.appendChild(
        row('Clearances', clearances.length > 0 ? clearances.join(', ') : 'none')
      );
      if (aircraft.pendingRequest) {
        const req = aircraft.pendingRequest;
        const reqLabel = req.kind === 'altitude'
          ? ('FL' + Math.round((req.altitudeFt || 36000) / 100) + ' (' + req.reason + ')')
          : ('Direct ' + req.fix + ' (' + req.reason + ')');
        elements.selectedPanel.appendChild(row('Pilot request', reqLabel));
      }
      if (aircraft.handoffState === 'inbound') {
        elements.selectedPanel.appendChild(row('Handoff', 'Inbound — Accept (ACP)'));
      }
    }

    // ---- Read-back review -----------------------------------------------------------------

    // Deliberately does not render `readbackCorrect`/`corruptedField` anywhere in the DOM - that
    // would hand the player the answer and defeat the whole Academy mechanic (design doc S4,
    // Stage B). The player has to judge the read-back text against what they issued.
    function buildReadbackEntry(transmission) {
      const card = doc.createElement('div');
      card.className = 'readback-card';
      card.setAttribute('data-transmission-id', String(transmission.id));

      const text = doc.createElement('p');
      text.className = 'readback-text';

      const timerBar = doc.createElement('div');
      timerBar.className = 'readback-timer';
      const timerFill = doc.createElement('div');
      timerFill.className = 'readback-timer-fill';
      timerBar.appendChild(timerFill);

      const actions = doc.createElement('div');
      actions.className = 'readback-actions';

      const acceptBtn = doc.createElement('button');
      acceptBtn.type = 'button';
      acceptBtn.className = 'chrome-btn readback-accept';
      acceptBtn.setAttribute('data-transmission-id', String(transmission.id));
      acceptBtn.setAttribute('data-action', 'accept');
      acceptBtn.textContent = 'Accept [C]';

      const challengeBtn = doc.createElement('button');
      challengeBtn.type = 'button';
      challengeBtn.className = 'chrome-btn readback-challenge';
      challengeBtn.setAttribute('data-transmission-id', String(transmission.id));
      challengeBtn.setAttribute('data-action', 'challenge');
      challengeBtn.textContent = 'Challenge [X]';

      actions.appendChild(acceptBtn);
      actions.appendChild(challengeBtn);
      card.appendChild(text);
      card.appendChild(timerBar);
      card.appendChild(actions);

      return { el: card, text, timerBar, timerFill };
    }

    function renderReadbacks() {
      if (!elements.readbackPanel) return;
      const pending = game.pipeline.pending();

      if (pending.length === 0) {
        readbackElements.forEach(entry => entry.el.remove());
        readbackElements.clear();
        if (!elements.readbackPanel.querySelector('.panel-hint')) {
          elements.readbackPanel.innerHTML = '';
          const hint = doc.createElement('p');
          hint.className = 'panel-hint';
          hint.textContent = 'No read-backs awaiting review.';
          elements.readbackPanel.appendChild(hint);
        }
        return;
      }

      if (readbackElements.size === 0) elements.readbackPanel.innerHTML = '';

      const seen = new Set();
      let previousEl = null;
      pending.forEach(transmission => {
        seen.add(transmission.id);
        let entry = readbackElements.get(transmission.id);
        if (!entry) {
          entry = buildReadbackEntry(transmission);
          readbackElements.set(transmission.id, entry);
        }
        const label = transmission.callsign + ': "' + transmission.readbackText + '"';
        if (entry.text.textContent !== label) entry.text.textContent = label;

        if (entry.timerBar && entry.timerFill) {
          if (transmission.reviewDeadline !== null && transmission.reviewStartedAt !== null) {
            const total = Math.max(0.1, transmission.reviewDeadline - transmission.reviewStartedAt);
            const remaining = Math.max(0, transmission.reviewDeadline - game.world.simTime);
            const pct = Math.max(0, Math.min(100, (remaining / total) * 100));
            entry.timerBar.hidden = false;
            entry.timerFill.style.width = pct.toFixed(1) + '%';
          } else {
            entry.timerBar.hidden = true;
          }
        }

        const expectedNext = previousEl ? previousEl.nextSibling : elements.readbackPanel.firstChild;
        if (expectedNext !== entry.el) elements.readbackPanel.insertBefore(entry.el, expectedNext);
        previousEl = entry.el;
      });

      readbackElements.forEach((entry, id) => {
        if (seen.has(id)) return;
        entry.el.remove();
        readbackElements.delete(id);
      });
    }

    // ---- Comms log -----------------------------------------------------------------------

    // Appended entry by entry from the event log's callback rather than rebuilt, so the panel
    // does not flicker and the scroll position stays where the player put it.
    function appendLogEntry(entry) {
      if (!elements.commsLog) return;
      const className = VISIBLE_KINDS[entry.kind];
      if (!className) return;

      const line = doc.createElement('p');
      line.className = 'log-line ' + className;

      const time = doc.createElement('span');
      time.className = 'log-time';
      time.textContent = Clock.formatElapsed(entry.time);

      const message = doc.createElement('span');
      message.className = 'log-message';
      message.textContent = entry.message;

      line.appendChild(time);
      line.appendChild(message);
      elements.commsLog.appendChild(line);

      while (elements.commsLog.childElementCount > 60) {
        elements.commsLog.removeChild(elements.commsLog.firstChild);
      }
      elements.commsLog.scrollTop = elements.commsLog.scrollHeight;
    }

    function clearLog() {
      if (elements.commsLog) elements.commsLog.innerHTML = '';
    }

    // ---- Briefing objectives ------------------------------------------------------------

    function renderObjectives() {
      if (!elements.objectives || !game.scenario) return;
      elements.objectives.innerHTML = '';
      game.scenario.briefing.objectives.forEach(text => {
        const item = doc.createElement('li');
        item.textContent = text;
        elements.objectives.appendChild(item);
      });
    }

    // ---- Toast --------------------------------------------------------------------------

    function toast(message, tone) {
      if (!elements.toast) return;
      elements.toast.textContent = message;
      elements.toast.className = 'toast is-visible' + (tone ? ' toast-' + tone : '');
      if (toastTimer) root.clearTimeout(toastTimer);
      toastTimer = root.setTimeout(() => {
        elements.toast.className = 'toast';
      }, 2600);
    }

    // ---- Arrival sequence ladder (TRACON) -------------------------------------------------

    function renderSequence() {
      if (!elements.sequencePanel) return;
      const isTracon = game.world.discipline === 'tracon' && !!AtcSim.Sequencing;
      if (elements.sequenceHeading) elements.sequenceHeading.hidden = !isTracon;
      elements.sequencePanel.hidden = !isTracon;
      if (!isTracon) return;

      const list = AtcSim.Sequencing.sequenceList(game.world);
      elements.sequencePanel.innerHTML = '';
      if (list.length === 0) {
        const hint = doc.createElement('p');
        hint.className = 'panel-hint';
        hint.textContent = 'No arrivals sequenced yet.';
        elements.sequencePanel.appendChild(hint);
        return;
      }

      list.forEach(item => {
        const line = doc.createElement('div');
        line.className = 'sequence-row sequence-' + item.verdict;

        const left = doc.createElement('span');
        left.className = 'sequence-callsign';
        left.textContent = '#' + item.sequence + ' ' + item.callsign + ' (' + item.runway + ')';

        const right = doc.createElement('span');
        right.className = 'sequence-gap';
        const eta = Clock.formatElapsed(item.etaSeconds);
        const gap = item.inTrailSeconds === null
          ? 'LEAD'
          : '+' + Math.round(item.inTrailSeconds) + 's ' + item.verdict.toUpperCase();
        right.textContent = eta + ' · ' + gap;

        line.appendChild(left);
        line.appendChild(right);
        elements.sequencePanel.appendChild(line);
      });
    }

    function update() {
      renderClock();
      renderStrips();
      renderSequence();
      renderSelected();
      renderReadbacks();
    }

    // Cancels any pending toast timeout so a toast fired just before a reboot cannot fire later
    // against this closure's now-orphaned `elements.toast`, mirroring game.js's view.dispose().
    function dispose() {
      if (toastTimer) root.clearTimeout(toastTimer);
      toastTimer = null;
    }

    return {
      elements,
      update,
      renderClock,
      renderZoom,
      renderStrips,
      renderSelected,
      renderReadbacks,
      renderObjectives,
      appendLogEntry,
      clearLog,
      toast,
      dispose,
      row,
      KIND: EventLog.KIND
    };
  }

  AtcSim.Hud = { create: createHud, VISIBLE_KINDS };
})(typeof window !== 'undefined' ? window : globalThis);
