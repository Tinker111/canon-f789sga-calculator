/* Canon F-789SGA — Subtle Synthesized Rubber-Dome Tactile Click (Web Audio API)
 * Off by default; toggled in Slide Cover Reference → Settings.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  let audioCtx = null;

  function playClick(style) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      const baseFreq = style === 'eq' ? 420 : (style === 'ca' ? 300 : (style === 'ctrl' ? 520 : 380));
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.022);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.028);
    } catch (e) {
      // Ignore audio errors
    }
  }

  const api = { playClick };
  F789.Audio = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
