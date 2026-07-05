const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createBrowserContext, loadBrowserScript } = require('../helpers/browserScriptHarness');

const root = path.resolve(__dirname, '../..');
const gameDir = path.join(root, 'games/goblin-stock-market');
const gamePath = path.join(gameDir, 'index.html');
const configPath = path.join(root, 'games.config.js');
const expectedScripts = [
  'js/config.js',
  'js/market.js',
  'js/ui.js',
  'js/main.js'
];
const runtimeScripts = [
  'games/goblin-stock-market/js/config.js',
  'games/goblin-stock-market/js/market.js'
];

function readGameFile(relativePath) {
  return fs.readFileSync(path.join(gameDir, relativePath), 'utf8');
}

function loadRuntime() {
  const context = createBrowserContext();
  runtimeScripts.forEach(file => loadBrowserScript(context, file, []));
  return context.window.GoblinStockMarket;
}

describe('Goblin Stock Market integration and trading logic', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('provides a clean iframe entry point with ordered external assets', () => {
    expect(fs.existsSync(gamePath)).toBe(true);

    for (const scriptPath of expectedScripts) {
      const fullPath = path.join(gameDir, scriptPath);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(() => new Function(fs.readFileSync(fullPath, 'utf8'))).not.toThrow();
    }

    const html = fs.readFileSync(gamePath, 'utf8');
    expect(html).toContain('<link rel="stylesheet" href="css/style.css">');
    expect(html).not.toMatch(/<style[\s>]/);
    expect(html).not.toMatch(/<script>([\s\S]*?)<\/script>/);
    expect(html).not.toContain('onclick=');
    expect([...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => match[1])).toEqual(expectedScripts);
  });

  test('boots the real DOM shell through main.js', () => {
    const html = fs.readFileSync(gamePath, 'utf8');
    document.body.innerHTML = html.match(/<body>([\s\S]*)<\/body>/)[1];
    const context = createBrowserContext({ document });

    expectedScripts.forEach(script => loadBrowserScript(context, `games/goblin-stock-market/${script}`, []));
    if (!context.window.GoblinStockMarket.app) {
      document.dispatchEvent(new Event('DOMContentLoaded'));
    }

    expect(context.window.GoblinStockMarket.app).toBeInstanceOf(context.window.GoblinStockMarket.GoblinStockMarketApp);
    expect(document.querySelectorAll('.good-card').length).toBeGreaterThanOrEqual(3);
    expect(document.getElementById('phase-count').textContent).toBe('Scrappy Stall');
    expect(document.querySelectorAll('.ledger-item').length).toBeGreaterThanOrEqual(5);
    expect(document.getElementById('retire-btn')).toBeDisabled();
    expect(document.getElementById('rival-list').textContent).toContain('Rivals unlock on Day 9');
    expect(document.getElementById('price-chart').getContext('2d')).toBeTruthy();
    expect(document.getElementById('end-screen')).toHaveClass('hidden');
  });

  test('is registered in the configured GameHub catalog', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(configPath, 'utf8'), sandbox);

    expect(sandbox.window.GAMEHUB_GAMES).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          folder: 'goblin-stock-market',
          name: 'Goblin Stock Market',
          category: 'Simulation',
          difficulty: 'Easy',
          icon: 'GSM',
          input: 'Mouse',
          rendering: 'HTML/CSS + Canvas',
          saveSupport: 'None',
          libraryList: 'ai-slope'
        })
      ])
    );
  });

  test('starts beginner friendly with named fantasy goods, tutorial, and bounded inventory', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('beginner');

    expect(state.gold).toBe(gsm.CONFIG.startingGold);
    expect(state.capacity).toBe(gsm.CONFIG.startingCapacity);
    expect(gsm.getTutorial(state).title).toContain('Buy low');
    expect(gsm.getVisibleGoods(state).map(good => good.name)).toEqual(
      expect.arrayContaining(['Cursed Socks', 'Dragon Teeth', 'Suspicious Mushrooms'])
    );
    expect(gsm.getInventoryUsed(state)).toBe(0);
  });

  test('buying and selling enforce gold inventory and profit math', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('trade');
    const socks = state.goods['cursed-socks'];

    expect(gsm.buyGood(state, 'cursed-socks', 2).ok).toBe(true);
    expect(state.gold).toBe(gsm.CONFIG.startingGold - socks.price * 2);
    expect(socks.owned).toBe(2);
    expect(gsm.buyGood(state, 'cursed-socks', 99).ok).toBe(false);

    socks.price += 5;
    const sell = gsm.sellGood(state, 'cursed-socks', 1);
    expect(sell.ok).toBe(true);
    expect(socks.owned).toBe(1);
    expect(state.bestTrade).toMatchObject({ goodName: 'Cursed Socks', qty: 1, profit: 5 });
    expect(gsm.sellGood(state, 'cursed-socks', 9).ok).toBe(false);
  });

  test('progresses from beginner trading into company and black market phases', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('phases');

    expect(gsm.getCurrentPhase(state).label).toBe('Scrappy Stall');
    while (state.day < 9) gsm.advanceDay(state, { skipRivals: true, skipStorage: true, skipInterns: true });
    expect(gsm.getCurrentPhase(state).label).toBe('Questionable Company');
    expect(gsm.getUnlockedSystems(state)).toMatchObject({ company: true, rivals: true, blackMarket: false });

    while (state.day < 13) gsm.advanceDay(state, { skipRivals: true, skipStorage: true, skipInterns: true });
    expect(gsm.getUnlockedSystems(state).blackMarket).toBe(true);
    expect(gsm.getVisibleGoods(state).map(good => good.name)).toEqual(expect.arrayContaining(['Bottled Screams']));
  });

  test('news events visibly move prices and explain supply demand effects', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('news');
    const before = state.goods['cursed-socks'].price;

    const result = gsm.advanceDay(state, { forcedEventId: 'sock-mandate' });

    expect(result.ok).toBe(true);
    expect(result.event.id).toBe('sock-mandate');
    expect(state.day).toBe(2);
    expect(state.goods['cursed-socks'].price).toBeGreaterThan(before);
    expect(state.goods['cursed-socks'].lastReason).toContain('Demand');
    expect(state.newsLog[0].body).toContain('Demand Spike');
  });

  test('market manipulation supports hoard control and dumping with visible risk', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('domination');
    state.day = 19;
    state.gold = 800;
    state.goods['cursed-socks'].owned = 24;
    state.goods['cursed-socks'].costBasis = state.goods['cursed-socks'].price * 24;
    state.goods['cursed-socks'].supply = 30;

    const status = gsm.getDominationStatus(state, 'cursed-socks');
    expect(status.hasHoardControl).toBe(true);

    const scarcity = gsm.applyArtificialScarcity(state, 'cursed-socks', { forceInvestigation: true });
    expect(scarcity.ok).toBe(true);
    expect(state.cleanRun).toBe(false);
    expect(state.manipulationCount).toBe(1);
    expect(state.legalHeat).toBeGreaterThan(0);
    expect(state.finesPaid).toBeGreaterThan(0);
    expect(state.goods['cursed-socks'].lastReason).toContain('Lower visible supply');

    const beforeOwned = state.goods['cursed-socks'].owned;
    const dump = gsm.dumpGoods(state, 'cursed-socks', 4);
    expect(dump.ok).toBe(true);
    expect(state.goods['cursed-socks'].owned).toBe(beforeOwned - 4);
    expect(state.manipulationCount).toBe(2);
    expect(state.newsLog[0].title).toContain('Dumping');
  });

  test('rivals and crises create late-game pressure beyond normal news', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('rivals-crises');
    state.day = 19;
    state.unlockedGoodIds.push('counterfeit-wizard-hats');
    const sockBefore = state.goods['cursed-socks'].price;

    const rival = gsm.applyRivalMove(state, 'gribnob');
    expect(rival.ok).toBe(true);
    expect(state.rivals.gribnob.pressure).toBeGreaterThan(0);
    expect(state.rivals.gribnob.lastMove).toContain('Rival moves');

    const crisis = gsm.applyCrisis(state, 'great-sock-depression');
    expect(crisis.ok).toBe(true);
    expect(state.crisisCount).toBe(1);
    expect(state.chaosEvents).toBe(1);
    expect(state.goods['cursed-socks'].price).toBeLessThanOrEqual(sockBefore);
    expect(state.newsLog[0].title).toContain('Great Sock Depression');
  });

  test('black market trades unlock risky goods and can trigger fines', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('black-market');
    state.gold = 1000;
    while (state.day < 13) gsm.advanceDay(state, { skipRivals: true, skipStorage: true, skipInterns: true });

    const screams = state.goods['bottled-screams'];
    const result = gsm.buyGood(state, 'bottled-screams', 1, { forcedRisk: 'fine' });

    expect(result.ok).toBe(true);
    expect(result.riskMessage).toContain('fine');
    expect(screams.owned).toBe(1);
    expect(state.blackMarketUsed).toBe(true);
    expect(state.cleanRun).toBe(false);
    expect(state.legalHeat).toBeGreaterThan(0);
    expect(state.finesPaid).toBeGreaterThan(0);
  });

  test('contracts use fixed prices and upgrades alter player capability', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('contract');
    const contract = state.offeredContracts[0];

    expect(gsm.acceptContract(state, contract.id).ok).toBe(true);
    state.goods[contract.goodId].owned = contract.quantity;
    state.goods[contract.goodId].costBasis = state.goods[contract.goodId].price * contract.quantity;
    const goldBefore = state.gold;

    expect(gsm.fulfillContract(state, contract.id).ok).toBe(true);
    expect(state.gold).toBe(goldBefore + contract.offerPrice * contract.quantity);
    expect(state.activeContracts).toHaveLength(0);

    state.gold = 100;
    expect(gsm.buyUpgrade(state, 'bigger-satchel').ok).toBe(true);
    expect(state.capacity).toBe(gsm.CONFIG.startingCapacity + 8);
  });

  test('retirement ledger tracks distinct endgame paths', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('retirement');
    state.day = gsm.CONFIG.maxDays;
    state.gold = gsm.CONFIG.retirement.wealthTarget;
    state.goods['cursed-socks'].owned = 30;
    state.goods['cursed-socks'].supply = 8;
    state.reputation.witches = 100;
    state.chaosEvents = 3;

    const progress = gsm.getRetirementProgress(state);
    expect(progress.find(track => track.id === 'wealth').eligible).toBe(true);
    expect(progress.find(track => track.id === 'monopoly').eligible).toBe(true);
    expect(progress.find(track => track.id === 'reputation').eligible).toBe(true);
    expect(progress.find(track => track.id === 'chaos').eligible).toBe(true);

    const summary = gsm.createRunSummary(state);
    expect(summary.eligibleEndings).toEqual(expect.arrayContaining(['Market Goblin Supreme', 'Sock Emperor']));
    expect(summary.endingName).toBe('Market Goblin Supreme');

    const retirement = gsm.retire(state, 'monopoly');
    expect(retirement.ok).toBe(true);
    expect(state.retired).toBe(true);
    expect(state.summary.endingName).toBe('Sock Emperor');
  });

  test('panic undo restores the previous market day once', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('panic');
    const beforePrice = state.goods['cursed-socks'].price;

    gsm.advanceDay(state, { forcedEventId: 'sock-mandate' });
    expect(state.day).toBe(2);
    expect(state.goods['cursed-socks'].price).not.toBe(beforePrice);

    expect(gsm.usePanicButton(state).ok).toBe(true);
    expect(state.day).toBe(1);
    expect(state.goods['cursed-socks'].price).toBe(beforePrice);
    expect(state.panicUses).toBe(0);
    expect(gsm.usePanicButton(state).ok).toBe(false);
  });

  test('a full thirty day run produces a friendly final report', () => {
    const gsm = loadRuntime();
    const state = gsm.createInitialState('complete-run');
    let guard = 40;

    while (!state.finished && guard > 0) {
      gsm.advanceDay(state);
      guard -= 1;
    }

    expect(guard).toBeGreaterThan(0);
    expect(state.finished).toBe(true);
    expect(state.day).toBe(gsm.CONFIG.maxDays);
    expect(state.summary).toMatchObject({
      finalNetWorth: expect.any(Number),
      profit: expect.any(Number),
      lesson: expect.stringContaining('price')
    });
  });
});
