(function initRingfallGame(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;

  function createGame(doc) {
    const canvas = doc.getElementById('board-canvas');
    let match = null;

    function humanThrowChoice(player, matchRef, diceA, diceB) {
      const options = [];
      const dice = [{ key: 'a', value: diceA }, { key: 'b', value: diceB }];

      player.items.forEach((itemId) => {
        const item = Ringfall.Items.byId(itemId);
        const directions = item.throwRule === 'either' ? ['forward', 'backward'] : [item.throwRule];
        dice.forEach((die) => {
          directions.forEach((direction) => {
            const targetPos = Ringfall.Movement.resolveThrowTarget(player.pos, die.value, direction);
            const targetKey = Ringfall.Board.tileKey(targetPos);
            options.push({
              id: `${itemId}|${die.key}|${direction}`,
              label: `${item.icon} ${item.name} - die ${die.value} ${direction}`,
              description: `Targets ${targetKey}. ${item.description}`
            });
          });
        });
      });
      options.push({ id: '__none', label: "Don't throw", description: 'Move using both dice instead.' });

      return Ringfall.Ui.showChoiceModal(doc, `${player.name}: throw a weapon?`, options).then((choice) => {
        if (choice === '__none') return null;
        const [itemId, dieKey, direction] = choice.split('|');
        const dieValue = dieKey === 'a' ? diceA : diceB;
        const targetPos = Ringfall.Movement.resolveThrowTarget(player.pos, dieValue, direction);
        return { itemId, dieKey, direction, targetPos };
      });
    }

    function buildCallbacks() {
      return {
        choose(player, promptText, options) {
          if (player.isAI) {
            return Promise.resolve(Ringfall.AI.decide(player, promptText, options, match, match.rng));
          }
          return Ringfall.Ui.showChoiceModal(doc, promptText, options);
        },
        chooseBranch(player, matchRef) {
          if (player.isAI) {
            return Promise.resolve(Ringfall.AI.decideBranch(player, matchRef, matchRef.rng));
          }
          return Ringfall.Ui.showChoiceModal(doc, `${player.name}: choose your path`, [
            { id: 'outer', label: 'Outer Ring', description: 'Stay on the long way around.' },
            { id: 'inner', label: 'Inner Shortcut', description: 'Cut through - one way, no turning back.' }
          ]);
        },
        offerReroll(player, matchRef, a, b) {
          if (player.isAI) {
            return Promise.resolve(a + b < 5 && matchRef.rng.next() < 0.7);
          }
          return Ringfall.Ui.showChoiceModal(
            doc,
            `Rolled ${a} + ${b} = ${a + b}. Use your Lucky Charm to reroll?`,
            [
              { id: 'yes', label: 'Reroll', description: 'Spend a Lucky Charm token.' },
              { id: 'no', label: 'Keep it', description: 'Move on with this roll.' }
            ]
          ).then((id) => id === 'yes');
        },
        decideThrow(player, matchRef, diceA, diceB) {
          if (player.isAI) {
            return Promise.resolve(Ringfall.AI.decideThrow(player, matchRef, diceA, diceB, matchRef.rng));
          }
          return humanThrowChoice(player, matchRef, diceA, diceB);
        }
      };
    }

    const callbacks = buildCallbacks();

    function render() {
      Ringfall.Render.draw(canvas, match);
      Ringfall.Ui.renderHud(doc, match);
      Ringfall.Ui.renderLog(doc, match);
      const rollBtn = doc.getElementById('roll-btn');
      const current = Ringfall.State.getCurrentPlayer(match);
      rollBtn.disabled = match.status !== 'playing' || current.isAI;
      rollBtn.textContent = match.status === 'playing' ? `Roll for ${current.name}` : 'Match Over';
    }

    function onMatchFinished() {
      render();
      Ringfall.Ui.showGameOver(doc, match, () => {
        doc.getElementById('match-screen').classList.remove('visible');
        doc.getElementById('lobby-screen').classList.add('visible');
      });
    }

    async function runLoop() {
      while (match.status === 'playing') {
        const current = Ringfall.State.getCurrentPlayer(match);
        if (!current.isAI) {
          render();
          return; // yield control back to the human via the Roll button
        }
        render();
        await new Promise((resolve) => setTimeout(resolve, CFG.AI_TURN_DELAY_MS));
        await Ringfall.TurnEngine.runTurn(match, callbacks);
        render();
      }
      onMatchFinished();
    }

    async function handleRollClick() {
      if (!match || match.status !== 'playing') return;
      const current = Ringfall.State.getCurrentPlayer(match);
      if (current.isAI) return;
      doc.getElementById('roll-btn').disabled = true;
      await Ringfall.TurnEngine.runTurn(match, callbacks);
      render();
      if (match.status === 'playing') {
        await runLoop();
      } else {
        onMatchFinished();
      }
    }

    function startMatch(playerConfigs) {
      const seed = Math.floor(Math.random() * 2147483647);
      match = Ringfall.State.createMatch(playerConfigs, seed);
      doc.getElementById('lobby-screen').classList.remove('visible');
      doc.getElementById('match-screen').classList.add('visible');
      render();
      runLoop();
    }

    return { startMatch, handleRollClick };
  }

  Ringfall.createGame = createGame;
})(typeof window !== 'undefined' ? window : globalThis);
