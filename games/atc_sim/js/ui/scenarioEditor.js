(function initAtcSimScenarioEditor(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Built-in JSON Scenario Editor & Shareable Importer/Exporter (Design Doc S10).
  // Operates directly over `AtcSim.ScenarioSchema.serialize()` / `deserialize()` so any
  // exported scenario is 100% compatible with the production loader and can be test-flown
  // immediately under id `'custom_editor'`.

  function templateScenario(discipline, airportId) {
    const base = AtcSim.Sandbox.build({
      discipline: discipline || 'tower',
      airport: airportId || 'RDG',
      density: 'normal',
      procedural: true
    });
    base.id = 'custom_editor';
    base.title = 'Custom Scenario — ' + base.airport + ' ' + base.discipline.toUpperCase();
    base.evaluation = AtcSim.ScenarioSchema.evaluationDefaults();
    return base;
  }

  function createScenarioEditor(doc, game) {
    const elements = {
      textarea: doc.getElementById('editor-json'),
      status: doc.getElementById('editor-status'),
      discipline: doc.getElementById('editor-discipline'),
      airport: doc.getElementById('editor-airport')
    };

    function setStatus(message, isError) {
      if (!elements.status) return;
      elements.status.textContent = message || '';
      elements.status.className = 'briefing-eyebrow '
        + (isError ? 'debrief-outcome-fail' : 'debrief-outcome-pass');
    }

    function loadTemplate() {
      const disc = (elements.discipline && elements.discipline.value) || 'tower';
      const apt = (elements.airport && elements.airport.value) || 'RDG';
      const tpl = templateScenario(disc, apt);
      if (elements.textarea) elements.textarea.value = AtcSim.ScenarioSchema.serialize(tpl);
      setStatus('Loaded template for ' + apt + ' (' + disc + '). Ready to customize or test-fly.', false);
      return tpl;
    }

    function validateAndParse(jsonText) {
      const raw = jsonText !== undefined ? jsonText : (elements.textarea ? elements.textarea.value : '');
      const result = AtcSim.ScenarioSchema.deserialize(raw);
      if (!result.scenario) {
        setStatus('Invalid JSON: ' + result.problems.join('; '), true);
        return { ok: false, scenario: null, problems: result.problems };
      }
      if (result.problems.length > 0) {
        setStatus('Loaded with warnings: ' + result.problems.join('; '), true);
      } else {
        setStatus('Valid scenario (' + result.scenario.traffic.length + ' aircraft). Ready to fly!', false);
      }
      return { ok: true, scenario: result.scenario, problems: result.problems };
    }

    function launchFromEditor() {
      const check = validateAndParse();
      if (!check.ok || !check.scenario) return { ok: false, problems: check.problems };
      const custom = Object.assign({}, check.scenario, { id: 'custom_editor' });
      AtcSim.Scenarios.register(custom);
      AtcSim.boot('custom_editor');
      return { ok: true, scenario: custom };
    }

    function open() {
      if (elements.textarea && !elements.textarea.value.trim()) loadTemplate();
      game.showScreen('editor');
    }

    return { elements, loadTemplate, validateAndParse, launchFromEditor, open, templateScenario };
  }

  AtcSim.ScenarioEditor = { create: createScenarioEditor, templateScenario };
})(typeof window !== 'undefined' ? window : globalThis);
