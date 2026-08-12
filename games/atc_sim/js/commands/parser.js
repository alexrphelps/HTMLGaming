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
    if (!/^\d{1,5}$/.test(token)) return null;
    const value = Number(token);
    if (value <= 60) return value * 1000;
    return value;
  }

  function parseHeading(token) {
    if (!/^\d{1,3}$/.test(token)) return null;
    const value = Number(token);
    if (value < 0 || value > 360) return null;
    return Geo.normalizeHeading(value);
  }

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

      if (spec.type === 'runway') {
        const ids = Airports.runwayEndIds(world.airport);
        const match = ids.find(id => id === token || Number(id) === Number(token));
        if (!match) return fail('Unknown runway "' + token + '".', 'Try ' + ids.join(' or ') + '.');
        args.runway = match;
      } else if (spec.type === 'heading') {
        const heading = parseHeading(token);
        if (heading === null) return fail('"' + token + '" is not a heading.', 'Headings are 000-360.');
        args.heading = heading;
      } else if (spec.type === 'altitude') {
        const altitude = parseAltitude(token);
        if (altitude === null) return fail('"' + token + '" is not an altitude.', 'Try 3000 or 3.');
        args.altitude = altitude;
      } else if (spec.type === 'node') {
        const node = Airports.getNode(world.airport, token);
        if (!node) return fail('Unknown position "' + token + '".');
        args.node = node.id;
      } else {
        args[spec.name] = token;
      }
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

  // Every typeable form, for the help panel and for the command bar's button hints.
  function helpLines() {
    return Vocabulary.list().map(instruction => {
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
    helpLines,
    isVerb,
    parseAltitude,
    parseHeading,
    // Exposed so tests can rebuild the index after stubbing the vocabulary.
    resetVerbIndex() { verbIndex = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
