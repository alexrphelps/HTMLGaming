(function (window, document) {
    'use strict';

    const GSM = window.GoblinStockMarket;

    function formatGold(value) {
        return `${Math.round(value)}g`;
    }

    function formatPercent(value) {
        return `${Math.round(value * 100)}%`;
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function trendLabel(trend) {
        if (trend === 'up') return 'Up';
        if (trend === 'down') return 'Down';
        return 'Steady';
    }

    class GoblinStockMarketApp {
        constructor(doc) {
            this.document = doc;
            this.state = GSM.createInitialState(`run-${Date.now()}`);
            this.elements = {};
        }

        start() {
            this.cacheElements();
            this.bindEvents();
            this.render();
        }

        cacheElements() {
            [
                'day-count',
                'phase-count',
                'gold-count',
                'net-worth-count',
                'capacity-count',
                'heat-count',
                'tutorial-panel',
                'tutorial-title',
                'tutorial-body',
                'tutorial-hint',
                'dismiss-tutorial-btn',
                'goods-list',
                'selected-good-name',
                'selected-good-risk',
                'selected-good-flavor',
                'selected-good-price',
                'selected-good-owned',
                'selected-good-supply',
                'selected-good-demand',
                'selected-good-share',
                'selected-good-reason',
                'price-chart',
                'trade-quantity',
                'buy-btn',
                'sell-btn',
                'trade-preview',
                'action-message',
                'end-day-btn',
                'panic-btn',
                'company-status',
                'dump-quantity',
                'scarcity-btn',
                'dump-btn',
                'market-action-message',
                'upgrade-list',
                'rumor-list',
                'contract-list',
                'retirement-list',
                'retire-btn',
                'rival-list',
                'black-market-list',
                'news-list',
                'end-screen',
                'end-summary',
                'new-run-btn'
            ].forEach(id => {
                this.elements[id] = this.document.getElementById(id);
            });
        }

        bindEvents() {
            this.elements['goods-list'].addEventListener('click', event => {
                const button = event.target.closest('[data-good-id]');
                if (!button) return;
                this.state.selectedGoodId = button.dataset.goodId;
                this.render();
            });

            this.elements['black-market-list'].addEventListener('click', event => {
                const button = event.target.closest('[data-good-id]');
                if (!button) return;
                this.state.selectedGoodId = button.dataset.goodId;
                this.render();
            });

            this.elements['trade-quantity'].addEventListener('input', () => this.renderTradePreview());
            this.elements['buy-btn'].addEventListener('click', () => this.trade('buy'));
            this.elements['sell-btn'].addEventListener('click', () => this.trade('sell'));
            this.elements['end-day-btn'].addEventListener('click', () => {
                const result = GSM.advanceDay(this.state);
                this.flash(result.message || 'The day advances.');
                this.render();
            });
            this.elements['panic-btn'].addEventListener('click', () => {
                const result = GSM.usePanicButton(this.state);
                this.flash(result.message);
                this.render();
            });
            this.elements['retire-btn'].addEventListener('click', () => {
                const result = GSM.retire(this.state);
                this.flash(result.message);
                this.render();
            });
            this.elements['scarcity-btn'].addEventListener('click', () => {
                const result = GSM.applyArtificialScarcity(this.state, this.state.selectedGoodId);
                this.flashMarket(result.message);
                this.render();
            });
            this.elements['dump-btn'].addEventListener('click', () => {
                const result = GSM.dumpGoods(this.state, this.state.selectedGoodId, this.elements['dump-quantity'].value);
                this.flashMarket(result.message);
                this.render();
            });
            this.elements['dismiss-tutorial-btn'].addEventListener('click', () => {
                this.state.tutorialEnabled = false;
                this.render();
            });
            this.elements['new-run-btn'].addEventListener('click', () => {
                this.state = GSM.createInitialState(`run-${Date.now()}`);
                this.flash('New run started.');
                this.flashMarket('');
                this.render();
            });
            this.elements['rumor-list'].addEventListener('change', event => {
                if (event.target.name !== 'rumor') return;
                const result = GSM.chooseRumor(this.state, event.target.value);
                this.flash(result.message);
                this.renderRumors();
            });
            this.elements['contract-list'].addEventListener('click', event => {
                const button = event.target.closest('[data-contract-action]');
                if (!button) return;
                const action = button.dataset.contractAction;
                const contractId = button.dataset.contractId;
                const result = action === 'accept'
                    ? GSM.acceptContract(this.state, contractId)
                    : GSM.fulfillContract(this.state, contractId);
                this.flash(result.message);
                this.render();
            });
            this.elements['upgrade-list'].addEventListener('click', event => {
                const button = event.target.closest('[data-upgrade-id]');
                if (!button) return;
                const result = GSM.buyUpgrade(this.state, button.dataset.upgradeId);
                this.flash(result.message);
                this.render();
            });
        }

        trade(kind) {
            const qty = this.elements['trade-quantity'].value;
            const result = kind === 'buy'
                ? GSM.buyGood(this.state, this.state.selectedGoodId, qty)
                : GSM.sellGood(this.state, this.state.selectedGoodId, qty);
            this.flash(result.message);
            this.render();
        }

        flash(message) {
            this.elements['action-message'].textContent = message || '';
        }

        flashMarket(message) {
            this.elements['market-action-message'].textContent = message || '';
        }

        render() {
            this.renderStats();
            this.renderTutorial();
            this.renderGoods();
            this.renderTradePanel();
            this.renderCompanyActions();
            this.renderRumors();
            this.renderContracts();
            this.renderUpgrades();
            this.renderRetirement();
            this.renderRivals();
            this.renderBlackMarket();
            this.renderNews();
            this.renderEndScreen();
        }

        renderStats() {
            const phase = GSM.getCurrentPhase(this.state);
            this.elements['day-count'].textContent = `${Math.min(this.state.day, this.state.maxDays)} / ${this.state.maxDays}`;
            this.elements['phase-count'].textContent = phase.label;
            this.elements['gold-count'].textContent = formatGold(this.state.gold);
            this.elements['net-worth-count'].textContent = formatGold(GSM.estimateNetWorth(this.state));
            this.elements['capacity-count'].textContent = `${GSM.getInventoryUsed(this.state)} / ${this.state.capacity}`;
            this.elements['heat-count'].textContent = String(this.state.legalHeat);
        }

        renderTutorial() {
            const tutorial = GSM.getTutorial(this.state);
            this.elements['tutorial-panel'].classList.toggle('hidden', !tutorial);
            if (!tutorial) return;
            this.elements['tutorial-title'].textContent = tutorial.title;
            this.elements['tutorial-body'].textContent = tutorial.body;
            this.elements['tutorial-hint'].textContent = tutorial.hint;
        }

        renderGoods() {
            const visibleGoods = GSM.getVisibleGoods(this.state);
            this.elements['goods-list'].innerHTML = visibleGoods.map(def => {
                const good = this.state.goods[def.id];
                const selected = this.state.selectedGoodId === def.id ? ' selected' : '';
                const status = GSM.getDominationStatus(this.state, def.id);
                const advanced = def.blackMarket ? 'Black market' : status.hasHoardControl ? 'Hoard control' : `${status.percent}% share`;
                return `
                    <button class="good-card${selected}" type="button" data-good-id="${escapeHtml(def.id)}">
                        <span class="good-name">${escapeHtml(def.name)}</span>
                        <span class="price-tag">${formatGold(good.price)}</span>
                        <span class="trend ${good.trend}">${trendLabel(good.trend)}</span>
                        <span class="good-meta">Own ${good.owned} | Supply ${good.supply} | Demand ${good.demand} | ${escapeHtml(advanced)}</span>
                        <span class="good-reason">${escapeHtml(good.lastReason)}</span>
                    </button>
                `;
            }).join('');
        }

        renderTradePanel() {
            const def = GSM.getGoodDef(this.state.selectedGoodId);
            const good = this.state.goods[def.id];
            const status = GSM.getDominationStatus(this.state, def.id);
            this.elements['selected-good-name'].textContent = def.name;
            this.elements['selected-good-risk'].textContent = def.risk;
            this.elements['selected-good-flavor'].textContent = def.flavor;
            this.elements['selected-good-price'].textContent = formatGold(good.price);
            this.elements['selected-good-owned'].textContent = String(good.owned);
            this.elements['selected-good-supply'].textContent = String(good.supply);
            this.elements['selected-good-demand'].textContent = String(good.demand);
            this.elements['selected-good-share'].textContent = formatPercent(status.share);
            this.elements['selected-good-reason'].textContent = good.lastReason;
            this.elements['panic-btn'].disabled = this.state.panicUses <= 0 || !this.state.lastSnapshot || this.state.finished;
            this.elements['end-day-btn'].disabled = this.state.finished;
            this.elements['buy-btn'].disabled = this.state.finished;
            this.elements['sell-btn'].disabled = this.state.finished;
            this.drawChart(good, def);
            this.renderTradePreview();
        }

        renderTradePreview() {
            const def = GSM.getGoodDef(this.state.selectedGoodId);
            const good = this.state.goods[def.id];
            const qty = Math.max(1, Math.floor(Number(this.elements['trade-quantity'].value) || 1));
            const buyCost = good.price * qty;
            const sellValue = good.price * Math.min(qty, good.owned);
            this.elements['trade-preview'].textContent = `Buy ${qty} for ${buyCost}g. Sell ${Math.min(qty, good.owned)} for ${sellValue}g.`;
        }

        renderCompanyActions() {
            const def = GSM.getGoodDef(this.state.selectedGoodId);
            const good = this.state.goods[def.id];
            const systems = GSM.getUnlockedSystems(this.state);
            const status = GSM.getDominationStatus(this.state, def.id);
            const phase = GSM.getCurrentPhase(this.state);
            const scarcityReady = systems.domination && status.hasHoardControl && !this.state.finished;
            const dumpReady = systems.dumping && good.owned > 0 && !this.state.finished;

            this.elements['company-status'].textContent = `${phase.label}: ${def.name} share is ${status.percent}%. Own 30% for Hoard Control and 70% for a Monopoly ending.`;
            this.elements['scarcity-btn'].disabled = !scarcityReady;
            this.elements['dump-btn'].disabled = !dumpReady;
        }

        renderRumors() {
            this.elements['rumor-list'].innerHTML = this.state.availableRumors.map(rumor => `
                <label class="rumor-option">
                    <input type="radio" name="rumor" value="${escapeHtml(rumor.id)}" ${this.state.selectedRumorId === rumor.id ? 'checked' : ''}>
                    <span>
                        <span class="meta-label">${escapeHtml(rumor.tag)} | ${rumor.reliability}% reliable${rumor.crisisAdjacent ? ' | Crisis-adjacent' : ''}</span>
                        ${escapeHtml(rumor.text)}
                    </span>
                </label>
            `).join('');
        }

        renderContracts() {
            const offered = this.state.offeredContracts.map(contract => this.contractHtml(contract, 'accept'));
            const active = this.state.activeContracts.map(contract => this.contractHtml(contract, 'fulfill'));
            this.elements['contract-list'].innerHTML = offered.concat(active).join('') || '<p class="empty-line">No contracts today.</p>';
        }

        contractHtml(contract, action) {
            const def = GSM.getGoodDef(contract.goodId);
            const label = action === 'accept' ? 'Accept' : 'Fulfill';
            const disabled = action === 'fulfill' && this.state.goods[contract.goodId].owned < contract.quantity;
            return `
                <div class="contract-item">
                    <strong>${escapeHtml(def.name)} at ${formatGold(contract.offerPrice)} each</strong>
                    <span class="empty-line">${contract.quantity} needed by Day ${contract.dueDay}. A fixed price ignores tomorrow's chaos.</span>
                    <button class="secondary-btn" type="button" data-contract-action="${action}" data-contract-id="${escapeHtml(contract.id)}" ${disabled ? 'disabled' : ''}>${label}</button>
                </div>
            `;
        }

        renderUpgrades() {
            this.elements['upgrade-list'].innerHTML = GSM.CONFIG.upgrades.map(upgrade => {
                const bought = this.state.purchasedUpgrades[upgrade.id];
                const locked = (upgrade.unlockDay || 1) > this.state.day;
                const label = bought ? 'Bought' : locked ? `Day ${upgrade.unlockDay}` : 'Buy Upgrade';
                return `
                    <div class="upgrade-item">
                        <strong>${escapeHtml(upgrade.name)} | ${formatGold(upgrade.cost)}</strong>
                        <span class="empty-line">${escapeHtml(upgrade.effect)}</span>
                        <button class="secondary-btn" type="button" data-upgrade-id="${escapeHtml(upgrade.id)}" ${bought || locked || this.state.finished ? 'disabled' : ''}>${label}</button>
                    </div>
                `;
            }).join('');
        }

        renderRetirement() {
            const tracks = GSM.getRetirementProgress(this.state);
            const canRetire = tracks.some(track => track.eligible) || this.state.day >= this.state.maxDays;
            this.elements['retirement-list'].innerHTML = tracks.map(track => `
                <div class="ledger-item">
                    <strong>${escapeHtml(track.label)}${track.eligible ? ' Ready' : ''}</strong>
                    <span class="empty-line">${escapeHtml(track.detail)}</span>
                    <div class="progress-track">
                        <div class="progress-fill${track.eligible ? ' complete' : ''}" style="width: ${Math.round(track.progress * 100)}%"></div>
                    </div>
                    <span class="compact-row">Ending: ${escapeHtml(track.ending)}</span>
                </div>
            `).join('');
            this.elements['retire-btn'].disabled = !canRetire || this.state.finished;
            this.elements['retire-btn'].textContent = canRetire ? 'Retire Now' : 'No Ending Ready';
        }

        renderRivals() {
            const systems = GSM.getUnlockedSystems(this.state);
            if (!systems.rivals) {
                this.elements['rival-list'].innerHTML = '<p class="empty-line">Rivals unlock on Day 9, once your stall becomes annoying.</p>';
                return;
            }

            this.elements['rival-list'].innerHTML = GSM.CONFIG.rivals.map(rival => {
                const state = this.state.rivals[rival.id];
                return `
                    <div class="rival-item">
                        <strong>${escapeHtml(rival.name)}</strong>
                        <span class="empty-line">${escapeHtml(rival.style)}</span>
                        <span class="compact-row">Mood: ${escapeHtml(state.mood)} | Pressure: ${state.pressure}</span>
                        <span class="empty-line">${escapeHtml(state.lastMove)}</span>
                    </div>
                `;
            }).join('');
        }

        renderBlackMarket() {
            const systems = GSM.getUnlockedSystems(this.state);
            const blackGoods = GSM.CONFIG.goods.filter(good => good.blackMarket);
            if (!systems.blackMarket) {
                this.elements['black-market-list'].innerHTML = '<p class="empty-line">Forbidden stalls unlock on Day 13. Clean Victory requires ignoring them.</p>';
                return;
            }

            this.elements['black-market-list'].innerHTML = blackGoods.map(def => {
                const unlocked = this.state.unlockedGoodIds.includes(def.id);
                const good = this.state.goods[def.id];
                const body = unlocked
                    ? `${formatGold(good.price)} | Own ${good.owned} | Legal heat risk`
                    : `Unlocks Day ${def.unlockDay}`;
                return `
                    <button class="black-market-item" type="button" data-good-id="${escapeHtml(def.id)}" ${unlocked ? '' : 'disabled'}>
                        <strong>${escapeHtml(def.name)}</strong>
                        <span class="empty-line">${escapeHtml(def.flavor)}</span>
                        <span class="compact-row">${escapeHtml(body)}</span>
                    </button>
                `;
            }).join('');
        }

        renderNews() {
            this.elements['news-list'].innerHTML = this.state.newsLog.map(item => `
                <li>
                    <span class="news-title">Day ${item.day}: ${escapeHtml(item.title)}</span>
                    <span class="news-body">${escapeHtml(item.body)}</span>
                </li>
            `).join('');
        }

        renderEndScreen() {
            this.elements['end-screen'].classList.toggle('hidden', !this.state.finished);
            if (!this.state.finished) return;
            const summary = this.state.summary || GSM.createRunSummary(this.state);
            const endings = summary.eligibleEndings.length ? summary.eligibleEndings.join(', ') : 'No special endings unlocked';
            this.elements['end-summary'].innerHTML = `
                <p>${escapeHtml(summary.lesson)}</p>
                <div class="summary-grid">
                    <div><span class="meta-label">Ending</span><strong>${escapeHtml(summary.endingName)}</strong></div>
                    <div><span class="meta-label">Final Net Worth</span><strong>${formatGold(summary.finalNetWorth)}</strong></div>
                    <div><span class="meta-label">Profit</span><strong>${formatGold(summary.profit)}</strong></div>
                    <div><span class="meta-label">Best Trade</span><strong>${escapeHtml(summary.bestTrade)}</strong></div>
                    <div><span class="meta-label">Riskiest Hoard</span><strong>${escapeHtml(summary.riskiestHoard)}</strong></div>
                    <div><span class="meta-label">Eligible Endings</span><strong>${escapeHtml(endings)}</strong></div>
                </div>
                <p class="empty-line">${escapeHtml(summary.endingDetail)}</p>
            `;
        }

        drawChart(good, def) {
            const canvas = this.elements['price-chart'];
            const ctx = canvas.getContext('2d');
            const width = Math.max(320, canvas.clientWidth || canvas.width);
            const height = Math.max(150, canvas.clientHeight || canvas.height);
            const pixelRatio = window.devicePixelRatio || 1;
            canvas.width = Math.floor(width * pixelRatio);
            canvas.height = Math.floor(height * pixelRatio);
            ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = '#111614';
            ctx.fillRect(0, 0, width, height);
            ctx.strokeStyle = 'rgba(244, 239, 227, 0.12)';
            ctx.lineWidth = 1;
            for (let i = 1; i < 4; i++) {
                const y = (height / 4) * i;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
            }

            const history = good.history.length > 1 ? good.history : [def.basePrice, good.price];
            const max = Math.max(...history, def.basePrice + 2);
            const min = Math.min(...history, Math.max(1, def.basePrice - 2));
            const range = Math.max(1, max - min);
            ctx.strokeStyle = good.trend === 'down' ? '#d55c6f' : '#79c36a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            history.forEach((price, index) => {
                const x = history.length === 1 ? width / 2 : 16 + (index / (history.length - 1)) * (width - 32);
                const y = height - 18 - ((price - min) / range) * (height - 42);
                if (index === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();

            ctx.fillStyle = '#f4efe3';
            ctx.font = '12px Segoe UI, Arial, sans-serif';
            ctx.fillText(`${def.name} price history`, 14, 20);
            ctx.fillStyle = '#e1b84a';
            ctx.fillText(`${formatGold(good.price)} now`, 14, height - 12);
        }
    }

    GSM.GoblinStockMarketApp = GoblinStockMarketApp;
})(window, document);
