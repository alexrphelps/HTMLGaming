(function initLightpathGame(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;
  const Grid = Lightpath.Grid;
  const Path = Lightpath.Path;
  const State = Lightpath.State;
  const Score = Lightpath.Score;
  const Stats = Lightpath.Stats;
  const Modes = Lightpath.Modes;
  const Mistakes = Lightpath.Mistakes;
  const Generator = Lightpath.Generator;

  // Dev affordance: ?level=110 boots straight into a high board so a mechanic that unlocks
  // deep in the ladder can be looked at without playing there. It writes through to the save
  // like any other level, so it is a jump rather than a preview.
  function levelFromQuery() {
    const search = root.location && root.location.search;
    if (!search) return 0;
    const match = /[?&]level=(\d+)/.exec(search);
    if (!match) return 0;
    return Math.max(1, Math.min(999, parseInt(match[1], 10) || 1));
  }

  function createGame(doc) {
    const canvas = doc.getElementById('board-canvas');
    const state = State.create();
    // The render loop's timestamp is the single clock, so solve animations always
    // measure against the same time base that draws them - and so does the play clock,
    // which is why there are no timers anywhere in this game.
    let clock = 0;
    // -1 rather than 0, because the very first timestamp genuinely can be 0 and must still
    // be treated as "no previous frame" rather than as a zero-length gap.
    let lastFrame = -1;
    let running = false;
    let screen = 'mode';

    function refreshHud() {
      Lightpath.Ui.renderHud(doc, state);
    }

    function isTimeAttack() {
      return state.mode === 'timeAttack' && Boolean(state.timeAttack);
    }

    function timeAttackRules() {
      return CFG.modes.timeAttack;
    }

    // The one place the countdown is ever spent, from whichever source - the frame clock, a
    // fail penalty, or an undo. Draining it to zero ends the session exactly once, wherever
    // that happens to occur.
    function spendTimeAttackMs(amount) {
      if (!isTimeAttack() || state.timeAttack.over || amount <= 0) return;
      state.timeAttack.remainingMs -= amount;
      if (state.timeAttack.remainingMs <= 0) finishTimeAttack();
    }

    // Marks the session over and banks its best, exactly once - called from whichever path
    // actually drained the clock to zero.
    function finishTimeAttack() {
      if (!state.timeAttack || state.timeAttack.over) return;
      state.timeAttack.remainingMs = 0;
      state.timeAttack.over = true;

      const mode = state.modes.timeAttack;
      if (mode) {
        mode.bestLevel = Math.max(mode.bestLevel, state.level);
        mode.bestSurvivedMs = Math.max(mode.bestSurvivedMs, state.timeAttack.elapsedMs);
      }
    }

    // A fresh clock whenever the mode is entered from the menu, or re-entered after a
    // previous run ran out - but not on every level-up within one still-running session,
    // which is what makes the countdown persist across boards.
    function ensureTimeAttackSession() {
      if (state.mode !== 'timeAttack') return;
      if (state.timeAttack && !state.timeAttack.over) return;
      state.timeAttack = { remainingMs: timeAttackRules().startMs, elapsedMs: 0, over: false };
    }

    // Prediction boards stop growing past a size a memory test can still fairly ask for - the
    // real climbing level keeps counting (for scoring and stats), only the board *shape* caps.
    function specLevelFor(level) {
      if (state.mode === 'prediction') return Math.min(level, CFG.modes.prediction.maxLevel);
      return level;
    }

    function predictionRules() {
      return CFG.modes.prediction;
    }

    // The study window scales with board size, not a flat few seconds - a 49-cell board
    // deserves longer to look at than a 16-cell one.
    function startPredictionSession(puzzle) {
      const rules = predictionRules();
      const window = rules.revealMs + rules.revealPerCellMs * puzzle.activeCount;
      state.prediction = { revealUntilMs: clock + window, peeked: new Set(), penalty: 0 };
    }

    function loadLevel(level) {
      ensureTimeAttackSession();
      state.level = Math.max(1, Math.floor(level) || 1);
      // The seed still derives from the real, uncapped level, so a capped-size mode still
      // gets a fresh board every level rather than repeating one shape forever.
      state.puzzle = Generator.generate(specLevelFor(state.level), State.seedFor(state, state.level), {
        tier: state.tier
      });
      state.path = Path.create(state.puzzle);
      state.status = 'playing';
      state.moves = 0;
      state.steps = 0;
      state.undos = 0;
      state.score = 0;
      state.lastRound = null;
      state.elapsedMs = 0;
      state.solvedAt = 0;
      if (state.mode === 'prediction') startPredictionSession(state.puzzle);
      else state.prediction = null;
      Lightpath.Ui.hideResult(doc);
      refreshHud();
      announceNewMechanics();
      State.save(state);
      return state.puzzle;
    }

    // A rule the player has never met introduces itself once, the first time a board actually
    // carries it. Recorded in the save rather than per session, so it does not re-announce on
    // every reload.
    function announceNewMechanics() {
      const active = state.puzzle.mechanics;
      if (!active || active.length === 0) return;

      for (let i = 0; i < active.length; i += 1) {
        const id = active[i];
        if (state.seenMechanics.indexOf(id) >= 0) continue;
        state.seenMechanics.push(id);
        Lightpath.Ui.toast(doc, Lightpath.Ui.mechanicIntro(id));
        // One introduction at a time: two toasts would overwrite each other.
        return;
      }
    }

    // The scoring and stats bookkeeping shared by every way a round can end: touching the
    // diamond (`resolveRound`), or - in modes that end a run early - a detected mistake. Does
    // not touch the overlay or storage itself, so callers can react (a time-attack gain or
    // penalty) before either of those happen.
    function finishRound(solved) {
      state.status = solved ? 'solved' : 'failed';
      state.solvedAt = solved ? clock : 0;

      // The combo is settled before scoring, so the multiplier a solve earns is the streak
      // that solve just extended rather than the one it started from.
      if (solved) {
        state.combo += 1;
        state.comboBest = Math.max(state.comboBest, state.combo);
      } else {
        state.combo = 0;
      }

      const prediction = state.prediction;
      const record = Score.forRound(state.puzzle, state.path, {
        level: state.level,
        mode: state.mode,
        tier: state.tier,
        outcome: state.status,
        moves: state.moves,
        steps: state.steps,
        undos: state.undos,
        elapsedMs: state.elapsedMs,
        combo: state.combo,
        tierMultiplier: Modes.scoreMultiplier(state),
        at: state.playMs,
        penalty: prediction ? prediction.penalty : 0
      });

      state.lastRound = record;
      state.score = record.total;
      Stats.record(state.stats, record, state.puzzle);

      if (solved) {
        state.solvedCount += 1;
        state.bestLevel = Math.max(state.bestLevel, state.level);
        state.totalScore += record.total;
        state.bestScore = Math.max(state.bestScore, record.total);

        const mode = state.modes[state.mode];
        if (mode) {
          mode.bestLevel = Math.max(mode.bestLevel, state.level);
          mode.bestScore = Math.max(mode.bestScore, record.total);
        }
      }

      return record;
    }

    // The end rune closes the round the moment the trail touches it. Arriving with every
    // rune lit is a win; arriving early ends the round with runes still dark.
    function resolveRound() {
      if (state.status !== 'playing') return false;
      if (Path.head(state.path) !== state.puzzle.end) return false;

      const solved = Path.isComplete(state.puzzle, state.path);
      finishRound(solved);

      if (isTimeAttack()) {
        if (solved) state.timeAttack.remainingMs += timeAttackRules().gainPerSolveMs;
        else spendTimeAttackMs(timeAttackRules().failPenaltyMs);
      }

      State.save(state);
      refreshHud();

      // A locked "Round over" overlay would just burn the clock in Time Attack, so a fail
      // resets straight back into play instead - unless the penalty just ended the session,
      // in which case there is nothing left to reset into.
      if (!solved && isTimeAttack() && !state.timeAttack.over) {
        Lightpath.Ui.toast(doc, '-' + Math.round(timeAttackRules().failPenaltyMs / 1000) + 's');
        resetLevel();
      } else {
        Lightpath.Ui.showResult(doc, state);
      }
      return true;
    }

    // No Mistakes ends a run on a move that provably cannot finish the board, whether or not
    // that move happened to touch the diamond - the only other way a round can end.
    function checkForMistake() {
      if (state.status !== 'playing') return false;
      if (state.mode !== 'noMistakes') return false;
      if (!Mistakes.detect(state.puzzle, state.path)) return false;

      finishRound(false);
      State.save(state);
      refreshHud();
      Lightpath.Ui.showResult(doc, state);
      return true;
    }

    // The moment a strand's quota is met, the next one opens automatically at its own start
    // rune - a confirm step would just be a click with no decision behind it. The diamond
    // itself is guarded separately (`Path.canExtend`'s `endLockedBlocked`), so this only ever
    // fires between strands, never in place of the real win.
    function advanceStrandIfFilled() {
      if (!Path.strandFilled(state.puzzle, state.path)) return false;
      if (!Path.hasNextStrand(state.puzzle, state.path)) return false;
      Path.advanceStrand(state.puzzle, state.path);
      const strands = state.puzzle.annotations.strands;
      Lightpath.Ui.toast(doc, 'Trail ' + (state.path.strand + 1) + ' of ' + strands.length);
      return true;
    }

    // Bumping a concealed void reveals exactly that cell for the rest of the round and costs
    // a flat penalty, applied at scoring time - turning blind guessing into a priced choice
    // rather than free probing. The open study window costs nothing to bump, since nothing
    // is actually hidden yet.
    function maybeRevealBumpedVoid(cell) {
      const prediction = state.prediction;
      if (!prediction || clock < prediction.revealUntilMs) return;
      if (!Number.isInteger(cell) || !state.puzzle.blockedSet.has(cell)) return;
      if (prediction.peeked.has(cell)) return;

      prediction.peeked.add(cell);
      prediction.penalty += predictionRules().peekPenalty;
      Lightpath.Render.invalidate();
      refreshHud();
    }

    function tryExtend(cell) {
      if (state.status !== 'playing') return false;
      if (!Path.extend(state.puzzle, state.path, cell)) {
        maybeRevealBumpedVoid(cell);
        return false;
      }
      state.moves += 1;
      state.steps += 1;
      advanceStrandIfFilled();
      refreshHud();
      resolveRound();
      checkForMistake();
      return true;
    }

    function spendUndoTime() {
      if (isTimeAttack()) spendTimeAttackMs(timeAttackRules().undoCostMs);
    }

    // The mode's rules are checked here as well as in the input layer, so a control a mode has
    // removed cannot be reached through any route.
    function tryRetract() {
      if (state.status !== 'playing') return false;
      if (!Modes.allows(state, 'undo')) return false;
      if (!Path.retract(state.path)) return false;
      state.moves += 1;
      state.undos += 1;
      spendUndoTime();
      refreshHud();
      return true;
    }

    // One rewind is one action however many runes it gives back. No longer reachable from
    // the pointer - a touch on the trail only ever retracts the single cell behind the head,
    // never jumps back to wherever the pointer happens to be - but kept as a rewind primitive
    // for anything that wants to name a cell directly.
    function truncateTo(cell) {
      if (state.status !== 'playing') return false;
      if (!Modes.allows(state, 'undo')) return false;
      if (!Path.truncateTo(state.path, cell)) return false;
      state.moves += 1;
      state.undos += 1;
      spendUndoTime();
      refreshHud();
      return true;
    }

    // Clearing the trail on the same board is replanning, not a new attempt at a new puzzle,
    // so it leaves the combo alone. A lost round has already broken it. Refuses outright once
    // a Time Attack session has actually ended - there is nothing left to reset into.
    function resetLevel() {
      if (!state.puzzle) return;
      if (!Modes.allows(state, 'reset')) return;
      if (isTimeAttack() && state.timeAttack.over) return;
      Path.reset(state.puzzle, state.path);
      state.status = 'playing';
      state.moves = 0;
      state.steps = 0;
      state.undos = 0;
      state.score = 0;
      state.lastRound = null;
      state.elapsedMs = 0;
      state.solvedAt = 0;
      Lightpath.Ui.hideResult(doc);
      refreshHud();
    }

    function nextLevel() {
      state.nonce = 0;
      loadLevel(state.level + 1);
    }

    // Trading a board you do not like for a fresh one breaks the streak: otherwise the
    // multiplier would reward rerolling until an easy board appears.
    function rerollLevel() {
      if (!Modes.allows(state, 'reroll')) return;
      state.nonce += 1;
      state.combo = 0;
      loadLevel(state.level);
      Lightpath.Ui.toast(doc, 'New board for level ' + state.level);
    }

    function resetProgress() {
      State.resetProgress(state);
      loadLevel(1);
      Lightpath.Screens.refresh(doc, state);
      Lightpath.Ui.toast(doc, 'Progress cleared');
    }

    function screenName() {
      return screen;
    }

    function showScreen(id) {
      screen = Lightpath.Screens.show(doc, id);
      if (screen === 'play') {
        // A still-running Time Attack session resumes exactly where it was left (this is the
        // ordinary Menu-then-Play-again path); a finished one starts a fresh attempt, since
        // there is nothing left to resume into.
        if (isTimeAttack() && state.timeAttack.over) loadLevel(state.level);
        resize();
      } else {
        // The menu and the dashboard are rebuilt on entry rather than kept in sync as things
        // change, because nothing behind them can change while one of them is up.
        Lightpath.Screens.refresh(doc, state);
      }
      return screen;
    }

    // Switching mode or difficulty breaks the streak: a multiplier built on gentle boards must
    // not carry over onto harsh ones, and vice versa. The board is rebuilt too, since a mode
    // switch can change the rules a board is generated under (Prediction's size cap) or start
    // a session a board's own load is responsible for opening (Time Attack's clock).
    function setMode(id) {
      if (!Modes.isModeId(id) || !Modes.modeFor(id).available) return false;
      if (id === state.mode) return false;

      state.mode = id;
      state.combo = 0;
      loadLevel(state.level);
      Lightpath.Screens.refresh(doc, state);
      return true;
    }

    function setTier(id) {
      if (!Modes.isTierId(id) || id === state.tier) return false;

      state.tier = id;
      state.combo = 0;
      // The tier reshapes the board, so the loaded level has to be rebuilt to match.
      loadLevel(state.level);
      Lightpath.Screens.refresh(doc, state);
      Lightpath.Ui.toast(doc, Modes.tierFor(id).label + ' boards');
      return true;
    }

    // Retracting through the pointer only ever gives back the one cell right behind the
    // head - never a jump back to wherever the pointer happens to be. `cell` must be the
    // trail's own second-to-last cell for this to fire, exactly the rule the keyboard's
    // `step` already applies.
    function retractIfPrevious(cell) {
      const cells = state.path.cells;
      if (cells.length > 1 && cells[cells.length - 2] === cell) return tryRetract();
      return false;
    }

    // The next cell between two cells that share a row or column. Fast drags skip
    // pixels, so the gap is walked one step at a time through the normal rules rather
    // than jumping - a swipe can never produce a path the player could not draw slowly.
    function nextTowards(from, target) {
      const cols = state.puzzle.cols;
      const fromCol = Grid.colOf(from, cols);
      const fromRow = Grid.rowOf(from, cols);
      const targetCol = Grid.colOf(target, cols);
      const targetRow = Grid.rowOf(target, cols);

      if (fromRow === targetRow && fromCol !== targetCol) {
        return Grid.indexAt(fromCol + Math.sign(targetCol - fromCol), fromRow, cols);
      }
      if (fromCol === targetCol && fromRow !== targetRow) {
        return Grid.indexAt(fromCol, fromRow + Math.sign(targetRow - fromRow), cols);
      }
      return -1;
    }

    function walkToward(target) {
      const limit = state.puzzle.cols + state.puzzle.rows;
      for (let guard = 0; guard < limit; guard += 1) {
        const current = Path.head(state.path);
        if (current === target) return;
        const next = nextTowards(current, target);
        if (next < 0) return;
        if (Path.contains(state.path, next)) {
          if (!retractIfPrevious(next)) return;
          continue;
        }
        if (!tryExtend(next)) return;
      }
    }

    // Single entry point for "the pointer is now over this cell".
    function pointAt(cell) {
      if (state.status !== 'playing') return;
      if (!Number.isInteger(cell) || cell < 0) return;
      const current = Path.head(state.path);
      if (cell === current) return;
      if (Path.contains(state.path, cell)) {
        // A slipped pointer landing anywhere else on the trail does nothing - only the
        // cell right behind the head can be given back, and only one at a time.
        retractIfPrevious(cell);
        return;
      }
      if (tryExtend(cell)) return;
      walkToward(cell);
    }

    // Keyboard stepping: moving back onto the previous cell retracts instead of failing.
    function step(deltaCol, deltaRow) {
      if (state.status !== 'playing') return false;
      const cols = state.puzzle.cols;
      const rows = state.puzzle.rows;
      const current = Path.head(state.path);
      const col = Grid.colOf(current, cols) + deltaCol;
      const row = Grid.rowOf(current, cols) + deltaRow;
      if (col < 0 || row < 0 || col >= cols || row >= rows) return false;

      const target = Grid.indexAt(col, row, cols);
      const cells = state.path.cells;
      if (cells.length > 1 && cells[cells.length - 2] === target) return tryRetract();
      return tryExtend(target);
    }

    function cellAtPoint(clientX, clientY) {
      if (!state.puzzle) return -1;
      return Lightpath.Render.cellAtPoint(canvas, state.puzzle, clientX, clientY);
    }

    function resize() {
      Lightpath.Render.resize(canvas);
    }

    // The play clock only advances while a round is actually in play, and only across frame
    // gaps short enough to have been real frames. A backgrounded tab produces one enormous
    // gap on return, which must not land in "time played".
    function advanceClock(now) {
      const delta = lastFrame >= 0 ? now - lastFrame : 0;
      lastFrame = now;
      if (delta <= 0 || delta > CFG.persistence.maxFrameDeltaMs) return;
      // Time only counts while a round is actually in front of the player. Sitting on the menu
      // with a board loaded behind it is not playing it.
      if (state.status !== 'playing' || screen !== 'play') return;

      state.elapsedMs += delta;
      state.playMs += delta;

      if (isTimeAttack() && !state.timeAttack.over) {
        state.timeAttack.elapsedMs += delta;
        spendTimeAttackMs(delta);
        if (state.timeAttack.over) {
          // The clock itself just ran out mid-board, not on a fail or an undo - there is no
          // round-ending move to hang this off, so it is finished and shown here directly.
          finishRound(false);
          State.save(state);
          refreshHud();
          Lightpath.Ui.showResult(doc, state);
          return;
        }
      }

      State.saveThrottled(state);
    }

    function frame(timestamp) {
      clock = typeof timestamp === 'number' ? timestamp : clock;
      advanceClock(clock);
      // No point animating a canvas nothing can see.
      if (screen === 'play') Lightpath.Render.draw(canvas, state, clock);
      if (running && typeof root.requestAnimationFrame === 'function') {
        root.requestAnimationFrame(frame);
      }
    }

    function start() {
      const override = levelFromQuery();
      loadLevel(override || state.level);
      // A level override is a dev jump straight to the board in question; otherwise the menu
      // is the entry point.
      showScreen(override ? 'play' : 'mode');
      resize();
      running = true;
      if (typeof root.requestAnimationFrame === 'function') {
        root.requestAnimationFrame(frame);
      } else {
        frame(0);
      }
    }

    function stop() {
      running = false;
    }

    return {
      state,
      canvas,
      start,
      stop,
      // One frame at an explicit timestamp. The loop uses it internally; exposing it is what
      // lets the clock be driven deterministically instead of from wall time.
      tick: frame,
      resize,
      screen: screenName,
      showScreen,
      setMode,
      setTier,
      loadLevel,
      nextLevel,
      rerollLevel,
      resetLevel,
      resetProgress,
      tryExtend,
      tryRetract,
      truncateTo,
      pointAt,
      step,
      cellAtPoint
    };
  }

  Lightpath.createGame = createGame;
})(typeof window !== 'undefined' ? window : globalThis);
