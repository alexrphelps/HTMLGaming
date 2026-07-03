(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;
  const CONFIG = acd.CONFIG;

  function buildCounterWeight(state, mutation) {
    const tags = state.buildTags || {};
    const counterPressure = mutation.counters.reduce((sum, tag) => sum + (tags[tag] || 0), 0);
    return mutation.weight + Math.min(1.8, counterPressure * 0.22);
  }

  function applyMutation(state, mutationOrId) {
    const mutation = typeof mutationOrId === 'string'
      ? acd.MUTATIONS.find(item => item.id === mutationOrId)
      : mutationOrId;
    if (!mutation) return false;
    state.mutations.push(mutation);
    state.currentMutation = mutation;
    acd.pushLog(state, `Mutation: ${mutation.name}.`);
    return true;
  }

  function chooseMutation(state) {
    return state.rng.weighted(acd.MUTATIONS, mutation => buildCounterWeight(state, mutation));
  }

  function updateMutations(state, dt) {
    state.mutationClock -= dt;
    if (state.mutationClock > 0) return null;
    const mutation = chooseMutation(state);
    applyMutation(state, mutation);
    state.mutationClock = CONFIG.mutation.interval * state.rng.range(0.88, 1.14);
    return mutation;
  }

  acd.applyMutation = applyMutation;
  acd.chooseMutation = chooseMutation;
  acd.updateMutations = updateMutations;
})(typeof window !== 'undefined' ? window : globalThis);
