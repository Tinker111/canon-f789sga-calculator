/* Canon F-789SGA — Function (x, y) Table Mode (TABLE, Manual p.63)
 * Generates up to 30 (X, f(X)) rows. Throws 'Insufficient MEM' if > 30 rows.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;
  const Evaluator = F789.Evaluator || require('../core/evaluator.js');

  const MAX_ROWS = 30;

  function generate(exprSeq, startDec, endDec, stepDec, ctx) {
    const start = Dec.from(startDec);
    const end = Dec.from(endDec);
    const step = Dec.from(stepDec);
    if (step.lte(Dec.ZERO)) throw new CalcError('Argument ERROR', 'Step must be > 0');
    if (end.lt(start)) throw new CalcError('Argument ERROR', 'End must be >= Start');
    // Check row count limit (30 max per Canon Manual p.63)
    const countDec = end.sub(start).div(step).floor().add(Dec.ONE);
    if (countDec.gt(Dec.fromInt(MAX_ROWS))) {
      throw new CalcError('Insufficient MEM', 'Max 30 table rows');
    }
    const count = Number(countDec.toBigInt());
    const rows = [];
    for (let i = 0; i < count; i++) {
      const xVal = start.add(step.mul(Dec.fromInt(i))).norm18();
      const subCtx = Object.assign({}, ctx, {
        mode: 'COMP',
        vars: Object.assign({}, ctx.vars, { X: Evaluator.realVal(xVal, null) })
      });
      const resArr = Evaluator.evaluateSeq(exprSeq, subCtx);
      const yRes = resArr[resArr.length - 1];
      if (!yRes || yRes.kind !== 'real') {
        throw new CalcError('Math ERROR', 'Non-real table value');
      }
      rows.push({ x: xVal, fx: yRes.dec });
    }
    return rows;
  }

  const api = { generate, MAX_ROWS };
  F789.TableMode = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
