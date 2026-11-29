(function initAtcSimDebrief(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // The end-of-shift debrief screen: outcome banner, the three sub-scores, the raw metrics they
  // came from, and (Phase 4/5) the player's career record - shifts flown, tier, and any
  // promotion/retraining/termination narrative from this shift. Reuses hud.js's row() helper for
  // the metrics/career lists so this does not grow a second copy of the same label/value markup.

  const NARRATIVE_TEXT = {
    promoted(narrative) { return 'Promoted to ' + AtcSim.Career.tierLabel(narrative.tier) + '.'; },
    retraining() { return 'Additional training recommended.'; },
    terminated() { return 'Terminated — your career here is over.'; }
  };

  const METRIC_LABELS = [
    ['instructionsIssued', 'Instructions issued'],
    ['readbacksCaught', 'Read-backs caught'],
    ['readbacksMissed', 'Read-backs missed'],
    ['rejections', 'Rejected instructions'],
    ['goArounds', 'Go-arounds'],
    ['handoffsCompleted', 'Departure / Center handoffs'],
    ['handoffsToTower', 'Approaches handed to tower', true],
    ['missedTowerHandoffs', 'Missed tower handoffs', true],
    ['tightSpacings', 'Tight in-trail merges', true],
    ['looseSpacings', 'Loose in-trail gaps', true],
    ['arrivalsLanded', 'Arrivals landed'],
    ['weatherPenetrations', 'Weather penetrations', true],
    ['runwayIncursions', 'Runway incursions', true],
    ['groundConflicts', 'Ground conflicts', true],
    ['nearMisses', 'Near-miss alerts'],
    ['lossesOfSeparation', 'Losses of separation']
  ];

  function createDebrief(doc, game) {
    const elements = {
      outcome: doc.getElementById('debrief-outcome'),
      scores: doc.getElementById('debrief-scores'),
      metrics: doc.getElementById('debrief-metrics'),
      career: doc.getElementById('debrief-career'),
      careerNote: doc.getElementById('debrief-career-note'),
      newCareerBtn: doc.getElementById('debrief-new-career-btn'),
      reviewIncidentBtn: doc.getElementById('debrief-review-incident-btn')
    };

    function scoreBlock(label, value) {
      const block = doc.createElement('div');
      block.className = 'briefing-block';

      const heading = doc.createElement('h2');
      heading.className = 'briefing-heading';
      heading.textContent = label;

      const text = doc.createElement('p');
      text.className = 'briefing-text';
      text.textContent = Math.round(value) + ' / 100';

      block.appendChild(heading);
      block.appendChild(text);
      return block;
    }

    function render(report) {
      if (elements.outcome) {
        elements.outcome.textContent = 'Shift complete — ' + report.outcome;
        elements.outcome.className = 'briefing-eyebrow debrief-outcome-' + report.outcome;
      }

      if (elements.scores) {
        elements.scores.innerHTML = '';
        elements.scores.appendChild(scoreBlock('Safety', report.scores.safety));
        elements.scores.appendChild(scoreBlock('Efficiency', report.scores.efficiency));
        elements.scores.appendChild(scoreBlock('Professionalism', report.scores.professionalism));
        elements.scores.appendChild(scoreBlock('Overall', report.scores.overall));
      }

      if (elements.metrics && game.hud) {
        elements.metrics.innerHTML = '';
        METRIC_LABELS.forEach(pair => {
          const val = report.metrics[pair[0]];
          if (pair[2] && !val) return;
          elements.metrics.appendChild(game.hud.row(pair[1], String(val || 0)));
        });
      }

      if (elements.reviewIncidentBtn) {
        const hasIncidents = !!(report.metrics && (report.metrics.lossesOfSeparation > 0 || report.metrics.runwayIncursions > 0));
        elements.reviewIncidentBtn.hidden = !hasIncidents;
      }

      renderCareer();
    }

    function renderCareer() {
      const career = game.career;
      if (elements.career && game.hud && career) {
        elements.career.innerHTML = '';
        elements.career.appendChild(game.hud.row('Tier', AtcSim.Career.tierLabel(career.tier)));
        elements.career.appendChild(game.hud.row('Facility', AtcSim.Airports.get(career.airport).meta.displayName));
        elements.career.appendChild(game.hud.row('Shifts flown', String(career.shiftsFlown)));
        elements.career.appendChild(game.hud.row('Passes', String(career.passes)));
      }

      const narrative = game.careerNarrative;
      if (elements.careerNote) {
        if (narrative && NARRATIVE_TEXT[narrative.kind]) {
          elements.careerNote.textContent = NARRATIVE_TEXT[narrative.kind](narrative);
          elements.careerNote.className = 'briefing-eyebrow debrief-outcome-' + narrative.kind;
        } else {
          elements.careerNote.textContent = '';
          elements.careerNote.className = 'briefing-eyebrow';
        }
      }

      if (elements.newCareerBtn) {
        elements.newCareerBtn.hidden = !(career && career.terminated);
      }
    }

    return { elements, render, renderCareer };
  }

  AtcSim.Debrief = { create: createDebrief };
})(typeof window !== 'undefined' ? window : globalThis);
