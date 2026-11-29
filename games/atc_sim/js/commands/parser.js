(function initAtcSimParser(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Airports = AtcSim.Airports;
  const Vocabulary = AtcSim.Vocabulary;

  // Typed shorthand -> instruction object.
  //
  //   RDG412 TAXI 09     taxi to runway 09
  //   RDG412 LUAW        line up and wait
  //   CTO                cleared for takeoff (uses the selected aircraft)
  //   SKN88 TL 090       turn left heading 090
  //   SKN88 CM 5000      climb and maintain 5000
  //
  // The callsign is optional when an aircraft is already selected, which is what makes the
  // typed path fast enough to be worth learning: select once with the mouse or Tab, then fire
  // instructions without naming the aircraft every time.
  //
  // Parsing never mutates anything. It returns a description of what the player asked for, and
  // the pipeline decides whether it is legal and what to do with it.

  // Verb lookup built once from the vocabulary, so adding an instruction automatically makes its
  // shorthand typeable.
  let verbIndex = null;

  function buildVerbIndex() {
    const index = {};
    Vocabulary.list().forEach(instruction => {
      (instruction.shorthand || []).forEach(word => {
        index[word.toUpperCase()] = instruction.id;
      });
    });
    return index;
  }

  function verbs() {
    if (!verbIndex) verbIndex = buildVerbIndex();
    return verbIndex;
  }

  function isVerb(token) {
    return Object.prototype.hasOwnProperty.call(verbs(), token);
  }

  function fail(message, hint) {
    return { ok: false, error: message, hint: hint || null };
  }

  // Altitudes may be typed in full ("5000") or in thousands ("5"), because typing four zeroes
  // under time pressure is exactly the kind of friction that makes people stop using the fast
  // path. Anything at or below 60 is read as thousands, matching how altitudes are spoken.
  function parseAltitude(token) {
    const upper = String(token || '').toUpperCase();
    const flMatch = /^FL(\d{2,3})$/.exec(upper);
    if (flMatch) return Number(flMatch[1]) * 100;
    if (!/^\d{1,5}$/.test(upper)) return null;
    const value = Number(upper);
    if (value <= 60) return value * 1000;
    if (value >= 180 && value <= 450) return value * 100;
    return value;
  }

  function parseHeading(token) {
    if (!/^\d{1,3}$/.test(token)) return null;
    const value = Number(token);
    if (value < 0 || value > 360) return null;
    return Geo.normalizeHeading(value);
  }

  // One entry per argument type a vocabulary instruction can declare. Each returns `{ value }`
  // or `{ error, hint }`.
  //
  // A table rather than a chain because this is one of exactly two places that gate a new
  // argument type - the other is commands/pipeline.js's CORRUPTORS - and a type missing from
  // either one fails quietly rather than loudly: unparseable here, or (worse) never producing a
  // wrong read-back there, which silently switches off the game's core mechanic for every
  // instruction using it. AtcSim.traconCommands.test.js asserts both tables cover every declared
  // spec.type.
  //
  // Results are written to `args[spec.name]`, so a spec's `name` and the vocabulary's `apply`
  // must agree - asserted in the same test.
  const ARG_PARSERS = {
    runway(token, world) {
      let ids = Airports.runwayEndIds(world.airport);
      if (world.airspace && AtcSim.Airspace) {
        const byId = AtcSim.Airspace.index(world.airspace).airportsById;
        const all = [];
        Object.keys(byId).forEach(airportId => {
          byId[airportId].runways.forEach(runway => {
            runway.ends.forEach(end => {
              if (all.indexOf(end.id) === -1) all.push(end.id);
            });
          });
        });
        if (all.length > 0) ids = all;
      }
      const match = ids.find(id => id === token || (Number.isFinite(Number(token)) && Number(id) === Number(token)));
      if (!match) return { error: 'Unknown runway "' + token + '".', hint: 'Try ' + ids.join(' or ') + '.' };
      return { value: match };
    },
    heading(token) {
      const heading = parseHeading(token);
      if (heading === null) return { error: '"' + token + '" is not a heading.', hint: 'Headings are 000-360.' };
      return { value: heading };
    },
    altitude(token) {
      const altitude = parseAltitude(token);
      if (altitude === null) return { error: '"' + token + '" is not an altitude.', hint: 'Try 3000 or 3.' };
      return { value: altitude };
    },
    node(token, world) {
      const node = Airports.getNode(world.airport, token);
      if (!node) return { error: 'Unknown position "' + token + '".' };
      return { value: node.id };
    },
    speed(token) {
      if (!/^\d{2,3}$/.test(token)) {
        return { error: '"' + token + '" is not a speed.', hint: 'Speeds are 60-520 knots.' };
      }
      const value = Number(token);
      if (value < 60 || value > 520) {
        return { error: '"' + token + '" is not a speed.', hint: 'Speeds are 60-520 knots.' };
      }
      return { value };
    },
    fix(token, world) {
      const airspace = world.airspace;
      const fix = airspace ? AtcSim.Airspace.getFix(airspace, token) : null;
      if (!fix) {
        const known = airspace ? AtcSim.Airspace.fixIds(airspace).slice(0, 4).join(', ') : '';
        return {
          error: 'Unknown fix "' + token + '".',
          hint: known ? 'Try ' + known + '.' : undefined
        };
      }
      return { value: fix.id };
    },
    signal(token) {
      const upper = String(token || '').toUpperCase();
      if (upper === 'GREEN' || upper === 'G') return { value: 'GREEN' };
      if (upper === 'RED' || upper === 'R') return { value: 'RED' };
      if (upper === 'FLASH' || upper === 'FG' || upper === 'FLASHING') return { value: 'FLASH' };
      return { error: '"' + token + '" is not a light gun signal.', hint: 'Try GREEN, FLASH or RED.' };
    }
  };

  // Reads the arguments an instruction expects out of the remaining tokens.
  function parseArgs(instruction, tokens, world, verbToken) {
    const args = {};

    // TL / TR carry the turn direction in the verb itself - direction comes from the
    // instruction's own directionShorthand map, not a hardcoded literal, so renaming/adding
    // shorthand in vocabulary.js can't silently break turn-direction detection here.
    if (instruction.directionShorthand && instruction.directionShorthand[verbToken]) {
      args.direction = instruction.directionShorthand[verbToken];
    }

    const specs = instruction.args || [];
    for (let i = 0; i < specs.length; i += 1) {
      const spec = specs[i];
      const token = tokens[i];

      if (token === undefined) {
        // Missing argument is fine when the instruction can supply one itself.
        if (spec.fallback) continue;
        return fail('"' + instruction.label + '" needs a ' + spec.type + '.');
      }

      const parser = ARG_PARSERS[spec.type];
      if (!parser) {
        // An undeclared type is passed through verbatim, the way it always was.
        args[spec.name] = token;
        continue;
      }

      const parsed = parser(token, world);
      if (parsed.error) return fail(parsed.error, parsed.hint);
      args[spec.name] = parsed.value;
    }

    return { ok: true, args };
  }

  // `selected` is the currently selected aircraft, used when the player omits the callsign.
  function parse(text, world, selected) {
    const raw = String(text || '').trim();
    if (raw.length === 0) return fail('Type an instruction.');

    const tokens = raw.toUpperCase().split(/\s+/);
    let callsign = null;
    let cursor = 0;

    if (!isVerb(tokens[0])) {
      callsign = tokens[0];
      cursor = 1;
    } else if (selected) {
      callsign = selected.callsign;
    } else {
      return fail('No aircraft selected.', 'Start with a callsign, or click an aircraft first.');
    }

    const verbToken = tokens[cursor];
    if (verbToken === undefined) {
      return fail('What should ' + callsign + ' do?', 'Try TAXI 09, LUAW, CTO or CTL 09.');
    }
    if (!isVerb(verbToken)) {
      return fail('"' + verbToken + '" is not an instruction.', 'Type ? for the instruction list.');
    }

    const aircraft = world.find(callsign);
    if (!aircraft) return fail('No aircraft called "' + callsign + '" on frequency.');

    const instructionId = verbs()[verbToken];
    const instruction = Vocabulary.get(instructionId);
    // An instruction that belongs to another position is a "you don't say that here", not a
    // parse error - the same check pipeline.issue() makes, so typing and the buttons agree.
    if (!Vocabulary.inDiscipline(instruction, world)) {
      return fail('"' + instruction.label + '" is not used at this position.',
        'Type ? for what is.');
    }

    const parsed = parseArgs(instruction, tokens.slice(cursor + 1), world, verbToken);
    if (!parsed.ok) return parsed;

    return {
      ok: true,
      callsign: aircraft.callsign,
      aircraft,
      instructionId,
      instruction,
      args: Vocabulary.resolveArgs(instruction, aircraft, world, parsed.args),
      source: 'typed',
      text: raw
    };
  }

  // Compound clearance parser: lets a controller chain multiple instructions for one aircraft in
  // a single line, e.g. `RDG412 TL 270 DM 4 SP 190` or `FH 180 DM 3000`.
  // Falls back cleanly to single-command `parse()` for simple inputs.
  function parseChain(text, world, selected) {
    const raw = String(text || '').trim();
    if (raw.length === 0) return fail('Type an instruction.');

    const tokens = raw.toUpperCase().split(/\s+/);
    let callsign = null;
    let cursor = 0;

    if (!isVerb(tokens[0])) {
      callsign = tokens[0];
      cursor = 1;
    } else if (selected) {
      callsign = selected.callsign;
    } else {
      return fail('No aircraft selected.', 'Start with a callsign, or click an aircraft first.');
    }

    if (cursor >= tokens.length) {
      return fail('What should ' + callsign + ' do?', 'Try TAXI 09, LUAW, CTO or CTL 09.');
    }

    const aircraft = world.find(callsign);
    if (!aircraft) return fail('No aircraft called "' + callsign + '" on frequency.');

    const commands = [];
    while (cursor < tokens.length) {
      const verbToken = tokens[cursor];
      if (!isVerb(verbToken)) {
        return fail('"' + verbToken + '" is not an instruction.', 'Type ? for the instruction list.');
      }
      const instructionId = verbs()[verbToken];
      const instruction = Vocabulary.get(instructionId);
      if (!Vocabulary.inDiscipline(instruction, world)) {
        return fail('"' + instruction.label + '" is not used at this position.', 'Type ? for what is.');
      }

      const specs = instruction.args || [];
      const argTokens = [];
      let nextCursor = cursor + 1;
      for (let i = 0; i < specs.length; i += 1) {
        const tok = tokens[nextCursor];
        if (tok === undefined || (specs[i].fallback && isVerb(tok))) break;
        argTokens.push(tok);
        nextCursor += 1;
      }

      const parsed = parseArgs(instruction, argTokens, world, verbToken);
      if (!parsed.ok) return parsed;

      commands.push({
        ok: true,
        callsign: aircraft.callsign,
        aircraft,
        instructionId,
        instruction,
        args: Vocabulary.resolveArgs(instruction, aircraft, world, parsed.args),
        source: 'typed',
        text: raw
      });
      cursor = nextCursor;
    }

    return { ok: true, callsign: aircraft.callsign, aircraft, commands };
  }

  // Every typeable form, for the help panel and for the command bar's button hints. Filtered to
  // the current position when a world is supplied - listing taxi instructions on a radar scope
  // would be actively misleading.
  function helpLines(world) {
    return Vocabulary.list().filter(instruction => Vocabulary.inDiscipline(instruction, world)).map(instruction => {
      const argHint = (instruction.args || [])
        .map(spec => '<' + spec.type + '>')
        .join(' ');
      return {
        id: instruction.id,
        label: instruction.label,
        syntax: (instruction.shorthand[0] + ' ' + argHint).trim(),
        aliases: instruction.shorthand.slice()
      };
    });
  }

  AtcSim.Parser = {
    parse,
    parseChain,
    helpLines,
    isVerb,
    parseAltitude,
    parseHeading,
    // Exposed so a test can assert it covers every spec.type the vocabulary declares.
    ARG_PARSERS,
    // Exposed so tests can rebuild the index after stubbing the vocabulary.
    resetVerbIndex() { verbIndex = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
