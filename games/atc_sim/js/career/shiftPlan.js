(function initAtcSimShiftPlan(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // "What shift is next?" - the piece career/record.js deliberately does not own. record.js is
  // pure tier/streak bookkeeping with no idea any particular scenario (or airport) exists; this
  // module is the one place that knows every facility's roster and turns a career record into a
  // scenario id. It also owns the job board: which facilities a career can apply to next, and
  // what happens to the record when an application is accepted.
  //
  // Every career starts with the Academy lesson (tower_intro), then works its current facility's
  // roster for the current tier, in order. A pass advances to the next shift in the roster; a
  // marginal or fail repeats the current one (that repetition *is* the "additional training
  // before your next shift" the design doc S6 describes, with no separate content needed for it).
  // Retraining (record.retraining, set by record.js after two consecutive fails) always resolves
  // to the easiest shift in the current tier at the current facility.
  //
  // Facility levels (js/data/airports.js's `meta.facilityLevel`/`meta.maxTier`) cap how far a
  // career can climb at any one airport, mirroring real FAA tower level ratings: a small field's
  // roster simply does not go past its cap. Reaching the end of a facility's top roster holds the
  // player on its last (hardest) shift indefinitely rather than looping or dead-ending - see
  // applyAfterShift's `careerAtCap` handling - until the player applies for a job elsewhere.

  // Shared with career/record.js's HISTORY_LIMIT via CONFIG.career.historyLimit - both cap a
  // capped-history array of the same shape and are meant to move together.
  const AIRPORTS_WORKED_LIMIT = (AtcSim.CONFIG && AtcSim.CONFIG.career && AtcSim.CONFIG.career.historyLimit) || 20;

  const ROSTERS = {
    RDG: {
      developmental: ['rdg_tower_dev_1', 'rdg_tower_dev_2', 'rdg_tower_dev_3', 'rdg_tower_dev_4'],
      cpc: ['rdg_tower_cpc_1', 'rdg_tower_cpc_2', 'rdg_tower_cpc_3', 'rdg_tower_cpc_4', 'rdg_tower_cpc_5']
    },
    CDR: {
      developmental: ['cdr_tower_dev_1', 'cdr_tower_dev_2', 'cdr_tower_dev_3']
    },
    DSV: {
      developmental: ['dsv_tower_dev_1', 'dsv_tower_dev_2', 'dsv_tower_dev_3'],
      cpc: ['dsv_tower_cpc_1', 'dsv_tower_cpc_2', 'dsv_tower_cpc_3', 'dsv_tower_cpc_4']
    },
    HBV: {
      cpc: ['hbv_tower_cpc_1', 'hbv_tower_cpc_2', 'hbv_tower_cpc_3', 'hbv_tower_cpc_4'],
      supervisor: ['hbv_tower_sup_1', 'hbv_tower_sup_2', 'hbv_tower_sup_3']
    },
    MMT: {
      cpc: ['mmt_tower_cpc_1', 'mmt_tower_cpc_2', 'mmt_tower_cpc_3'],
      supervisor: ['mmt_tower_sup_1', 'mmt_tower_sup_2', 'mmt_tower_sup_3'],
      manager: ['mmt_tower_mgr_1', 'mmt_tower_mgr_2', 'mmt_tower_mgr_3']
    }
  };

  // Approach control. Ridgeport Approach is the only TRACON in this build (design doc S11's
  // "1 TRACON airspace covering that same airport plus 1-2 nearby smaller airports"), and it is
  // worked from the Ridgeport posting: record.airport stays "which metro area you work",
  // record.discipline is "which position you work there".
  //
  // It stops at CPC because RDG's own meta.maxTier is 'cpc' - a TRACON Supervisor/Manager ladder
  // would need approach rosters at Harborview and Meridian, which this build does not have. Same
  // kind of scope decision as design doc S13.2's, and stated in the briefing copy rather than
  // left for the player to discover.
  const TRACON_ROSTERS = {
    RDG: {
      developmental: ['rdg_tracon_dev_1', 'rdg_tracon_dev_2', 'rdg_tracon_dev_3'],
      cpc: ['rdg_tracon_cpc_1', 'rdg_tracon_cpc_2', 'rdg_tracon_cpc_3', 'rdg_tracon_cpc_4']
    }
  };

  const ENROUTE_ROSTERS = {
    RDG: {
      developmental: ['rdg_enroute_dev_1', 'rdg_enroute_dev_2', 'rdg_enroute_dev_3'],
      cpc: ['rdg_enroute_cpc_1', 'rdg_enroute_cpc_2', 'rdg_enroute_cpc_3']
    }
  };

  const DISCIPLINE_ROSTERS = { tower: ROSTERS, tracon: TRACON_ROSTERS, enroute: ENROUTE_ROSTERS };

  const DEFAULT_DISCIPLINE = 'tower';

  function rostersFor(discipline) {
    return DISCIPLINE_ROSTERS[discipline || DEFAULT_DISCIPLINE] || ROSTERS;
  }

  // Which positions a facility is actually staffed for, in DISCIPLINES order. Drives both the
  // discipline-selection screen and the job board's eligibility filter.
  function disciplinesAt(airportId) {
    return AtcSim.ScenarioSchema.DISCIPLINES.filter(discipline => {
      const table = DISCIPLINE_ROSTERS[discipline];
      return !!(table && table[airportId]);
    });
  }

  function tiers() {
    return AtcSim.ScenarioSchema.TIERS;
  }

  function tierRank(tier) {
    return tiers().indexOf(tier);
  }

  function facilityMeta(airportId) {
    return AtcSim.Airports.get(airportId).meta;
  }

  // A tier record.js's generic promotion logic advanced the career into, clamped down to the
  // current facility's ceiling - see the module comment. Never below the facility's *lowest*
  // available tier either (a facility whose roster only starts at 'cpc', like Harborview, has no
  // 'developmental' content to fall into).
  // `discipline` comes last, defaulted, so every pre-existing two-argument call site still means
  // exactly what it meant.
  function clampTierToFacility(airportId, tier, discipline) {
    const meta = facilityMeta(airportId);
    const rosters = rostersFor(discipline);
    const airportRosters = rosters[airportId] || rosters.RDG || ROSTERS.RDG;
    const available = tiers().filter(candidate => airportRosters[candidate]);
    if (available.length === 0) return meta.maxTier;

    if (tierRank(tier) > tierRank(meta.maxTier)) return meta.maxTier;
    if (available.indexOf(tier) !== -1) return tier;
    // Requested tier has no roster at this facility (e.g. 'developmental' at Harborview) - use
    // the nearest available tier below it, or the facility's lowest if none is lower.
    const below = available.filter(candidate => tierRank(candidate) <= tierRank(tier));
    return below.length > 0 ? below[below.length - 1] : available[0];
  }

  // Never returns undefined - every registered airport has at least one roster entry, and
  // rosterFor always resolves to one of them via clampTierToFacility.
  function rosterFor(airportId, tier, discipline) {
    const rosters = rostersFor(discipline);
    const airportRosters = rosters[airportId] || rosters.RDG || ROSTERS.RDG;
    const clamped = clampTierToFacility(airportId, tier, discipline);
    return airportRosters[clamped] || ROSTERS.RDG.cpc;
  }

  // Never returns null - even a terminated or unrecognized-airport/tier record still resolves to
  // a real, already-registered scenario id, so callers can always safely boot() whatever comes
  // back.
  function currentScenarioId(record) {
    if (!record.academyComplete) return 'tower_intro';

    const airportId = record.airport || 'RDG';
    // A record that finished the Academy but has not picked a position yet still resolves to a
    // real scenario - boot.js shows the selection screen instead of starting it, but nothing
    // downstream ever has to cope with a null id.
    const roster = rosterFor(airportId, record.tier, record.discipline);
    if (record.retraining) return roster[0];

    const index = Math.min(record.shiftIndexInTier || 0, roster.length - 1);
    return roster[index];
  }

  // Pure. Called right after AtcSim.Career.recordShift(), so `record` already reflects that call's
  // promotion/retraining/termination outcome for this shift.
  function applyAfterShift(record, scenario, outcome) {
    const next = Object.assign({}, record);
    if (next.terminated) return next;

    if (scenario && scenario.tier === 'academy') {
      next.academyComplete = true;
      return next;
    }

    const airportId = next.airport || 'RDG';

    // record.js's promotion logic is generic and has no idea what content a facility has - clamp
    // back to this facility's ceiling here rather than teaching record.js about content
    // availability, so a tier the current facility has no shifts for never actually gets played
    // (or shown to the player - game.js persists whatever this function returns as game.career).
    next.tier = clampTierToFacility(airportId, next.tier, next.discipline);

    // A promotion happened this shift (record.js already advanced .tier, possibly then clamped
    // just above) - start the new tier's roster from the top rather than carrying over an index
    // that belonged to the old one.
    if (scenario && scenario.tier !== next.tier) {
      next.shiftIndexInTier = 0;
      next.careerAtCap = false;
      return next;
    }

    // Still working through a retraining shift - stay on it (roster[0]) until a pass clears
    // record.retraining; nothing about the index should move in the meantime.
    if (next.retraining) return next;

    if (outcome !== 'pass') return next;

    const roster = rosterFor(airportId, next.tier, next.discipline);
    const atLastShift = (record.shiftIndexInTier || 0) >= roster.length - 1;
    if (atLastShift) {
      const meta = facilityMeta(airportId);
      if (next.tier === meta.maxTier) next.careerAtCap = true;
      // A facility's last shift below its own ceiling is left pinned too - three consecutive
      // passes on it is what promotes (record.js's own PROMOTE_AFTER), not advancing past a
      // roster that has no more entries.
      return next;
    }

    next.shiftIndexInTier = (record.shiftIndexInTier || 0) + 1;
    return next;
  }

  // ---- Discipline selection --------------------------------------------------------------------
  //
  // Design doc S3/S5: the Academy is shared, and the position the player picks after it defines
  // the bulk of their moment-to-moment gameplay from then on.

  function needsDisciplineChoice(record) {
    return !!record.academyComplete && !record.discipline && !record.terminated;
  }

  // Pure - returns { record, error }. Certification carries across positions, but a position's
  // own procedures do not, so the roster restarts from the top of the player's current rank the
  // same way applyForJob() restarts it on a facility change.
  function chooseDiscipline(record, discipline) {
    if (record.terminated) return { record, error: 'Your career here is over.' };
    if (AtcSim.ScenarioSchema.DISCIPLINES.indexOf(discipline) === -1) {
      return { record, error: 'Unknown position "' + discipline + '".' };
    }

    const airportId = record.airport || 'RDG';
    if (disciplinesAt(airportId).indexOf(discipline) === -1) {
      return { record, error: 'No ' + discipline + ' position is staffed at this facility.' };
    }

    const next = Object.assign({}, record);
    next.discipline = discipline;
    next.shiftIndexInTier = 0;
    next.careerAtCap = false;
    next.retraining = false;
    next.tier = clampTierToFacility(airportId, next.tier, discipline);
    return { record: next, error: null };
  }

  // ---- Job board -----------------------------------------------------------------------------
  //
  // "Apply for a different job": every registered airport, whether the career is currently
  // eligible to work there, and why not if it isn't. A facility with no applyRequirement (a
  // starting field, or a lateral move to a same-level field) is always open. One that has a
  // requirement gates on three things, all checked against the *current* facility: certification
  // rank, that facility's own level (Meridian wants a career already proven at a level-3-or-up
  // field, not just any Supervisor), and passes flown since the current posting started.

  function passesSinceHire(record) {
    const worked = record.airportsWorked || [];
    let entry = null;
    for (let i = worked.length - 1; i >= 0; i -= 1) {
      if (worked[i].airport === record.airport) { entry = worked[i]; break; }
    }
    const passesAtHire = entry ? (entry.passesAtHire || 0) : 0;
    return Math.max(0, (record.passes || 0) - passesAtHire);
  }

  function checkRequirement(record, requirement) {
    if (!requirement) return { eligible: true, reason: null };

    if (tierRank(record.tier) < tierRank(requirement.minTier)) {
      return { eligible: false, reason: 'Requires ' + requirement.minTier + ' certification or higher.' };
    }

    const currentLevel = facilityMeta(record.airport).facilityLevel;
    if (currentLevel < (requirement.minFacilityLevel || 0)) {
      return { eligible: false, reason: 'Requires experience at a level ' + requirement.minFacilityLevel + '+ facility.' };
    }

    const sinceHire = passesSinceHire(record);
    if (sinceHire < (requirement.minPassesSinceHire || 0)) {
      return {
        eligible: false,
        reason: (requirement.minPassesSinceHire - sinceHire) + ' more pass(es) needed at your current facility.'
      };
    }

    return { eligible: true, reason: null };
  }

  // Returns one entry per registered airport: { airport, meta, current, eligible, reason }.
  // `current` marks the facility the career already works (never itself a valid application
  // target); everything else is either open (`eligible: true`) or explains why not.
  function jobBoard(record) {
    const AIRPORTS = AtcSim.Airports.AIRPORTS;
    return Object.keys(AIRPORTS).map(airportId => {
      const meta = AIRPORTS[airportId].meta;
      const current = airportId === (record.airport || 'RDG');
      let check = current
        ? { eligible: false, reason: 'This is your current posting.' }
        : checkRequirement(record, meta.applyRequirement);
      // A facility can meet every requirement and still not staff the position the player is
      // certified for - Cedar Fork has no approach control. Applied after the requirement checks
      // so a career that is short on passes is told that first, which is the actionable half.
      const discipline = record.discipline || DEFAULT_DISCIPLINE;
      if (check.eligible && disciplinesAt(airportId).indexOf(discipline) === -1) {
        check = { eligible: false, reason: 'No ' + discipline + ' position at this facility.' };
      }
      return { airport: airportId, meta, current, eligible: check.eligible, reason: check.reason };
    });
  }

  // Pure - returns { record, error }. `error` is set (and `record` is the input, unchanged) when
  // the airport id is unknown, is the career's current posting, or the career is not eligible per
  // jobBoard()'s own check - the UI is expected to disable ineligible postings already, so this is
  // defense in depth, not the primary gate.
  function applyForJob(record, airportId) {
    if (record.terminated) return { record, error: 'Your career here is over.' };

    const posting = jobBoard(record).find(item => item.airport === airportId);
    if (!posting) return { record, error: 'Unknown facility "' + airportId + '".' };
    if (!posting.eligible) return { record, error: posting.reason || 'Not eligible for this posting.' };

    const next = Object.assign({}, record);
    next.airport = airportId;
    next.shiftIndexInTier = 0;
    next.careerAtCap = false;
    next.retraining = false;
    next.airportsWorked = (record.airportsWorked || [])
      .concat([{ airport: airportId, hiredAtShift: record.shiftsFlown, tierAtHire: record.tier, passesAtHire: record.passes }])
      .slice(-AIRPORTS_WORKED_LIMIT);

    return { record: next, error: null };
  }

  AtcSim.ShiftPlan = {
    ROSTERS, DISCIPLINE_ROSTERS, rosterFor, currentScenarioId, applyAfterShift,
    disciplinesAt, needsDisciplineChoice, chooseDiscipline,
    jobBoard, applyForJob, passesSinceHire
  };
})(typeof window !== 'undefined' ? window : globalThis);
