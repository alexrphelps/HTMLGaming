(function initAtcSimSupervisor(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Watch Supervisor / Facility Manager Ops Deck simulation (Design Doc S7.1).
  //
  // Active on Supervisor and Facility Manager shifts (or when toggled in Sandbox). Manages a
  // roster of NPC controllers with skill and fatigue, live position workload meters, combining
  // and splitting positions, Traffic Management Initiatives (Ground Stop / Miles-in-Trail),
  // and "Plug In" direct override vs NPC delegation.

  const DEFAULT_STAFF = [
    { id: 'c1', name: 'Chen (CPC)', skill: 0.92, fatigue: 15, status: 'working', position: 'ground' },
    { id: 'c2', name: 'Patel (CPC)', skill: 0.88, fatigue: 22, status: 'working', position: 'local' },
    { id: 'c3', name: 'Vance (CPC)', skill: 0.85, fatigue: 10, status: 'working', position: 'flightData' },
    { id: 'c4', name: 'Morales (CPC)', skill: 0.90, fatigue: 5, status: 'break', position: null },
    { id: 'c5', name: 'Okafor (Dev)', skill: 0.76, fatigue: 8, status: 'break', position: null }
  ];

  function createSupervisor(world, pipeline) {
    const scenario = world.scenario || {};
    const active = scenario.tier === 'supervisor' || scenario.tier === 'manager' || !!scenario.supervisorEnabled;

    const staff = DEFAULT_STAFF.map(member => Object.assign({}, member));
    const positions = [
      { id: 'ground', label: 'Ground Control', combinedInto: null, pluggedIn: false, workload: 0, overloaded: false },
      { id: 'local', label: 'Local (Runways)', combinedInto: null, pluggedIn: true, workload: 0, overloaded: false },
      { id: 'flightData', label: 'Flight Data / Comms', combinedInto: null, pluggedIn: false, workload: 0, overloaded: false }
    ];

    let npcTickTimer = 0;
    let tmiActive = null; // { kind: 'groundStop'|'mit', until }

    function controllerAt(positionId) {
      return staff.find(m => m.position === positionId && m.status === 'working') || null;
    }

    function positionById(positionId) {
      return positions.find(p => p.id === positionId) || null;
    }

    function computeWorkload(pos) {
      if (pos.combinedInto) return 0;
      let load = 0;
      const groundCount = world.aircraft.filter(a => a.domain === 'ground').length;
      const airCount = world.aircraft.filter(a => a.domain === 'air').length;
      const pendingRb = pipeline ? pipeline.pending().length : 0;

      const owned = positions.filter(p => p.id === pos.id || p.combinedInto === pos.id).map(p => p.id);
      if (owned.indexOf('ground') !== -1) load += groundCount * 16;
      if (owned.indexOf('local') !== -1) load += airCount * 18 + (world.predictedConflicts ? world.predictedConflicts.length * 18 : 0);
      if (owned.indexOf('flightData') !== -1) load += pendingRb * 22 + world.aircraft.length * 5;
      if (owned.length > 1) load *= 1.25; // position combining multiplier

      return Math.min(100, Math.round(load));
    }

    function rotateRelief(positionId) {
      const pos = positionById(positionId);
      if (!pos || pos.combinedInto) return { ok: false, error: 'Position is combined or unknown.' };
      const rested = staff
        .filter(m => m.status === 'break')
        .sort((a, b) => a.fatigue - b.fatigue)[0];
      if (!rested) return { ok: false, error: 'No rested controller available on break.' };

      const current = controllerAt(positionId);
      if (current) {
        current.status = 'break';
        current.position = null;
      }
      rested.status = 'working';
      rested.position = positionId;
      world.log(world.log.KIND.SCENARIO,
        'Supervisor: ' + rested.name + ' relieved ' + (current ? current.name : 'open desk') + ' on ' + pos.label + '.', {
          event: 'supervisorRelief', position: positionId, incoming: rested.name
        });
      return { ok: true, incoming: rested };
    }

    function combinePositions(sourceId, targetId) {
      const src = positionById(sourceId);
      const dst = positionById(targetId);
      if (!src || !dst || src.id === dst.id || src.combinedInto || dst.combinedInto) {
        return { ok: false, error: 'Cannot combine those positions.' };
      }
      const current = controllerAt(src.id);
      if (current) {
        current.status = 'break';
        current.position = null;
      }
      src.combinedInto = dst.id;
      src.pluggedIn = false;
      world.log(world.log.KIND.SCENARIO,
        'Supervisor: combined ' + src.label + ' into ' + dst.label + ' — staff released to break.', {
          event: 'positionsCombined', source: src.id, target: dst.id
        });
      return { ok: true };
    }

    function splitPosition(positionId) {
      const pos = positionById(positionId);
      if (!pos || !pos.combinedInto) return { ok: false, error: 'Position is not combined.' };
      const rested = staff
        .filter(m => m.status === 'break')
        .sort((a, b) => a.fatigue - b.fatigue)[0];
      if (!rested) return { ok: false, error: 'No available controller to staff split position.' };

      pos.combinedInto = null;
      rested.status = 'working';
      rested.position = pos.id;
      world.log(world.log.KIND.SCENARIO,
        'Supervisor: split ' + pos.label + ' — ' + rested.name + ' plugged in.', {
          event: 'positionSplit', position: pos.id, staff: rested.name
        });
      return { ok: true, staff: rested };
    }

    function togglePlugIn(positionId) {
      const pos = positionById(positionId);
      if (!pos || pos.combinedInto) return { ok: false, error: 'Cannot plug in to a combined position.' };
      pos.pluggedIn = !pos.pluggedIn;
      world.log(world.log.KIND.SCENARIO,
        pos.pluggedIn
          ? ('Supervisor plugged in personally on ' + pos.label + '.')
          : ('Supervisor stepped back — NPC resumed ' + pos.label + '.'), {
          event: 'supervisorPlugIn', position: pos.id, pluggedIn: pos.pluggedIn
        });
      return { ok: true, pluggedIn: pos.pluggedIn };
    }

    // Traffic Management Initiative (TMI): temporarily spaces incoming pending spawns so a
    // saturated facility can clear its queue without losing separation.
    function issueTmi(kind, delaySeconds) {
      const shift = delaySeconds || (kind === 'groundStop' ? 45 : 20);
      const duration = kind === 'groundStop' ? 60 : 90;
      tmiActive = { kind, until: world.simTime + duration };
      let affected = 0;
      (world.pending || []).forEach(entry => {
        if (kind === 'groundStop' && entry.flight !== 'departure') return;
        entry.spawnAt = (entry.spawnAt || 0) + shift;
        affected += 1;
      });
      world.log(world.log.KIND.SCENARIO,
        'TMI issued (' + (kind === 'groundStop' ? 'Ground Stop' : 'Miles-in-Trail +' + shift + 's')
          + '): ' + affected + ' scheduled flights metered.', {
          event: 'tmiIssued', kind, delaySeconds: shift, affected
        });
      return { ok: true, affected };
    }

    // NPC delegation assistant: when a position is NOT manually plugged-in and its controller is
    // healthy, the NPC handles routine work (auto-taxiing idle departures on Ground; auto-accepting
    // verified clean read-backs on Flight Data).
    function runNpcAssist() {
      if (!active || !pipeline) return;
      const groundPos = positionById('ground');
      const groundOwner = groundPos.combinedInto ? positionById(groundPos.combinedInto) : groundPos;
      const groundStaff = controllerAt(groundOwner.id);
      if (!groundOwner.pluggedIn && groundStaff && !groundOwner.overloaded && world.discipline === 'tower') {
        const parked = world.aircraft.find(a => a.state === 'parked' && a.flight === 'departure');
        if (parked && (world.simTime - parked.spawnedAt) >= 6) {
          pipeline.issue({
            aircraft: parked,
            instruction: AtcSim.Vocabulary.get('taxi'),
            args: { runway: world.activeRunway },
            source: 'npc'
          });
        }
      }

      const fdPos = positionById('flightData');
      const fdOwner = fdPos.combinedInto ? positionById(fdPos.combinedInto) : fdPos;
      const fdStaff = controllerAt(fdOwner.id);
      if (!fdOwner.pluggedIn && fdStaff && !fdOwner.overloaded) {
        const pending = pipeline.pending();
        pending.forEach(tx => {
          if (tx.readbackCorrect === true && (world.simTime - (tx.reviewStartedAt || world.simTime)) >= 1.5) {
            pipeline.accept(tx.id);
          }
        });
      }
    }

    function step(dt) {
      if (!active) return;

      if (tmiActive && world.simTime >= tmiActive.until) tmiActive = null;

      positions.forEach(pos => {
        pos.workload = computeWorkload(pos);
        const member = controllerAt(pos.id);
        pos.overloaded = !pos.combinedInto && (pos.workload >= 85 || (member ? member.fatigue >= 85 : false));
      });

      staff.forEach(member => {
        if (member.status === 'working' && member.position) {
          const pos = positionById(member.position);
          const loadFactor = pos ? (0.4 + pos.workload / 100) : 0.4;
          member.fatigue = Math.min(100, member.fatigue + dt * 0.14 * loadFactor);
        } else {
          member.fatigue = Math.max(0, member.fatigue - dt * 0.45);
        }
      });

      npcTickTimer += dt;
      if (npcTickTimer >= 2.5) {
        npcTickTimer = 0;
        runNpcAssist();
      }
    }

    return {
      get active() { return active; },
      get staff() { return staff; },
      get positions() { return positions; },
      get tmiActive() { return tmiActive; },
      controllerAt,
      rotateRelief,
      combinePositions,
      splitPosition,
      togglePlugIn,
      issueTmi,
      step
    };
  }

  AtcSim.Supervisor = { create: createSupervisor };
})(typeof window !== 'undefined' ? window : globalThis);
