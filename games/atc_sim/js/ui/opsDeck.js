(function initAtcSimOpsDeck(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Watch Supervisor & Facility Manager Ops Deck UI panel (`#ops-deck-panel`).
  // Renders live NPC staffing, fatigue & workload bars, position combine/split buttons,
  // Plug-In rescue toggles, and TMI controls (Ground Stop / Miles-in-Trail).

  function createOpsDeck(doc, game) {
    const elements = {
      panel: doc.getElementById('ops-deck-panel'),
      toggleBtn: doc.getElementById('ops-deck-btn'),
      positions: doc.getElementById('ops-positions-list'),
      staff: doc.getElementById('ops-staff-list'),
      tmiStatus: doc.getElementById('ops-tmi-status')
    };

    let open = false;

    function isAvailable() {
      return !!(game.supervisor && game.supervisor.active);
    }

    function setOpen(next) {
      open = !!next && isAvailable();
      if (elements.panel) elements.panel.hidden = !open;
      if (open) render();
      return open;
    }

    function toggle() {
      return setOpen(!open);
    }

    function render() {
      const available = isAvailable();
      if (elements.toggleBtn) elements.toggleBtn.hidden = !available;
      if (!available || !elements.panel) return;
      if (!open) return;

      const sup = game.supervisor;

      if (elements.positions) {
        elements.positions.innerHTML = '';
        sup.positions.forEach(pos => {
          const card = doc.createElement('div');
          card.className = 'ops-pos-card' + (pos.overloaded ? ' is-overload' : '') + (pos.combinedInto ? ' is-combined' : '');

          const title = doc.createElement('div');
          title.className = 'ops-pos-title';
          const member = sup.controllerAt(pos.id);
          title.textContent = pos.label + (pos.combinedInto
            ? (' (Combined -> ' + pos.combinedInto + ')')
            : (pos.pluggedIn ? ' [YOU PLUGGED IN]' : (' · ' + (member ? member.name : 'Unstaffed'))));
          card.appendChild(title);

          if (!pos.combinedInto) {
            const meta = doc.createElement('div');
            meta.className = 'ops-pos-meta';
            meta.textContent = 'Workload ' + pos.workload + '%'
              + (member ? (' · Fatigue ' + Math.round(member.fatigue) + '%') : '');
            card.appendChild(meta);
          }

          const actions = doc.createElement('div');
          actions.className = 'ops-pos-actions';

          if (pos.combinedInto) {
            const splitBtn = doc.createElement('button');
            splitBtn.type = 'button';
            splitBtn.className = 'chrome-btn';
            splitBtn.setAttribute('data-ops-action', 'split');
            splitBtn.setAttribute('data-pos', pos.id);
            splitBtn.textContent = 'Split Position';
            actions.appendChild(splitBtn);
          } else {
            const plugBtn = doc.createElement('button');
            plugBtn.type = 'button';
            plugBtn.className = 'chrome-btn';
            plugBtn.setAttribute('data-ops-action', 'plugin');
            plugBtn.setAttribute('data-pos', pos.id);
            plugBtn.textContent = pos.pluggedIn ? 'Delegate to NPC' : 'Plug In';
            actions.appendChild(plugBtn);

            const reliefBtn = doc.createElement('button');
            reliefBtn.type = 'button';
            reliefBtn.className = 'chrome-btn';
            reliefBtn.setAttribute('data-ops-action', 'relief');
            reliefBtn.setAttribute('data-pos', pos.id);
            reliefBtn.textContent = 'Rotate Relief';
            actions.appendChild(reliefBtn);

            if (pos.id !== 'local') {
              const combBtn = doc.createElement('button');
              combBtn.type = 'button';
              combBtn.className = 'chrome-btn';
              combBtn.setAttribute('data-ops-action', 'combine');
              combBtn.setAttribute('data-pos', pos.id);
              combBtn.textContent = 'Combine -> Local';
              actions.appendChild(combBtn);
            }
          }

          card.appendChild(actions);
          elements.positions.appendChild(card);
        });
      }

      if (elements.staff) {
        elements.staff.innerHTML = '';
        sup.staff.forEach(member => {
          const item = doc.createElement('div');
          item.className = 'ops-staff-row';
          item.textContent = member.name + ' · Skill ' + Math.round(member.skill * 100)
            + '% · Fatigue ' + Math.round(member.fatigue) + '% · '
            + (member.status === 'working' ? ('On ' + member.position) : 'On Break');
          elements.staff.appendChild(item);
        });
      }

      if (elements.tmiStatus) {
        elements.tmiStatus.textContent = sup.tmiActive
          ? ('Active TMI: ' + (sup.tmiActive.kind === 'groundStop' ? 'Ground Stop' : 'Miles-in-Trail')
            + ' (' + Math.ceil(sup.tmiActive.until - game.world.simTime) + 's left)')
          : 'No active Traffic Management Initiatives.';
      }
    }

    function handleAction(action, posId) {
      if (!isAvailable()) return;
      const sup = game.supervisor;
      let res = { ok: false, error: 'Unknown ops action' };
      if (action === 'plugin') res = sup.togglePlugIn(posId);
      else if (action === 'relief') res = sup.rotateRelief(posId);
      else if (action === 'combine') res = sup.combinePositions(posId, 'local');
      else if (action === 'split') res = sup.splitPosition(posId);
      else if (action === 'groundStop') res = sup.issueTmi('groundStop', 45);
      else if (action === 'mit') res = sup.issueTmi('mit', 20);

      if (!res.ok && res.error) game.hud.toast(res.error, 'error');
      render();
    }

    return { elements, isAvailable, setOpen, toggle, render, handleAction, get open() { return open; } };
  }

  AtcSim.OpsDeck = { create: createOpsDeck };
})(typeof window !== 'undefined' ? window : globalThis);
