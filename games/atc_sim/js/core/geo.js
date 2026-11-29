(function initAtcSimGeo(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // World coordinate system: feet, x positive east, y positive north, origin at the airport
  // reference point. Headings use the aviation convention - degrees clockwise from north, so
  // 0 = north, 090 = east, 180 = south, 270 = west. The renderer is the only place that knows
  // screen y grows downward; everything in the sim works in this frame.

  const FT_PER_NM = 6076.12;
  const FPS_PER_KT = 1.68781;
  const DEG = Math.PI / 180;

  function normalizeHeading(degrees) {
    const wrapped = degrees % 360;
    return wrapped < 0 ? wrapped + 360 : wrapped;
  }

  // Signed shortest turn from one heading to another, in [-180, 180]. Negative is left.
  function turnDelta(fromHeading, toHeading) {
    let delta = (normalizeHeading(toHeading) - normalizeHeading(fromHeading)) % 360;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    return delta;
  }

  // Advance a heading toward a target by at most maxTurn degrees. Direction may be forced to
  // 'left' or 'right' so that "turn LEFT heading 090" takes the long way round when the player
  // asks for it - real controllers use the direction to keep aircraft off each other.
  function stepHeading(current, target, maxTurn, forcedDirection) {
    const shortest = turnDelta(current, target);
    let delta = shortest;

    if (forcedDirection === 'left' && shortest > 0) delta = shortest - 360;
    if (forcedDirection === 'right' && shortest < 0) delta = shortest + 360;

    if (Math.abs(delta) <= maxTurn) return normalizeHeading(target);
    return normalizeHeading(current + Math.sign(delta) * maxTurn);
  }

  // Interpolates the short way around the compass - used to smooth a symbol's drawn rotation
  // between two simulated ticks (see render/towerView.js) without ever spinning the long way
  // round through a heading's wrap point.
  function lerpHeading(fromHeading, toHeading, alpha) {
    return normalizeHeading(fromHeading + turnDelta(fromHeading, toHeading) * alpha);
  }

  function bearing(fromX, fromY, toX, toY) {
    return normalizeHeading(Math.atan2(toX - fromX, toY - fromY) / DEG);
  }

  function distance(fromX, fromY, toX, toY) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // Unit vector for a heading, in world axes.
  function headingVector(heading) {
    const radians = normalizeHeading(heading) * DEG;
    return { x: Math.sin(radians), y: Math.cos(radians) };
  }

  // Move a point along a heading by a distance in feet.
  function advance(point, heading, feet) {
    const vector = headingVector(heading);
    return { x: point.x + vector.x * feet, y: point.y + vector.y * feet };
  }

  // Move a value toward a target by at most maxDelta - used for speed and altitude, which both
  // just chase a commanded value at a bounded rate.
  function approach(current, target, maxDelta) {
    if (current < target) return Math.min(target, current + maxDelta);
    if (current > target) return Math.max(target, current - maxDelta);
    return target;
  }

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function ktToFps(knots) {
    return knots * FPS_PER_KT;
  }

  function nmToFt(nauticalMiles) {
    return nauticalMiles * FT_PER_NM;
  }

  function ftToNm(feet) {
    return feet / FT_PER_NM;
  }

  // Signed along-track / cross-track split of a point relative to a reference point and course.
  // Along is positive ahead of the reference; cross is positive right of course. This is the
  // workhorse for "is the arrival lined up on final and how far out is it".
  function trackOffset(refX, refY, courseHeading, pointX, pointY) {
    const vector = headingVector(courseHeading);
    const dx = pointX - refX;
    const dy = pointY - refY;
    return {
      along: dx * vector.x + dy * vector.y,
      cross: dx * vector.y - dy * vector.x
    };
  }

  // Inverse of trackOffset: build a world point from along/cross distances relative to a
  // reference point and course. Traffic patterns are far easier to express this way ("4000 feet
  // past the far end, 4500 feet left of centreline") than as raw coordinates, and the same
  // expression then works for any runway at any orientation.
  function fromTrackOffset(refX, refY, courseHeading, along, cross) {
    const vector = headingVector(courseHeading);
    return {
      x: refX + along * vector.x + cross * vector.y,
      y: refY + along * vector.y - cross * vector.x
    };
  }

  // Headings are spoken as three digits ("turn left heading zero niner zero").
  function formatHeading(heading) {
    const rounded = Math.round(normalizeHeading(heading)) % 360;
    return String(rounded === 0 ? 360 : rounded).padStart(3, '0');
  }

  function formatAltitude(feet) {
    return String(Math.round(feet / 100) * 100);
  }

  // Magnitude of the wind component perpendicular to a runway's heading - the standard way a
  // controller/pilot thinks about crosswind, independent of which end of the runway is in use
  // (a straight runway's crosswind magnitude is identical from either end; only headwind vs.
  // tailwind flips).
  function crosswindComponent(windDirectionDeg, windSpeedKt, runwayHeadingDeg) {
    return Math.abs(windSpeedKt * Math.sin(turnDelta(runwayHeadingDeg, windDirectionDeg) * DEG));
  }

  // Signed tailwind component in knots: positive = tailwind, negative = headwind.
  // windDirectionDeg is where the wind is blowing FROM, so wind aligned with runwayHeadingDeg
  // is a pure headwind (cos(0) = 1 -> -windSpeedKt).
  function tailwindComponent(windDirectionDeg, windSpeedKt, runwayHeadingDeg) {
    return -windSpeedKt * Math.cos(turnDelta(runwayHeadingDeg, windDirectionDeg) * DEG);
  }

  // Wind drift vector (direction the air mass is moving TOWARD, opposite windDirectionDeg) in ft/s.
  function windDriftFps(windDirectionDeg, windSpeedKt) {
    const toward = normalizeHeading(windDirectionDeg + 180);
    const vec = headingVector(toward);
    const fps = ktToFps(windSpeedKt);
    return { x: vec.x * fps, y: vec.y * fps };
  }

  AtcSim.Geo = {
    FT_PER_NM,
    FPS_PER_KT,
    normalizeHeading,
    turnDelta,
    stepHeading,
    lerpHeading,
    bearing,
    distance,
    headingVector,
    advance,
    approach,
    clamp,
    ktToFps,
    nmToFt,
    ftToNm,
    trackOffset,
    fromTrackOffset,
    formatHeading,
    formatAltitude,
    crosswindComponent,
    tailwindComponent,
    windDriftFps
  };
})(typeof window !== 'undefined' ? window : globalThis);
