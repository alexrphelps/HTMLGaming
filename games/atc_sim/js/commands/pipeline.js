(function initAtcSimPipeline(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Airports = AtcSim.Airports;
  const Vocabulary = AtcSim.Vocabulary;
  const EventLog = AtcSim.EventLog;

  // The instruction pipeline. Every instruction the player issues passes through four stages:
  //
  //   issue  ->  transmitting  ->  readback  ->  execute
  //
  // Phase 1 could have skipped straight from issue to execute, but the read-back step is the
  // Academy's central mechanic (design doc S4, Stage B): the aircraft echoes the instruction
  // back, sometimes *wrong*, and the player must catch it before it takes effect. Building the
  // stages now means Phase 2 turns the mechanic on by changing two config values rather than
  // rewriting every command path.
  //
  // The detail that makes this work: acceptance executes the arguments the *pilot read back*,
  // not the arguments the controller issued. So an uncaught wrong read-back really does send the
  // aircraft to the wrong heading, which is exactly the lesson the mechanic is meant to teach.
  // With CONFIG.comms.readbackErrorRate at 0 the two are always identical, so Phase 1 behaves
  // like a plain command system.

  const STAGE = {
    TRANSMITTING: 'transmitting',   // controller has spoken, pilot has not answered yet
    AWAITING_REVIEW: 'awaitingReview', // read-back received, waiting for accept/challenge
    EXECUTED: 'executed',
    CHALLENGED: 'challenged',       // player caught a bad read-back and corrected it
    REJECTED: 'rejected'            // instruction was not legal for the aircraft
  };

  // Plausible mis-hearings. Dormant in Phase 1 (rate 0) but implemented and tested now so the
  // Academy has something real to switch on. Each corruption is the kind of error a pilot
  // actually makes - a transposed digit, the wrong thousand, the parallel runway - not noise.
  function corruptArgs(instruction, args, rng, world) {
    const corrupted = Object.assign({}, args);

    if (corrupted.heading !== undefined) {
      const deltas = [10, -10, 100, -100, 30];
      corrupted.heading = AtcSim.Geo.normalizeHeading(
        corrupted.heading + rng.pick(deltas)
      );
      return { args: corrupted, field: 'heading' };
    }

    if (corrupted.altitude !== undefined) {
      const deltas = [1000, -1000, 2000];
      corrupted.altitude = Math.max(1000, corrupted.altitude + rng.pick(deltas));
      return { args: corrupted, field: 'altitude' };
    }

    if (corrupted.runway !== undefined) {
      const others = Airports.runwayEndIds(world.airport)
        .filter(id => id !== corrupted.runway);
      if (others.length > 0) {
        corrupted.runway = rng.pick(others);
        return { args: corrupted, field: 'runway' };
      }
    }

    if (corrupted.node !== undefined) {
      const others = world.airport.nodes
        .filter(node => node.kind === 'holdShort' && node.id !== corrupted.node)
        .map(node => node.id);
      if (others.length > 0) {
        corrupted.node = rng.pick(others);
        return { args: corrupted, field: 'node' };
      }
    }

    // Nothing corruptible on this instruction (LUAW, CTO and friends carry no arguments).
    return null;
  }

  function createPipeline(world, options) {
    const settings = options || {};
    const transmissions = [];
    let nextId = 1;
    // The Developmental tier's soft safety net (design doc S7): a "trainer" flags a wrong
    // read-back before it takes effect, gradually removed as the player is promoted past
    // Developmental. Purely a heads-up NOTE - it never auto-corrects or blocks anything, the
    // player still has to Accept or Challenge for themselves.
    const careerTier = settings.careerTier;

    function config() {
      return world.config.comms;
    }

    function notify(transmission) {
      if (settings.onChange) settings.onChange(transmission);
    }

    // Mirrors eventLog.js's trimming: an unbounded transmissions array is a real memory-growth
    // pattern over a long or sandbox shift, and history()/accept()/challenge() all scan it
    // linearly. Only ever drops from the front, and only entries that are done (not still
    // TRANSMITTING/AWAITING_REVIEW), so a lookup by id can never lose a transmission still in
    // flight.
    function trimTransmissions() {
      const limit = config().logLimit;
      if (!limit || transmissions.length <= limit) return;
      let excess = transmissions.length - limit;
      let i = 0;
      while (excess > 0 && i < transmissions.length) {
        const stage = transmissions[i].stage;
        if (stage === STAGE.TRANSMITTING || stage === STAGE.AWAITING_REVIEW) {
          i += 1;
        } else {
          transmissions.splice(i, 1);
          excess -= 1;
        }
      }
    }

    // ---- Stage 1: issue ----------------------------------------------------------------

    // `request` is { aircraft, instruction, args, source }, as produced by the parser or by a
    // command-bar button.
    function issue(request) {
      const aircraft = request.aircraft;
      const instruction = request.instruction || Vocabulary.get(request.instructionId);
      if (!aircraft || !instruction) {
        return { ok: false, error: 'Nothing to transmit.' };
      }

      const args = Vocabulary.resolveArgs(instruction, aircraft, world, request.args || {});

      // Legality is checked at issue time so the player gets an immediate "you cannot say that
      // to this aircraft right now" rather than a silent no-op several seconds later.
      if (!instruction.applies(aircraft, world)) {
        world.log(EventLog.KIND.REJECTION,
          aircraft.callsign + ' cannot accept "' + instruction.label + '" right now', {
            callsign: aircraft.callsign, instruction: instruction.id, state: aircraft.state
          });
        return {
          ok: false,
          error: aircraft.callsign + ' cannot accept that instruction right now.',
          hint: 'It is ' + AtcSim.Aircraft.describeState(aircraft).toLowerCase() + '.'
        };
      }

      // Section 8 step 5b: a congestion window (scenarios/injects.js's frequencyCongestion)
      // stretches the transmit delay for anything issued while it is active. Self-expiring - no
      // separate "clear" step, this just checks whether `until` has passed yet.
      const congestion = world.commsCongestion;
      const congestionMultiplier = (congestion && world.simTime < congestion.until)
        ? congestion.multiplier : 1;

      const controllerText = instruction.format(aircraft, args, world);
      const transmission = {
        id: nextId,
        aircraftId: aircraft.id,
        callsign: aircraft.callsign,
        instructionId: instruction.id,
        instruction,
        args,
        readbackArgs: null,
        readbackText: null,
        readbackCorrect: null,
        corruptedField: null,
        controllerText,
        stage: STAGE.TRANSMITTING,
        issuedAt: world.simTime,
        readyAt: world.simTime + config().transmitDelaySeconds * congestionMultiplier,
        source: request.source || 'button'
      };
      nextId += 1;
      transmissions.push(transmission);
      trimTransmissions();

      world.log(EventLog.KIND.TRANSMISSION, controllerText, {
        callsign: aircraft.callsign,
        instruction: instruction.id,
        args,
        transmissionId: transmission.id
      });
      notify(transmission);

      // Section 8 step 5a: a NORDO aircraft has no pilot to read anything back to, so it skips
      // straight to executing the controller's own args - logged as a NOTE (not a
      // TRANSMISSION/READBACK pair) so evaluation.js's readbacksCaught/readbacksMissed metrics,
      // which only count real read-backs, stay honest about what actually happened.
      if (aircraft.nordo) {
        transmission.stage = STAGE.AWAITING_REVIEW;
        transmission.readbackArgs = args;
        transmission.readbackCorrect = true;
        world.log(EventLog.KIND.NOTE,
          aircraft.callsign + ' — no verbal read-back (NORDO); instruction applied via alternate means.', {
            callsign: aircraft.callsign, instruction: instruction.id, transmissionId: transmission.id
          });
        accept(transmission.id);
        return { ok: true, transmission };
      }

      return { ok: true, transmission };
    }

    // ---- Stage 2: read-back --------------------------------------------------------------

    function produceReadback(transmission) {
      const aircraft = world.find(transmission.callsign);
      if (!aircraft) {
        transmission.stage = STAGE.REJECTED;
        return;
      }

      const rate = config().readbackErrorRate;
      let readbackArgs = transmission.args;
      let corruption = null;

      if (rate > 0 && world.rng.chance(rate)) {
        corruption = corruptArgs(transmission.instruction, transmission.args, world.rng, world);
        if (corruption) readbackArgs = corruption.args;
      }

      transmission.readbackArgs = readbackArgs;
      transmission.readbackCorrect = corruption === null;
      transmission.corruptedField = corruption ? corruption.field : null;
      transmission.readbackText = transmission.instruction.readback(aircraft, readbackArgs, world);
      transmission.stage = STAGE.AWAITING_REVIEW;

      world.log(EventLog.KIND.READBACK, transmission.readbackText, {
        callsign: transmission.callsign,
        instruction: transmission.instructionId,
        correct: transmission.readbackCorrect,
        transmissionId: transmission.id
      });

      if (careerTier === 'developmental' && corruption) {
        world.log(EventLog.KIND.NOTE,
          'Trainer: that read-back does not match what you said — worth a second look.', {
            callsign: transmission.callsign,
            instruction: transmission.instructionId,
            transmissionId: transmission.id
          });
      }

      notify(transmission);

      // Phase 1: no review step, the read-back is accepted the instant it arrives.
      if (config().autoAcknowledge) accept(transmission.id);
    }

    // ---- Stage 3/4: accept or challenge ---------------------------------------------------

    // Accepting executes what the pilot said back, right or wrong. That is the whole point.
    function accept(transmissionId) {
      const transmission = transmissions.find(item => item.id === transmissionId);
      if (!transmission || transmission.stage !== STAGE.AWAITING_REVIEW) {
        return { ok: false, error: 'Nothing to acknowledge.' };
      }

      const aircraft = world.find(transmission.callsign);
      if (!aircraft) {
        transmission.stage = STAGE.REJECTED;
        return { ok: false, error: transmission.callsign + ' is no longer on frequency.' };
      }

      const result = transmission.instruction.apply(aircraft, transmission.readbackArgs, world);
      if (!result.ok) {
        transmission.stage = STAGE.REJECTED;
        world.log(EventLog.KIND.REJECTION, transmission.callsign + ': ' + result.reason, {
          callsign: transmission.callsign,
          instruction: transmission.instructionId,
          transmissionId: transmission.id
        });
        notify(transmission);
        return { ok: false, error: result.reason };
      }

      transmission.stage = STAGE.EXECUTED;
      transmission.executedAt = world.simTime;
      world.log(EventLog.KIND.EXECUTION, transmission.callsign + ' ' + transmission.instruction.label, {
        callsign: transmission.callsign,
        instruction: transmission.instructionId,
        args: transmission.readbackArgs,
        readbackCorrect: transmission.readbackCorrect,
        transmissionId: transmission.id
      });

      // An uncaught wrong read-back that just executed is the failure mode the mechanic exists
      // to teach - logged distinctly so the Phase 3 debrief can score it as a missed catch.
      if (transmission.readbackCorrect === false) {
        world.log(EventLog.KIND.MISSED,
          transmission.callsign + ' read back incorrectly and it was not caught', {
            callsign: transmission.callsign,
            instruction: transmission.instructionId,
            corruptedField: transmission.corruptedField,
            transmissionId: transmission.id
          });
      }

      notify(transmission);
      return { ok: true, transmission };
    }

    // The player caught a wrong read-back: say it again. Used from Phase 2 onward; the correction
    // re-enters the pipeline as a fresh transmission so it gets read back in turn.
    function challenge(transmissionId) {
      const transmission = transmissions.find(item => item.id === transmissionId);
      if (!transmission || transmission.stage !== STAGE.AWAITING_REVIEW) {
        return { ok: false, error: 'Nothing to correct.' };
      }

      const aircraft = world.find(transmission.callsign);
      transmission.stage = STAGE.CHALLENGED;
      transmission.challengedAt = world.simTime;
      transmission.caughtError = transmission.readbackCorrect === false;

      // A challenge on a read-back that was actually correct is a false alarm, not a catch - it
      // stays a plain trainer note rather than the scored CAUGHT outcome.
      world.log(transmission.caughtError ? EventLog.KIND.CAUGHT : EventLog.KIND.NOTE,
        'Negative, ' + transmission.callsign + ' - ' + transmission.controllerText, {
          callsign: transmission.callsign,
          instruction: transmission.instructionId,
          caughtError: transmission.caughtError,
          transmissionId: transmission.id
        });
      notify(transmission);

      if (!aircraft) return { ok: false, error: transmission.callsign + ' is no longer on frequency.' };

      return issue({
        aircraft,
        instruction: transmission.instruction,
        args: transmission.args,
        source: 'correction'
      });
    }

    // ---- Clock ---------------------------------------------------------------------------

    function step() {
      for (let i = 0; i < transmissions.length; i += 1) {
        const transmission = transmissions[i];
        if (transmission.stage === STAGE.TRANSMITTING && world.simTime >= transmission.readyAt) {
          produceReadback(transmission);
        }
      }
    }

    function pending() {
      return transmissions.filter(item => item.stage === STAGE.AWAITING_REVIEW);
    }

    function history() {
      return transmissions.slice();
    }

    return {
      STAGE,
      issue,
      accept,
      challenge,
      step,
      pending,
      history,
      corruptArgs,
      get length() { return transmissions.length; }
    };
  }

  AtcSim.Pipeline = { create: createPipeline, STAGE, corruptArgs };
})(typeof window !== 'undefined' ? window : globalThis);
