/* Canon F-789SGA — Matrix Engine (MATX mode, Manual pp.53-58)
 * 4 named matrices MatA..MatD (1×1 up to 4×4) + MatAns.
 * Operations: +, -, ×, scalar ×, pow (², ³, ⁻¹), Det, Trn, Ide, Adj, Inv, Abs.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;

  function create(rows, cols, fill) {
    if (rows < 1 || rows > 4 || cols < 1 || cols > 4) {
      throw new CalcError('Dimension ERROR', 'Matrix size must be 1..4');
    }
    const data = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push(fill ? Dec.from(fill[r][c]) : Dec.ZERO);
      }
      data.push(row);
    }
    return { rows, cols, data };
  }

  function clone(m) {
    return { rows: m.rows, cols: m.cols, data: m.data.map(r => r.slice()) };
  }

  function add(a, b) {
    if (a.rows !== b.rows || a.cols !== b.cols) throw new CalcError('Dimension ERROR', 'Size mismatch');
    const out = create(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < a.cols; c++)
        out.data[r][c] = a.data[r][c].add(b.data[r][c]).norm18();
    return out;
  }

  function sub(a, b) {
    if (a.rows !== b.rows || a.cols !== b.cols) throw new CalcError('Dimension ERROR', 'Size mismatch');
    const out = create(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < a.cols; c++)
        out.data[r][c] = a.data[r][c].sub(b.data[r][c]).norm18();
    return out;
  }

  function negate(a) {
    const out = create(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < a.cols; c++)
        out.data[r][c] = a.data[r][c].neg();
    return out;
  }

  function scalarMul(a, s) {
    const sc = Dec.from(s);
    const out = create(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < a.cols; c++)
        out.data[r][c] = a.data[r][c].mul(sc).checkRange().norm18();
    return out;
  }

  function mul(a, b) {
    if (a.cols !== b.rows) throw new CalcError('Dimension ERROR', 'Incompatible multiply');
    const out = create(a.rows, b.cols);
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < b.cols; c++) {
        let sum = Dec.ZERO;
        for (let k = 0; k < a.cols; k++) {
          sum = sum.add(a.data[r][k].mul(b.data[k][c]));
        }
        out.data[r][c] = sum.checkRange().norm18();
      }
    }
    return out;
  }

  function trn(a) {
    const out = create(a.cols, a.rows);
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < a.cols; c++)
        out.data[c][r] = a.data[r][c];
    return out;
  }

  function ide(n) {
    if (n < 1 || n > 4) throw new CalcError('Dimension ERROR', 'Identity size 1..4');
    const out = create(n, n);
    for (let i = 0; i < n; i++) out.data[i][i] = Dec.ONE;
    return out;
  }

  function abs(a) {
    const out = create(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < a.cols; c++)
        out.data[r][c] = a.data[r][c].abs();
    return out;
  }

  function minor(a, skipR, skipC) {
    const n = a.rows - 1;
    const out = create(n, n);
    let dr = 0;
    for (let r = 0; r < a.rows; r++) {
      if (r === skipR) continue;
      let dc = 0;
      for (let c = 0; c < a.cols; c++) {
        if (c === skipC) continue;
        out.data[dr][dc] = a.data[r][c];
        dc++;
      }
      dr++;
    }
    return out;
  }

  function det(a) {
    if (a.rows !== a.cols) throw new CalcError('Dimension ERROR', 'Determinant requires square matrix');
    const n = a.rows;
    if (n === 1) return a.data[0][0];
    if (n === 2) {
      return a.data[0][0].mul(a.data[1][1]).sub(a.data[0][1].mul(a.data[1][0])).norm18();
    }
    let sum = Dec.ZERO;
    for (let c = 0; c < n; c++) {
      const sign = (c % 2 === 0) ? Dec.ONE : Dec.NEG_ONE;
      const cof = sign.mul(det(minor(a, 0, c)));
      sum = sum.add(a.data[0][c].mul(cof));
    }
    return sum.checkRange().norm18();
  }

  // Adjoint (adjugate) = transpose of cofactor matrix (Manual p.57)
  function adj(a) {
    if (a.rows !== a.cols) throw new CalcError('Dimension ERROR', 'Adjoint requires square matrix');
    const n = a.rows;
    if (n === 1) return ide(1);
    const out = create(n, n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const sign = ((r + c) % 2 === 0) ? Dec.ONE : Dec.NEG_ONE;
        out.data[c][r] = sign.mul(det(minor(a, r, c))).norm18();
      }
    }
    return out;
  }

  function inv(a) {
    if (a.rows !== a.cols) throw new CalcError('Dimension ERROR', 'Inverse requires square matrix');
    const d = det(a);
    if (d.isZero() || d.order() < -20) throw new CalcError('Math ERROR', 'Singular matrix');
    const aj = adj(a);
    const out = create(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < a.cols; c++)
        out.data[r][c] = aj.data[r][c].div(d).norm18();
    return out;
  }

  function pow(a, n) {
    if (a.rows !== a.cols) throw new CalcError('Dimension ERROR', 'Matrix power requires square matrix');
    if (n === 0) return ide(a.rows);
    if (n === -1) return inv(a);
    if (n < 0) return pow(inv(a), -n);
    if (n > 20) throw new CalcError('Math ERROR', 'Matrix power too large');
    let res = ide(a.rows);
    let base = clone(a);
    let k = n;
    while (k > 0) {
      if (k & 1) res = mul(res, base);
      k = Math.floor(k / 2);
      if (k > 0) base = mul(base, base);
    }
    return res;
  }

  const api = { create, clone, add, sub, negate, scalarMul, mul, trn, ide, abs, det, adj, inv, pow };
  F789.MatrixMode = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
