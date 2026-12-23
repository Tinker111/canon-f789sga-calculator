/* Canon F-789SGA — Authentic Hybrid Dot-Matrix LCD Renderer
 * Updates all 19 status indicators, contrast CSS variable, 2D Maths expression tree,
 * Line mode, menus, C-VALUE (79), CONVT (172), data grids (STAT/MATX/VCTR/EQN/TABLE),
 * CALC/SOLVE prompts, Contrast adjustment bar, and Error screens.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec;
  const Formatter = F789.Formatter;
  const State = F789.State;
  const Menus = F789.Menus;
  const CONSTANTS = F789.CONSTANTS;
  const CONVERSIONS = F789.CONVERSIONS;
  const BaseNMode = F789.BaseNMode;
  const ExprUtil = F789.ExprUtil;

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function updateIndicators(statusEl, state) {
    const sc = state.screen;
    const io = State.effectiveIoMode(state);
    const active = {
      S: state.shift,
      A: state.alpha,
      M: State.hasNonZeroM(state),
      STO: state.stoPending,
      RCL: state.rclPending,
      STAT: state.mode === 'STAT',
      CPLX: state.mode === 'CPLX',
      MATX: state.mode === 'MATX',
      VCTR: state.mode === 'VCTR',
      EQN: state.mode === 'EQN',
      D: state.settings.angleUnit === 'DEG',
      R: state.settings.angleUnit === 'RAD',
      G: state.settings.angleUnit === 'GRA',
      FIX: state.settings.numFmt === 'FIX',
      SCI: state.settings.numFmt === 'SCI',
      LINE: io === 'LINE',
      UP: false,
      DOWN: false,
      DISP: !!(state.multiResults && state.multiIndex < state.multiResults.length - 1)
    };

    // Context arrows ▲ / ▼
    if (sc) {
      if (['SETUP','APPS'].includes(sc.type)) {
        const menu = sc.type === 'SETUP' ? Menus.SETUP_MENU : Menus.getAppsMenu(state);
        if (menu.pages.length > 1) {
          active.DOWN = sc.page < menu.pages.length - 1;
          active.UP = sc.page > 0;
        }
      } else if (sc.type === 'CVALUE') {
        active.UP = sc.page > 0;
        active.DOWN = sc.page < Math.ceil(CONSTANTS.length / 5) - 1;
      } else if (sc.type === 'CONVT') {
        active.UP = sc.page > 0;
        active.DOWN = sc.page < CONVERSIONS.CATEGORIES.length - 1;
      } else if (sc.type === 'EQN_RESULT') {
        active.UP = state.eqn.idx > 0;
        active.DOWN = state.eqn.idx < state.eqn.solutions.length - 1;
      } else if (sc.type === 'TABLE_RESULT') {
        active.UP = state.table.cursor > 0;
        active.DOWN = state.table.cursor < state.table.rows.length - 1;
      }
    } else if (state.replay && state.replay.length > 0 && state.mode === 'COMP') {
      active.UP = true;
      active.DOWN = state.replayIdx >= 0 && state.replayIdx < state.replay.length - 1;
    }

    const nodes = statusEl.querySelectorAll('.ind');
    for (const el of nodes) {
      const key = el.getAttribute('data-ind');
      el.classList.toggle('is-on', !!active[key]);
    }
  }

  // ---- Recursive 2D Maths / Line Expression Tree HTML Builder ----
  function renderExprTree(tree, showCursor, state) {
    const overwrite = State.effectiveIoMode(state) === 'LINE' && !state.insertMode;
    const lowMem = tree.isLowMemory();
    const cursorHtml = `<span class="lcd-cursor${overwrite ? ' is-overwrite' : ''}${lowMem ? ' is-lowmem' : ''}"></span>`;

    // Resolve active target sequence & cursor index
    const frames = tree._resolveFrames();
    const activeFrame = frames[frames.length - 1];
    const activeSeq = activeFrame.seq;
    const activeIdx = tree.index;

    function renderSeq(seq, isSlot) {
      let html = '';
      const isHere = showCursor && seq === activeSeq;
      if (seq.length === 0) {
        if (isHere) return `<span class="m-empty is-focused">${cursorHtml}</span>`;
        if (isSlot) return `<span class="m-empty"></span>`;
        return '';
      }
      for (let i = 0; i < seq.length; i++) {
        if (isHere && i === activeIdx) html += cursorHtml;
        html += renderNode(seq[i]);
      }
      if (isHere && activeIdx >= seq.length) html += cursorHtml;
      return html;
    }

    function renderNode(n) {
      if (!ExprUtil.isTemplate(n)) {
        if (n.type === 'linFrac') return '⌟';
        if (n.type === 'exp') return '×10^';
        if (n.type === 'neg') return '−';
        if (n.type === 'op') {
          if (n.value === '-') return '−';
          if (n.value === 'nPr') return 'P';
          if (n.value === 'nCr') return 'C';
          return esc(n.label || n.value);
        }
        return esc(n.label !== undefined ? n.label : n.value);
      }
      switch (n.type) {
        case 'frac':
          return `<span class="m-frac"><span class="m-num">${renderSeq(n.num, true)}</span><span class="m-den">${renderSeq(n.den, true)}</span></span>`;
        case 'mixedFrac':
          return `<span class="m-mixed"><span class="m-seq">${renderSeq(n.whole, true)}</span><span class="m-frac"><span class="m-num">${renderSeq(n.num, true)}</span><span class="m-den">${renderSeq(n.den, true)}</span></span></span>`;
        case 'sqrt':
          return `<span class="m-sqrt"><span class="m-rad-sign">√</span><span class="m-rad-body">${renderSeq(n.body, true)}</span></span>`;
        case 'cbrt':
          return `<span class="m-sqrt"><span class="m-rad-index">3</span><span class="m-rad-sign">√</span><span class="m-rad-body">${renderSeq(n.body, true)}</span></span>`;
        case 'nthRoot':
          return `<span class="m-sqrt"><span class="m-rad-index">${renderSeq(n.index, true)}</span><span class="m-rad-sign">√</span><span class="m-rad-body">${renderSeq(n.body, true)}</span></span>`;
        case 'pow':
          return `<span class="m-pow">${renderSeq(n.exp, true)}</span>`;
        case 'logBase':
          return `<span class="m-logbase">log<span class="m-log-sub">${renderSeq(n.base, true)}</span>(${renderSeq(n.arg, true)})</span>`;
        case 'abs':
          return `<span class="m-abs"><span class="m-abs-bar"></span><span class="m-abs-body">${renderSeq(n.body, true)}</span><span class="m-abs-bar"></span></span>`;
        case 'integral':
          return `<span class="m-integral"><span class="m-int-sym">∫</span><span class="m-int-limits"><span class="m-lim-hi">${renderSeq(n.upper, true)}</span><span class="m-lim-lo">${renderSeq(n.lower, true)}</span></span><span class="m-seq">${renderSeq(n.expr, true)}</span><span class="m-dx">dx</span></span>`;
        case 'deriv':
          return `<span class="m-deriv"><span class="m-frac"><span class="m-num">d</span><span class="m-den">dx</span></span>(${renderSeq(n.expr, true)})<span class="m-deriv-bar">x=${renderSeq(n.point, true)}</span></span>`;
        case 'sum':
          return `<span class="m-bigop"><span class="m-bigop-stack"><span class="m-bigop-lim">${renderSeq(n.upper, true)}</span><span class="m-bigop-sym">∑</span><span class="m-bigop-lim">x=${renderSeq(n.lower, true)}</span></span>(${renderSeq(n.expr, true)})</span>`;
        case 'prod':
          return `<span class="m-bigop"><span class="m-bigop-stack"><span class="m-bigop-lim">${renderSeq(n.upper, true)}</span><span class="m-bigop-sym">∏</span><span class="m-bigop-lim">x=${renderSeq(n.lower, true)}</span></span>(${renderSeq(n.expr, true)})</span>`;
        default:
          return '';
      }
    }

    return renderSeq(tree.root, false);
  }

  function hasTallNode(seq) {
    for (const n of seq) {
      if (['integral','sum','prod','frac','mixedFrac','deriv'].includes(n.type)) return true;
      for (const s of ExprUtil.slotOrder(n)) {
        if (hasTallNode(n[s])) return true;
      }
    }
    return false;
  }

  function renderMenu(menu, page, title) {
    const items = (menu.pages && menu.pages[page]) || [];
    const cls = menu.singleCol ? 'lcd-menu is-single-col' : 'lcd-menu';
    let html = '';
    if (title || menu.title) {
      html += `<div class="lcd-menu-title">${esc(title || menu.title)}</div>`;
    }
    html += `<div class="${cls}">`;
    for (const it of items) {
      html += `<div class="lcd-menu-item">${esc(it.key)}:${esc(it.label)}</div>`;
    }
    html += `</div>`;
    return html;
  }

  function fmtCell(val) {
    if (!val) return '0';
    const d = val instanceof Dec ? val : Dec.from(val);
    if (d.isZero()) return '0';
    const s = d.roundToSig(6).toPlainString(6);
    return s.length > 7 ? d.toSciString(4) : s;
  }

  // ---- Main Render ----
  function render(lcdScreenEl, statusEl, bodyEl, state) {
    // Contrast level 1..15 -> strong crisp default 0.94 at 8/15 (range 0.40..1.00)
    const c = state.settings.contrast;
    const contrastOpacity = c <= 8
      ? 0.40 + ((c - 1) / 7) * 0.54
      : 0.94 + ((c - 8) / 7) * 0.06;
    lcdScreenEl.style.setProperty('--lcd-opacity', contrastOpacity.toFixed(2));
    lcdScreenEl.classList.toggle('is-off', !state.powerOn);

    if (!state.powerOn) {
      bodyEl.innerHTML = '';
      return;
    }

    updateIndicators(statusEl, state);
    const sc = state.screen;
    const io = State.effectiveIoMode(state);

    // ---- Modal Screens ----
    if (sc) {
      if (sc.type === 'ERROR') {
        bodyEl.innerHTML = `
          <div class="lcd-error">
            <div class="lcd-error-title">${esc(sc.errorType)}</div>
            <div class="lcd-error-hints">[CA]  : Cancel<br>[◄][►] : Goto</div>
          </div>`;
        return;
      }

      if (sc.type === 'MODE') { bodyEl.innerHTML = renderMenu(Menus.MODE_MENU, sc.page); return; }
      if (sc.type === 'SETUP') { bodyEl.innerHTML = renderMenu(Menus.SETUP_MENU, sc.page); return; }
      if (sc.type === 'APPS') { bodyEl.innerHTML = renderMenu(Menus.getAppsMenu(state), sc.page); return; }
      if (sc.type === 'HYP') { bodyEl.innerHTML = renderMenu(Menus.HYP_MENU, sc.page); return; }
      if (sc.type === 'DRG') { bodyEl.innerHTML = renderMenu(Menus.DRG_MENU, sc.page); return; }
      if (sc.type === 'CLR') { bodyEl.innerHTML = renderMenu(Menus.CLR_MENU, sc.page); return; }
      if (sc.type === 'STAT_TYPE') { bodyEl.innerHTML = renderMenu(Menus.STAT_TYPE_MENU, sc.page); return; }
      if (sc.type === 'STAT_SUB') { bodyEl.innerHTML = renderMenu(Menus.getStatSubMenu(sc.sub, state.stat), sc.page); return; }

      if (sc.type === 'SETUP_SUB') {
        let html = '';
        if (sc.sub === 'FIX')  html = `<div class="lcd-prompt"><div class="lcd-prompt-label">Fix 0 ~ 9?</div><div class="lcd-prompt-sub">Select decimal places</div></div>`;
        if (sc.sub === 'SCI')  html = `<div class="lcd-prompt"><div class="lcd-prompt-label">Sci 0 ~ 9?</div><div class="lcd-prompt-sub">Select sig. digits (0=10)</div></div>`;
        if (sc.sub === 'NORM') html = `<div class="lcd-prompt"><div class="lcd-prompt-label">Norm 1 ~ 2?</div><div class="lcd-prompt-sub">1: &lt;10⁻²   2: &lt;10⁻⁹</div></div>`;
        if (sc.sub === 'CPLX') html = `<div class="lcd-menu"><div class="lcd-menu-item">1:a+bi</div><div class="lcd-menu-item">2:r∠θ</div></div>`;
        if (sc.sub === 'STAT') html = `<div class="lcd-menu-title">Frequency?</div><div class="lcd-menu"><div class="lcd-menu-item">1:ON</div><div class="lcd-menu-item">2:OFF</div></div>`;
        if (sc.sub === 'DISP') html = `<div class="lcd-menu"><div class="lcd-menu-item">1:Dot</div><div class="lcd-menu-item">2:Comma</div></div>`;
        bodyEl.innerHTML = html;
        return;
      }

      if (sc.type === 'CONTRAST') {
        let segs = '';
        for (let i = 1; i <= 15; i++) {
          segs += `<span class="lcd-contrast-seg${i <= state.settings.contrast ? ' is-filled' : ''}"></span>`;
        }
        bodyEl.innerHTML = `
          <div class="lcd-contrast">
            <div class="lcd-contrast-title">CONTRAST</div>
            <div class="lcd-contrast-row">
              <div>LIGHT<br>[◄]</div>
              <div>${state.settings.contrast}/15</div>
              <div>DARK<br>[►]</div>
            </div>
            <div class="lcd-contrast-bar">${segs}</div>
          </div>`;
        return;
      }

      if (sc.type === 'CLR_CONFIRM') {
        const lbl = sc.target === 'SETUP' ? 'Reset SetUp?' : (sc.target === 'MCL' ? 'Memory Clear?' : 'Reset All?');
        bodyEl.innerHTML = `
          <div class="lcd-prompt">
            <div class="lcd-prompt-label">${esc(lbl)}</div>
            <div class="lcd-prompt-sub">[=]  : Yes<br>[CA] : Cancel</div>
          </div>`;
        return;
      }

      if (sc.type === 'CVALUE') {
        const perPage = 5;
        const start = sc.page * perPage;
        const slice = CONSTANTS.slice(start, start + perPage);
        const curConst = (sc.numActive && sc.numBuf && CONSTANTS[parseInt(sc.numBuf, 10) - 1]) || slice[sc.cursor] || CONSTANTS[0];
        const numLabel = sc.numActive ? sc.numBuf.padStart(2, '0') : String(curConst.no).padStart(2, '0');
        let grid = '';
        slice.forEach((c, idx) => {
          const isCur = idx === sc.cursor;
          grid += `<span class="lcd-sel-unit${isCur ? ' is-cur' : ''}">${esc(c.sym)}</span>`;
        });
        bodyEl.innerHTML = `
          <div class="lcd-selector">
            <div class="lcd-sel-head"><span>Input 1-79</span><span class="lcd-sel-num">${esc(numLabel)}</span></div>
            <div class="lcd-sel-grid">${grid}</div>
            <div class="lcd-sel-foot">${esc(curConst.value)} ${esc(curConst.unit)}</div>
          </div>`;
        return;
      }

      if (sc.type === 'CONVT') {
        const cat = CONVERSIONS.CATEGORIES[sc.page];
        let grid = '';
        cat.units.forEach((u, idx) => {
          grid += `<span class="lcd-sel-unit${idx === sc.cursor ? ' is-cur' : ''}">${esc(u.label)}</span>`;
        });
        const foot = sc.fromUnit
          ? `From: ${sc.fromUnit.label} → ${cat.units[sc.cursor].label}`
          : `${cat.units[sc.cursor].name}`;
        bodyEl.innerHTML = `
          <div class="lcd-selector">
            <div class="lcd-sel-head"><span>Unit (${esc(cat.name)})</span><span>${sc.page + 1}/8</span></div>
            <div class="lcd-sel-grid">${grid}</div>
            <div class="lcd-sel-foot">${esc(foot)}</div>
          </div>`;
        return;
      }

      if (sc.type === 'STAT_DATA') {
        const st = state.stat;
        const showY = st.is2Var;
        const showF = state.settings.statFreq;
        const startRow = Math.max(0, sc.row - 2);
        let head = `<tr><th></th><th>X</th>${showY ? '<th>Y</th>' : ''}${showF ? '<th>FREQ</th>' : ''}</tr>`;
        let rowsHtml = '';
        for (let r = startRow; r < startRow + 3; r++) {
          const item = st.rows[r];
          const x = item ? fmtCell(item.x) : '';
          const y = item ? fmtCell(item.y) : '';
          const f = item ? fmtCell(item.freq) : '';
          rowsHtml += `<tr><td class="row-idx">${r + 1}</td>` +
            `<td class="${sc.row===r && sc.col===0 ? 'is-active' : ''}">${esc(x)}</td>` +
            (showY ? `<td class="${sc.row===r && sc.col===1 ? 'is-active' : ''}">${esc(y)}</td>` : '') +
            (showF ? `<td class="${sc.row===r && sc.col===(showY?2:1) ? 'is-active' : ''}">${esc(f)}</td>` : '') +
            `</tr>`;
        }
        const curItem = st.rows[sc.row];
        const curDisp = sc.editing ? sc.input + '|' : (curItem ? (sc.col===0 ? curItem.x : (sc.col===1 && showY ? curItem.y : curItem.freq)).toPlainString(10) : '');
        bodyEl.innerHTML = `
          <div class="lcd-grid-wrap">
            <table class="lcd-table">${head}${rowsHtml}</table>
            <div class="lcd-grid-val">${esc(curDisp)}</div>
          </div>`;
        return;
      }

      if (sc.type === 'EQN_INPUT') {
        const eq = state.eqn;
        const r = sc.row, c = sc.col;
        const vName = eq.info.varNames[c];
        const label = eq.typeNum <= 3 ? `${vName}${r + 1}` : vName;
        const curVal = sc.editing ? sc.input + '|' : eq.coeffs[r][c].toPlainString(10);
        bodyEl.innerHTML = `
          <div class="lcd-grid-wrap">
            <div class="lcd-grid-title"><span>${esc(eq.info.label)}</span><span>${eq.typeNum <= 3 ? `Eq ${r+1}/${eq.info.rows}` : 'Coeff'}</span></div>
            <div style="font-size:15px;font-weight:800;padding:6px 2px;">${esc(label)} =</div>
            <div class="lcd-grid-val">${esc(curVal)}</div>
          </div>`;
        return;
      }

      if (sc.type === 'EQN_RESULT') {
        const eq = state.eqn;
        const vName = eq.info.vars[eq.idx];
        const sol = eq.solutions[eq.idx];
        const fmt = Formatter.formatValue(sol, state.settings);
        bodyEl.innerHTML = `
          <div class="lcd-prompt">
            <div class="lcd-prompt-label">${esc(vName)}=</div>
            <div class="lcd-result${fmt.html && fmt.html.includes('r-frac') ? ' has-frac' : ''}">${fmt.html || esc(fmt.text)}</div>
          </div>`;
        return;
      }

      if (sc.type === 'MATX_PICK') {
        bodyEl.innerHTML = `<div class="lcd-menu-title">${sc.op === 'DIM' ? 'Matrix?' : 'Mat Data?'}</div><div class="lcd-menu"><div>1:MatA</div><div>2:MatB</div><div>3:MatC</div><div>4:MatD</div></div>`;
        return;
      }
      if (sc.type === 'MATX_DIM') {
        bodyEl.innerHTML = `<div class="lcd-prompt"><div class="lcd-prompt-label">${esc(sc.name)} ${sc.step==='ROWS' ? 'Rows (m)?' : 'Cols (n)?'}</div><div class="lcd-prompt-sub">1..4${sc.rows ? `  (m=${sc.rows})` : ''}</div></div>`;
        return;
      }
      if (sc.type === 'MATX_DATA' || sc.type === 'MATX_RESULT') {
        const m = sc.type === 'MATX_DATA' ? state.mats[sc.name] : sc.matrix;
        const startR = Math.max(0, sc.r - 1);
        const startC = Math.max(0, sc.c - 2);
        let rowsHtml = '';
        for (let r = startR; r < Math.min(m.rows, startR + 2); r++) {
          let row = `<tr><td class="row-idx">${r + 1}</td>`;
          for (let c = startC; c < Math.min(m.cols, startC + 3); c++) {
            row += `<td class="${r===sc.r && c===sc.c ? 'is-active' : ''}">${esc(fmtCell(m.data[r][c]))}</td>`;
          }
          rowsHtml += row + '</tr>';
        }
        const disp = sc.editing ? sc.input + '|' : Formatter.formatDec(m.data[sc.r][sc.c], state.settings).text;
        bodyEl.innerHTML = `
          <div class="lcd-grid-wrap">
            <div class="lcd-grid-title"><span>${esc(sc.name)} (${m.rows}×${m.cols})</span><span>[${sc.r+1},${sc.c+1}]</span></div>
            <table class="lcd-table">${rowsHtml}</table>
            <div class="lcd-grid-val">${esc(disp)}</div>
          </div>`;
        return;
      }

      if (sc.type === 'VCTR_PICK') {
        bodyEl.innerHTML = `<div class="lcd-menu-title">${sc.op === 'DIM' ? 'Vector?' : 'Vct Data?'}</div><div class="lcd-menu"><div>1:VctA</div><div>2:VctB</div><div>3:VctC</div><div>4:VctD</div></div>`;
        return;
      }
      if (sc.type === 'VCTR_DIM') {
        bodyEl.innerHTML = `<div class="lcd-menu-title">${esc(sc.name)} Dim?</div><div class="lcd-menu"><div>1:3D</div><div>2:2D</div></div>`;
        return;
      }
      if (sc.type === 'VCTR_DATA' || sc.type === 'VCTR_RESULT') {
        const v = sc.type === 'VCTR_DATA' ? state.vcts[sc.name] : sc.vector;
        let cells = '';
        for (let i = 0; i < v.dim; i++) {
          cells += `<td class="${i===sc.i ? 'is-active' : ''}">${esc(fmtCell(v.values[i]))}</td>`;
        }
        const disp = sc.editing ? sc.input + '|' : Formatter.formatDec(v.values[sc.i], state.settings).text;
        bodyEl.innerHTML = `
          <div class="lcd-grid-wrap">
            <div class="lcd-grid-title"><span>${esc(sc.name)}:${v.dim}</span><span>[${sc.i+1}]</span></div>
            <table class="lcd-table"><tr>${cells}</tr></table>
            <div class="lcd-grid-val">${esc(disp)}</div>
          </div>`;
        return;
      }

      if (sc.type === 'TABLE_PARAM') {
        const titles = ['Start?', 'End?', 'Step?'];
        bodyEl.innerHTML = `
          <div class="lcd-prompt">
            <div class="lcd-prompt-label">${titles[sc.stepIdx]}</div>
            <div class="lcd-prompt-val">${esc(sc.input || '0')}|</div>
          </div>`;
        return;
      }
      if (sc.type === 'TABLE_RESULT') {
        const rows = state.table.rows;
        const start = Math.max(0, state.table.cursor - 2);
        let rowsHtml = '<tr><th></th><th>X</th><th>f(X)</th></tr>';
        for (let i = start; i < Math.min(rows.length, start + 3); i++) {
          rowsHtml += `<tr><td class="row-idx">${i+1}</td>` +
            `<td class="${i===state.table.cursor ? 'is-active' : ''}">${esc(fmtCell(rows[i].x))}</td>` +
            `<td>${esc(fmtCell(rows[i].fx))}</td></tr>`;
        }
        const cur = rows[state.table.cursor];
        bodyEl.innerHTML = `
          <div class="lcd-grid-wrap">
            <table class="lcd-table">${rowsHtml}</table>
            <div class="lcd-grid-val">${cur ? esc(Formatter.formatDec(cur.fx, state.settings).text) : ''}</div>
          </div>`;
        return;
      }

      if (sc.type === 'CALC_PROMPT' || sc.type === 'SOLVE_PROMPT') {
        const varList = sc.type === 'CALC_PROMPT' ? sc.vars : sc.promptVars;
        const vName = varList[sc.idx];
        const title = sc.type === 'SOLVE_PROMPT' && sc.idx === varList.length - 1 ? `Solve for ${vName}?` : `${vName}?`;
        bodyEl.innerHTML = `
          <div class="lcd-prompt">
            <div class="lcd-prompt-label">${esc(title)}</div>
            <div class="lcd-prompt-val">${esc(sc.input || '0')}|</div>
          </div>`;
        return;
      }

      if (sc.type === 'SOLVE_CONTINUE') {
        bodyEl.innerHTML = `<div class="lcd-prompt"><div class="lcd-prompt-label">Continue: [=]</div><div class="lcd-prompt-sub">[CA] : Cancel</div></div>`;
        return;
      }

      if (sc.type === 'SOLVE_RESULT') {
        const rf = Formatter.formatDec(sc.root, state.settings);
        const lf = sc.residual ? Formatter.formatDec(sc.residual, state.settings).text : '0';
        bodyEl.innerHTML = `
          <div class="lcd-prompt">
            <div class="lcd-prompt-label">${esc(sc.targetVar)}= ${rf.html}</div>
            <div class="lcd-prompt-sub" style="text-align:right;font-size:13px;">L-R = ${esc(lf)}</div>
          </div>`;
        return;
      }
    }

    // ---- Standard Calculation Display (Expr + Result) ----
    const showingResult = state.result !== null;
    const exprTree = showingResult && state.lastExpr ? state.lastExpr : state.expr;
    const isTall = exprTree && hasTallNode(exprTree.root);
    const exprPrefix = (state.mode === 'TABLE' && !showingResult) ? '<span style="margin-right:4px;">f(x)=</span>' : '';
    const exprHtml = exprPrefix + (exprTree ? renderExprTree(exprTree, !showingResult, state) : '');
    const exprCls = `lcd-expr${io === 'LINE' ? ' is-line' : ''}${isTall ? ' is-tall' : ''}${showingResult && isTall ? ' is-small-result' : ''}`;

    let resultHtml = '';
    let resCls = 'lcd-result';

    if (showingResult) {
      if (state.mode === 'BASE' && state.result.kind === 'base') {
        const bf = BaseNMode.format(state.result.value, state.base, state.baseBlock);
        const blk = bf.blocks > 1 ? `<span class="lcd-base-blk">◄Blk ${bf.block + 1}/${bf.blocks}</span>` : '';
        resultHtml = `<span class="lcd-base-tag">${esc(bf.base)}</span>${blk}<span>${esc(bf.text)}</span>`;
        if (bf.text.length > 10) resCls += ' is-long';
      } else {
        const fmt = Formatter.formatValue(state.result, state.settings, state.resultView || {});
        resultHtml = fmt.html || esc(fmt.text);
        if (resultHtml.includes('r-frac') || resultHtml.includes('r-sqrt')) resCls += ' has-frac';
        else if ((fmt.text || '').length > 11) resCls += ' is-long';
      }
    } else if (state.mode === 'BASE') {
      resultHtml = `<span class="lcd-base-tag">${esc(state.base)}</span><span>0</span>`;
    } else if (state.expr.isEmpty() && state.mode !== 'TABLE') {
      resultHtml = '<span>0</span>';
    }

    bodyEl.innerHTML = `<div class="${exprCls}">${exprHtml}</div><div class="${resCls}">${resultHtml}</div>`;

    // Keep cursor scrolled into view horizontally
    const exprEl = bodyEl.querySelector('.lcd-expr');
    if (exprEl && !showingResult) {
      exprEl.scrollLeft = exprEl.scrollWidth;
    }
  }

  const api = { render };
  F789.LcdRenderer = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
