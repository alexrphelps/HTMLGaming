(function initRingfallUi(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function buildLobby(doc, onStart) {
    const slotsContainer = doc.getElementById('lobby-slots');
    slotsContainer.innerHTML = '';
    const slots = CFG.PLAYER_NAMES.map((name, i) => ({
      active: true,
      type: i === 0 ? 'human' : 'ai',
      name
    }));

    slots.forEach((slot, i) => {
      const row = el('div', 'lobby-slot');
      row.style.setProperty('--slot-color', CFG.PLAYER_COLORS[i]);

      const activeToggle = el('input');
      activeToggle.type = 'checkbox';
      activeToggle.checked = slot.active;
      activeToggle.disabled = i < 2; // first two slots always active (min players)
      activeToggle.addEventListener('change', () => {
        slot.active = activeToggle.checked;
        row.classList.toggle('inactive', !slot.active);
      });

      const nameInput = el('input', 'lobby-name-input');
      nameInput.type = 'text';
      nameInput.value = slot.name;
      nameInput.maxLength = 16;
      nameInput.addEventListener('input', () => {
        slot.name = nameInput.value.trim() || CFG.PLAYER_NAMES[i];
      });

      const typeSelect = el('select', 'lobby-type-select');
      ['human', 'ai'].forEach((type) => {
        const opt = el('option', null, type === 'human' ? 'Human' : 'AI');
        opt.value = type;
        if (type === slot.type) opt.selected = true;
        typeSelect.appendChild(opt);
      });
      typeSelect.addEventListener('change', () => {
        slot.type = typeSelect.value;
      });

      const swatch = el('span', 'lobby-swatch');
      row.appendChild(swatch);
      row.appendChild(nameInput);
      row.appendChild(typeSelect);
      row.appendChild(activeToggle);
      slotsContainer.appendChild(row);
    });

    doc.getElementById('start-match-btn').onclick = () => {
      const activeSlots = slots.filter((s) => s.active);
      if (activeSlots.length < CFG.MIN_PLAYERS) {
        showToast(doc, `Need at least ${CFG.MIN_PLAYERS} active players.`);
        return;
      }
      onStart(activeSlots.map((s) => ({ name: s.name, isAI: s.type === 'ai' })));
    };
  }

  function showToast(doc, message) {
    const toast = doc.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('visible');
    setTimeout(() => toast.classList.remove('visible'), 2200);
  }

  function showChoiceModal(doc, promptText, options) {
    return new Promise((resolve) => {
      const overlay = doc.getElementById('modal-overlay');
      const promptEl = doc.getElementById('modal-prompt');
      const optionsEl = doc.getElementById('modal-options');
      promptEl.textContent = promptText;
      optionsEl.innerHTML = '';

      options.forEach((opt) => {
        const btn = el('button', 'modal-option-btn');
        const title = el('div', 'modal-option-title', opt.label);
        btn.appendChild(title);
        if (opt.description) {
          btn.appendChild(el('div', 'modal-option-desc', opt.description));
        }
        btn.addEventListener('click', () => {
          overlay.classList.remove('visible');
          resolve(opt.id);
        });
        optionsEl.appendChild(btn);
      });

      overlay.classList.add('visible');
    });
  }

  function heartsMarkup(player) {
    let out = '';
    for (let i = 0; i < player.maxLives; i++) {
      out += i < player.lives ? '❤' : '<span class="heart-empty">♡</span>';
    }
    return out;
  }

  function renderHud(doc, match) {
    const hudBar = doc.getElementById('hud-bar');
    hudBar.innerHTML = '';
    match.players.forEach((player) => {
      const card = el('div', 'player-card');
      card.style.setProperty('--player-color', player.color);
      if (player.lives <= 0) card.classList.add('defeated');
      if (match.status === 'playing' && Ringfall.State.getCurrentPlayer(match).id === player.id) {
        card.classList.add('active-turn');
      }

      const nameRow = el('div', 'player-name-row');
      nameRow.appendChild(el('span', 'player-dot'));
      nameRow.appendChild(el('span', 'player-name', `${player.name}${player.isAI ? ' (AI)' : ''}`));

      const hearts = el('div', 'player-hearts');
      hearts.innerHTML = heartsMarkup(player);

      const badges = el('div', 'player-badges');
      if (player.shields > 0) badges.appendChild(el('span', 'badge', `🛡×${player.shields}`));
      if (player.rerollTokens > 0) badges.appendChild(el('span', 'badge', `🎲×${player.rerollTokens}`));
      if (player.curseTurns > 0) badges.appendChild(el('span', 'badge badge-curse', `💀${player.curseTurns}`));

      const items = el('div', 'player-items');
      player.items.forEach((itemId) => {
        const item = Ringfall.Items.byId(itemId);
        items.appendChild(el('span', 'item-chip', `${item.icon} ${item.name}`));
      });

      card.appendChild(nameRow);
      card.appendChild(hearts);
      card.appendChild(badges);
      card.appendChild(items);
      hudBar.appendChild(card);
    });
  }

  function renderLog(doc, match) {
    const logEl = doc.getElementById('log-panel');
    logEl.innerHTML = match.log.map((line) => `<div class="log-line">${line}</div>`).join('');
    logEl.scrollTop = logEl.scrollHeight;
  }

  function showGameOver(doc, match, onRestart) {
    const overlay = doc.getElementById('gameover-overlay');
    const title = doc.getElementById('gameover-title');
    const winner = match.players.find((p) => p.id === match.winnerId);
    title.textContent = winner ? `${winner.name} survives the Ring!` : 'No one survives...';
    overlay.classList.add('visible');
    doc.getElementById('restart-btn').onclick = () => {
      overlay.classList.remove('visible');
      onRestart();
    };
  }

  Ringfall.Ui = { buildLobby, showChoiceModal, renderHud, renderLog, showGameOver, showToast };
})(typeof window !== 'undefined' ? window : globalThis);
