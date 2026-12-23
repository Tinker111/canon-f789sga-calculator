/* Canon F-789SGA — Complex Number Engine (CPLX mode)
 * Supports rectangular (a + bi) and polar (r ∠ θ) operations,
 * exact rational/surd components when possible, and angle units (DEG/RAD/GRA).
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('./decimal.js').Dec;
  const CalcError = F789.CalcError || require('./decimal.js').CalcError;
  const Exact = F789.Exact || require('./exact.js').Exact;

  // Helper: Value = { dec: Dec, exact: Exact | null }
  function mkVal(dec, exact) {
    return { dec: dec || (exact ? exact.toDec() : Dec.ZERO), exact: exact || null };
  }
  const V_ZERO = mkVal(Dec.ZERO, Exact.ZERO);

  function vAdd(a, b) {
    return mkVal(a.dec.add(b.dec), (a.exact && b.exact) ? Exact.add(a.exact, b.exact) : null);
  }
  function vSub(a, b) {
    return mkVal(a.dec.sub(b.dec), (a.exact && b.exact) ? Exact.sub(a.exact, b.exact) : null);
  }
  function vMul(a, b) {
    return mkVal(a.dec.mul(b.dec), (a.exact && b.exact) ? Exact.mul(a.exact, b.exact) : null);
  }
  function vDiv(a, b) {
    return mkVal(a.dec.div(b.dec), (a.exact && b.exact) ? Exact.div(a.exact, b.exact) : null);
  }
  function vNeg(a) {
    return mkVal(a.dec.neg(), a.exact ? a.exact.neg() : null);
  }
  function vSqrt(a) {
    return mkVal(a.dec.sqrt(), a.exact ? Exact.sqrt(a.exact) : null);
  }
  function vIsZero(a) {
    return a.dec.isZero() || a.dec.order() < -20;
  }
  function vClean(a) {
    if (a.dec.isZero() || a.dec.order() < -20) return V_ZERO;
    return a;
  }

  class Complex {
    constructor(re, im) {
      this.re = vClean(re instanceof Dec ? mkVal(re, null) : re);
      this.im = vClean(im instanceof Dec ? mkVal(im, null) : im);
    }

    static fromReal(v) {
      return new Complex(v, V_ZERO);
    }

    static fromPolar(rVal, thetaVal, angleUnit) {
      const r = rVal instanceof Dec ? mkVal(rVal, null) : rVal;
      const th = thetaVal instanceof Dec ? mkVal(thetaVal, null) : thetaVal;
      const unit = angleUnit || 'DEG';
      const cosEx = th.exact ? Exact.trigCos(th, unit) : null;
      const sinEx = th.exact ? Exact.trigSin(th, unit) : null;
      const cosV = mkVal(Dec.cos(th.dec, unit), cosEx);
      const sinV = mkVal(Dec.sin(th.dec, unit), sinEx);
      return new Complex(vMul(r, cosV), vMul(r, sinV));
    }

    isReal() { return vIsZero(this.im); }
    isZero() { return vIsZero(this.re) && vIsZero(this.im); }

    neg() { return new Complex(vNeg(this.re), vNeg(this.im)); }
    conjg() { return new Complex(this.re, vNeg(this.im)); }
    realPart() { return this.re; }
    imagPart() { return this.im; }

    absVal() {
      if (vIsZero(this.im)) return mkVal(this.re.dec.abs(), this.re.exact ? this.re.exact.abs() : null);
      if (vIsZero(this.re)) return mkVal(this.im.dec.abs(), this.im.exact ? this.im.exact.abs() : null);
      const s = vAdd(vMul(this.re, this.re), vMul(this.im, this.im));
      return vSqrt(s);
    }

    argVal(angleUnit) {
      const unit = angleUnit || 'DEG';
      if (this.isZero()) return V_ZERO;
      const th = Dec.atan2(this.im.dec, this.re.dec, unit);
      // Try exact arg for common quadrant/axis values
      let ex = null;
      if (vIsZero(this.im)) {
        if (this.re.dec.isPos()) ex = Exact.ZERO;
        else ex = Exact._exactAngleFromDeg(180n, 1n, unit);
      } else if (vIsZero(this.re)) {
        ex = Exact._exactAngleFromDeg(this.im.dec.isPos() ? 90n : -90n, 1n, unit);
      } else if (this.re.dec.abs().sub(this.im.dec.abs()).abs().order() < -20) {
        const deg = this.re.dec.isPos()
          ? (this.im.dec.isPos() ? 45n : -45n)
          : (this.im.dec.isPos() ? 135n : -135n);
        ex = Exact._exactAngleFromDeg(deg, 1n, unit);
      }
      return mkVal(th, ex);
    }

    toPolar(angleUnit) {
      return { r: this.absVal(), theta: this.argVal(angleUnit) };
    }

    static add(a, b) {
      const ca = a instanceof Complex ? a : Complex.fromReal(a);
      const cb = b instanceof Complex ? b : Complex.fromReal(b);
      return new Complex(vAdd(ca.re, cb.re), vAdd(ca.im, cb.im));
    }

    static sub(a, b) {
      const ca = a instanceof Complex ? a : Complex.fromReal(a);
      const cb = b instanceof Complex ? b : Complex.fromReal(b);
      return new Complex(vSub(ca.re, cb.re), vSub(ca.im, cb.im));
    }

    static mul(a, b) {
      const ca = a instanceof Complex ? a : Complex.fromReal(a);
      const cb = b instanceof Complex ? b : Complex.fromReal(b);
      const re = vSub(vMul(ca.re, cb.re), vMul(ca.im, cb.im));
      const im = vAdd(vMul(ca.re, cb.im), vMul(ca.im, cb.re));
      return new Complex(re, im);
    }

    static div(a, b) {
      const ca = a instanceof Complex ? a : Complex.fromReal(a);
      const cb = b instanceof Complex ? b : Complex.fromReal(b);
      const denom = vAdd(vMul(cb.re, cb.re), vMul(cb.im, cb.im));
      if (vIsZero(denom)) throw new CalcError('Math ERROR', 'Division by zero');
      const re = vDiv(vAdd(vMul(ca.re, cb.re), vMul(ca.im, cb.im)), denom);
      const im = vDiv(vSub(vMul(ca.im, cb.re), vMul(ca.re, cb.im)), denom);
      return new Complex(re, im);
    }

    static powInt(a, n) {
      if (n === 0) return new Complex(mkVal(Dec.ONE, Exact.ONE), V_ZERO);
      if (n < 0) return Complex.div(new Complex(mkVal(Dec.ONE, Exact.ONE), V_ZERO), Complex.powInt(a, -n));
      let res = new Complex(mkVal(Dec.ONE, Exact.ONE), V_ZERO);
      let base = a;
      let k = n;
      while (k > 0) {
        if (k & 1) res = Complex.mul(res, base);
        k = Math.floor(k / 2);
        if (k > 0) base = Complex.mul(base, base);
      }
      return res;
    }

    static sqrt(a) {
      if (a.isZero()) return new Complex(V_ZERO, V_ZERO);
      if (vIsZero(a.im) && a.re.dec.isPos()) {
        return new Complex(vSqrt(a.re), V_ZERO);
      }
      if (vIsZero(a.im) && a.re.dec.isNeg()) {
        return new Complex(V_ZERO, vSqrt(vNeg(a.re)));
      }
      const r = a.absVal();
      const two = mkVal(Dec.TWO, Exact.rat(2n, 1n));
      const u = vSqrt(vDiv(vAdd(r, a.re), two));
      const vMag = vSqrt(vDiv(vSub(r, a.re), two));
      const v = a.im.dec.isNeg() ? vNeg(vMag) : vMag;
      return new Complex(u, v);
    }
  }

  Complex.I = new Complex(V_ZERO, mkVal(Dec.ONE, Exact.ONE));

  const api = { Complex, mkVal, V_ZERO };
  F789.Complex = Complex;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
