(function initLightpathScreens(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const Modes = Lightpath.Modes;
  const Stats = Lightpath.Stats;

  const SCREENS = ['mode', 'play', 'stats'];

  // Exactly one screen carries `.visible` at any moment, which is also what the CSS relies on
  // to give the visible one a definite height for the board to size against.
  function show(doc, id) {
    const target = SCREENS.indexOf(id) >= 0 ? id : 'mode';
    SCREENS.forEach(name => {
      const section = doc.getElementById(name + '-screen');
      if (section) section.classList.toggle('visible', name === target);
    });
    return target;
  }

  function current(doc) {
    for (let i = 0; i < SCREENS.length; i += 1) {
      const section = doc.getElementById(SCREENS[i] + '-screen');
      if (section && section.classList.contains('visible')) return SCREENS[i];
    }
    return '';
  }

  function span(doc, className, text) {
    const element = doc.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
  }

  // Buttons are built rather than written into the markup, so the picker is generated from the
  // same config table the rules come from and a mode can never appear without rules behind it.
  function menuButton(doc, attribute, id, label, blurb, note, selected) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = selected ? 'menu-btn selected' : 'menu-btn';
    button.setAttribute(attribute, id);
    button.setAttribute('aria-pressed', selected ? 'true' : 'false');

    button.appendChild(span(doc, 'menu-btn-label', label));
    if (blurb) button.appendChild(span(doc, 'menu-btn-blurb', blurb));
    if (note) button.appendChild(span(doc, 'menu-btn-note', note));
    return button;
  }

  function replaceChildren(element, children) {
    if (!element) return;
    element.textContent = '';
    children.forEach(child => element.appendChild(child));
  }

  function modeNote(state, mode) {
    const record = state.modes[mode.id];
    if (!record || record.bestLevel <= 0) return 'Not played yet';
    return 'Best level ' + record.bestLevel + ' · ' + record.bestScore + ' points';
  }

  function renderModeList(doc, state) {
    const list = doc.getElementById('mode-list');
    if (!list) return;

    replaceChildren(
      list,
      Modes.availableModes().map(mode =>
        menuButton(doc, 'data-mode-id', mode.id, mode.label, mode.blurb, modeNote(state, mode), mode.id === state.mode)
      )
    );
  }

  function renderTierList(doc, state) {
    const list = doc.getElementById('tier-list');
    if (!list) return;

    replaceChildren(
      list,
      Modes.allTiers().map(tier =>
        menuButton(doc, 'data-tier-id', tier.id, tier.label, tier.blurb, '', tier.id === state.tier)
      )
    );
  }

  function statTile(doc, label, value) {
    const tile = doc.createElement('div');
    tile.className = 'stat-tile';
    tile.appendChild(span(doc, 'stat-label', label));
    tile.appendChild(span(doc, 'stat-value', value));
    return tile;
  }

  function percent(fraction) {
    return Math.round(fraction * 100) + '%';
  }

  function oneDecimal(value) {
    return (Math.round(value * 10) / 10).toFixed(1);
  }

  function tileGrid(doc, summary) {
    const grid = doc.createElement('div');
    grid.className = 'stat-grid';

    [
      ['Rounds', String(summary.rounds)],
      ['Solve rate', summary.rounds > 0 ? percent(summary.solveRate) : '-'],
      ['Best level', summary.bestLevel > 0 ? String(summary.bestLevel) : '-'],
      ['Best score', summary.bestScore > 0 ? String(summary.bestScore) : '-'],
      ['Longest streak', summary.comboBest > 0 ? String(summary.comboBest) : '-'],
      ['Total points', String(summary.totalScore)],
      ['Time played', Stats.formatDuration(summary.totalPlayMs)],
      ['Favourite board', summary.favouriteGrid || '-']
    ].forEach(entry => grid.appendChild(statTile(doc, entry[0], entry[1])));

    return grid;
  }

  function tableRow(doc, cells, isHead) {
    const row = doc.createElement('tr');
    cells.forEach(text => {
      const cell = doc.createElement(isHead ? 'th' : 'td');
      cell.textContent = text;
      row.appendChild(cell);
    });
    return row;
  }

  function table(doc, headings, rows) {
    const element = doc.createElement('table');
    element.className = 'stat-table';

    const head = doc.createElement('thead');
    head.appendChild(tableRow(doc, headings, true));
    element.appendChild(head);

    const body = doc.createElement('tbody');
    rows.forEach(cells => body.appendChild(tableRow(doc, cells, false)));
    element.appendChild(body);
    return element;
  }

  function heading(doc, text) {
    const element = doc.createElement('h3');
    element.className = 'stat-heading';
    element.textContent = text;
    return element;
  }

  // Average moves is shown against par as well as raw, because a raw average means nothing
  // across grid sizes: par is one move per rune, so 1.25x is "a quarter more than needed".
  function tierTable(doc, summary) {
    const rows = summary.byTier.map(entry => [
      Modes.tierFor(entry.tier).label,
      String(entry.rounds),
      entry.rounds > 0 ? percent(entry.solveRate) : '-',
      entry.rounds > 0 ? oneDecimal(entry.avgMoves) : '-',
      entry.parRatio > 0 ? oneDecimal(entry.parRatio) + 'x' : '-',
      entry.bestScore > 0 ? String(entry.bestScore) : '-'
    ]);
    return table(doc, ['Difficulty', 'Rounds', 'Solved', 'Avg moves', 'Vs par', 'Best'], rows);
  }

  function mechanicTable(doc, summary) {
    const rows = summary.byMechanic.map(entry => [
      entry.id,
      String(entry.solves + entry.fails),
      percent(entry.solveRate)
    ]);
    return table(doc, ['Mechanic', 'Rounds', 'Solved'], rows);
  }

  function recentTable(doc, summary) {
    const rows = summary.recent.map(entry => [
      String(entry.level),
      Modes.tierFor(entry.tier).label,
      entry.outcome === 'solved' ? 'Solved' : 'Lost',
      Stats.formatDuration(entry.elapsedMs),
      entry.total > 0 ? String(entry.total) : '-'
    ]);
    return table(doc, ['Level', 'Difficulty', 'Outcome', 'Time', 'Points'], rows);
  }

  function emptyNote(doc) {
    const note = doc.createElement('p');
    note.className = 'stat-empty';
    note.textContent = 'Solve a board and your numbers will show up here.';
    return note;
  }

  function renderStats(doc, state) {
    const body = doc.getElementById('stats-body');
    if (!body) return;

    const summary = Stats.summary(state.stats, state);
    const children = [tileGrid(doc, summary)];

    if (summary.rounds === 0) {
      children.push(emptyNote(doc));
    } else {
      children.push(heading(doc, 'By difficulty'), tierTable(doc, summary));
      if (summary.byMechanic.length > 0) {
        children.push(heading(doc, 'By mechanic'), mechanicTable(doc, summary));
      }
      children.push(heading(doc, 'Recent rounds'), recentTable(doc, summary));
    }

    replaceChildren(body, children);
  }

  function refresh(doc, state) {
    renderModeList(doc, state);
    renderTierList(doc, state);
    renderStats(doc, state);
  }

  Lightpath.Screens = { SCREENS, show, current, renderModeList, renderTierList, renderStats, refresh };
})(typeof window !== 'undefined' ? window : globalThis);
