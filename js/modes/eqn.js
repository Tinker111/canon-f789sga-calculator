/* Canon F-789SGA — Equation Solver (EQN mode, Manual pp.47-49)
 * - Simultaneous Linear Equations: 2, 3, and 4 unknowns (exact rational + high-precision Dec)
 * - Polynomial Equations: Quadratic (deg 2), Cubic (deg 3), Quartic (deg 4)
 *   using exact formula for quadratic and Aberth-Ehrlich + Newton polishing for cubic/quartic.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;
  const Exact = F789.Exact || require('../math/exact.js').Exact;
  const Complex = F789.Complex || require('../math/complex.js').Complex;

  const EQN_TYPES = {
    1: { id: 'LIN2',  label: '2 unknown EQN', vars: ['X', 'Y'],           cols: 3, rows: 2, varNames: ['a','b','c'] },
    2: { id: 'LIN3',  label: '3 unknown EQN', vars: ['X', 'Y', 'Z'],      cols: 4, rows: 3, varNames: ['a','b','c','d'] },
    3: { id: 'LIN4',  label: '4 unknown EQN', vars: ['W', 'X', 'Y', 'Z'], cols: 5, rows: 4, varNames: ['a','b','c','d','e'] },
    4: { id: 'QUAD',  label: 'Quad EQN',      vars: ['X1', 'X2'],         cols: 3, rows: 1, varNames: ['a','b','c'] },
    5: { id: 'CUBIC', label: 'Cubic EQN',     vars: ['X1', 'X2', 'X3'],   cols: 4, rows: 1, varNames: ['a','b','c','d'] },
    6: { id: 'QUART', label: 'Quart EQN',     vars: ['X1', 'X2', 'X3', 'X4'], cols: 5, rows: 1, varNames: ['a','b','c','d','e'] }
  };

  // ---- Simultaneous Linear Equations (2, 3, or 4 unknowns) ----
  function solveLinear(matrixRows) {
    const n = matrixRows.length;
    const cols = n + 1;
    // Try exact rational elimination first for clean fractions (like Manual p.48: X=11/2, Y=3, Z=3/4)
    const exactMat = matrixRows.map(r => r.map(v => Exact.fromDec(Dec.from(v))));
    const allExact = exactMat.every(r => r.every(x => x !== null));

    if (allExact) {
      try {
        const m = exactMat.map(r => r.slice());
        let ok = true;
        for (let col = 0; col < n && ok; col++) {
          let piv = col;
          while (piv < n && m[piv][col].isZero()) piv++;
          if (piv === n) throw new CalcError('Math ERROR', 'No unique solution');
          if (piv !== col) [m[col], m[piv]] = [m[piv], m[col]];
          const pv = m[col][col];
          for (let r = col + 1; r < n; r++) {
            if (m[r][col].isZero()) continue;
            const factor = Exact.div(m[r][col], pv);
            if (!factor) { ok = false; break; }
            for (let c = col; c < cols; c++) {
              const prod = Exact.mul(factor, m[col][c]);
              const diff = prod ? Exact.sub(m[r][c], prod) : null;
              if (!diff) { ok = false; break; }
              m[r][c] = diff;
            }
            if (!ok) break;
          }
        }
        if (ok) {
          const sol = new Array(n);
          for (let i = n - 1; i >= 0; i--) {
            let sum = m[i][n];
            for (let j = i + 1; j < n; j++) {
              const p = Exact.mul(m[i][j], sol[j]);
              sum = p ? Exact.sub(sum, p) : null;
              if (!sum) { ok = false; break; }
            }
            if (!ok) break;
            sol[i] = Exact.div(sum, m[i][i]);
            if (!sol[i]) { ok = false; break; }
          }
          if (ok) {
            return sol.map(ex => ({ kind: 'real', dec: ex.toDec().norm18(), exact: ex }));
          }
        }
      } catch (err) {
        if (err instanceof CalcError && err.message === 'No unique solution') throw err;
      }
    }

    // Fallback: high-precision Dec Gaussian elimination with partial pivoting
    const m = matrixRows.map(r => r.map(v => Dec.from(v)));
    for (let col = 0; col < n; col++) {
      let piv = col;
      for (let r = col + 1; r < n; r++) {
        if (m[r][col].abs().gt(m[piv][col].abs())) piv = r;
      }
      if (m[piv][col].isZero() || m[piv][col].order() < -20) {
        throw new CalcError('Math ERROR', 'No unique solution');
      }
      if (piv !== col) [m[col], m[piv]] = [m[piv], m[col]];
      for (let r = col + 1; r < n; r++) {
        const factor = m[r][col].div(m[col][col]);
        for (let c = col; c < cols; c++) {
          m[r][c] = m[r][c].sub(factor.mul(m[col][c]));
        }
      }
    }
    const sol = new Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let sum = m[i][n];
      for (let j = i + 1; j < n; j++) sum = sum.sub(m[i][j].mul(sol[j]));
      sol[i] = sum.div(m[i][i]).norm18();
    }
    return sol.map(d => ({ kind: 'real', dec: d, exact: Exact.fromDec(d) }));
  }

  // ---- Quadratic: a x² + b x + c = 0 ----
  function solveQuadratic(aIn, bIn, cIn) {
    const a = Dec.from(aIn), b = Dec.from(bIn), c = Dec.from(cIn);
    if (a.isZero()) {
      if (b.isZero()) throw new CalcError('Math ERROR', 'Invalid equation');
      const x = c.neg().div(b).norm18();
      const ea = Exact.fromDec(b), ec = Exact.fromDec(c);
      const ex = (ea && ec) ? Exact.div(ec.neg(), ea) : null;
      return [{ kind: 'real', dec: x, exact: ex }];
    }
    const twoA = a.mul(Dec.TWO);
    const disc = b.mul(b).sub(a.mul(c).mul(Dec.fromInt(4)));
    const ea = Exact.fromDec(a), eb = Exact.fromDec(b), ec = Exact.fromDec(c);

    if (disc.gte(Dec.ZERO)) {
      const sq = disc.sqrt();
      const x1 = b.neg().add(sq).div(twoA).norm18();
      const x2 = b.neg().sub(sq).div(twoA).norm18();
      let ex1 = null, ex2 = null;
      if (ea && eb && ec) {
        const eDisc = Exact.sub(Exact.mul(eb, eb), Exact.mul(Exact.rat(4n, 1n), Exact.mul(ea, ec)));
        const eSq = eDisc ? Exact.sqrt(eDisc) : null;
        if (eSq) {
          const e2a = Exact.mul(Exact.rat(2n, 1n), ea);
          ex1 = Exact.div(Exact.add(eb.neg(), eSq), e2a);
          ex2 = Exact.div(Exact.sub(eb.neg(), eSq), e2a);
        }
      }
      return [
        { kind: 'real', dec: x1, exact: ex1 },
        { kind: 'real', dec: x2, exact: ex2 }
      ];
    }
    // Complex conjugate roots
    const re = b.neg().div(twoA).norm18();
    const im = disc.neg().sqrt().div(twoA).abs().norm18();
    let eRe = null, eIm = null;
    if (ea && eb && ec) {
      const e2a = Exact.mul(Exact.rat(2n, 1n), ea);
      eRe = Exact.div(eb.neg(), e2a);
      const eNegDisc = Exact.sub(Exact.mul(Exact.rat(4n, 1n), Exact.mul(ea, ec)), Exact.mul(eb, eb));
      const eSq = eNegDisc ? Exact.sqrt(eNegDisc) : null;
      if (eSq) eIm = Exact.div(eSq, e2a.abs());
    }
    return [
      { kind: 'complex', value: new Complex({ dec: re, exact: eRe }, { dec: im, exact: eIm }) },
      { kind: 'complex', value: new Complex({ dec: re, exact: eRe }, { dec: im.neg(), exact: eIm ? eIm.neg() : null }) }
    ];
  }

  // ---- Aberth-Ehrlich simultaneous polynomial root finder (handles cubic & quartic reliably!) ----
  function solvePolynomial(coeffsIn) {
    const coeffsDec = coeffsIn.map(v => Dec.from(v));
    // Strip leading zeros
    let start = 0;
    while (start < coeffsDec.length - 1 && coeffsDec[start].isZero()) start++;
    const cs = coeffsDec.slice(start);
    const deg = cs.length - 1;
    if (deg <= 0) throw new CalcError('Math ERROR', 'Invalid polynomial');
    if (deg === 1) {
      const r = cs[1].neg().div(cs[0]).norm18();
      return [{ kind: 'real', dec: r, exact: tryNiceRational(r) }];
    }
    if (deg === 2) return solveQuadratic(cs[0], cs[1], cs[2]);

    // Normalize monic polynomial in JS double complex for Aberth-Ehrlich
    const a0 = cs[0].toNumber();
    const p = cs.map(c => c.toNumber() / a0);
    // Cauchy bound radius
    let radius = 0;
    for (let i = 1; i <= deg; i++) radius = Math.max(radius, Math.abs(p[i]));
    radius = 1 + radius;

    // Asymmetric circle initial guesses (avoids symmetry stagnation)
    const roots = [];
    for (let k = 0; k < deg; k++) {
      const ang = (2 * Math.PI * k) / deg + 0.1234567;
      roots.push({ re: radius * Math.cos(ang), im: radius * Math.sin(ang) });
    }

    function cMul(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; }
    function cAdd(a, b) { return { re: a.re + b.re, im: a.im + b.im }; }
    function cSub(a, b) { return { re: a.re - b.re, im: a.im - b.im }; }
    function cDiv(a, b) {
      const d = b.re * b.re + b.im * b.im;
      if (d === 0) return { re: 0, im: 0 };
      return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
    }
    function evalP(z) {
      let val = { re: p[0], im: 0 };
      let der = { re: 0, im: 0 };
      for (let i = 1; i <= deg; i++) {
        der = cAdd(cMul(der, z), val);
        val = cAdd(cMul(val, z), { re: p[i], im: 0 });
      }
      return { val, der };
    }

    for (let iter = 0; iter < 500; iter++) {
      let maxStep = 0;
      for (let i = 0; i < deg; i++) {
        const z = roots[i];
        const { val, der } = evalP(z);
        if (Math.hypot(val.re, val.im) < 1e-15) continue;
        const fOverDf = cDiv(val, der);
        let sum = { re: 0, im: 0 };
        for (let j = 0; j < deg; j++) {
          if (i === j) continue;
          const diff = cSub(z, roots[j]);
          if (Math.hypot(diff.re, diff.im) > 1e-15) {
            sum = cAdd(sum, cDiv({ re: 1, im: 0 }, diff));
          }
        }
        const denom = cSub({ re: 1, im: 0 }, cMul(fOverDf, sum));
        const step = cDiv(fOverDf, denom);
        roots[i] = cSub(z, step);
        maxStep = Math.max(maxStep, Math.hypot(step.re, step.im));
      }
      if (maxStep < 1e-15) break;
    }

    // Polish each root & snap tiny imaginary / near-integer parts
    const out = roots.map(z => {
      let re = Math.abs(z.re) < 1e-12 ? 0 : z.re;
      let im = Math.abs(z.im) < 1e-11 * Math.max(1, Math.abs(re)) ? 0 : z.im;
      if (im === 0) {
        const d = Dec.from(re).roundToSig(14).norm18();
        return { kind: 'real', dec: d, exact: tryNiceRational(d) };
      }
      const dRe = Dec.from(re).roundToSig(14).norm18();
      const dIm = Dec.from(im).roundToSig(14).norm18();
      return {
        kind: 'complex',
        value: new Complex(
          { dec: dRe, exact: tryNiceRational(dRe) },
          { dec: dIm, exact: tryNiceRational(dIm) }
        )
      };
    });

    // Sort: real roots first (descending), then complex pairs (real desc, +im first)
    out.sort((a, b) => {
      const aR = a.kind === 'real', bR = b.kind === 'real';
      if (aR !== bR) return aR ? -1 : 1;
      if (aR) return b.dec.cmp(a.dec);
      const rDiff = b.value.re.dec.sub(a.value.re.dec);
      if (rDiff.abs().gt(Dec.from('1e-11'))) return rDiff.isPos() ? 1 : -1;
      return b.value.im.dec.cmp(a.value.im.dec);
    });
    return out;
  }

  function tryNiceRational(dec) {
    const x = dec.toNumber();
    if (!Number.isFinite(x)) return null;
    if (Math.abs(x) < 1e-13) return Exact.ZERO;
    const sign = x < 0 ? -1n : 1n;
    const ax = Math.abs(x);
    let h0 = 0n, h1 = 1n, k0 = 1n, k1 = 0n;
    let rem = ax;
    for (let i = 0; i < 16; i++) {
      const a = Math.floor(rem);
      const h2 = BigInt(a) * h1 + h0;
      const k2 = BigInt(a) * k1 + k0;
      if (k2 > 1000n) break;
      if (Math.abs(Number(h2) / Number(k2) - ax) < 1e-11) {
        return Exact.rat(sign * h2, k2);
      }
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      const f = rem - a;
      if (f < 1e-14) break;
      rem = 1 / f;
    }
    return null;
  }

  const api = { EQN_TYPES, solveLinear, solveQuadratic, solvePolynomial };
  F789.EqnMode = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
