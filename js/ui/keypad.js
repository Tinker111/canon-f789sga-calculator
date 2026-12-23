/* Canon F-789SGA — Hardware Keypad Builder & Pointer Handler
 * Hydrates all 52 physical keys verbatim from F789.KEYMAP.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const KEYMAP = F789.KEYMAP;

  function makeKeyCell(keyId) {
    const def = KEYMAP.KEYS[keyId];
    const cell = document.createElement('div');
    cell.className = 'key-cell';

    // Silkscreen legend strip above key
    const leg = document.createElement('div');
    const isSingleCenter = (def.shift && !def.alpha && !def.green && !def.cplx && (keyId === 'SHIFT' || keyId === 'APPS' || keyId === 'CONVT' || keyId === 'MODE')) ||
                           (!def.shift && def.alpha && keyId === 'ALPHA');
    leg.className = 'key-legends' + (isSingleCenter ? ' leg-center' : '');
    let legHtml = '';
    if (def.shift) legHtml += `<span class="leg-shift">${def.shift}</span>`;
    if (def.green) legHtml += `<span class="leg-green">${def.green}</span>`;
    if (def.alpha) legHtml += `<span class="leg-alpha">${def.alpha}</span>`;
    if (def.cplx)  legHtml += `<span class="leg-cplx">${def.cplx}</span>`;
    leg.innerHTML = legHtml;
    cell.appendChild(leg);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `calc-btn style-${def.style}`;
    btn.setAttribute('data-key', def.id);
    btn.setAttribute('aria-label', ariaName(def));
    btn.innerHTML = def.label;
    cell.appendChild(btn);
    return cell;
  }

  function ariaName(def) {
    const strip = (s) => (s || '').replace(/<[^>]+>/g, '').trim();
    const parts = [strip(def.label) || strip(def.shift) || strip(def.alpha) || def.id];
    if (def.shift && strip(def.shift) !== parts[0]) parts.push(`Shift: ${strip(def.shift)}`);
    if (def.alpha && strip(def.alpha) !== parts[0]) parts.push(`Alpha: ${strip(def.alpha)}`);
    return parts.join(', ');
  }

  function build(container, onKey) {
    container.innerHTML = '';

    // ---- Upper Section (Shift/Alpha + D-pad + MODE/ON + Apps/CONVT + Row 3) ----
    const upper = document.createElement('div');
    upper.className = 'kp-upper';

    const place = (keyId, col, row) => {
      const c = makeKeyCell(keyId);
      c.style.gridColumn = String(col);
      c.style.gridRow = String(row);
      upper.appendChild(c);
    };

    place('SHIFT', 1, 1);
    place('ALPHA', 2, 1);
    place('MODE',  5, 1);
    place('ON',    6, 1);

    place('APPS',  1, 2);
    place('CONVT', 6, 2);

    place('CALC',  1, 3);
    place('INV',   2, 3);
    place('INT',   5, 3);
    place('ENG',   6, 3);

    // Sculpted circular 4-button D-pad centered in columns 3..4
    const dpadArea = document.createElement('div');
    dpadArea.className = 'dpad-area';
    const ring = document.createElement('div');
    ring.className = 'dpad-ring';
    for (const dir of ['UP', 'LEFT', 'RIGHT', 'DOWN']) {
      const d = KEYMAP.KEYS[dir];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-dpad';
      b.setAttribute('data-key', d.id);
      b.setAttribute('aria-label', dir);
      b.textContent = d.label;
      ring.appendChild(b);
    }
    dpadArea.appendChild(ring);
    upper.appendChild(dpadArea);
    container.appendChild(upper);

    // ---- Scientific 6-col Grid (Rows 4..6) ----
    const sci = document.createElement('div');
    sci.className = 'kp-sci';
    for (let r = 1; r < KEYMAP.SCI_ROWS.length; r++) {
      for (const k of KEYMAP.SCI_ROWS[r]) {
        if (k) sci.appendChild(makeKeyCell(k));
      }
    }
    container.appendChild(sci);

    // ---- Numeric & Operator 5-col Grid (Rows 7..10) ----
    const num = document.createElement('div');
    num.className = 'kp-num';
    for (const row of KEYMAP.NUM_ROWS) {
      for (const k of row) num.appendChild(makeKeyCell(k));
    }
    container.appendChild(num);

    // Wire click/pointer interaction
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-key]');
      if (!btn) return;
      const keyId = btn.getAttribute('data-key');
      const def = KEYMAP.KEYS[keyId];
      onKey(keyId, def ? def.style : 'num');
    });
  }

  function updateLatches(container, state) {
    const sBtn = container.querySelector('[data-key="SHIFT"]');
    const aBtn = container.querySelector('[data-key="ALPHA"]');
    if (sBtn) sBtn.classList.toggle('is-latched', !!state.shift);
    if (aBtn) aBtn.classList.toggle('is-alpha-latched', !!state.alpha);
  }

  function flashKey(container, keyId) {
    const btn = container.querySelector(`[data-key="${keyId}"]`);
    if (!btn) return;
    btn.classList.add('is-pressed');
    setTimeout(() => btn.classList.remove('is-pressed'), 110);
  }

  const api = { build, updateLatches, flashKey };
  F789.Keypad = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
