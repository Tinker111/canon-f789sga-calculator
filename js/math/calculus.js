/* Canon F-789SGA — Calculus Engine
 * - Definite Integration (∫): Adaptive 15-point Gauss-Kronrod (G7-K15) quadrature (Manual p.52)
 * - Numerical Differentiation (d/dx): Centered difference + Richardson extrapolation (Manual p.51)
 * - Summation (∑) and Product (∏) (Manual p.32)
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('./decimal.js').Dec;
  const CalcError = F789.CalcError || require('./decimal.js').CalcError;
  const Exact = F789.Exact || require('./exact.js').Exact;

  // Gauss-Kronrod G7-K15 nodes & weights on [-1, 1] (high precision)
  const GK_NODES = [
    0.9914553711208126,
    0.9491079123427585,
    0.8648644233597691,
    0.7415311855993945,
    0.5860872354376911,
    0.4058451513773972,
    0.2077849550078985,
    0.0
  ];
  const GK_W15 = [
    0.022935322010529225,
    0.06309209262997855,
    0.10479001032225018,
    0.14065325971552592,
    0.1690047266392679,
    0.19035057806478541,
    0.20443294007529889,
    0.20948214108472782
  ];
  const GK_W7 = [
    0.0,
    0.1294849661688697,
    0.0,
    0.27970539148927667,
    0.0,
    0.3818300505051189,
    0.0,
    0.4179591836734694
  ];

  // Fast JS-number wrapper for quadrature (15-digit accuracy far exceeds Canon 10-digit display)
  // For exact boundary & polynomial accuracy, we also snap clean results when appropriate.
  function integrate(evalFn, aDec, bDec, tolPow) {
    const a = aDec.toNumber();
    const b = bDec.toNumber();
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      throw new CalcError('Math ERROR', 'Invalid integration bounds');
    }
    if (a === b) return Dec.ZERO;
    const sign = a > b ? -1 : 1;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);

    // Default tolerance: 1e-11 (Canon Line mode n is 1..9 => 10^(-n))
    let relTol = 1e-11;
    let absTol = 1e-13;
    if (tolPow !== undefined && tolPow !== null) {
      const n = tolPow.toNumber();
      if (!Number.isFinite(n) || n < 1 || n > 14) {
        relTol = 1e-9;
      } else {
        relTol = Math.pow(10, -Math.floor(n) - 3);
        absTol = relTol * 1e-2;
      }
    }

    function f(x) {
      const v = evalFn(Dec.from(x));
      if (!Number.isFinite(v.toNumber())) throw new CalcError('Math ERROR', 'Singular integrand');
      return v.toNumber();
    }

    function kronrod(x0, x1) {
      const c = 0.5 * (x0 + x1);
      const h = 0.5 * (x1 - x0);
      const f0 = f(c);
      let s15 = GK_W15[7] * f0;
      let s7 = GK_W7[7] * f0;
      for (let i = 0; i < 7; i++) {
        const dx = h * GK_NODES[i];
        const fSum = f(c - dx) + f(c + dx);
        s15 += GK_W15[i] * fSum;
        if (GK_W7[i] !== 0) s7 += GK_W7[i] * fSum;
      }
      const q15 = s15 * h;
      const q7 = s7 * h;
      return { q: q15, err: Math.abs(q15 - q7) };
    }

    // Iterative adaptive queue (prevents call stack overflow)
    const maxPanels = 2000;
    const init = kronrod(lo, hi);
    const stack = [{ x0: lo, x1: hi, q: init.q, err: init.err, depth: 0 }];
    let totalQ = init.q;
    let totalErr = init.err;
    let panels = 1;

    while (panels < maxPanels) {
      const tol = Math.max(absTol, relTol * Math.abs(totalQ));
      if (totalErr <= tol) break;
      // Pick panel with largest error
      let bestIdx = 0;
      for (let i = 1; i < stack.length; i++) {
        if (stack[i].err > stack[bestIdx].err) bestIdx = i;
      }
      const p = stack[bestIdx];
      if (p.depth >= 24 || (p.x1 - p.x0) < 1e-14 * Math.max(1, Math.abs(p.x0))) {
        throw new CalcError('Time Out ERROR', 'Integration did not converge');
      }
      const mid = 0.5 * (p.x0 + p.x1);
      const left = kronrod(p.x0, mid);
      const right = kronrod(mid, p.x1);
      const newQ = left.q + right.q;
      const newErr = left.err + right.err;
      totalQ += (newQ - p.q);
      totalErr += (newErr - p.err);
      stack.splice(bestIdx, 1,
        { x0: p.x0, x1: mid, q: left.q, err: left.err, depth: p.depth + 1 },
        { x0: mid, x1: p.x1, q: right.q, err: right.err, depth: p.depth + 1 }
      );
      panels++;
    }

    if (!Number.isFinite(totalQ)) {
      throw new CalcError('Math ERROR', 'Integration result out of range');
    }
    const result = sign * totalQ;
    // Snap negligible numerical noise near zero or exact integers if error is tiny
    if (Math.abs(result) < 1e-14) return Dec.ZERO;
    const nearestInt = Math.round(result);
    if (Math.abs(result - nearestInt) < Math.max(1e-12, Math.abs(result) * 1e-12)) {
      return Dec.fromInt(nearestInt);
    }
    return Dec.from(result).norm18();
  }

  // Numerical Differentiation: centered difference with Richardson extrapolation (high precision!)
  function differentiate(evalFn, aDec, dxDec) {
    const wp = 26;
    if (dxDec !== undefined && dxDec !== null) {
      const h = dxDec.abs();
      if (h.isZero()) throw new CalcError('Math ERROR', 'dx cannot be 0');
      const fp = evalFn(aDec.add(h, wp));
      const fm = evalFn(aDec.sub(h, wp));
      const d = fp.sub(fm, wp).div(h.mul(Dec.TWO, wp), wp);
      return cleanDerivative(d);
    }
    // Automatic step scaled to |a| with high-precision Dec arithmetic
    const scale = aDec.abs().gt(Dec.ONE) ? aDec.abs() : Dec.ONE;
    const h = scale.mul(Dec.from('1e-7'), wp);
    const h2 = h.div(Dec.TWO, wp);
    const fp1 = evalFn(aDec.add(h, wp));
    const fm1 = evalFn(aDec.sub(h, wp));
    const d1 = fp1.sub(fm1, wp).div(h.mul(Dec.TWO, wp), wp);

    const fp2 = evalFn(aDec.add(h2, wp));
    const fm2 = evalFn(aDec.sub(h2, wp));
    const d2 = fp2.sub(fm2, wp).div(h2.mul(Dec.TWO, wp), wp);

    // 4th-order Richardson extrapolation: (4*D(h/2) - D(h)) / 3
    const d = d2.mul(Dec.fromInt(4), wp).sub(d1, wp).div(Dec.THREE, wp);
    return cleanDerivative(d);
  }

  function cleanDerivative(d) {
    if (d.isZero() || d.order() < -15) return Dec.ZERO;
    return d.norm18();
  }

  // Summation ∑(f(x), a, b)
  function sum(evalFn, aDec, bDec) {
    if (!aDec.isInt() || !bDec.isInt()) throw new CalcError('Argument ERROR', '∑ bounds must be integers');
    if (aDec.abs().gte(Dec.from('1e10')) || bDec.abs().gte(Dec.from('1e10'))) {
      throw new CalcError('Math ERROR', '∑ bounds out of range');
    }
    const a = Number(aDec.toBigInt());
    const b = Number(bDec.toBigInt());
    if (a > b) throw new CalcError('Argument ERROR', 'Lower bound > upper bound');
    const count = b - a + 1;
    if (count > 200000) throw new CalcError('Time Out ERROR', 'Too many summation terms');
    let total = Dec.ZERO;
    let exTotal = count <= 500 ? Exact.ZERO : null;
    for (let x = a; x <= b; x++) {
      const r = evalFn(Dec.fromInt(x)); // returns { dec, exact }
      total = total.add(r.dec);
      if (exTotal !== null) {
        exTotal = r.exact ? Exact.add(exTotal, r.exact) : null;
      }
    }
    total = total.norm18();
    return { dec: total, exact: exTotal };
  }

  // Product ∏(f(x), a, b)
  function prod(evalFn, aDec, bDec) {
    if (!aDec.isInt() || !bDec.isInt()) throw new CalcError('Argument ERROR', '∏ bounds must be integers');
    if (aDec.abs().gte(Dec.from('1e10')) || bDec.abs().gte(Dec.from('1e10'))) {
      throw new CalcError('Math ERROR', '∏ bounds out of range');
    }
    const a = Number(aDec.toBigInt());
    const b = Number(bDec.toBigInt());
    if (a > b) throw new CalcError('Argument ERROR', 'Lower bound > upper bound');
    const count = b - a + 1;
    if (count > 200000) throw new CalcError('Time Out ERROR', 'Too many product terms');
    let total = Dec.ONE;
    let exTotal = count <= 500 ? Exact.ONE : null;
    for (let x = a; x <= b; x++) {
      const r = evalFn(Dec.fromInt(x));
      total = total.mul(r.dec).checkRange();
      if (exTotal !== null) {
        exTotal = r.exact ? Exact.mul(exTotal, r.exact) : null;
      }
      if (total.isZero()) {
        exTotal = Exact.ZERO;
        break;
      }
    }
    total = total.norm18();
    return { dec: total, exact: exTotal };
  }

  const api = { integrate, differentiate, sum, prod };
  F789.Calculus = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
