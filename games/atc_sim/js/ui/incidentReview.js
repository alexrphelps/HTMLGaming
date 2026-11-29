(function initAtcSimIncidentReview(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Clock = AtcSim.Clock;
  const Geo = AtcSim.Geo;

  // Curated readout + interactive 2D Canvas Visual Replay for safety incidents (loss of
  // separation or runway incursion). Draws directly from the 1 Hz keyframe ring buffer
  // captured by `sim/replay.js` onto each incident record, so scrubbing is instantaneous and
  // deterministic.

  const WINDOW_SECONDS = 20;
  const MAX_ROWS = 40;

  function createIncidentReview(doc, game) {
    const elements = {
      timeline: doc.getElementById('incident-timeline'),
      replayBox: doc.getElementById('incident-replay-box'),
      canvas: doc.getElementById('incident-replay-canvas'),
      playBtn: doc.getElementById('replay-play-btn'),
      scrubber: doc.getElementById('replay-scrubber'),
      timeLabel: doc.getElementById('replay-time')
    };

    let activeIncident = null;
    let frameIndex = 0;
    let timer = null;

    function stopPlayback() {
      if (timer) root.clearInterval(timer);
      timer = null;
      if (elements.playBtn) elements.playBtn.textContent = 'Play';
    }

    function drawFrame(incident, idx) {
      if (!elements.canvas || !incident || !incident.frames || incident.frames.length === 0) return;
      const ctx = elements.canvas.getContext('2d');
      if (!ctx) return;

      const frame = incident.frames[Geo.clamp(idx, 0, incident.frames.length - 1)];
      const w = elements.canvas.width || 640;
      const h = elements.canvas.height || 240;

      // Center view on the midpoint of the incident pair (or origin if unavailable).
      const pairAc = frame.aircraft.filter(a => incident.pair.indexOf(a.callsign) !== -1);
      let cx = 0;
      let cy = 0;
      if (pairAc.length > 0) {
        pairAc.forEach(a => { cx += a.x; cy += a.y; });
        cx /= pairAc.length;
        cy /= pairAc.length;
      }

      const spanFt = game.world && game.world.discipline === 'tower' ? 14000 : 120000;
      const scale = w / spanFt;
      const toScreen = (wx, wy) => ({ x: (wx - cx) * scale + w / 2, y: h / 2 - (wy - cy) * scale });

      ctx.fillStyle = '#0a1017';
      ctx.fillRect(0, 0, w, h);

      // Draw runways for geographic context.
      if (game.world && game.world.airport) {
        ctx.strokeStyle = '#48566a';
        ctx.lineWidth = 3;
        game.world.airport.runways.forEach(rwy => {
          const p1 = toScreen(rwy.ends[0].threshold.x, rwy.ends[0].threshold.y);
          const p2 = toScreen(rwy.ends[1].threshold.x, rwy.ends[1].threshold.y);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        });
      }

      // Separation ring around pair aircraft.
      const sepRadiusPx = (game.world ? game.world.config.separation.incidentLateralFt : 1200) * scale;
      frame.aircraft.forEach(ac => {
        const pt = toScreen(ac.x, ac.y);
        const inPair = incident.pair.indexOf(ac.callsign) !== -1;
        if (inPair) {
          ctx.strokeStyle = 'rgba(255, 107, 107, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(8, sepRadiusPx / 2), 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = inPair ? '#ff6b6b' : '#8fd0ff';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, inPair ? 4 : 3, 0, Math.PI * 2);
        ctx.fill();

        const vec = Geo.headingVector(ac.headingDeg);
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + vec.x * 16, pt.y - vec.y * 16);
        ctx.stroke();

        ctx.fillStyle = inPair ? '#ffd166' : '#d6e2f0';
        ctx.font = '10px "Consolas", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(ac.callsign + ' ' + Math.round(ac.altitudeFt / 100) + '/' + ac.speedKt + 'kt', pt.x + 7, pt.y - 3);
      });

      if (elements.timeLabel) {
        elements.timeLabel.textContent = Clock.formatElapsed(frame.time)
          + (Math.abs(frame.time - incident.time) <= 1.2 ? ' (INCIDENT)' : '');
      }
      if (elements.scrubber) elements.scrubber.value = String(idx);
    }

    if (elements.scrubber) {
      elements.scrubber.addEventListener('input', () => {
        stopPlayback();
        frameIndex = Number(elements.scrubber.value) || 0;
        drawFrame(activeIncident, frameIndex);
      });
    }
    if (elements.playBtn) {
      elements.playBtn.addEventListener('click', () => {
        if (!activeIncident || !activeIncident.frames || activeIncident.frames.length < 2) return;
        if (timer) {
          stopPlayback();
          return;
        }
        if (frameIndex >= activeIncident.frames.length - 1) frameIndex = 0;
        elements.playBtn.textContent = 'Pause';
        timer = root.setInterval(() => {
          frameIndex += 1;
          if (!activeIncident || frameIndex >= activeIncident.frames.length) {
            stopPlayback();
            return;
          }
          drawFrame(activeIncident, frameIndex);
        }, 320);
      });
    }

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
      const prefix = incident.kind === 'incursion' ? 'Runway incursion — ' : '';
      heading.textContent = prefix + incident.pair.join(' / ') + ' — ' + incident.lateralFt
        + 'ft lateral, ' + incident.verticalFt + 'ft vertical';
      wrap.appendChild(heading);

      timelineFor(incident).forEach(row => {
        wrap.appendChild(game.hud.row(Clock.formatElapsed(row.time), row.label));
      });

      return wrap;
    }

    function render() {
      stopPlayback();
      if (!elements.timeline) return;
      elements.timeline.innerHTML = '';

      const incidents = (game.world && game.world.incidents) || [];
      if (incidents.length === 0) {
        if (elements.replayBox) elements.replayBox.hidden = true;
        const hint = doc.createElement('p');
        hint.className = 'panel-hint';
        hint.textContent = 'No incidents this shift.';
        elements.timeline.appendChild(hint);
        return;
      }

      activeIncident = incidents[0];
      if (elements.replayBox) {
        const hasFrames = !!(activeIncident.frames && activeIncident.frames.length > 0);
        elements.replayBox.hidden = !hasFrames;
        if (hasFrames) {
          if (elements.scrubber) {
            elements.scrubber.max = String(activeIncident.frames.length - 1);
          }
          frameIndex = Math.max(0, activeIncident.frames.length - 1);
          drawFrame(activeIncident, frameIndex);
        }
      }

      incidents.forEach(incident => {
        elements.timeline.appendChild(incidentBlock(incident));
      });
    }

    return { elements, render, drawFrame, stopPlayback };
  }

  AtcSim.IncidentReview = { create: createIncidentReview };
})(typeof window !== 'undefined' ? window : globalThis);
