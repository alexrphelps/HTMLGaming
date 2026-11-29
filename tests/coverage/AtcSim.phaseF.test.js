const { loadRuntime, loadUiRuntime } = require('../helpers/atcSimRuntime');

describe('ATC Sim Phase F: Multi-Facility Dynamic Sandbox & JSON Scenario Editor', () => {
  test('Sandbox generates valid procedural traffic for every airport and discipline', () => {
    const AtcSim = loadRuntime();
    const configs = [
      { discipline: 'tower', airport: 'HBV', density: 'busy', emergencies: true, supervisorEnabled: true },
      { discipline: 'tower', airport: 'MMT', density: 'rush' },
      { discipline: 'tracon', airport: 'RDG', density: 'busy', storms: true, readbackErrorRate: 0.2 },
      { discipline: 'enroute', airport: 'RDG', density: 'normal', storms: true }
    ];

    configs.forEach(cfg => {
      const built = AtcSim.Sandbox.build(cfg);
      const { scenario, problems } = AtcSim.ScenarioSchema.normalize(built);
      expect(problems).toEqual([]);
      expect(scenario.traffic.length).toBeGreaterThanOrEqual(8);
      expect(scenario.evaluation).toBeNull();

      const world = AtcSim.World.create({ scenario, seed: scenario.seed });
      expect(() => world.step(0.5)).not.toThrow();
    });
  });

  test('ScenarioEditor loads template, validates JSON, and launches custom scenario cleanly', () => {
    const AtcSim = loadUiRuntime();
    const game = AtcSim.createGame(global.document, { scenarioId: 'tower_intro' });
    const editor = game.scenarioEditor;

    const tpl = editor.loadTemplate();
    expect(tpl.id).toBe('custom_editor');
    expect(editor.elements.textarea.value.length).toBeGreaterThan(100);

    const valid = editor.validateAndParse();
    expect(valid.ok).toBe(true);
    expect(valid.problems).toEqual([]);

    const bad = editor.validateAndParse('{ not valid json');
    expect(bad.ok).toBe(false);

    // Restore valid JSON and launch
    editor.loadTemplate();
    const launched = editor.launchFromEditor();
    expect(launched.ok).toBe(true);
    expect(AtcSim.Scenarios.get('custom_editor')).not.toBeNull();
  });
});
