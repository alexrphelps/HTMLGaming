(function initAtcSimDisciplineSelect(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // The discipline-selection screen (design doc S3/S5): shown once, after the shared Academy, to
  // pick the position the player works from then on.
  //
  // Only positions the current facility is actually staffed for can be chosen
  // (career/shiftPlan.js's disciplinesAt()) - the rest render as locked cards explaining why,
  // rather than being hidden, so the player can see what the rest of the ladder looks like.
  //
  // Follows ui/jobBoard.js exactly: this file only ever builds DOM, and input.js owns the clicks
  // through event delegation on #discipline-list.

  // Static copy for the three positions in scenarios/schema.js's DISCIPLINES. Kept here rather
  // than on the scenarios themselves because this screen has to describe a position the player
  // has not flown - and may never unlock - so there is no scenario to read it off.
  const DISCIPLINES = {
    tower: {
      title: 'Tower',
      tagline: 'One field, everything visible.',
      description: 'Taxi routing, runway sequencing, takeoffs and landings. The smallest area and '
        + 'the shortest time between an instruction and its outcome — a spatial puzzle worked '
        + 'against the clock.',
      ladder: 'Runs the full facility ladder, Cedar Fork through Meridian Metro.'
    },
    tracon: {
      title: 'Approach (TRACON)',
      tagline: 'Turn converging traffic into an orderly line.',
      description: 'A radar scope fifty miles across. Vector arrivals off four entry gates into a '
        + 'single spaced landing order, climb departures out through the middle of it, and route '
        + 'the whole thing around weather.',
      ladder: 'Ridgeport Approach only in this build, up to CPC.'
    },
    enroute: {
      title: 'En Route (Center)',
      tagline: 'Hold the big picture.',
      description: 'High-altitude sector work (FL180–FL450): accept inter-sector handoffs, resolve '
        + 'crossing conflicts minutes ahead, handle pilot ride/shortcut requests, and reroute around MOAs.',
      ladder: 'Ridgeport Center (ZRG), Developmental through CPC.'
    }
  };

  function createDisciplineSelect(doc, game) {
    const elements = {
      list: doc.getElementById('discipline-list'),
      note: doc.getElementById('discipline-note')
    };

    function disciplineCard(id, available) {
      const copy = DISCIPLINES[id] || { title: id, tagline: '', description: '', ladder: '' };

      const card = doc.createElement('div');
      card.className = 'job-card' + (available ? ' job-card-eligible' : ' job-card-locked');

      const heading = doc.createElement('h2');
      heading.className = 'briefing-heading';
      heading.textContent = copy.title;
      card.appendChild(heading);

      const tagline = doc.createElement('p');
      tagline.className = 'briefing-eyebrow';
      tagline.textContent = copy.tagline;
      card.appendChild(tagline);

      const description = doc.createElement('p');
      description.className = 'briefing-text';
      description.textContent = copy.description;
      card.appendChild(description);

      const status = doc.createElement('p');
      status.className = 'briefing-eyebrow job-card-status';
      status.textContent = copy.ladder;
      status.classList.add(available ? 'debrief-outcome-promoted' : 'debrief-outcome-retraining');
      card.appendChild(status);

      const chooseBtn = doc.createElement('button');
      chooseBtn.type = 'button';
      chooseBtn.className = 'chrome-btn job-card-apply';
      chooseBtn.textContent = available ? 'Work this position' : 'Not staffed here';
      chooseBtn.disabled = !available;
      chooseBtn.setAttribute('data-discipline', id);
      card.appendChild(chooseBtn);

      return card;
    }

    function render() {
      if (!elements.list || !game.career) return;
      elements.list.innerHTML = '';

      const airportId = game.career.airport || 'RDG';
      const available = AtcSim.ShiftPlan.disciplinesAt(airportId);

      AtcSim.ScenarioSchema.DISCIPLINES.forEach(id => {
        elements.list.appendChild(disciplineCard(id, available.indexOf(id) !== -1));
      });

      if (elements.note) {
        elements.note.textContent = 'You are checked out at '
          + AtcSim.Airports.get(airportId).meta.displayName
          + '. Positions not staffed there open up when you move facilities.';
      }
    }

    return { elements, render };
  }

  AtcSim.DisciplineSelect = { create: createDisciplineSelect };
})(typeof window !== 'undefined' ? window : globalThis);
