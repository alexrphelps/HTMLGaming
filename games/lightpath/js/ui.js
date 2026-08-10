(function initLightpathUi(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;
  const Path = Lightpath.Path;
  const Score = Lightpath.Score;
  const Modes = Lightpath.Modes;
  let toastTimer = null;

  function setText(doc, id, value) {
    const element = doc.getElementById(id);
    if (element) element.textContent = String(value);
  }

  // The streak reads as a multiplier rather than a count, because the multiplier is the part
  // that changes what a solve is worth.
  function comboLabel(state) {
    if (state.combo <= 0) return '-';
    return 'x' + Score.comboMultiplier(state.combo).toFixed(1);
  }

  function renderHud(doc, state) {
    if (!state || !state.puzzle) return;

    setText(doc, 'hud-level', state.level);
    setText(doc, 'hud-covered', Path.covered(state.path) + ' / ' + state.puzzle.activeCount);
    setText(doc, 'hud-moves', state.moves);
    setText(doc, 'hud-best', state.bestLevel > 0 ? state.bestLevel : '-');
    setText(doc, 'hud-score', state.totalScore);
    setText(doc, 'hud-combo', comboLabel(state));

    // Only shown on a board that actually has more than one trail to keep track of.
    const strands = state.puzzle.annotations && state.puzzle.annotations.strands;
    const strandBlock = doc.getElementById('hud-strand-block');
    if (strandBlock) {
      strandBlock.hidden = !strands || strands.length === 0;
      if (strands && strands.length > 0) {
        const current = strands[state.path.strand];
        setText(
          doc,
          'hud-strand',
          (state.path.strand + 1) + ' / ' + strands.length + '  (' + state.path.cells.length + '/' + current.quota + ')'
        );
      }
    }

    // A control the current mode does not offer is hidden rather than disabled: in No Mistakes
    // undo does not exist, which is different from having nothing to undo.
    const undo = doc.getElementById('undo-btn');
    if (undo) {
      undo.hidden = !Modes.allows(state, 'undo');
      undo.disabled = state.status !== 'playing' || !Path.canRetract(state.path);
    }

    const reset = doc.getElementById('reset-btn');
    if (reset) reset.hidden = !Modes.allows(state, 'reset');

    const reroll = doc.getElementById('reroll-btn');
    if (reroll) reroll.hidden = !Modes.allows(state, 'reroll');
  }

  // Only the parts that actually contributed are named, so an ordinary solve reads as one
  // short number instead of a breakdown of mostly zeroes.
  function scoreLine(state) {
    const round = state.lastRound;
    if (!round) return '';

    const parts = [];
    if (round.combo > 1) parts.push('streak x' + Score.comboMultiplier(round.combo).toFixed(1));
    if (round.speed > 0) parts.push('+' + round.speed + ' speed');
    if (round.undos === 0) parts.push('+' + CFG.scoring.efficiency.perfectBonus + ' clean');
    if (round.riskBonus > 0) parts.push('+' + round.riskBonus + ' runes');

    const total = '+' + round.total + ' points';
    return parts.length > 0 ? total + ' (' + parts.join(', ') + ')' : total;
  }

  function showResult(doc, state) {
    const solved = state.status === 'solved';
    const dark = state.puzzle.activeCount - Path.covered(state.path);

    setText(doc, 'result-title', solved ? 'Level ' + state.level + ' complete' : 'Round over');
    setText(
      doc,
      'result-detail',
      solved
        ? state.puzzle.activeCount + ' runes lit in ' + state.moves + ' moves'
        : 'The light reached the end rune with ' + dark + (dark === 1 ? ' rune' : ' runes') + ' still dark'
    );

    // The score lives in its own line rather than being folded into the detail sentence, so
    // the outcome copy stays one fixed string per outcome.
    setText(doc, 'result-score', solved ? scoreLine(state) : '');

    // Only the button that makes sense for the outcome is offered.
    const next = doc.getElementById('next-level-btn');
    const retry = doc.getElementById('retry-btn');
    if (next) next.hidden = !solved;
    if (retry) retry.hidden = solved;

    const overlay = doc.getElementById('result-overlay');
    if (overlay) {
      overlay.classList.add('visible');
      if (solved) overlay.classList.remove('failed');
      else overlay.classList.add('failed');
    }
  }

  function hideResult(doc) {
    const overlay = doc.getElementById('result-overlay');
    if (overlay) overlay.classList.remove('visible', 'failed');
  }

  // Copy for the one-off introduction a rule gets the first time it appears. Keyed by mechanic
  // id; an unknown id still says something rather than nothing.
  const MECHANIC_INTROS = {
    waypoints: 'New: numbered runes must be lit in order',
    oneWays: 'New: arrow runes can only be entered from one side',
    bridge: 'New: the ringed rune must be crossed twice',
    strands: 'New: several separate trails, each with its own quota',
    risk: 'New: marked runes pay a bonus for how you cover them'
  };

  function mechanicIntro(id) {
    return MECHANIC_INTROS[id] || 'New rule on this board';
  }

  function toast(doc, message) {
    const element = doc.getElementById('toast');
    if (!element) return;

    element.textContent = message;
    element.classList.add('visible');

    if (typeof root.setTimeout !== 'function') return;
    if (toastTimer) root.clearTimeout(toastTimer);
    toastTimer = root.setTimeout(() => {
      element.classList.remove('visible');
    }, 1800);
  }

  Lightpath.Ui = { renderHud, showResult, hideResult, toast, mechanicIntro };
})(typeof window !== 'undefined' ? window : globalThis);
