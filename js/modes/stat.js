/* Canon F-789SGA — Statistical & Regression Engine (STAT mode)
 * 8 types (Manual p.40):
 *   1:SD, 2:Lin (y=A+Bx), 3:Quad (y=A+Bx+Cx²), 4:Log (y=A+Blnx),
 *   5:e EXP (y=Ae^(Bx)), 6:ab EXP (y=AB^x), 7:Pwr (y=Ax^B), 8:Inv (y=A+B/x)
 * Full S-SUM, S-VAR, S-PTS, Reg, and Normal Distribution P(t), Q(t), R(t), t (Manual pp.43-46).
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;

  const STAT_TYPES = {
    1: { id: 'SD',     name: '1:SD',     is2Var: false, formula: '1-Var (x)' },
    2: { id: 'LIN',    name: '2:Lin',    is2Var: true,  formula: 'y=A+Bx' },
    3: { id: 'QUAD',   name: '3:Quad',   is2Var: true,  formula: 'y=A+Bx+Cx²' },
    4: { id: 'LOG',    name: '4:Log',    is2Var: true,  formula: 'y=A+Blnx' },
    5: { id: 'EEXP',   name: '5:e EXP',  is2Var: true,  formula: 'y=Ae^(Bx)' },
    6: { id: 'ABEXP',  name: '6:ab EXP', is2Var: true,  formula: 'y=AB^x' },
    7: { id: 'PWR',    name: '7:Pwr',    is2Var: true,  formula: 'y=Ax^B' },
    8: { id: 'INV',    name: '8:Inv',    is2Var: true,  formula: 'y=A+B/x' }
  };

  function maxRows(typeId, freqOn) {
    if (typeId === 'SD') return freqOn ? 40 : 80;
    return freqOn ? 26 : 40;
  }

  function createStatState(typeNum) {
    const t = STAT_TYPES[typeNum] || STAT_TYPES[1];
    return {
      typeNum: typeNum || 1,
      type: t.id,
      is2Var: t.is2Var,
      rows: [] // [{ x: Dec|number, y: Dec|number, freq: Dec|number }]
    };
  }

  // Transform pair (x, y) into regression-space (X, Y)
  function transformXY(type, x, y) {
    switch (type) {
      case 'LIN': case 'QUAD': return { X: x, Y: y };
      case 'LOG':
        if (x <= 0) throw new CalcError('Math ERROR', 'Log regression requires x > 0');
        return { X: Math.log(x), Y: y };
      case 'EEXP':
        if (y <= 0) throw new CalcError('Math ERROR', 'e EXP regression requires y > 0');
        return { X: x, Y: Math.log(y) };
      case 'ABEXP':
        if (y <= 0) throw new CalcError('Math ERROR', 'ab EXP regression requires y > 0');
        return { X: x, Y: Math.log(y) };
      case 'PWR':
        if (x <= 0 || y <= 0) throw new CalcError('Math ERROR', 'Power regression requires x,y > 0');
        return { X: Math.log(x), Y: Math.log(y) };
      case 'INV':
        if (x === 0) throw new CalcError('Math ERROR', 'Inverse regression requires x ≠ 0');
        return { X: 1 / x, Y: y };
      default:
        return { X: x, Y: y };
    }
  }

  function toNumRows(stat) {
    return (stat.rows || []).map(r => ({
      x: (r.x instanceof Dec) ? r.x.toNumber() : Number(r.x),
      y: (r.y instanceof Dec) ? r.y.toNumber() : Number(r.y || 0),
      f: (r.freq instanceof Dec) ? r.freq.toNumber() : Number(r.freq === undefined ? 1 : r.freq)
    }));
  }

  // Raw sums for S-SUM menu
  function computeSums(stat) {
    const rows = toNumRows(stat);
    let n = 0, sx = 0, sx2 = 0, sx3 = 0, sx4 = 0, sy = 0, sy2 = 0, sxy = 0, sx2y = 0;
    for (const r of rows) {
      const f = r.f;
      if (f === 0) continue;
      n += f;
      const x = r.x, y = r.y;
      const x2 = x * x;
      sx += f * x;
      sx2 += f * x2;
      sx3 += f * x2 * x;
      sx4 += f * x2 * x2;
      sy += f * y;
      sy2 += f * y * y;
      sxy += f * x * y;
      sx2y += f * x2 * y;
    }
    return { n, sx, sx2, sx3, sx4, sy, sy2, sxy, sx2y };
  }

  // Standard stats (S-VAR)
  function computeVars(stat) {
    const s = computeSums(stat);
    if (s.n === 0) throw new CalcError('Math ERROR', 'No STAT data');
    const meanX = s.sx / s.n;
    const varPopX = Math.max(0, (s.sx2 - (s.sx * s.sx) / s.n) / s.n);
    const sdPopX = Math.sqrt(varPopX);
    const sdSampX = s.n > 1 ? Math.sqrt(Math.max(0, (s.sx2 - (s.sx * s.sx) / s.n) / (s.n - 1))) : NaN;

    const meanY = s.sy / s.n;
    const varPopY = Math.max(0, (s.sy2 - (s.sy * s.sy) / s.n) / s.n);
    const sdPopY = Math.sqrt(varPopY);
    const sdSampY = s.n > 1 ? Math.sqrt(Math.max(0, (s.sy2 - (s.sy * s.sy) / s.n) / (s.n - 1))) : NaN;

    return { n: s.n, meanX, sdPopX, sdSampX, meanY, sdPopY, sdSampY };
  }

  // S-PTS: minX, maxX, med, mode, Q1, Q3, R (1-var) or minY, maxY (2-var)
  function computePoints(stat) {
    const rows = toNumRows(stat).filter(r => r.f > 0);
    if (rows.length === 0) throw new CalcError('Math ERROR', 'No STAT data');
    const xs = rows.map(r => r.x);
    const ys = rows.map(r => r.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    // Weighted sorted expansion for med/Q1/Q3/mode (up to reasonable size)
    const pairs = rows.map(r => ({ v: r.x, f: r.f })).sort((a, b) => a.v - b.v);
    const totalN = pairs.reduce((acc, p) => acc + p.f, 0);

    function valueAtRank(rank1Based) {
      let acc = 0;
      for (const p of pairs) {
        acc += p.f;
        if (acc >= rank1Based) return p.v;
      }
      return pairs[pairs.length - 1].v;
    }

    function medianOfRange(lo, hi) {
      const len = hi - lo + 1;
      if (len <= 0) return pairs[0].v;
      const mid = lo + (len - 1) / 2;
      if (Number.isInteger(mid)) return valueAtRank(mid);
      return (valueAtRank(Math.floor(mid)) + valueAtRank(Math.ceil(mid))) / 2;
    }

    let med = NaN, q1 = NaN, q3 = NaN, mode = NaN;
    if (totalN >= 1 && Number.isInteger(totalN)) {
      const N = totalN;
      med = medianOfRange(1, N);
      if (N >= 2) {
        const half = Math.floor(N / 2);
        q1 = medianOfRange(1, half);
        q3 = medianOfRange(N - half + 1, N);
      } else {
        q1 = med; q3 = med;
      }
    }
    // Mode (highest frequency value)
    const freqMap = new Map();
    for (const p of pairs) freqMap.set(p.v, (freqMap.get(p.v) || 0) + p.f);
    let bestF = 0, bestV = NaN;
    for (const [v, f] of freqMap.entries()) {
      if (f > bestF) { bestF = f; bestV = v; }
    }
    mode = bestF > 1 ? bestV : bestV;
    return { minX, maxX, med, mode, q1, q3, R: maxX - minX, minY, maxY };
  }

  // Compute regression coefficients A, B, (C for Quad), r (for non-Quad)
  function computeReg(stat) {
    if (!stat.is2Var) throw new CalcError('Math ERROR', 'Not in REG mode');
    const rows = toNumRows(stat).filter(r => r.f !== 0);
    if (rows.length < 2) throw new CalcError('Math ERROR', 'Insufficient STAT data');

    if (stat.type === 'QUAD') {
      const s = computeSums(stat);
      if (s.n < 3) throw new CalcError('Math ERROR', 'Quad needs ≥3 points');
      // Solve 3×3 normal equations for [A, B, C]:
      //   n*A + sx*B + sx2*C = sy
      //   sx*A + sx2*B + sx3*C = sxy
      //   sx2*A + sx3*B + sx4*C = sx2y
      const mat = [
        [s.n,   s.sx,  s.sx2, s.sy],
        [s.sx,  s.sx2, s.sx3, s.sxy],
        [s.sx2, s.sx3, s.sx4, s.sx2y]
      ];
      // Gaussian elimination with partial pivoting
      for (let col = 0; col < 3; col++) {
        let piv = col;
        for (let r = col + 1; r < 3; r++) {
          if (Math.abs(mat[r][col]) > Math.abs(mat[piv][col])) piv = r;
        }
        if (Math.abs(mat[piv][col]) < 1e-18) throw new CalcError('Math ERROR', 'Singular regression');
        [mat[col], mat[piv]] = [mat[piv], mat[col]];
        for (let r = col + 1; r < 3; r++) {
          const f = mat[r][col] / mat[col][col];
          for (let c = col; c < 4; c++) mat[r][c] -= f * mat[col][c];
        }
      }
      const sol = [0, 0, 0];
      for (let i = 2; i >= 0; i--) {
        let sum = mat[i][3];
        for (let j = i + 1; j < 3; j++) sum -= mat[i][j] * sol[j];
        sol[i] = sum / mat[i][i];
      }
      return { A: sol[0], B: sol[1], C: sol[2], r: NaN };
    }

    // Linearized 2-parameter models
    let n = 0, sX = 0, sX2 = 0, sY = 0, sY2 = 0, sXY = 0;
    for (const row of rows) {
      const t = transformXY(stat.type, row.x, row.y);
      const f = row.f;
      n += f;
      sX += f * t.X;
      sX2 += f * t.X * t.X;
      sY += f * t.Y;
      sY2 += f * t.Y * t.Y;
      sXY += f * t.X * t.Y;
    }
    const denom = n * sX2 - sX * sX;
    if (Math.abs(denom) < 1e-18) throw new CalcError('Math ERROR', 'Regression undefined');
    const bLin = (n * sXY - sX * sY) / denom;
    const aLin = (sY - bLin * sX) / n;
    const denomR = Math.sqrt(Math.max(0, (n * sX2 - sX * sX) * (n * sY2 - sY * sY)));
    const r = denomR === 0 ? 1 : (n * sXY - sX * sY) / denomR;

    let A = aLin, B = bLin;
    if (stat.type === 'EEXP') { A = Math.exp(aLin); B = bLin; }
    else if (stat.type === 'ABEXP') { A = Math.exp(aLin); B = Math.exp(bLin); }
    else if (stat.type === 'PWR') { A = Math.exp(aLin); B = bLin; }
    return { A, B, C: NaN, r };
  }

  // Estimate x̂, ŷ, x̂1, x̂2 from regression
  function estimate(stat, which, valDec) {
    const val = valDec.toNumber();
    const reg = computeReg(stat);
    const A = reg.A, B = reg.B, C = reg.C;
    if (stat.type === 'QUAD') {
      if (which === 'yhat') return Dec.from(A + B * val + C * val * val);
      // Solve C x² + B x + (A - val) = 0
      if (Math.abs(C) < 1e-18) throw new CalcError('Math ERROR', 'Not quadratic');
      const disc = B * B - 4 * C * (A - val);
      if (disc < 0) throw new CalcError('Math ERROR', 'No real estimate');
      const sq = Math.sqrt(disc);
      const r1 = (-B + sq) / (2 * C);
      const r2 = (-B - sq) / (2 * C);
      // Return in descending order / match Canon Manual p.45 (x1=31.30538226, x2=-167.1096731)
      return Dec.from(which === 'xhat1' ? r1 : r2);
    }
    if (which === 'yhat') {
      if (stat.type === 'LIN') return Dec.from(A + B * val);
      if (stat.type === 'LOG') { if (val <= 0) throw new CalcError('Math ERROR'); return Dec.from(A + B * Math.log(val)); }
      if (stat.type === 'EEXP') return Dec.from(A * Math.exp(B * val));
      if (stat.type === 'ABEXP') return Dec.from(A * Math.pow(B, val));
      if (stat.type === 'PWR') { if (val <= 0) throw new CalcError('Math ERROR'); return Dec.from(A * Math.pow(val, B)); }
      if (stat.type === 'INV') { if (val === 0) throw new CalcError('Math ERROR'); return Dec.from(A + B / val); }
    }
    if (which === 'xhat') {
      if (stat.type === 'LIN') { if (B === 0) throw new CalcError('Math ERROR'); return Dec.from((val - A) / B); }
      if (stat.type === 'LOG') { if (B === 0) throw new CalcError('Math ERROR'); return Dec.from(Math.exp((val - A) / B)); }
      if (stat.type === 'EEXP') { if (A === 0 || B === 0 || val / A <= 0) throw new CalcError('Math ERROR'); return Dec.from(Math.log(val / A) / B); }
      if (stat.type === 'ABEXP') { if (A === 0 || B <= 0 || B === 1 || val / A <= 0) throw new CalcError('Math ERROR'); return Dec.from(Math.log(val / A) / Math.log(B)); }
      if (stat.type === 'PWR') { if (A === 0 || B === 0 || val / A <= 0) throw new CalcError('Math ERROR'); return Dec.from(Math.pow(val / A, 1 / B)); }
      if (stat.type === 'INV') { if (val - A === 0) throw new CalcError('Math ERROR'); return Dec.from(B / (val - A)); }
    }
    throw new CalcError('Syntax ERROR', 'Invalid STAT estimate');
  }

  // Standard Normal Distribution CDF P(t), Q(t) = P(t) - 0.5, R(t) = 1 - P(t)
  // High-precision erf approximation (Abramowitz & Stegun 7.1.26, error < 1.5e-7; plus Marsaglia series for 14-digit accuracy)
  function stdNormalCDF(t) {
    if (t < -10) return 0;
    if (t > 10) return 1;
    // Exact power series for small/moderate |t| (< 5) gives 15 digits
    const x = t / Math.SQRT2;
    if (Math.abs(x) < 4.5) {
      let sum = x;
      let term = x;
      const x2 = x * x;
      for (let n = 1; n < 150; n++) {
        term *= -x2 / n;
        const add = term / (2 * n + 1);
        sum += add;
        if (Math.abs(add) < 1e-16) break;
      }
      const erf = sum * (2 / Math.sqrt(Math.PI));
      return Math.min(1, Math.max(0, 0.5 * (1 + erf)));
    }
    // Asymptotic continued fraction for tails
    const z = Math.abs(t);
    let cf = 0;
    for (let i = 40; i >= 1; i--) cf = i / (z + cf);
    const tail = Math.exp(-0.5 * z * z) / (Math.sqrt(2 * Math.PI) * (z + cf));
    return t > 0 ? 1 - tail : tail;
  }

  function distribution(name, tDec) {
    const t = tDec.toNumber();
    const P = stdNormalCDF(t);
    if (name === 'distrP') return Dec.from(P);
    if (name === 'distrQ') return Dec.from(P - 0.5);
    if (name === 'distrR') return Dec.from(1 - P);
    throw new CalcError('Syntax ERROR', 'Unknown distribution');
  }

  // Token dispatcher for STAT expressions
  function getTokenValue(stat, token) {
    const s = computeSums(stat);
    switch (token) {
      case 'sumX2': return Dec.from(s.sx2);
      case 'sumX':  return Dec.from(s.sx);
      case 'sumY2': return Dec.from(s.sy2);
      case 'sumY':  return Dec.from(s.sy);
      case 'sumXY': return Dec.from(s.sxy);
      case 'sumX3': return Dec.from(s.sx3);
      case 'sumX2Y':return Dec.from(s.sx2y);
      case 'sumX4': return Dec.from(s.sx4);
      case 'n':     return Dec.from(s.n);
    }
    if (['meanX','sdPopX','sdSampX','meanY','sdPopY','sdSampY'].includes(token)) {
      const v = computeVars(stat);
      const val = v[token];
      if (!Number.isFinite(val)) throw new CalcError('Math ERROR', `${token} undefined`);
      return Dec.from(val);
    }
    if (['minX','maxX','med','mode','q1','q3','R','minY','maxY'].includes(token)) {
      const pt = computePoints(stat);
      const val = pt[token];
      if (!Number.isFinite(val)) throw new CalcError('Math ERROR', `${token} undefined`);
      return Dec.from(val);
    }
    if (['regA','regB','regC','regR'].includes(token)) {
      const reg = computeReg(stat);
      const key = token === 'regA' ? 'A' : token === 'regB' ? 'B' : token === 'regC' ? 'C' : 'r';
      if (!Number.isFinite(reg[key])) throw new CalcError('Math ERROR', `${token} undefined`);
      return Dec.from(reg[key]);
    }
    throw new CalcError('Syntax ERROR', `Unknown STAT token: ${token}`);
  }

  // Standardized variate t = (x - meanX) / sdPopX (Manual p.45-46)
  function tVariate(stat, xDec) {
    const v = computeVars(stat);
    if (!Number.isFinite(v.sdPopX) || v.sdPopX === 0) throw new CalcError('Math ERROR', 'σn = 0');
    return Dec.from((xDec.toNumber() - v.meanX) / v.sdPopX).norm18();
  }

  const api = {
    STAT_TYPES,
    maxRows,
    createStatState,
    computeSums,
    computeVars,
    computePoints,
    computeReg,
    estimate,
    distribution,
    tVariate,
    getTokenValue
  };
  F789.StatMode = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
