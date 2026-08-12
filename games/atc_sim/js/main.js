(function initAtcSimMain(root) {
  'use strict';

  const doc = root.document;

  function start() {
    console.log('🛫 ATC Sim initializing');
    const AtcSim = root.AtcSim;
    const career = AtcSim.Career.load(root);
    AtcSim.boot(AtcSim.ShiftPlan.currentScenarioId(career));
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof window !== 'undefined' ? window : globalThis);
