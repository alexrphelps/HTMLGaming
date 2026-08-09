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
    alert: 'log-alert'
  };

  function createHud(doc, game) {
    const elements = {
      clock: doc.getElementById('sim-clock'),
      clockScale: doc.getElementById('clock-scale'),
      stripBoard: doc.getElementById('strip-board'),
      selectedPanel: doc.getElementById('selected-panel'),
      commsLog: doc.getElementById('comms-log'),
      toast: doc.getElementById('toast'),
      objectives: doc.getElementById('objective-list')
    };

    let toastTimer = null;

    // ---- Clock ---------------------------------------------------------------------------

    function renderClock() {
      if (!elements.clock) return;
      const start = (game.scenario && game.scenario.startTimeSeconds) || 0;
      elements.clock.textContent = Clock.formatClock(game.clock.simTime, start);
      if (elements.clockScale) {
        elements.clockScale.textContent = game.clock.paused ? 'PAUSED' : game.clock.scale + '×';
        elements.clockScale.classList.toggle('is-paused', game.clock.paused);
      }
    }

    // ---- Flight strips ---------------------------------------------------------------------

    // Strips are rebuilt whole rather than diffed. The board holds a handful of aircraft even in
    // the busiest planned scenario, and rebuilding keeps ordering rules (arrivals first, then by
    // how soon they need something) in one obvious place.
    function stripPriority(aircraft) {
      const order = {
        approach: 0, goAround: 1, rollout: 2, lineUpWait: 3, holdingShort: 4,
        enteringRunway: 5, takeoffRoll: 6, climbout: 7, cruise: 8,
        taxiOut: 9, taxiIn: 10, parked: 11, arrived: 12
      };
      const rank = order[aircraft.state];
      return rank === undefined ? 99 : rank;
    }

    function renderStrips() {
      if (!elements.stripBoard) return;

      const sorted = game.world.aircraft.slice().sort((a, b) => {
        const delta = stripPriority(a) - stripPriority(b);
        return delta !== 0 ? delta : a.callsign.localeCompare(b.callsign);
      });

      elements.stripBoard.innerHTML = '';
      if (sorted.length === 0) {
        const empty = doc.createElement('p');
        empty.className = 'strip-empty';
        empty.textContent = 'No traffic on frequency.';
        elements.stripBoard.appendChild(empty);
        return;
      }

      sorted.forEach(aircraft => {
        const strip = doc.createElement('button');
        strip.type = 'button';
        strip.className = 'strip strip-' + aircraft.flight;
        if (aircraft.id === game.selectedId) strip.classList.add('is-selected');
        strip.setAttribute('data-callsign', aircraft.callsign);

        const callsign = doc.createElement('span');
        callsign.className = 'strip-callsign';
        callsign.textContent = aircraft.callsign;

        const type = doc.createElement('span');
        type.className = 'strip-type';
        type.textContent = aircraft.typeId;

        const status = doc.createElement('span');
        status.className = 'strip-status';
        status.textContent = Aircraft.describeState(aircraft);

        const detail = doc.createElement('span');
        detail.className = 'strip-detail';
        detail.textContent = Aircraft.describeIntent(aircraft);

        strip.appendChild(callsign);
        strip.appendChild(type);
        strip.appendChild(status);
        strip.appendChild(detail);
        elements.stripBoard.appendChild(strip);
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
      }

      elements.selectedPanel.appendChild(row('Runway', aircraft.assignedRunway || '—'));

      const clearances = [];
      if (aircraft.clearances.takeoff) clearances.push('takeoff');
      if (aircraft.clearances.land) clearances.push('landing');
      if (aircraft.clearances.lineUp) clearances.push('line up');
      elements.selectedPanel.appendChild(
        row('Clearances', clearances.length > 0 ? clearances.join(', ') : 'none')
      );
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

    function update() {
      renderClock();
      renderStrips();
      renderSelected();
    }

    return {
      elements,
      update,
      renderClock,
      renderStrips,
      renderSelected,
      renderObjectives,
      appendLogEntry,
      clearLog,
      toast,
      KIND: EventLog.KIND
    };
  }

  AtcSim.Hud = { create: createHud, VISIBLE_KINDS };
})(typeof window !== 'undefined' ? window : globalThis);
