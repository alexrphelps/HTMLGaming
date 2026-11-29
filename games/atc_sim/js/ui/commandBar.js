(function initAtcSimCommandBar(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Vocabulary = AtcSim.Vocabulary;

  // The instruction bar: contextual buttons plus a text box.
  //
  // Both paths exist on purpose. Buttons only ever offer instructions the selected aircraft can
  // actually accept, which makes the vocabulary discoverable and gives the Academy (Phase 2)
  // something to point at. Typed shorthand is what stays usable when a TRACON shift has fifteen
  // aircraft and clicking through menus would be the bottleneck. Each button prints its own
  // shorthand, so a player who starts with the mouse learns the keyboard form without being
  // taught it.

  function createCommandBar(doc, game) {
    const elements = {
      buttons: doc.getElementById('command-buttons'),
      args: doc.getElementById('command-args'),
      input: doc.getElementById('command-input'),
      prompt: doc.getElementById('command-prompt'),
      feedback: doc.getElementById('command-feedback')
    };

    // Which instruction has its argument chips open, if any.
    let expandedId = null;
    // Cheap change detection so the bar is not rebuilt under the player's cursor every frame.
    let signature = '';

    function setFeedback(message, tone) {
      if (!elements.feedback) return;
      elements.feedback.textContent = message || '';
      elements.feedback.className = 'command-feedback' + (tone ? ' is-' + tone : '');
    }

    // ---- Issuing ---------------------------------------------------------------------------

    function issue(instruction, args) {
      const aircraft = game.selected();
      if (!aircraft) {
        setFeedback('Select an aircraft first.', 'error');
        return;
      }

      const result = game.issue({
        aircraft,
        instruction,
        args: args || {},
        source: 'button'
      });

      if (result.ok) {
        setFeedback(result.transmission.controllerText, 'ok');
        expandedId = null;
      } else {
        setFeedback(result.error + (result.hint ? ' ' + result.hint : ''), 'error');
      }
      render(true);
    }

    // ---- Rendering -------------------------------------------------------------------------

    function buildButton(instruction) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'command-btn';
      button.setAttribute('data-instruction', instruction.id);
      if (instruction.id === expandedId) button.classList.add('is-expanded');

      const label = doc.createElement('span');
      label.className = 'command-btn-label';
      label.textContent = instruction.label;

      const hint = doc.createElement('span');
      hint.className = 'command-btn-hint';
      hint.textContent = instruction.shorthand[0];

      button.appendChild(label);
      button.appendChild(hint);
      return button;
    }

    function buildArgChips(instruction, aircraft) {
      const spec = instruction.args[0];
      const options = spec.options ? spec.options(aircraft, game.world) : [];

      const wrap = doc.createElement('div');
      wrap.className = 'arg-row';

      const caption = doc.createElement('span');
      caption.className = 'arg-caption';
      caption.textContent = instruction.label + ':';
      wrap.appendChild(caption);

      options.forEach(option => {
        const chip = doc.createElement('button');
        chip.type = 'button';
        chip.className = 'arg-chip';
        chip.setAttribute('data-instruction', instruction.id);
        chip.setAttribute('data-arg', spec.name);
        chip.setAttribute('data-value', String(option.value));
        chip.textContent = option.label;
        wrap.appendChild(chip);
      });

      // Anything the chips cannot express (an arbitrary heading, an odd altitude) goes through
      // the text box, so the chips never have to be exhaustive.
      const typeHint = doc.createElement('span');
      typeHint.className = 'arg-hint';
      typeHint.textContent = 'or type: ' + instruction.shorthand[0] + ' <' + spec.type + '>';
      wrap.appendChild(typeHint);

      return wrap;
    }

    function currentSignature(aircraft, applicable) {
      if (!aircraft) return 'none';
      return [
        aircraft.id,
        aircraft.state,
        aircraft.holding ? 'hold' : '',
        expandedId || '',
        applicable.map(item => item.id).join(',')
      ].join('|');
    }

    function render(force) {
      if (!elements.buttons) return;

      const aircraft = game.selected();
      const applicable = Vocabulary.applicableTo(aircraft, game.world);
      const next = currentSignature(aircraft, applicable);
      if (!force && next === signature) return;
      signature = next;

      if (elements.prompt) {
        elements.prompt.textContent = aircraft ? aircraft.callsign : 'no aircraft selected';
        elements.prompt.className = 'command-prompt' + (aircraft ? ' is-active' : '');
      }

      elements.buttons.innerHTML = '';
      if (!aircraft) {
        const hint = doc.createElement('p');
        hint.className = 'command-empty';
        hint.textContent = 'Select an aircraft to see what you can tell it.';
        elements.buttons.appendChild(hint);
        if (elements.args) elements.args.innerHTML = '';
        return;
      }

      applicable.forEach(instruction => {
        elements.buttons.appendChild(buildButton(instruction));
      });

      if (elements.args) {
        elements.args.innerHTML = '';
        const expanded = expandedId ? Vocabulary.get(expandedId) : null;
        if (expanded && applicable.indexOf(expanded) !== -1) {
          elements.args.appendChild(buildArgChips(expanded, aircraft));
        }
      }
    }

    // ---- Event handling ----------------------------------------------------------------------

    // One delegated listener on each container, so rebuilding the buttons never leaks handlers.
    function handleButtonClick(event) {
      const button = event.target.closest ? event.target.closest('.command-btn') : null;
      if (!button) return;

      const instruction = Vocabulary.get(button.getAttribute('data-instruction'));
      if (!instruction) return;

      if (!instruction.args || instruction.args.length === 0) {
        issue(instruction, {});
        return;
      }

      // Toggle the chip row. Runway-style arguments have a sensible default, so a second click
      // on an already-open button fires the instruction with it rather than doing nothing.
      if (expandedId === instruction.id) {
        const spec = instruction.args[0];
        if (spec.fallback) issue(instruction, {});
        else expandedId = null;
      } else {
        expandedId = instruction.id;
        if (game.emit) game.emit('expand', instruction.id);
      }
      render(true);
    }

    function handleArgClick(event) {
      const chip = event.target.closest ? event.target.closest('.arg-chip') : null;
      if (!chip) return;

      const instruction = Vocabulary.get(chip.getAttribute('data-instruction'));
      if (!instruction) return;

      const name = chip.getAttribute('data-arg');
      const raw = chip.getAttribute('data-value');
      // Runway/node identifiers are strings the vocabulary already matches exactly (e.g. runway
      // "09" is not the number 9) - only heading/altitude chips carry an actual number.
      const spec = instruction.args.find(item => item.name === name);
      const numeric = spec
        && (spec.type === 'heading' || spec.type === 'altitude' || spec.type === 'speed');
      const value = numeric && /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;

      const args = {};
      args[name] = value;
      issue(instruction, args);
    }

    function submitTyped() {
      if (!elements.input) return;
      const text = elements.input.value;
      if (!text.trim()) return;

      const result = game.issueTyped(text);
      if (result.ok) {
        setFeedback(result.transmission.controllerText, 'ok');
        elements.input.value = '';
        expandedId = null;
      } else {
        setFeedback(result.error + (result.hint ? ' ' + result.hint : ''), 'error');
      }
      render(true);
    }

    function collapse() {
      if (expandedId === null) return;
      expandedId = null;
      render(true);
    }

    return {
      elements,
      render,
      issue,
      submitTyped,
      collapse,
      setFeedback,
      handleButtonClick,
      handleArgClick,
      get expandedId() { return expandedId; }
    };
  }

  AtcSim.CommandBar = { create: createCommandBar };
})(typeof window !== 'undefined' ? window : globalThis);
