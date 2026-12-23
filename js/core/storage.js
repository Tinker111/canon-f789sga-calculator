/* Canon F-789SGA — localStorage Persistence & CLR Reset Helpers
 * Persists 19 memory vars, Ans, Setup settings, STAT/MATX/VCTR data, and UI prefs.
 * Gracefully degrades to no-op in Node.js or restricted browser contexts.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const Exact = F789.Exact || require('../math/exact.js').Exact;
  const Complex = F789.Complex || require('../math/complex.js').Complex;
  const State = F789.State || require('./state.js');
  const StatMode = F789.StatMode || require('../modes/stat.js');

  const STORAGE_KEY = 'canon_f789sga_state_v1';

  function getLocalStorage() {
    try {
      if (typeof localStorage !== 'undefined') return localStorage;
    } catch (e) {}
    return null;
  }

  function serVal(v) {
    if (!v) return null;
    if (v.kind === 'real') return { kind: 'real', dec: v.dec.toSciString(18) };
    if (v.kind === 'complex') {
      return {
        kind: 'complex',
        re: v.value.re.dec.toSciString(18),
        im: v.value.im.dec.toSciString(18)
      };
    }
    return null;
  }

  function deserVal(obj) {
    if (!obj) return { kind: 'real', dec: Dec.ZERO, exact: Exact.ZERO };
    try {
      if (obj.kind === 'real') {
        const d = Dec.fromString(obj.dec);
        return { kind: 'real', dec: d, exact: Exact.fromDec(d) };
      }
      if (obj.kind === 'complex') {
        const re = Dec.fromString(obj.re);
        const im = Dec.fromString(obj.im);
        return { kind: 'complex', value: new Complex({ dec: re, exact: Exact.fromDec(re) }, { dec: im, exact: Exact.fromDec(im) }) };
      }
    } catch (e) {}
    return { kind: 'real', dec: Dec.ZERO, exact: Exact.ZERO };
  }

  function serMat(m) {
    if (!m) return null;
    return { rows: m.rows, cols: m.cols, data: m.data.map(r => r.map(d => d.toSciString(18))) };
  }

  function deserMat(obj) {
    if (!obj) return null;
    try {
      return { rows: obj.rows, cols: obj.cols, data: obj.data.map(r => r.map(s => Dec.fromString(s))) };
    } catch (e) { return null; }
  }

  function serVct(v) {
    if (!v) return null;
    return { dim: v.dim, values: v.values.map(d => d.toSciString(18)) };
  }

  function deserVct(obj) {
    if (!obj) return null;
    try {
      return { dim: obj.dim, values: obj.values.map(s => Dec.fromString(s)) };
    } catch (e) { return null; }
  }

  function save(state) {
    const ls = getLocalStorage();
    if (!ls) return;
    try {
      const vars = {};
      for (const [k, v] of Object.entries(state.vars)) vars[k] = serVal(v);
      const mats = {};
      for (const [k, v] of Object.entries(state.mats)) mats[k] = serMat(v);
      const vcts = {};
      for (const [k, v] of Object.entries(state.vcts)) vcts[k] = serVct(v);
      const stat = {
        typeNum: state.stat.typeNum,
        type: state.stat.type,
        is2Var: state.stat.is2Var,
        rows: (state.stat.rows || []).map(r => ({
          x: r.x instanceof Dec ? r.x.toSciString(18) : String(r.x),
          y: r.y instanceof Dec ? r.y.toSciString(18) : String(r.y || 0),
          freq: r.freq instanceof Dec ? r.freq.toSciString(18) : String(r.freq === undefined ? 1 : r.freq)
        }))
      };
      const payload = {
        settings: state.settings,
        vars,
        ans: serVal(state.ans),
        ansBase: state.ansBase || 0,
        stat,
        mats,
        matAns: serMat(state.matAns),
        vcts,
        vctAns: serVct(state.vctAns),
        ui: state.ui
      };
      ls.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      // Ignore quota or disabled storage errors
    }
  }

  function load(state) {
    const ls = getLocalStorage();
    if (!ls) return;
    try {
      const raw = ls.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.settings) state.settings = Object.assign(State.defaultSettings(), data.settings);
      if (data.vars) {
        for (const k of Object.keys(state.vars)) {
          if (data.vars[k]) state.vars[k] = deserVal(data.vars[k]);
        }
      }
      if (data.ans) state.ans = deserVal(data.ans);
      if (typeof data.ansBase === 'number') state.ansBase = data.ansBase | 0;
      if (data.stat) {
        state.stat = StatMode.createStatState(data.stat.typeNum || 1);
        state.stat.rows = (data.stat.rows || []).map(r => ({
          x: Dec.fromString(r.x),
          y: Dec.fromString(r.y || '0'),
          freq: Dec.fromString(r.freq || '1')
        }));
      }
      if (data.mats) {
        for (const k of ['MatA','MatB','MatC','MatD']) state.mats[k] = deserMat(data.mats[k]);
      }
      if (data.matAns) state.matAns = deserMat(data.matAns);
      if (data.vcts) {
        for (const k of ['VctA','VctB','VctC','VctD']) state.vcts[k] = deserVct(data.vcts[k]);
      }
      if (data.vctAns) state.vctAns = deserVct(data.vctAns);
      if (data.ui) state.ui = Object.assign(state.ui, data.ui);
    } catch (e) {
      // Ignore corrupted localStorage
    }
  }

  function resetSetup(state) {
    // Manual p.7: returns initial calculator setup (keeps variable memories)
    state.mode = 'COMP';
    const keepContrast = state.settings.contrast;
    state.settings = State.defaultSettings();
    state.settings.contrast = keepContrast;
    state.insertMode = true;
    save(state);
  }

  function resetMemory(state) {
    // Clears all 19 variable memories + Ans + independent memory M
    state.vars = State.defaultVars();
    state.ans = { kind: 'real', dec: Dec.ZERO, exact: Exact.ZERO };
    state.ansBase = 0;
    state.replay = [];
    state.replayIdx = -1;
    save(state);
  }

  function resetAll(state) {
    // Manual p.7: resets mode, settings, contrast, replay, memories, STAT/MATX/VCTR
    state.mode = 'COMP';
    state.base = 'DEC';
    state.settings = State.defaultSettings();
    state.vars = State.defaultVars();
    state.ans = { kind: 'real', dec: Dec.ZERO, exact: Exact.ZERO };
    state.ansBase = 0;
    state.replay = [];
    state.replayIdx = -1;
    state.insertMode = true;
    state.stat = StatMode.createStatState(1);
    state.mats = { MatA: null, MatB: null, MatC: null, MatD: null };
    state.matAns = null;
    state.vcts = { VctA: null, VctB: null, VctC: null, VctD: null };
    state.vctAns = null;
    state.eqn = { typeNum: 1, coeffs: [], solutions: [], idx: 0 };
    state.lastCalcExpr = null;
    state.lastSolveParsed = null;
    state.expr.clear();
    state.lastExpr = null;
    state.result = null;
    state.multiResults = null;
    save(state);
  }

  const api = { save, load, resetSetup, resetMemory, resetAll, STORAGE_KEY };
  F789.Storage = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
