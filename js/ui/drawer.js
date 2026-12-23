/* Canon F-789SGA — Collapsible Slide Cover Reference Drawer
 * Tabs:
 *   1. Constants (79) — searchable CODATA 2010 table, click to insert into calculator
 *   2. Conversions (172) — all 8 categories & 36 metric symbols
 *   3. Modes & Keys — mode guide + PC keyboard shortcuts
 *   4. Settings — Keystroke Trail, Tactile Click Audio, Zoom scale, Quick Reset
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const CONSTANTS = F789.CONSTANTS;
  const CONVERSIONS = F789.CONVERSIONS;
  const Storage = F789.Storage;

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function init(controller, onUiChange) {
    const toggleBtn = document.getElementById('drawer-toggle');
    const closeBtn = document.getElementById('drawer-close');
    const drawer = document.getElementById('ref-drawer');
    const content = document.getElementById('drawer-content');
    const tabs = drawer.querySelectorAll('.drawer-tab');

    let activeTab = 'constants';
    let searchTerm = '';

    function open() {
      drawer.classList.add('is-open');
      drawer.setAttribute('aria-hidden', 'false');
      renderTab();
    }
    function close() {
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
    }

    toggleBtn.addEventListener('click', () => {
      if (drawer.classList.contains('is-open')) close();
      else open();
    });
    closeBtn.addEventListener('click', close);

    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('is-active'));
        tab.classList.add('is-active');
        activeTab = tab.getAttribute('data-tab');
        renderTab();
      });
    });

    function renderTab() {
      if (activeTab === 'constants') {
        const q = searchTerm.trim().toLowerCase();
        const filtered = CONSTANTS.filter(c =>
          !q ||
          String(c.no).padStart(2, '0').includes(q) ||
          c.sym.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q)
        );
        let rows = '';
        for (const c of filtered) {
          rows += `
            <div class="ref-row" data-cno="${c.no}" title="Click to insert ${esc(c.sym)}">
              <span class="ref-no">${String(c.no).padStart(2, '0')}</span>
              <span class="ref-sym">${esc(c.sym)}</span>
              <span class="ref-name">${esc(c.name)}</span>
              <span class="ref-val">${esc(c.value)}<br><small>${esc(c.unit)}</small></span>
            </div>`;
        }
        content.innerHTML = `
          <input id="const-search" class="drawer-search" type="search" placeholder="Search 79 constants (e.g. g, Planck, 28)..." value="${esc(searchTerm)}">
          <div class="drawer-hint">Click any constant to insert it directly into the calculator.</div>
          <div class="ref-list">${rows || '<div class="drawer-hint">No matching constants.</div>'}</div>`;
        const input = document.getElementById('const-search');
        input.addEventListener('input', () => {
          searchTerm = input.value;
          const curPos = input.selectionStart;
          renderTab();
          const nxt = document.getElementById('const-search');
          if (nxt) { nxt.focus(); nxt.setSelectionRange(curPos, curPos); }
        });
        content.querySelectorAll('[data-cno]').forEach(el => {
          el.addEventListener('click', () => {
            const no = parseInt(el.getAttribute('data-cno'), 10);
            const c = CONSTANTS[no - 1];
            if (c && controller.state.powerOn) {
              controller.state.screen = null;
              controller._ins({ type: 'const', constNo: c.no, label: c.sym, bytes: 2 });
              controller._emit();
            }
          });
        });
        return;
      }

      if (activeTab === 'conversions') {
        let html = `<div class="drawer-hint" style="margin-bottom:10px;">Press <strong>CONVT</strong> on the calculator, use ▲/▼ for category page, ◄/► to highlight unit, and <strong>=</strong> for source then target unit.</div>`;
        for (const cat of CONVERSIONS.CATEGORIES) {
          const pairs = cat.units.length * (cat.units.length - 1);
          html += `<div class="conv-cat"><h4>Page ${cat.page}: ${esc(cat.name)} (${pairs} pairs)</h4><div class="conv-chips">`;
          for (const u of cat.units) {
            html += `<span class="conv-chip"><strong>${esc(u.label)}</strong> — ${esc(u.name)}</span>`;
          }
          html += `</div></div>`;
        }
        content.innerHTML = html;
        return;
      }

      if (activeTab === 'guide') {
        content.innerHTML = `
          <div class="guide-section">
            <h4>Calculation Modes (MODE key)</h4>
            <table class="guide-table">
              <tr><th>Key</th><th>Mode</th><th>Description</th></tr>
              <tr><td>1</td><td>COMP</td><td>Normal scientific, ∫, d/dx, ∑, ∏, LCM, GCD, Mod, Q…r, PFact</td></tr>
              <tr><td>2</td><td>CPLX</td><td>Complex numbers (ENG=<code>i</code>, ∫=<code>∠</code>, Apps: ►r∠θ, Arg, Conjg)</td></tr>
              <tr><td>3</td><td>STAT</td><td>1-Var SD &amp; 7 regressions, FREQ, Normal Distr P/Q/R/t</td></tr>
              <tr><td>4</td><td>BASE</td><td>DEC/HEX/BIN/OCT 32-bit, bitwise logic, ◄Blk paging</td></tr>
              <tr><td>5</td><td>EQN</td><td>2–4 unknown linear, Quad, Cubic, Quartic equations</td></tr>
              <tr><td>6</td><td>TABLE</td><td>f(x) table up to 30 rows</td></tr>
              <tr><td>7</td><td>MATX</td><td>4 matrices up to 4×4 (Det, Trn, Ide, Adj, Inv, Abs)</td></tr>
              <tr><td>8</td><td>VCTR</td><td>4 vectors 2D/3D (Dot, Cross, Abs)</td></tr>
            </table>
          </div>
          <div class="guide-section">
            <h4>PC Keyboard Shortcuts</h4>
            <table class="guide-table">
              <tr><td><kbd>0</kbd>–<kbd>9</kbd> <kbd>.</kbd></td><td>Digits &amp; decimal point</td></tr>
              <tr><td><kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>^</kbd></td><td>Operators &amp; power</td></tr>
              <tr><td><kbd>Enter</kbd> / <kbd>=</kbd></td><td>Evaluate (=)</td></tr>
              <tr><td><kbd>Backspace</kbd></td><td>DEL</td></tr>
              <tr><td><kbd>Esc</kbd> / <kbd>Delete</kbd></td><td>CA (Clear / Off with Shift)</td></tr>
              <tr><td><kbd>Arrows</kbd></td><td>D-pad cursor / Replay / Menu pages</td></tr>
              <tr><td><kbd>s</kbd> / <kbd>a</kbd></td><td>Shift / Alpha latch</td></tr>
              <tr><td><kbd>m</kbd> / <kbd>p</kbd> / <kbd>u</kbd></td><td>MODE / Apps / CONVT</td></tr>
              <tr><td><kbd>f</kbd> / <kbd>r</kbd> / <kbd>g</kbd> / <kbd>n</kbd></td><td>F⇔D / √ / log / ln</td></tr>
              <tr><td><kbd>%</kbd> / <kbd>!</kbd> / <kbd>i</kbd></td><td>% / x! / ENG (i in CPLX)</td></tr>
              <tr><td><kbd>o</kbd></td><td>ON (wake or clear)</td></tr>
            </table>
          </div>`;
        return;
      }

      if (activeTab === 'settings') {
        const ui = controller.state.ui;
        content.innerHTML = `
          <div class="setting-row">
            <div>
              <label for="opt-trail">Keystroke Trail</label>
              <span class="setting-desc">Show recent pressed keys bar at bottom</span>
            </div>
            <input id="opt-trail" type="checkbox" ${ui.showTrail ? 'checked' : ''}>
          </div>
          <div class="setting-row">
            <div>
              <label for="opt-sound">Tactile Click Sound</label>
              <span class="setting-desc">Subtle Web Audio rubber-dome click</span>
            </div>
            <input id="opt-sound" type="checkbox" ${ui.clickSound ? 'checked' : ''}>
          </div>
          <div class="setting-row">
            <div>
              <label for="opt-zoom">Calculator Scale (${Math.round(ui.zoom * 100)}%)</label>
              <span class="setting-desc">Adjust visual hardware size</span>
            </div>
            <input id="opt-zoom" type="range" min="0.75" max="1.35" step="0.05" value="${ui.zoom}">
          </div>
          <div class="setting-row">
            <div>
              <label>LCD Contrast (${controller.state.settings.contrast}/15)</label>
              <span class="setting-desc">Also via Shift → SET-UP → ▼ → 6:◄CONT►</span>
            </div>
            <input id="opt-contrast" type="range" min="1" max="15" step="1" value="${controller.state.settings.contrast}">
          </div>
          <div style="margin-top:18px;">
            <button id="btn-reset-all" class="btn-reset-all" type="button">
              Initialize Calculator (Shift + CLR → 3:All)
            </button>
          </div>`;

        document.getElementById('opt-trail').addEventListener('change', (e) => {
          ui.showTrail = e.target.checked;
          Storage.save(controller.state);
          onUiChange();
        });
        document.getElementById('opt-sound').addEventListener('change', (e) => {
          ui.clickSound = e.target.checked;
          Storage.save(controller.state);
        });
        document.getElementById('opt-zoom').addEventListener('input', (e) => {
          ui.zoom = parseFloat(e.target.value);
          Storage.save(controller.state);
          onUiChange();
          renderTab();
        });
        document.getElementById('opt-contrast').addEventListener('input', (e) => {
          controller.state.settings.contrast = parseInt(e.target.value, 10);
          Storage.save(controller.state);
          controller._emit();
        });
        document.getElementById('btn-reset-all').addEventListener('click', () => {
          Storage.resetAll(controller.state);
          controller._emit();
        });
      }
    }
  }

  const api = { init };
  F789.Drawer = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
