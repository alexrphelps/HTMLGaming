(function initAtcSimAircraftTypes(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Performance envelopes. These are deliberately coarse - the game needs aircraft to *feel*
  // different (a Caravan cannot keep up with a 737, and that is what makes sequencing a real
  // decision) without modelling actual aerodynamics.
  //
  // Section 8 step 4 calls for "unusual performance aircraft" as a difficulty layer, which is
  // why category and the speed spread live in data rather than being hardcoded in the sim: a
  // later scenario can simply spawn a GA type into a jet stream and the puzzle changes.
  const TYPES = {
    B738: {
      id: 'B738', label: 'Boeing 737-800', category: 'large', wake: 'medium',
      lengthFt: 130, wingspanFt: 118,
      approachSpeedKt: 140, climboutSpeedKt: 220, cruiseSpeedKt: 280,
      rotateSpeedKt: 145, climbRateFtPerMin: 2200, descentRateFtPerMin: 1500,
      taxiSpeedKt: 18, turnRateDegPerSec: 3
    },
    A320: {
      id: 'A320', label: 'Airbus A320', category: 'large', wake: 'medium',
      lengthFt: 123, wingspanFt: 117,
      approachSpeedKt: 138, climboutSpeedKt: 220, cruiseSpeedKt: 275,
      rotateSpeedKt: 143, climbRateFtPerMin: 2100, descentRateFtPerMin: 1500,
      taxiSpeedKt: 18, turnRateDegPerSec: 3
    },
    E175: {
      id: 'E175', label: 'Embraer 175', category: 'large', wake: 'medium',
      lengthFt: 104, wingspanFt: 94,
      approachSpeedKt: 132, climboutSpeedKt: 210, cruiseSpeedKt: 260,
      rotateSpeedKt: 138, climbRateFtPerMin: 2400, descentRateFtPerMin: 1500,
      taxiSpeedKt: 18, turnRateDegPerSec: 3
    },
    CRJ7: {
      id: 'CRJ7', label: 'Bombardier CRJ-700', category: 'large', wake: 'medium',
      lengthFt: 106, wingspanFt: 76,
      approachSpeedKt: 135, climboutSpeedKt: 210, cruiseSpeedKt: 260,
      rotateSpeedKt: 140, climbRateFtPerMin: 2300, descentRateFtPerMin: 1500,
      taxiSpeedKt: 18, turnRateDegPerSec: 3
    },
    C208: {
      id: 'C208', label: 'Cessna 208 Caravan', category: 'small', wake: 'light',
      lengthFt: 38, wingspanFt: 52,
      approachSpeedKt: 90, climboutSpeedKt: 130, cruiseSpeedKt: 165,
      rotateSpeedKt: 80, climbRateFtPerMin: 1000, descentRateFtPerMin: 800,
      taxiSpeedKt: 14, turnRateDegPerSec: 4
    },
    PC12: {
      id: 'PC12', label: 'Pilatus PC-12', category: 'small', wake: 'light',
      lengthFt: 47, wingspanFt: 53,
      approachSpeedKt: 95, climboutSpeedKt: 150, cruiseSpeedKt: 200,
      rotateSpeedKt: 85, climbRateFtPerMin: 1400, descentRateFtPerMin: 900,
      taxiSpeedKt: 14, turnRateDegPerSec: 4
    },
    B763: {
      id: 'B763', label: 'Boeing 767-300ER', category: 'heavy', wake: 'heavy',
      lengthFt: 180, wingspanFt: 156,
      approachSpeedKt: 145, climboutSpeedKt: 235, cruiseSpeedKt: 300,
      rotateSpeedKt: 152, climbRateFtPerMin: 2100, descentRateFtPerMin: 1600,
      taxiSpeedKt: 16, turnRateDegPerSec: 2.6
    },
    B77W: {
      id: 'B77W', label: 'Boeing 777-300ER', category: 'heavy', wake: 'heavy',
      lengthFt: 242, wingspanFt: 212,
      approachSpeedKt: 148, climboutSpeedKt: 240, cruiseSpeedKt: 310,
      rotateSpeedKt: 158, climbRateFtPerMin: 2200, descentRateFtPerMin: 1600,
      taxiSpeedKt: 15, turnRateDegPerSec: 2.5
    },
    A359: {
      id: 'A359', label: 'Airbus A350-900', category: 'heavy', wake: 'heavy',
      lengthFt: 219, wingspanFt: 212,
      approachSpeedKt: 144, climboutSpeedKt: 235, cruiseSpeedKt: 305,
      rotateSpeedKt: 152, climbRateFtPerMin: 2300, descentRateFtPerMin: 1600,
      taxiSpeedKt: 16, turnRateDegPerSec: 2.5
    },
    A388: {
      id: 'A388', label: 'Airbus A380-800', category: 'super', wake: 'super',
      lengthFt: 239, wingspanFt: 262,
      approachSpeedKt: 146, climboutSpeedKt: 235, cruiseSpeedKt: 305,
      rotateSpeedKt: 156, climbRateFtPerMin: 1900, descentRateFtPerMin: 1500,
      taxiSpeedKt: 14, turnRateDegPerSec: 2.2
    }
  };

  // ICAO/RECAT-aligned in-trail wake turbulence separation minima in nautical miles:
  // WAKE_MINIMA_NM[leadWake][trailWake].
  const WAKE_MINIMA_NM = {
    super: { super: 4, heavy: 6, medium: 7, light: 8 },
    heavy: { super: 3, heavy: 4, medium: 5, light: 6 },
    medium: { super: 3, heavy: 3, medium: 3, light: 5 },
    light: { super: 3, heavy: 3, medium: 3, light: 3 }
  };

  function wakeMinimaNm(leadAircraft, trailAircraft, baseNm) {
    const base = baseNm || 3;
    const leadWake = (leadAircraft && leadAircraft.type && leadAircraft.type.wake) || 'medium';
    const trailWake = (trailAircraft && trailAircraft.type && trailAircraft.type.wake) || 'medium';
    const required = (WAKE_MINIMA_NM[leadWake] && WAKE_MINIMA_NM[leadWake][trailWake]) || base;
    return Math.max(base, required);
  }

  function departureWakeHoldSeconds(leadAircraft) {
    const wake = (leadAircraft && leadAircraft.type && leadAircraft.type.wake) || 'medium';
    if (wake === 'super') return 180;
    if (wake === 'heavy') return 120;
    return 0;
  }

  // Operators for the Ridgeport region. `spoken` is what the pilot says on the radio and what
  // read-backs are built from; `code` is the ICAO-style prefix used in callsigns and in typed
  // commands. Keeping both means the Academy can teach the difference between how a callsign is
  // written on a strip and how it is spoken.
  const OPERATORS = {
    RDG: { code: 'RDG', spoken: 'Ridgeport', name: 'Ridgeport Air' },
    SKN: { code: 'SKN', spoken: 'Skyline', name: 'Skyline Connection' },
    CVA: { code: 'CVA', spoken: 'Cascade', name: 'Cascade Air' },
    NVX: { code: 'NVX', spoken: 'Novex', name: 'Novex Cargo' },
    GA: { code: 'N', spoken: 'November', name: 'General Aviation' }
  };

  function getType(typeId) {
    return TYPES[typeId] || TYPES.E175;
  }

  function getOperator(code) {
    return OPERATORS[code] || OPERATORS.GA;
  }

  // "RDG412" -> "Ridgeport four one two". Digits are spoken individually, which is both correct
  // phraseology and what makes a wrong read-back legible when Phase 2 starts corrupting them.
  const DIGIT_WORDS = ['zero', 'one', 'two', 'tree', 'four', 'five', 'six', 'seven', 'eight', 'niner'];

  function spellDigits(text) {
    return String(text)
      .split('')
      .map(character => (/[0-9]/.test(character) ? DIGIT_WORDS[Number(character)] : character))
      .join(' ')
      .trim();
  }

  function spokenCallsign(callsign) {
    const match = /^([A-Z]+)(\d+)$/.exec(String(callsign).toUpperCase());
    if (!match) return String(callsign);
    const operator = OPERATORS[match[1]];
    if (!operator) return String(callsign);
    return operator.spoken + ' ' + spellDigits(match[2]);
  }

  AtcSim.AircraftTypes = {
    TYPES,
    OPERATORS,
    DIGIT_WORDS,
    getType,
    getOperator,
    spellDigits,
    spokenCallsign,
    WAKE_MINIMA_NM,
    wakeMinimaNm,
    departureWakeHoldSeconds,
    list() { return Object.keys(TYPES).map(id => TYPES[id]); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
