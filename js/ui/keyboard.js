/* Canon F-789SGA — PC Keyboard Bindings
 * Maps digits, operators, navigation, Enter, Backspace, Escape, and quick keys.
 * Ignored when typing inside inputs/textareas (e.g., drawer search box).
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const KEYMAP = F789.KEYMAP;

  function attach(onKey) {
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key;
      // Avoid Shift key alone hijacking normal shifted chars like '(', '+', '*'
      if (k === 'Shift') return;

      const mapped = KEYMAP.KBD_MAP[k] || KEYMAP.KBD_MAP[k.toLowerCase()];
      if (mapped) {
        e.preventDefault();
        const def = KEYMAP.KEYS[mapped];
        onKey(mapped, def ? def.style : 'num');
      }
    });
  }

  const api = { attach };
  F789.Keyboard = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
