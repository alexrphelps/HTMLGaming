(function initAtcSimIncidentReview(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Clock = AtcSim.Clock;

  // A curated readout of what happened around a loss of separation - deliberately not a
  // re-simulated replay (no re-seeding, no re-running world.step(), no scrubbing). Merges
  // pipeline.history() (every instruction issued, with its read-back outcome) and the plain
  // event log, both already time-stamped, filtered to a window around the incident and sorted.
  // Mirrors debrief.js's createDebrief(doc, game) shape.

  const WINDOW_SECONDS = 20;
  const MAX_ROWS = 40;

  function createIncidentReview(doc, game) {
    const elements = {
      timeline: doc.getElementById('incident-timeline')
    };

    function timelineFor(incident) {
      const from = incident.time - WINDOW_SECONDS;
      const to = incident.time + WINDOW_SECONDS;

      const transmissionRows = game.pipeline.history()
        .filter(item => item.issuedAt >= from && item.issuedAt <= to)
        .map(item => ({
          time: item.issuedAt,
          label: item.callsign + ': ' + item.controllerText
            + (item.readbackText ? ' — "' + item.readbackText + '"' : '')
        }));

      const logRows = game.eventLog.entries
        .filter(entry => entry.time >= from && entry.time <= to)
        .map(entry => ({ time: entry.time, label: entry.message }));

      return transmissionRows.concat(logRows)
        .sort((a, b) => a.time - b.time)
        .slice(0, MAX_ROWS);
    }

    function incidentBlock(incident) {
      const wrap = doc.createElement('div');
      wrap.className = 'briefing-block';

      const heading = doc.createElement('h2');
      heading.className = 'briefing-heading';
      heading.textContent = incident.pair.join(' / ') + ' — ' + incident.lateralFt
        + 'ft lateral, ' + incident.verticalFt + 'ft vertical';
      wrap.appendChild(heading);

      timelineFor(incident).forEach(row => {
        wrap.appendChild(game.hud.row(Clock.formatElapsed(row.time), row.label));
      });

      return wrap;
    }

    function render() {
      if (!elements.timeline) return;
      elements.timeline.innerHTML = '';

      const incidents = (game.world && game.world.incidents) || [];
      if (incidents.length === 0) {
        const hint = doc.createElement('p');
        hint.className = 'panel-hint';
        hint.textContent = 'No incidents this shift.';
        elements.timeline.appendChild(hint);
        return;
      }

      incidents.forEach(incident => {
        elements.timeline.appendChild(incidentBlock(incident));
      });
    }

    return { elements, render };
  }

  AtcSim.IncidentReview = { create: createIncidentReview };
})(typeof window !== 'undefined' ? window : globalThis);
