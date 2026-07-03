(function installNeonArcaneCoreDefenseMutations(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function addMutation(state) {
    if (state.time < acd.OPENING.firstMutationAt) return null;

    const available = acd.MUTATIONS.filter(mutation => (
      (mutation.minTime || 0) <= state.time &&
      (state.time >= 105 || !acd.OPENING.forbiddenMutations.includes(mutation.id))
    ));
    const mutation = state.rng.pick(available);

    if (!mutation) return null;
    state.activeMutations.push(mutation);
    state.currentMutation = mutation;
    state.threat++;
    state.log.unshift(`Mutation: ${mutation.name}`);

    if (mutation.id === 'bossHerald') {
      state.bossTimer = Math.min(state.bossTimer, 10);
    }

    acd.addFloatText(state, state.center.x, state.center.y - 125, `MUTATION: ${mutation.name}`, '#ff4d7d', 18);
    acd.burst(state, state.center.x, state.center.y, 45, '#ff4d7d', 2.2);
    return mutation;
  }

  function updateMutations(state, dt) {
    if (state.mode !== 'playing') return null;

    state.mutationTimer -= dt;
    if (state.mutationTimer > 0) return null;

    const mutation = addMutation(state);
    if (!mutation) {
      state.mutationTimer = Math.max(1, acd.OPENING.firstMutationAt - state.time);
      return null;
    }
    state.mutationTimer = Math.max(32, 58 - state.threat * 1.6);
    return mutation;
  }

  acd.addMutation = addMutation;
  acd.updateMutations = updateMutations;
})(typeof window !== 'undefined' ? window : globalThis);
