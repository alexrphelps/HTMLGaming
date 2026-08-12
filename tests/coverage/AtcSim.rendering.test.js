const { loadUiRuntime } = require('../helpers/atcSimRuntime');

// Tower view rendering: DPI-capped zoom-robust scaling and render-time interpolation. Needs a
// real canvas/DOM, so it goes through `loadUiRuntime` the same way AtcSim.tutorial.test.js does.

function mountView(AtcSim) {
  const doc = global.document;
  const game = AtcSim.createGame(doc, { scenarioId: 'tower_intro' });
  return { doc, game, view: game.view };
}

describe('ATC Sim tower view scaling', () => {
  test('caps devicePixelRatio the way the rest of the hub does, instead of using it raw', () => {
    const AtcSim = loadUiRuntime({ devicePixelRatio: 8 });
    const { view } = mountView(AtcSim);
    expect(view.state.ratio).toBe(3);
  });

  test('still floors devicePixelRatio at 1 for an unusual sub-1 report', () => {
    const AtcSim = loadUiRuntime({ devicePixelRatio: 0.5 });
    const { view } = mountView(AtcSim);
    expect(view.state.ratio).toBe(1);
  });

  test('creating the view does not throw when ResizeObserver is unavailable', () => {
    // The harness's context never defines ResizeObserver, so every AtcSim UI test already
    // exercises this guard - this test just makes that coverage intentional and explicit.
    const AtcSim = loadUiRuntime();
    expect(() => mountView(AtcSim)).not.toThrow();
  });
});

describe('ATC Sim tower view render-time interpolation', () => {
  test('interpolates position linearly and heading the short way round', () => {
    const AtcSim = loadUiRuntime();
    const { view } = mountView(AtcSim);

    const aircraft = {
      x: 100, y: 200, headingDeg: 10,
      prevX: 0, prevY: 0, prevHeadingDeg: 350
    };

    expect(view.interpolatedPose(aircraft, 0)).toEqual({ x: 0, y: 0, headingDeg: 350 });
    expect(view.interpolatedPose(aircraft, 1)).toEqual({ x: 100, y: 200, headingDeg: 10 });

    const half = view.interpolatedPose(aircraft, 0.5);
    expect(half.x).toBeCloseTo(50, 6);
    expect(half.y).toBeCloseTo(100, 6);
    // 350 -> 10 is a 20 degree turn through the wrap point, not the long way through 180.
    expect(half.headingDeg).toBeCloseTo(0, 6);
  });

  test('a stationary aircraft (prev equals current) interpolates to the same point at any alpha', () => {
    const AtcSim = loadUiRuntime();
    const { view } = mountView(AtcSim);

    const aircraft = { x: 500, y: -300, headingDeg: 270, prevX: 500, prevY: -300, prevHeadingDeg: 270 };
    [0, 0.3, 0.7, 1].forEach(alpha => {
      expect(view.interpolatedPose(aircraft, alpha)).toEqual({ x: 500, y: -300, headingDeg: 270 });
    });
  });

  // render()'s own alpha clamp (Geo.clamp(alpha ?? 1, 0, 1)) is exercised live in the browser
  // rather than here: this harness's vm-sandboxed context evaluates array literals against a
  // different realm than jest-canvas-mock's CanvasRenderingContext2D checks against, which
  // trips over drawRunway's unrelated `context.setLineDash([...])` call before alpha is ever
  // reached - a pre-existing harness/mock limitation for full-pipeline render() calls, not
  // something introduced here. interpolatedPose (tested above) is where the actual alpha math
  // lives; render() only clamps and forwards it.
});

describe('ATC Sim tower view centering and zoom', () => {
  test('the field is centred at the screen midpoint by default', () => {
    const AtcSim = loadUiRuntime();
    const { view } = mountView(AtcSim);

    const centerWorld = view.toWorld(view.state.width / 2, view.state.height / 2);
    expect(centerWorld.x).toBeCloseTo(0, 6);
    expect(centerWorld.y).toBeCloseTo(0, 6);
  });

  test('zoomIn/zoomOut multiply the scale by config.view.zoomStep, clamped to min/maxZoom', () => {
    const AtcSim = loadUiRuntime();
    const { view } = mountView(AtcSim);
    const CFG = AtcSim.CONFIG.view;
    const baseScale = view.state.scale;

    expect(view.state.zoom).toBe(1);
    view.zoomIn();
    expect(view.state.zoom).toBeCloseTo(CFG.zoomStep, 6);
    expect(view.state.scale).toBeCloseTo(baseScale * CFG.zoomStep, 6);

    view.resetZoom();
    expect(view.state.zoom).toBe(1);
    expect(view.state.scale).toBeCloseTo(baseScale, 6);

    view.zoomOut();
    expect(view.state.zoom).toBeCloseTo(1 / CFG.zoomStep, 6);

    // Clamped, not unbounded - many zoomOut calls settle at minZoom rather than continuing to shrink.
    for (let i = 0; i < 30; i += 1) view.zoomOut();
    expect(view.state.zoom).toBeCloseTo(CFG.minZoom, 6);

    for (let i = 0; i < 30; i += 1) view.zoomIn();
    expect(view.state.zoom).toBeCloseTo(CFG.maxZoom, 6);
  });

  test('zooming does not move the world point at the centre of the screen', () => {
    const AtcSim = loadUiRuntime();
    const { view } = mountView(AtcSim);

    view.zoomIn();
    view.zoomIn();
    const centerWorld = view.toWorld(view.state.width / 2, view.state.height / 2);
    expect(centerWorld.x).toBeCloseTo(0, 6);
    expect(centerWorld.y).toBeCloseTo(0, 6);
  });

  test('resize() preserves the current zoom level rather than resetting it', () => {
    const AtcSim = loadUiRuntime();
    const { view } = mountView(AtcSim);

    view.zoomIn();
    const zoomedScale = view.state.scale;
    view.resize();
    expect(view.state.zoom).toBeCloseTo(AtcSim.CONFIG.view.zoomStep, 6);
    expect(view.state.scale).toBeCloseTo(zoomedScale, 6);
  });
});

describe('ATC Sim game zoom actions', () => {
  function mountGame(AtcSim) {
    const doc = global.document;
    return AtcSim.createGame(doc, { scenarioId: 'tower_intro' });
  }

  test('game.zoomIn/zoomOut/resetZoom delegate to the view and update the HUD readout', () => {
    const AtcSim = loadUiRuntime();
    const game = mountGame(AtcSim);
    const zoomValue = global.document.getElementById('zoom-value');

    expect(zoomValue.textContent).toBe('100%');

    game.zoomIn();
    expect(game.view.state.zoom).toBeCloseTo(AtcSim.CONFIG.view.zoomStep, 6);
    expect(zoomValue.textContent).toBe(Math.round(game.view.state.zoom * 100) + '%');

    game.resetZoom();
    expect(game.view.state.zoom).toBe(1);
    expect(zoomValue.textContent).toBe('100%');
  });
});
