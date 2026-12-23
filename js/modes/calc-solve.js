/* Canon F-789SGA — CALC & SOLVE Engine (Manual pp.49-51)
 * - CALC: Evaluates expression interactively in COMP/CPLX mode for different variable values
 * - SOLVE: Newton-Raphson + secant fallback solver supporting LHS=RHS, implicit expr=0,
 *          and explicit target variable `expr, Y`. Outputs root & L-R residual.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;
  const Exact = F789.Exact || require('../math/exact.js').Exact;
  const Evaluator = F789.Evaluator || require('../core/evaluator.js');
  const ExprUtil = F789.ExprUtil || require('../core/expr-tree.js');

  const FORBIDDEN_IN_SOLVE = new Set(['integral', 'deriv', 'sum', 'prod', 'colon']);
  const FORBIDDEN_FNS_IN_SOLVE = new Set(['int', 'deriv', 'sum', 'prod', 'Pol', 'Rec', 'Qrem', 'iRand']);

  function checkForbidden(seq) {
    const walk = (arr) => {
      for (const n of arr) {
        if (FORBIDDEN_IN_SOLVE.has(n.type)) {
          throw new CalcError('Syntax ERROR', `${n.type} not allowed in SOLVE`);
        }
        if (n.type === 'fn' && FORBIDDEN_FNS_IN_SOLVE.has(n.value)) {
          throw new CalcError('Syntax ERROR', `${n.value} not allowed in SOLVE`);
        }
        if (n.type === 'const' && n.value === 'Rand') {
          throw new CalcError('Syntax ERROR', 'Rand not allowed in SOLVE');
        }
        for (const s of ExprUtil.slotOrder(n)) walk(n[s]);
      }
    };
    walk(seq);
  }

  function extractVars(seq) {
    const seen = [];
    const walk = (arr) => {
      for (const n of arr) {
        if (n.type === 'var' && n.value !== 'Ans' && !seen.includes(n.value)) {
          seen.push(n.value);
        }
        for (const s of ExprUtil.slotOrder(n)) walk(n[s]);
      }
    };
    walk(seq);
    return seen;
  }

  // Parse SOLVE input into { lhs, rhs, targetVar, otherVars }
  function parseSolveInput(seq) {
    checkForbidden(seq);
    // Optional trailing `, TargetVar` at top level
    let targetVar = 'X';
    let body = seq.slice();
    let depth = 0;
    let lastComma = -1;
    for (let i = 0; i < body.length; i++) {
      if (body[i].type === 'lparen' || body[i].type === 'fn') depth++;
      else if (body[i].type === 'rparen') depth = Math.max(0, depth - 1);
      else if (body[i].type === 'comma' && depth === 0) lastComma = i;
    }
    if (lastComma >= 0 && lastComma === body.length - 2 && body[body.length - 1].type === 'var') {
      targetVar = body[body.length - 1].value;
      body = body.slice(0, lastComma);
    }

    // Split on top-level '='
    let eqIdx = -1;
    depth = 0;
    for (let i = 0; i < body.length; i++) {
      if (body[i].type === 'lparen' || body[i].type === 'fn') depth++;
      else if (body[i].type === 'rparen') depth = Math.max(0, depth - 1);
      else if (body[i].type === 'eq' && depth === 0) {
        if (eqIdx >= 0) throw new CalcError('Syntax ERROR', 'Multiple = signs');
        eqIdx = i;
      }
    }
    const lhs = eqIdx >= 0 ? body.slice(0, eqIdx) : body;
    const rhs = eqIdx >= 0 ? body.slice(eqIdx + 1) : [{ type: 'digit', value: '0' }];
    if (lhs.length === 0 || rhs.length === 0) throw new CalcError('Syntax ERROR', 'Incomplete equation');

    const allVars = extractVars(lhs.concat(rhs));
    if (!allVars.includes(targetVar)) {
      throw new CalcError('Variable ERROR', `Variable ${targetVar} not found`);
    }
    const otherVars = allVars.filter(v => v !== targetVar);
    return { lhs, rhs, targetVar, otherVars };
  }

  // Numerical damped Newton-Raphson + secant fallback
  function solve(parsed, initialGuessDec, ctx, maxIter) {
    const iters = maxIter || 60;
    const targetVar = parsed.targetVar;

    function f(xNum) {
      const xd = Dec.from(xNum);
      const subCtx = Object.assign({}, ctx, {
        mode: 'COMP',
        vars: Object.assign({}, ctx.vars, { [targetVar]: Evaluator.realVal(xd, null) })
      });
      const lv = Evaluator.evaluateSeq(parsed.lhs, subCtx)[0];
      const rv = Evaluator.evaluateSeq(parsed.rhs, subCtx)[0];
      if (!lv || !rv || lv.kind !== 'real' || rv.kind !== 'real') {
        throw new CalcError('Math ERROR', 'Non-real value in SOLVE');
      }
      return lv.dec.sub(rv.dec).toNumber();
    }

    let x = Dec.from(initialGuessDec).toNumber();
    if (!Number.isFinite(x)) x = 0;

    let converged = false;
    let fx = NaN;
    for (let i = 0; i < iters; i++) {
      try {
        fx = f(x);
      } catch (e) {
        // Nudge slightly if landing on a singularity
        x += 0.1234567;
        continue;
      }
      if (!Number.isFinite(fx)) { x += 0.1; continue; }
      if (Math.abs(fx) <= 1e-12 * Math.max(1, Math.abs(x))) {
        converged = true;
        break;
      }
      const h = Math.max(1e-7, Math.abs(x) * 1e-6);
      let fp;
      try {
        fp = (f(x + h) - f(x - h)) / (2 * h);
      } catch (e) {
        try { fp = (f(x + h) - fx) / h; } catch (e2) { fp = NaN; }
      }
      if (!Number.isFinite(fp) || Math.abs(fp) < 1e-15) {
        // Derivative vanished -> perturb slightly (e.g. x=0 on x^2=4!)
        x += (i % 2 === 0 ? 1 : -1) * Math.max(0.5, Math.abs(x) * 0.25);
        continue;
      }
      let step = fx / fp;
      // Damping backtracking line search
      let alpha = 1.0;
      let nextX = x - alpha * step;
      let nextFx = NaN;
      for (let ls = 0; ls < 12; ls++) {
        try {
          nextFx = f(nextX);
          if (Number.isFinite(nextFx) && Math.abs(nextFx) < Math.abs(fx)) break;
        } catch (e) { /* shrink step */ }
        alpha *= 0.5;
        nextX = x - alpha * step;
      }
      if (Math.abs(nextX - x) <= 1e-13 * Math.max(1, Math.abs(nextX))) {
        x = nextX;
        try { fx = f(x); } catch (e) {}
        if (Math.abs(fx) <= 1e-9 * Math.max(1, Math.abs(x))) {
          converged = true;
          break;
        }
      }
      x = nextX;
      if (!Number.isFinite(x) || Math.abs(x) > 1e99) {
        return { converged: false, root: null, residual: null, error: "Can't Solve" };
      }
    }

    if (!converged) {
      // Check if final residual is actually acceptable
      try { fx = f(x); } catch (e) { fx = NaN; }
      if (Number.isFinite(fx) && Math.abs(fx) <= 1e-8 * Math.max(1, Math.abs(x))) {
        converged = true;
      }
    }

    const rootDec = Dec.from(x).norm18();
    const resDec = Number.isFinite(fx) ? (Math.abs(fx) < 1e-11 ? Dec.ZERO : Dec.from(fx).norm18()) : null;
    if (!converged) {
      return { converged: false, root: rootDec, residual: resDec, needsContinue: true };
    }
    return {
      converged: true,
      targetVar,
      root: rootDec,
      residual: resDec,
      needsContinue: false
    };
  }

  const api = { parseSolveInput, solve, extractVars, checkForbidden };
  F789.CalcSolve = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
