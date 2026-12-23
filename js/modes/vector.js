/* Canon F-789SGA — Vector Engine (VCTR mode, Manual pp.58-62)
 * 4 named vectors VctA..VctD (2D or 3D) + VctAns.
 * Operations: +, -, scalar ×/÷, Dot (·), Cross (×), Abs (magnitude).
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;

  function create(dim, values) {
    if (dim !== 2 && dim !== 3) throw new CalcError('Dimension ERROR', 'Vector dim must be 2 or 3');
    const arr = [];
    for (let i = 0; i < dim; i++) {
      arr.push(values ? Dec.from(values[i] || 0) : Dec.ZERO);
    }
    return { dim, values: arr };
  }

  function clone(v) {
    return { dim: v.dim, values: v.values.slice() };
  }

  function add(a, b) {
    if (a.dim !== b.dim) throw new CalcError('Dimension ERROR', 'Vector dim mismatch');
    return { dim: a.dim, values: a.values.map((x, i) => x.add(b.values[i]).norm18()) };
  }

  function sub(a, b) {
    if (a.dim !== b.dim) throw new CalcError('Dimension ERROR', 'Vector dim mismatch');
    return { dim: a.dim, values: a.values.map((x, i) => x.sub(b.values[i]).norm18()) };
  }

  function negate(a) {
    return { dim: a.dim, values: a.values.map(x => x.neg()) };
  }

  function scalarMul(a, s) {
    const sc = Dec.from(s);
    return { dim: a.dim, values: a.values.map(x => x.mul(sc).checkRange().norm18()) };
  }

  function dot(a, b) {
    if (a.dim !== b.dim) throw new CalcError('Dimension ERROR', 'Vector dim mismatch');
    let sum = Dec.ZERO;
    for (let i = 0; i < a.dim; i++) sum = sum.add(a.values[i].mul(b.values[i]));
    return sum.checkRange().norm18();
  }

  function cross(a, b) {
    if (a.dim !== b.dim) throw new CalcError('Dimension ERROR', 'Vector dim mismatch');
    const ax = a.values[0], ay = a.values[1], az = a.dim === 3 ? a.values[2] : Dec.ZERO;
    const bx = b.values[0], by = b.values[1], bz = b.dim === 3 ? b.values[2] : Dec.ZERO;
    return {
      dim: 3,
      values: [
        ay.mul(bz).sub(az.mul(by)).norm18(),
        az.mul(bx).sub(ax.mul(bz)).norm18(),
        ax.mul(by).sub(ay.mul(bx)).norm18()
      ]
    };
  }

  function abs(a) {
    let sum = Dec.ZERO;
    for (let i = 0; i < a.dim; i++) sum = sum.add(a.values[i].mul(a.values[i]));
    return sum.sqrt().checkRange().norm18();
  }

  const api = { create, clone, add, sub, negate, scalarMul, dot, cross, abs };
  F789.VectorMode = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
