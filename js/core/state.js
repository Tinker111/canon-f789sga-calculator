/* Canon F-789SGA — Centralized Calculator State Model
 * Holds power state, active mode, Shift/Alpha/STO/RCL modifiers, Setup preferences,
 * all 19 memory slots (0-9, A-F, M, X, Y), Ans, Replay history, STAT/MATX/VCTR/EQN/TABLE state,
 * and active modal screen state.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const Exact = F789.Exact || require('../math/exact.js').Exact;
  const KEYMAP = F789.KEYMAP || require('../data/keymap.js');
  const ExprTree = F789.ExprTree || require('./expr-tree.js').ExprTree;
  const StatMode = F789.StatMode || require('../modes/stat.js');

  function defaultSettings() {
    return {
      ioMode: 'MATHS',      // 'MATHS' | 'LINE'
      angleUnit: 'DEG',     // 'DEG' | 'RAD' | 'GRA'
      numFmt: 'NORM1',      // 'NORM1' | 'NORM2' | 'FIX' | 'SCI'
      numDigits: 0,         // 0..9 (for Fix/Sci)
      fracFmt: 'DC',        // 'DC' | 'ABC'
      cplxFmt: 'ABI',       // 'ABI' | 'POLAR'
      statFreq: false,      // FREQ column ON/OFF
      decimalChar: 'DOT',   // 'DOT' | 'COMMA'
      contrast: 8           // 1..15 (default mid)
    };
  }

  function defaultVars() {
    const vars = {};
    for (const v of KEYMAP.MEMORY_VARS) {
      vars[v] = { kind: 'real', dec: Dec.ZERO, exact: Exact.ZERO };
    }
    return vars;
  }

  function createState() {
    return {
      powerOn: true,
      mode: 'COMP',         // 'COMP' | 'CPLX' | 'STAT' | 'BASE' | 'EQN' | 'TABLE' | 'MATX' | 'VCTR'
      base: 'DEC',          // 'DEC' | 'HEX' | 'BIN' | 'OCT'
      baseBlock: 0,         // ◄Blk index for BIN/OCT
      ansBase: 0,           // Int32 Ans in BASE mode

      shift: false,
      alpha: false,
      stoPending: false,
      rclPending: false,
      insertMode: true,     // Insert (true) vs Overwrite (false, Line mode only)

      settings: defaultSettings(),
      vars: defaultVars(),
      ans: { kind: 'real', dec: Dec.ZERO, exact: Exact.ZERO },

      expr: new ExprTree(),
      lastExpr: null,       // snapshot shown above result
      result: null,         // current evaluated result object
      resultView: null,     // { forceDecimal, fracFmt, engShift, dmsMode, cplxFmt }
      multiResults: null,   // array of results for ':' multi-statements
      multiIndex: 0,        // current index shown (shows Disp while < length-1)

      replay: [],           // [{ exprTree, result }]
      replayIdx: -1,

      // Active modal screen: null | { type: 'MODE'|'SETUP'|'SETUP_SUB'|'APPS'|'HYP'|'DRG'|'CLR'|'CLR_CONFIRM'|'CVALUE'|'CONVT'|'CONTRAST'|'ERROR'|'STAT_TYPE'|'STAT_DATA'|'STAT_EDIT'|'STAT_SUB'|'EQN_MENU'|'EQN_INPUT'|'EQN_RESULT'|'MATX_DIM'|'MATX_DATA'|'MATX_PICK'|'MATX_RESULT'|'VCTR_DIM'|'VCTR_DATA'|'VCTR_PICK'|'VCTR_RESULT'|'TABLE_PARAM'|'TABLE_RESULT'|'CALC_PROMPT'|'SOLVE_PROMPT'|'SOLVE_RESULT'|'SOLVE_CONTINUE'|'BASE_APPS'|'CPLX_APPS', ... }
      screen: null,

      // Specialized mode data
      stat: StatMode.createStatState(1),
      mats: { MatA: null, MatB: null, MatC: null, MatD: null },
      matAns: null,
      vcts: { VctA: null, VctB: null, VctC: null, VctD: null },
      vctAns: null,
      eqn: { typeNum: 1, coeffs: [], solutions: [], idx: 0 },
      table: { expr: null, start: '1', end: '5', step: '1', rows: [], cursor: 0 },

      // Calc / Solve cache
      lastCalcExpr: null,
      lastSolveParsed: null,
      lastSolveGuess: null,

      // Optional UI preferences (stored alongside state)
      ui: {
        clickSound: false,
        showTrail: false,
        zoom: 1
      },

      // Live keystroke trail for teaching/demos
      trail: [],

      // Listeners
      listeners: []
    };
  }

  function hasNonZeroM(state) {
    const m = state.vars && state.vars.M;
    return m && m.kind === 'real' && m.dec && !m.dec.isZero();
  }

  function effectiveIoMode(state) {
    // Manual p.5: STAT, EQN, MATX, VCTR automatically switch to LINE mode
    if (['STAT', 'EQN', 'MATX', 'VCTR'].includes(state.mode)) return 'LINE';
    return state.settings.ioMode;
  }

  const api = { createState, defaultSettings, defaultVars, hasNonZeroM, effectiveIoMode };
  F789.State = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
