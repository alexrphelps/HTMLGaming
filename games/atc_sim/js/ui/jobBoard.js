(function initAtcSimJobBoard(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // The job board screen: every registered facility, whether the current career is eligible to
  // apply there (career/shiftPlan.js's jobBoard()), and an Apply button that hands the actual
  // switch off to game.applyForJob(). Reuses hud.js's row() helper for each posting's detail
  // lines, the same way debrief.js does, so this does not grow a second copy of the same
  // label/value markup.

  function createJobBoard(doc, game) {
    const elements = {
      list: doc.getElementById('job-board-list')
    };

    function postingCard(posting) {
      const card = doc.createElement('div');
      card.className = 'job-card' + (posting.current ? ' job-card-current' : '')
        + (posting.eligible ? ' job-card-eligible' : ' job-card-locked');

      const heading = doc.createElement('h2');
      heading.className = 'briefing-heading';
      heading.textContent = posting.meta.displayName + ' (' + posting.airport + ')';
      card.appendChild(heading);

      const description = doc.createElement('p');
      description.className = 'briefing-text';
      description.textContent = posting.meta.description;
      card.appendChild(description);

      card.appendChild(game.hud.row('Facility level', String(posting.meta.facilityLevel)));
      card.appendChild(game.hud.row('Top tier reached here', AtcSim.Career.tierLabel(posting.meta.maxTier)));

      const status = doc.createElement('p');
      status.className = 'briefing-eyebrow job-card-status';
      if (posting.current) {
        status.textContent = 'Current posting';
      } else if (posting.eligible) {
        status.textContent = 'Open';
        status.classList.add('debrief-outcome-promoted');
      } else {
        status.textContent = posting.reason || 'Not eligible';
        status.classList.add('debrief-outcome-retraining');
      }
      card.appendChild(status);

      // Click handling lives in input.js (event delegation on #job-board-list, matching every
      // other dynamically-generated control in this game - strip-board, readback-panel) rather
      // than here, so this file only ever builds DOM.
      const applyBtn = doc.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'chrome-btn job-card-apply';
      applyBtn.textContent = posting.current ? 'Current posting' : 'Apply';
      applyBtn.disabled = posting.current || !posting.eligible;
      applyBtn.setAttribute('data-airport', posting.airport);
      card.appendChild(applyBtn);

      return card;
    }

    function render() {
      if (!elements.list || !game.career) return;
      elements.list.innerHTML = '';

      const board = AtcSim.ShiftPlan.jobBoard(game.career)
        .slice()
        .sort((a, b) => a.meta.facilityLevel - b.meta.facilityLevel);
      board.forEach(posting => elements.list.appendChild(postingCard(posting)));
    }

    return { elements, render };
  }

  AtcSim.JobBoard = { create: createJobBoard };
})(typeof window !== 'undefined' ? window : globalThis);
