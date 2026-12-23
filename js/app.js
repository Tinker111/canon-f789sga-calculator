/* Canon F-789SGA — Application Bootstrap */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};

  function start() {
    const state = F789.State.createState();
    const controller = new F789.Controller(state);

    const lcdScreenEl = document.getElementById('lcd-screen');
    const statusEl = document.getElementById('lcd-status');
    const bodyEl = document.getElementById('lcd-body');
    const keypadEl = document.getElementById('keypad');
    const trailEl = document.getElementById('keystroke-trail');
    const scalerEl = document.getElementById('calc-scaler');

    function applyUiPrefs() {
      const z = state.ui.zoom || 1;
      scalerEl.style.transform = Math.abs(z - 1) > 0.001 ? `scale(${z})` : '';
      trailEl.hidden = !state.ui.showTrail;
      if (state.ui.showTrail) {
        trailEl.innerHTML = state.trail.map(t =>
          `<span class="trail-chip">${t.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</span>`
        ).join('');
        trailEl.scrollLeft = trailEl.scrollWidth;
      }
    }

    function renderAll() {
      F789.LcdRenderer.render(lcdScreenEl, statusEl, bodyEl, state);
      F789.Keypad.updateLatches(keypadEl, state);
      applyUiPrefs();
    }

    function handleKey(keyId, style) {
      if (state.ui.clickSound && F789.Audio) F789.Audio.playClick(style);
      F789.Keypad.flashKey(keypadEl, keyId);
      controller.press(keyId);
    }

    controller.onChange = renderAll;

    F789.Keypad.build(keypadEl, handleKey);
    F789.Keyboard.attach(handleKey);
    F789.Drawer.init(controller, applyUiPrefs);

    // Expose controller on window.F789 for automated debugging / inspection
    F789.app = { state, controller, renderAll };
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
