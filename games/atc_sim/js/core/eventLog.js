(function initAtcSimEventLog(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Append-only record of everything that happened during a run, stamped with sim time.
  //
  // Phase 1 uses it for the comms panel and for debugging, but it is deliberately built as the
  // substrate for three later phases: the end-of-shift debrief reads it for the safety /
  // efficiency / professionalism breakdown (Phase 3), the incident review replays from it
  // (Phase 7), and the career record summarises it (Phase 4). Because entries are plain data
  // and the sim is deterministic, seed + command entries are enough to reconstruct a run.
  const KIND = {
    SCENARIO: 'scenario',      // scenario started/ended, injects fired
    TRANSMISSION: 'transmission', // controller instruction issued
    READBACK: 'readback',      // pilot echo, correct or not
    EXECUTION: 'execution',    // instruction actually applied to an aircraft
    REJECTION: 'rejection',    // instruction refused - wrong state, unknown callsign, bad args
    FLIGHT: 'flight',          // takeoff, touchdown, go-around, gate arrival
    ALERT: 'alert',            // conflict alerts and near-misses (Phase 7)
    NOTE: 'note',              // trainer hints and free-text annotations (Phase 2/4)
    CAUGHT: 'caught',          // player challenged a genuinely wrong read-back before it took effect
    MISSED: 'missed'           // a wrong read-back was accepted (or auto-executed) uncaught
  };

  function createEventLog(options) {
    const settings = options || {};
    const limit = settings.limit || 0;   // 0 = unbounded
    const entries = [];
    let nextId = 1;

    function push(kind, message, detail) {
      const entry = {
        id: nextId,
        time: settings.clock ? settings.clock.simTime : 0,
        kind,
        message,
        detail: detail || null
      };
      nextId += 1;
      entries.push(entry);

      // Trimming keeps a long shift from growing without bound. The comms panel only ever shows
      // the tail anyway; anything that needs the full history (replay) sets limit to 0.
      if (limit > 0 && entries.length > limit) entries.splice(0, entries.length - limit);
      if (settings.onEntry) settings.onEntry(entry);
      return entry;
    }

    function byKind(kind) {
      return entries.filter(entry => entry.kind === kind);
    }

    function tail(count) {
      return entries.slice(Math.max(0, entries.length - count));
    }

    function clear() {
      entries.length = 0;
      nextId = 1;
    }

    return {
      KIND,
      push,
      byKind,
      tail,
      clear,
      get entries() { return entries.slice(); },
      get length() { return entries.length; }
    };
  }

  AtcSim.EventLog = { create: createEventLog, KIND };
})(typeof window !== 'undefined' ? window : globalThis);
