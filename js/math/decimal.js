/* Canon F-789SGA — BigInt High-Precision Decimal Engine & CalcError
 * Internal working precision: 26 significant digits (guard digits)
 * Canon spec: 18 internal digits, 10 display digits, range ±1e-99 to ±9.999999999e99 or 0
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};

  // ---- Typed Calculator Error (all 9 Canon F-789SGA error messages, Manual p.16) ----
  class CalcError extends Error {
    constructor(type, message, tokenIndex) {
      super(message || type);
      this.name = 'CalcError';
      this.type = type; // 'Math ERROR' | 'Stack ERROR' | 'Syntax ERROR' | 'Insufficient MEM' | 'Dimension ERROR' | "Can't Solve" | 'Variable ERROR' | 'Time Out ERROR' | 'Argument ERROR'
      this.tokenIndex = (typeof tokenIndex === 'number') ? tokenIndex : null;
    }
  }

  // ---- Constants for BigInt arithmetic ----
  const WORK_PREC = 28; // working significant digits
  const TRIG_PREC = 30;
  const MAX_EXP = 99;
  const MIN_EXP = -99;

  // Precomputed powers of 10
  const POW10_CACHE = [1n];
  function pow10(n) {
    if (n < 0) throw new Error('Negative pow10');
    if (n < POW10_CACHE.length) return POW10_CACHE[n];
    if (n <= 400) {
      while (POW10_CACHE.length <= n) {
        POW10_CACHE.push(POW10_CACHE[POW10_CACHE.length - 1] * 10n);
      }
      return POW10_CACHE[n];
    }
    return 10n ** BigInt(n);
  }

  function bigAbs(x) {
    return x < 0n ? -x : x;
  }

  function bigDigitLen(x) {
    if (x === 0n) return 1;
    const s = (x < 0n ? -x : x).toString();
    return s.length;
  }

  function bigRoundDiv(num, den) {
    // Round half away from zero for positive/negative num, positive den
    if (den === 0n) throw new CalcError('Math ERROR', 'Division by zero');
    const neg = (num < 0n) !== (den < 0n);
    const a = num < 0n ? -num : num;
    const b = den < 0n ? -den : den;
    let q = a / b;
    const r = a % b;
    if (r * 2n >= b) q += 1n;
    return neg ? -q : q;
  }

  function bigFloorDiv(num, den) {
    const q = num / den;
    const r = num % den;
    if (r !== 0n && ((r < 0n) !== (den < 0n))) return q - 1n;
    return q;
  }

  function bigSqrtInt(n) {
    if (n < 0n) throw new CalcError('Math ERROR', 'Sqrt of negative');
    if (n < 2n) return n;
    const bits = n.toString(2).length;
    let x = 1n << BigInt((bits + 1) >> 1);
    while (true) {
      const y = (x + n / x) >> 1n;
      if (y >= x) return x;
      x = y;
    }
  }

  // Normalized Decimal: value = sign * coeff * 10^exp
  // where coeff >= 0n, if coeff === 0n then sign = 1, exp = 0
  // Magnitude order is floor(log10(|val|)) = coeff.toString().length - 1 + exp
  class Dec {
    constructor(sign, coeff, exp, prec) {
      const p = prec || WORK_PREC;
      if (coeff === 0n) {
        this.sign = 1;
        this.coeff = 0n;
        this.sc = 0;
        return;
      }
      if (coeff < 0n) {
        sign = -sign;
        coeff = -coeff;
      }
      let s = coeff.toString();
      let len = s.length;
      if (len > p) {
        const drop = len - p;
        const div = pow10(drop);
        coeff = bigRoundDiv(coeff, div);
        exp += drop;
        s = coeff.toString();
        len = s.length;
        if (len > p) {
          // Carry overflowed digit count
          coeff = bigRoundDiv(coeff, 10n);
          exp += 1;
          s = coeff.toString();
          len = s.length;
        }
      }
      // Strip trailing zeros for canonical cleanliness
      let tz = 0;
      for (let i = len - 1; i > 0; i--) {
        if (s.charCodeAt(i) === 48) tz++;
        else break;
      }
      if (tz > 0) {
        coeff = coeff / pow10(tz);
        exp += tz;
      }
      this.sign = sign < 0 ? -1 : 1;
      this.coeff = coeff;
      this.sc = exp;
    }

    // Order of magnitude: floor(log10(|this|))
    order() {
      if (this.coeff === 0n) return -Infinity;
      return this.coeff.toString().length - 1 + this.sc;
    }

    // Enforce Canon F-789SGA range ±1e-99 to ±9.999999999e99 or 0
    checkRange() {
      if (this.coeff === 0n) return Dec.ZERO;
      const ord = this.order();
      if (ord > MAX_EXP) {
        throw new CalcError('Math ERROR', 'Overflow');
      }
      if (ord < MIN_EXP) {
        return Dec.ZERO;
      }
      return this;
    }

    // Round to Canon internal 18 significant digits and check range
    norm18() {
      if (this.coeff === 0n) return Dec.ZERO;
      const r = new Dec(this.sign, this.coeff, this.sc, 18);
      return r.checkRange();
    }

    isZero() { return this.coeff === 0n; }
    isNeg() { return this.coeff !== 0n && this.sign < 0; }
    isPos() { return this.coeff !== 0n && this.sign > 0; }

    isInt() {
      if (this.coeff === 0n) return true;
      return this.sc >= 0;
    }

    toBigInt() {
      if (this.coeff === 0n) return 0n;
      if (this.sc < 0) {
        const val = this.coeff / pow10(-this.sc);
        return this.sign < 0 ? -val : val;
      }
      const val = this.coeff * pow10(this.sc);
      return this.sign < 0 ? -val : val;
    }

    toNumber() {
      if (this.coeff === 0n) return 0;
      const ord = this.order();
      if (ord > 307) return this.sign < 0 ? -Infinity : Infinity;
      if (ord < -323) return 0;
      return Number(this.toSciString(17));
    }

    neg() {
      if (this.coeff === 0n) return Dec.ZERO;
      const d = Object.create(Dec.prototype);
      d.sign = -this.sign;
      d.coeff = this.coeff;
      d.sc = this.sc;
      return d;
    }

    abs() {
      if (this.coeff === 0n || this.sign > 0) return this;
      const d = Object.create(Dec.prototype);
      d.sign = 1;
      d.coeff = this.coeff;
      d.sc = this.sc;
      return d;
    }

    cmp(other) {
      const b = Dec.from(other);
      if (this.coeff === 0n && b.coeff === 0n) return 0;
      if (this.coeff === 0n) return b.sign > 0 ? -1 : 1;
      if (b.coeff === 0n) return this.sign > 0 ? 1 : -1;
      if (this.sign !== b.sign) return this.sign > b.sign ? 1 : -1;
      const s = this.sign;
      const o1 = this.order();
      const o2 = b.order();
      if (o1 !== o2) return (o1 > o2 ? 1 : -1) * s;
      // Compare aligned coefficients
      if (this.sc === b.sc) {
        if (this.coeff === b.coeff) return 0;
        return (this.coeff > b.coeff ? 1 : -1) * s;
      }
      if (this.sc > b.sc) {
        const diff = this.sc - b.sc;
        const c1 = this.coeff * pow10(diff);
        if (c1 === b.coeff) return 0;
        return (c1 > b.coeff ? 1 : -1) * s;
      } else {
        const diff = b.sc - this.sc;
        const c2 = b.coeff * pow10(diff);
        if (this.coeff === c2) return 0;
        return (this.coeff > c2 ? 1 : -1) * s;
      }
    }

    eq(other) { return this.cmp(other) === 0; }
    lt(other) { return this.cmp(other) < 0; }
    lte(other) { return this.cmp(other) <= 0; }
    gt(other) { return this.cmp(other) > 0; }
    gte(other) { return this.cmp(other) >= 0; }

    add(other, prec) {
      const b = Dec.from(other);
      if (this.coeff === 0n) return b;
      if (b.coeff === 0n) return this;
      const p = prec || WORK_PREC;
      const o1 = this.order();
      const o2 = b.order();
      // Short-circuit if magnitudes differ far beyond working precision
      if (o1 - o2 > p + 3) return this;
      if (o2 - o1 > p + 3) return b;

      const minExp = Math.min(this.sc, b.sc);
      let c1 = this.coeff * pow10(this.sc - minExp);
      let c2 = b.coeff * pow10(b.sc - minExp);
      if (this.sign < 0) c1 = -c1;
      if (b.sign < 0) c2 = -c2;
      const sum = c1 + c2;
      if (sum === 0n) return Dec.ZERO;
      return new Dec(sum < 0n ? -1 : 1, sum < 0n ? -sum : sum, minExp, p);
    }

    sub(other, prec) {
      const b = Dec.from(other);
      if (b.coeff === 0n) return this;
      return this.add(b.neg(), prec);
    }

    mul(other, prec) {
      const b = Dec.from(other);
      if (this.coeff === 0n || b.coeff === 0n) return Dec.ZERO;
      const p = prec || WORK_PREC;
      return new Dec(this.sign * b.sign, this.coeff * b.coeff, this.sc + b.sc, p);
    }

    div(other, prec) {
      const b = Dec.from(other);
      if (b.coeff === 0n) throw new CalcError('Math ERROR', 'Division by zero');
      if (this.coeff === 0n) return Dec.ZERO;
      const p = prec || WORK_PREC;
      const l1 = this.coeff.toString().length;
      const l2 = b.coeff.toString().length;
      // Scale numerator so quotient has at least p + 2 digits
      const shift = Math.max(0, p + 2 + l2 - l1);
      const q = bigRoundDiv(this.coeff * pow10(shift), b.coeff);
      return new Dec(this.sign * b.sign, q, this.sc - b.sc - shift, p);
    }

    trunc() {
      if (this.coeff === 0n) return Dec.ZERO;
      if (this.sc >= 0) return this;
      const drop = -this.sc;
      if (drop >= this.coeff.toString().length) return Dec.ZERO;
      return new Dec(this.sign, this.coeff / pow10(drop), 0);
    }

    floor() {
      if (this.coeff === 0n || this.sc >= 0) return this;
      const t = this.trunc();
      if (this.sign < 0 && !this.eq(t)) {
        return t.sub(Dec.ONE);
      }
      return t;
    }

    ceil() {
      if (this.coeff === 0n || this.sc >= 0) return this;
      const t = this.trunc();
      if (this.sign > 0 && !this.eq(t)) {
        return t.add(Dec.ONE);
      }
      return t;
    }

    // Round to n decimal places (like Fix n)
    roundToFixed(n) {
      if (this.coeff === 0n) return Dec.ZERO;
      const targetExp = -n;
      if (this.sc >= targetExp) return this;
      const drop = targetExp - this.sc;
      const len = this.coeff.toString().length;
      if (drop > len) return Dec.ZERO;
      const c = bigRoundDiv(this.coeff, pow10(drop));
      if (c === 0n) return Dec.ZERO;
      return new Dec(this.sign, c, targetExp);
    }

    // Round to n significant digits (like Sci n)
    roundToSig(n) {
      if (this.coeff === 0n) return Dec.ZERO;
      const sig = Math.max(1, n);
      return new Dec(this.sign, this.coeff, this.sc, sig);
    }

    // Floored modulo (Canon F-789SGA Manual p.33: Mod(23,5)=3, Mod(-23,5)=2)
    mod(other) {
      const b = Dec.from(other);
      if (b.isZero()) return this;
      const q = this.div(b).floor();
      return this.sub(q.mul(b));
    }

    // Exact remainder using trunc (for trig angle reduction)
    remTrunc(other) {
      const b = Dec.from(other);
      if (b.isZero()) throw new CalcError('Math ERROR', 'Division by zero');
      const q = this.div(b, WORK_PREC + 6).trunc();
      return this.sub(q.mul(b, WORK_PREC + 6), WORK_PREC + 6);
    }

    // ---- Square Root (Newton on BigInt) ----
    sqrt(prec) {
      const p = prec || WORK_PREC;
      if (this.coeff === 0n) return Dec.ZERO;
      if (this.sign < 0) throw new CalcError('Math ERROR', 'Sqrt of negative number');
      // Shift exponent to be even and ensure at least 2*p+2 digits under root
      let c = this.coeff;
      let e = this.sc;
      if (e % 2 !== 0) {
        c *= 10n;
        e -= 1;
      }
      const needLen = 2 * (p + 2);
      const curLen = c.toString().length;
      let addPairs = 0;
      if (curLen < needLen) {
        addPairs = Math.ceil((needLen - curLen) / 2);
        c *= pow10(addPairs * 2);
        e -= addPairs * 2;
      }
      const r = bigSqrtInt(c);
      // Round r cleanly by computing one more digit via 2 extra precision
      return new Dec(1, r, e / 2, p);
    }

    // ---- Cube Root (Newton iteration on Dec) ----
    cbrt(prec) {
      const p = prec || WORK_PREC;
      if (this.coeff === 0n) return Dec.ZERO;
      const neg = this.sign < 0;
      const a = this.abs();
      // Initial guess from float
      const ord = a.order();
      const approxExp = Math.floor(ord / 3);
      const mant = a.mul(Dec.fromPow10(-approxExp * 3));
      let x = Dec.from(Math.cbrt(mant.toNumber())).mul(Dec.fromPow10(approxExp));
      if (x.isZero()) x = Dec.fromPow10(approxExp);
      const wp = p + 4;
      for (let i = 0; i < 40; i++) {
        const x2 = x.mul(x, wp);
        const next = x.mul(Dec.TWO, wp).add(a.div(x2, wp), wp).div(Dec.THREE, wp);
        if (next.sub(x, wp).isZero() || Math.abs(next.order() - next.sub(x, wp).order()) > p + 1) {
          x = next;
          break;
        }
        x = next;
      }
      const res = new Dec(neg ? -1 : 1, x.coeff, x.sc, p);
      return res;
    }

    // ---- Exponential exp(x) ----
    exp(prec) {
      const p = prec || WORK_PREC;
      if (this.coeff === 0n) return Dec.ONE;
      const nVal = this.toNumber();
      if (nVal > 230.2585092994046) {
        throw new CalcError('Math ERROR', 'exp overflow');
      }
      if (nVal < -228) {
        return Dec.ZERO;
      }
      const wp = p + 8;
      // Argument reduction: divide by 2^k until |x| < 0.25
      let x = this;
      let k = 0;
      while (x.order() >= 0) {
        x = x.div(Dec.TWO, wp);
        k++;
      }
      // Also shrink a bit more for ultra-fast Taylor convergence
      while (x.order() >= -1 && k < 12) {
        x = x.div(Dec.TWO, wp);
        k++;
      }
      // Taylor sum: sum x^n / n!
      let sum = Dec.ONE;
      let term = Dec.ONE;
      for (let n = 1; n < 200; n++) {
        term = term.mul(x, wp).div(Dec.fromInt(n), wp);
        if (term.isZero() || term.order() < -wp) break;
        sum = sum.add(term, wp);
      }
      // Square k times
      for (let i = 0; i < k; i++) {
        sum = sum.mul(sum, wp);
      }
      const res = new Dec(sum.sign, sum.coeff, sum.sc, p);
      return res.checkRange();
    }

    // ---- Natural Log ln(x) ----
    ln(prec) {
      const p = prec || WORK_PREC;
      if (this.coeff === 0n || this.sign < 0) {
        throw new CalcError('Math ERROR', 'ln domain error');
      }
      if (this.eq(Dec.ONE)) return Dec.ZERO;
      const wp = p + 8;
      // Reduce x = m * 10^e where 1 <= m < 10
      const e = this.order();
      let m = new Dec(1, this.coeff, this.sc - e, wp);
      // Use Halley/sqrt reduction so m is close to 1 (|m - 1| < 0.15)
      let sq = 0;
      while (m.gt(Dec.from('1.35')) && sq < 16) {
        m = m.sqrt(wp);
        sq++;
      }
      while (m.lt(Dec.from('0.74')) && sq < 16) {
        m = m.sqrt(wp);
        sq++;
      }
      // Artanh series: ln(m) = 2 * sum (y^(2n+1) / (2n+1)), y = (m-1)/(m+1)
      const y = m.sub(Dec.ONE, wp).div(m.add(Dec.ONE, wp), wp);
      const y2 = y.mul(y, wp);
      let term = y;
      let sum = y;
      for (let n = 1; n < 200; n++) {
        term = term.mul(y2, wp);
        const addend = term.div(Dec.fromInt(2 * n + 1), wp);
        if (addend.isZero() || addend.order() < sum.order() - wp) break;
        sum = sum.add(addend, wp);
      }
      let lnm = sum.mul(Dec.TWO, wp);
      if (sq > 0) {
        lnm = lnm.mul(Dec.fromInt(1 << sq), wp);
      }
      const total = e === 0 ? lnm : lnm.add(Dec.fromInt(e).mul(Dec.LN10, wp), wp);
      return new Dec(total.sign, total.coeff, total.sc, p);
    }

    log10(prec) {
      const p = prec || WORK_PREC;
      if (this.coeff === 0n || this.sign < 0) {
        throw new CalcError('Math ERROR', 'log domain error');
      }
      // Exact powers of 10: coeff === 1n
      if (this.coeff === 1n) {
        return Dec.fromInt(this.sc);
      }
      const wp = p + 6;
      return new Dec(1, 1n, 0, wp).mul(this.ln(wp).div(Dec.LN10, wp), p);
    }

    logBase(base, prec) {
      const b = Dec.from(base);
      if (b.lte(Dec.ZERO) || b.eq(Dec.ONE) || this.lte(Dec.ZERO)) {
        throw new CalcError('Math ERROR', 'log base domain error');
      }
      const wp = (prec || WORK_PREC) + 6;
      return this.ln(wp).div(b.ln(wp), prec || WORK_PREC);
    }

    // ---- Integer Power ----
    powInt(n, prec) {
      const p = prec || WORK_PREC;
      if (n === 0) {
        if (this.isZero()) return Dec.ONE; // 0^0 = 1 standard on Canon/Casio
        return Dec.ONE;
      }
      if (this.isZero()) {
        if (n < 0) throw new CalcError('Math ERROR', 'Division by zero');
        return Dec.ZERO;
      }
      const neg = n < 0;
      let k = Math.abs(n);
      const wp = p + 6;
      let result = Dec.ONE;
      let base = this;
      while (k > 0) {
        if (k & 1) result = result.mul(base, wp);
        k = Math.floor(k / 2);
        if (k > 0) base = base.mul(base, wp);
        // Early overflow check
        if (result.order() > 105 && !neg) {
          throw new CalcError('Math ERROR', 'Overflow');
        }
      }
      if (neg) result = Dec.ONE.div(result, wp);
      return new Dec(result.sign, result.coeff, result.sc, p).checkRange();
    }

    // ---- General Power x^y ----
    pow(yVal, prec) {
      const p = prec || WORK_PREC;
      const y = Dec.from(yVal);
      if (y.isZero()) {
        return Dec.ONE;
      }
      if (y.isInt()) {
        const yAbs = y.abs();
        if (yAbs.lte(Dec.fromInt(10000))) {
          return this.powInt(Number(y.toBigInt()), p);
        }
      }
      if (this.isZero()) {
        if (y.isNeg()) throw new CalcError('Math ERROR', '0 to negative power');
        return Dec.ZERO;
      }
      if (this.isPos()) {
        const wp = p + 8;
        const lnx = this.ln(wp);
        const prod = y.mul(lnx, wp);
        // Check range: 10^100 => ln ~ 230.2585
        const pn = prod.toNumber();
        if (pn > 230.2585092994046) throw new CalcError('Math ERROR', 'Overflow');
        if (pn < -228) return Dec.ZERO;
        return prod.exp(p).checkRange();
      }
      // Negative base: only valid if y = m / (2n+1) (odd denominator)
      const rat = Dec._approxOddDenomRational(y);
      if (rat && (rat.den % 2n === 1n)) {
        const mag = this.abs().pow(y, p);
        const sign = (bigAbs(rat.num) % 2n === 1n) ? -1 : 1;
        return (sign < 0 ? mag.neg() : mag).checkRange();
      }
      throw new CalcError('Math ERROR', 'Negative base with non-odd-denominator power');
    }

    // ---- nth root: x^(1/n) (Manual: this is index, arg is radicand) ----
    static nthRoot(indexVal, radicandVal, prec) {
      const p = prec || WORK_PREC;
      const idx = Dec.from(indexVal);
      const rad = Dec.from(radicandVal);
      if (idx.isZero()) throw new CalcError('Math ERROR', '0th root');
      if (rad.isZero()) {
        if (idx.isNeg()) throw new CalcError('Math ERROR', '0 to negative power');
        return Dec.ZERO;
      }
      if (idx.eq(Dec.TWO)) return rad.sqrt(p);
      if (idx.eq(Dec.THREE)) return rad.cbrt(p);
      if (rad.isNeg()) {
        // Odd integer index or (odd)/(int)
        if (idx.isInt()) {
          const k = bigAbs(idx.toBigInt());
          if (k % 2n === 1n) {
            const wp = p + 6;
            const res = rad.abs().pow(Dec.ONE.div(idx, wp), p);
            return res.neg().checkRange();
          }
          throw new CalcError('Math ERROR', 'Even root of negative');
        }
        const rat = Dec._approxOddDenomRational(idx);
        if (rat && (bigAbs(rat.num) % 2n === 1n)) {
          const wp = p + 6;
          const res = rad.abs().pow(Dec.ONE.div(idx, wp), p);
          const sign = (bigAbs(rat.den) % 2n === 1n) ? -1 : 1;
          return (sign < 0 ? res.neg() : res).checkRange();
        }
        throw new CalcError('Math ERROR', 'Invalid root of negative');
      }
      const wp = p + 6;
      return rad.pow(Dec.ONE.div(idx, wp), p);
    }

    static _approxOddDenomRational(dec) {
      // Quick check for common odd-denominator fractions (1/3, 2/3, 1/5, ..., up to den 999)
      const x = dec.toNumber();
      if (!isFinite(x)) return null;
      const sign = x < 0 ? -1n : 1n;
      const ax = Math.abs(x);
      let h0 = 0n, h1 = 1n, k0 = 1n, k1 = 0n;
      let rem = ax;
      for (let i = 0; i < 20; i++) {
        const a = Math.floor(rem);
        const h2 = BigInt(a) * h1 + h0;
        const k2 = BigInt(a) * k1 + k0;
        if (k2 > 1000n) break;
        const approx = Number(h2) / Number(k2);
        if (Math.abs(approx - ax) < 1e-12) {
          return { num: sign * h2, den: k2 };
        }
        h0 = h1; h1 = h2;
        k0 = k1; k1 = k2;
        const frac = rem - a;
        if (frac < 1e-15) break;
        rem = 1 / frac;
      }
      return null;
    }

    // ---- Trigonometry with exact angle unit handling ----
    static _toRadExactAndCheck(angle, unit, isTan) {
      const a = Dec.from(angle);
      const u = unit || 'DEG';
      const ax = a.abs();
      if (u === 'DEG') {
        if (ax.gte(Dec.from('9e9'))) throw new CalcError('Math ERROR', 'Angle out of range');
        // Exact reduction mod 360 in decimal
        let r = a.mod(Dec.fromInt(360)); // [0, 360)
        const rn = r.toNumber();
        if (isTan && (r.eq(Dec.fromInt(90)) || r.eq(Dec.fromInt(270)))) {
          throw new CalcError('Math ERROR', 'tan undefined');
        }
        return { unit: 'DEG', deg: r, special: Dec._degSpecial(r) };
      }
      if (u === 'GRA') {
        if (ax.gte(Dec.from('1e10'))) throw new CalcError('Math ERROR', 'Angle out of range');
        let r = a.mod(Dec.fromInt(400)); // [0, 400)
        if (isTan && (r.eq(Dec.fromInt(100)) || r.eq(Dec.fromInt(300)))) {
          throw new CalcError('Math ERROR', 'tan undefined');
        }
        const deg = r.mul(Dec.from('0.9'));
        return { unit: 'GRA', deg: deg, special: Dec._degSpecial(deg) };
      }
      // RAD
      if (ax.gte(Dec.from('157079632.7'))) throw new CalcError('Math ERROR', 'Angle out of range');
      const twoPi = Dec.TWO.mul(Dec.PI_30, TRIG_PREC);
      let r = a.mod(twoPi); // [0, 2π)
      // Snap tiny differences near 0, π/2, π, 3π/2, 2π
      const halfPi = Dec.PI_30.div(Dec.TWO, TRIG_PREC);
      const tol = Dec.from('1e-18');
      if (r.abs().lte(tol) || r.sub(twoPi).abs().lte(tol)) return { rad: Dec.ZERO, special: 0 };
      if (r.sub(halfPi).abs().lte(tol)) {
        if (isTan) throw new CalcError('Math ERROR', 'tan undefined');
        return { rad: halfPi, special: 90 };
      }
      if (r.sub(Dec.PI_30).abs().lte(tol)) return { rad: Dec.PI_30, special: 180 };
      if (r.sub(halfPi.mul(Dec.THREE)).abs().lte(tol)) {
        if (isTan) throw new CalcError('Math ERROR', 'tan undefined');
        return { rad: r, special: 270 };
      }
      return { rad: r, special: null };
    }

    static _degSpecial(deg) {
      if (deg.eq(Dec.ZERO) || deg.eq(Dec.fromInt(360))) return 0;
      if (deg.eq(Dec.fromInt(90))) return 90;
      if (deg.eq(Dec.fromInt(180))) return 180;
      if (deg.eq(Dec.fromInt(270))) return 270;
      return null;
    }

    static _sinRadTaylor(x, wp) {
      // Reduce x to [-π/2, π/2]
      const pi = Dec.PI_30;
      const halfPi = pi.div(Dec.TWO, wp);
      let r = x;
      let sign = 1;
      if (r.isNeg()) { r = r.neg(); sign = -sign; }
      if (r.gt(pi)) { r = r.sub(pi, wp); sign = -sign; }
      if (r.gt(halfPi)) { r = pi.sub(r, wp); }
      if (r.isZero()) return Dec.ZERO;
      // Reduce further via triple-angle or just Taylor (fast for |r|<=pi/2)
      const x2 = r.mul(r, wp);
      let term = r;
      let sum = r;
      for (let n = 1; n < 80; n++) {
        term = term.mul(x2, wp).neg().div(Dec.fromInt((2 * n) * (2 * n + 1)), wp);
        if (term.isZero() || term.order() < sum.order() - wp) break;
        sum = sum.add(term, wp);
      }
      return sign < 0 ? sum.neg() : sum;
    }

    static _cosRadTaylor(x, wp) {
      const pi = Dec.PI_30;
      const halfPi = pi.div(Dec.TWO, wp);
      let r = x.abs();
      let sign = 1;
      if (r.gt(pi)) { r = r.sub(pi, wp); sign = -sign; }
      if (r.gt(halfPi)) { r = pi.sub(r, wp); sign = -sign; }
      if (r.isZero()) return sign < 0 ? Dec.NEG_ONE : Dec.ONE;
      const x2 = r.mul(r, wp);
      let term = Dec.ONE;
      let sum = Dec.ONE;
      for (let n = 1; n < 80; n++) {
        term = term.mul(x2, wp).neg().div(Dec.fromInt((2 * n - 1) * (2 * n)), wp);
        if (term.isZero() || term.order() < sum.order() - wp) break;
        sum = sum.add(term, wp);
      }
      return sign < 0 ? sum.neg() : sum;
    }

    static sin(angle, unit, prec) {
      const p = prec || WORK_PREC;
      const red = Dec._toRadExactAndCheck(angle, unit, false);
      if (red.special === 0 || red.special === 180) return Dec.ZERO;
      if (red.special === 90) return Dec.ONE;
      if (red.special === 270) return Dec.NEG_ONE;
      const wp = Math.max(p, 26) + 6;
      const rad = red.rad || red.deg.mul(Dec.PI_30, wp).div(Dec.fromInt(180), wp);
      const val = Dec._sinRadTaylor(rad, wp);
      return new Dec(val.sign, val.coeff, val.sc, p);
    }

    static cos(angle, unit, prec) {
      const p = prec || WORK_PREC;
      const red = Dec._toRadExactAndCheck(angle, unit, false);
      if (red.special === 0) return Dec.ONE;
      if (red.special === 180) return Dec.NEG_ONE;
      if (red.special === 90 || red.special === 270) return Dec.ZERO;
      const wp = Math.max(p, 26) + 6;
      const rad = red.rad || red.deg.mul(Dec.PI_30, wp).div(Dec.fromInt(180), wp);
      const val = Dec._cosRadTaylor(rad, wp);
      return new Dec(val.sign, val.coeff, val.sc, p);
    }

    static tan(angle, unit, prec) {
      const p = prec || WORK_PREC;
      const red = Dec._toRadExactAndCheck(angle, unit, true);
      if (red.special === 0 || red.special === 180) return Dec.ZERO;
      const wp = Math.max(p, 26) + 6;
      const rad = red.rad || red.deg.mul(Dec.PI_30, wp).div(Dec.fromInt(180), wp);
      const s = Dec._sinRadTaylor(rad, wp);
      const c = Dec._cosRadTaylor(rad, wp);
      if (c.isZero() || c.order() < -22) throw new CalcError('Math ERROR', 'tan undefined');
      return s.div(c, p).checkRange();
    }

    static _radToUnit(rad, unit, p) {
      const u = unit || 'DEG';
      if (u === 'RAD') return new Dec(rad.sign, rad.coeff, rad.sc, p);
      if (u === 'DEG') return rad.mul(Dec.fromInt(180), p + 4).div(Dec.PI_30, p);
      // GRA
      return rad.mul(Dec.fromInt(200), p + 4).div(Dec.PI_30, p);
    }

    static _atanRad(x, wp) {
      if (x.isZero()) return Dec.ZERO;
      const neg = x.isNeg();
      let a = x.abs();
      let complement = false;
      if (a.gt(Dec.ONE)) {
        a = Dec.ONE.div(a, wp);
        complement = true;
      }
      // Shrink using half-angle identity: atan(a) = 2*atan(a / (1 + sqrt(1 + a^2)))
      let k = 0;
      while (a.gt(Dec.from('0.2')) && k < 8) {
        const sq = Dec.ONE.add(a.mul(a, wp), wp).sqrt(wp);
        a = a.div(Dec.ONE.add(sq, wp), wp);
        k++;
      }
      const a2 = a.mul(a, wp);
      let term = a;
      let sum = a;
      for (let n = 1; n < 120; n++) {
        term = term.mul(a2, wp).neg();
        const addend = term.div(Dec.fromInt(2 * n + 1), wp);
        if (addend.isZero() || addend.order() < sum.order() - wp) break;
        sum = sum.add(addend, wp);
      }
      if (k > 0) sum = sum.mul(Dec.fromInt(1 << k), wp);
      if (complement) sum = Dec.PI_30.div(Dec.TWO, wp).sub(sum, wp);
      return neg ? sum.neg() : sum;
    }

    static asin(xVal, unit, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.abs().gt(Dec.ONE)) throw new CalcError('Math ERROR', 'asin domain error');
      if (x.isZero()) return Dec.ZERO;
      if (x.eq(Dec.ONE)) return Dec._radToUnit(Dec.PI_30.div(Dec.TWO, p + 4), unit, p);
      if (x.eq(Dec.NEG_ONE)) return Dec._radToUnit(Dec.PI_30.div(Dec.TWO, p + 4).neg(), unit, p);
      const wp = p + 8;
      const denom = Dec.ONE.sub(x.mul(x, wp), wp).sqrt(wp);
      const rad = Dec._atanRad(x.div(denom, wp), wp);
      return Dec._radToUnit(rad, unit, p);
    }

    static acos(xVal, unit, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.abs().gt(Dec.ONE)) throw new CalcError('Math ERROR', 'acos domain error');
      const u = unit || 'DEG';
      if (x.eq(Dec.ONE)) return Dec.ZERO;
      if (x.eq(Dec.NEG_ONE)) {
        if (u === 'DEG') return Dec.fromInt(180);
        if (u === 'GRA') return Dec.fromInt(200);
        return new Dec(1, Dec.PI_30.coeff, Dec.PI_30.sc, p);
      }
      if (x.isZero()) {
        if (u === 'DEG') return Dec.fromInt(90);
        if (u === 'GRA') return Dec.fromInt(100);
        return Dec.PI_30.div(Dec.TWO, p);
      }
      const wp = p + 6;
      const right = u === 'DEG' ? Dec.fromInt(90) : (u === 'GRA' ? Dec.fromInt(100) : Dec.PI_30.div(Dec.TWO, wp));
      return right.sub(Dec.asin(x, u, wp), p);
    }

    static atan(xVal, unit, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.isZero()) return Dec.ZERO;
      if (x.eq(Dec.ONE)) {
        const u = unit || 'DEG';
        if (u === 'DEG') return Dec.fromInt(45);
        if (u === 'GRA') return Dec.fromInt(50);
        return Dec.PI_30.div(Dec.fromInt(4), p);
      }
      if (x.eq(Dec.NEG_ONE)) {
        const u = unit || 'DEG';
        if (u === 'DEG') return Dec.fromInt(-45);
        if (u === 'GRA') return Dec.fromInt(-50);
        return Dec.PI_30.div(Dec.fromInt(4), p).neg();
      }
      const wp = p + 8;
      return Dec._radToUnit(Dec._atanRad(x, wp), unit, p);
    }

    static atan2(yVal, xVal, unit, prec) {
      const p = prec || WORK_PREC;
      const y = Dec.from(yVal);
      const x = Dec.from(xVal);
      const wp = p + 8;
      if (x.isZero() && y.isZero()) return Dec.ZERO;
      if (x.isPos()) return Dec.atan(y.div(x, wp), unit, p);
      const piUnit = (unit === 'RAD') ? Dec.PI_30 : (unit === 'GRA' ? Dec.fromInt(200) : Dec.fromInt(180));
      if (x.isNeg()) {
        const base = Dec.atan(y.div(x, wp), unit, wp);
        return y.isNeg() ? base.sub(piUnit, p) : base.add(piUnit, p);
      }
      // x === 0
      const half = piUnit.div(Dec.TWO, p);
      return y.isPos() ? half : half.neg();
    }

    // ---- Hyperbolic ----
    static sinh(xVal, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.isZero()) return Dec.ZERO;
      if (x.abs().toNumber() > 230.2585092994046) throw new CalcError('Math ERROR', 'sinh overflow');
      const wp = p + 8;
      if (x.abs().lt(Dec.from('0.1'))) {
        // Avoid cancellation via Taylor series
        const x2 = x.mul(x, wp);
        let term = x, sum = x;
        for (let n = 1; n < 40; n++) {
          term = term.mul(x2, wp).div(Dec.fromInt((2 * n) * (2 * n + 1)), wp);
          if (term.isZero() || term.order() < sum.order() - wp) break;
          sum = sum.add(term, wp);
        }
        return new Dec(sum.sign, sum.coeff, sum.sc, p);
      }
      const ex = x.exp(wp);
      const emx = Dec.ONE.div(ex, wp);
      return ex.sub(emx, wp).div(Dec.TWO, p).checkRange();
    }

    static cosh(xVal, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.isZero()) return Dec.ONE;
      if (x.abs().toNumber() > 230.2585092994046) throw new CalcError('Math ERROR', 'cosh overflow');
      const wp = p + 8;
      const ex = x.exp(wp);
      const emx = Dec.ONE.div(ex, wp);
      return ex.add(emx, wp).div(Dec.TWO, p).checkRange();
    }

    static tanh(xVal, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.isZero()) return Dec.ZERO;
      const n = x.toNumber();
      if (n > 35) return Dec.ONE;
      if (n < -35) return Dec.NEG_ONE;
      const wp = p + 8;
      return Dec.sinh(x, wp).div(Dec.cosh(x, wp), p);
    }

    static asinh(xVal, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.isZero()) return Dec.ZERO;
      if (x.abs().gt(Dec.from('4.999999999e99'))) throw new CalcError('Math ERROR', 'asinh range error');
      const wp = p + 8;
      const ax = x.abs();
      const inner = ax.add(ax.mul(ax, wp).add(Dec.ONE, wp).sqrt(wp), wp);
      const res = inner.ln(p);
      return x.isNeg() ? res.neg() : res;
    }

    static acosh(xVal, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.lt(Dec.ONE) || x.gt(Dec.from('4.999999999e99'))) {
        throw new CalcError('Math ERROR', 'acosh domain error');
      }
      if (x.eq(Dec.ONE)) return Dec.ZERO;
      const wp = p + 8;
      const inner = x.add(x.mul(x, wp).sub(Dec.ONE, wp).sqrt(wp), wp);
      return inner.ln(p);
    }

    static atanh(xVal, prec) {
      const p = prec || WORK_PREC;
      const x = Dec.from(xVal);
      if (x.abs().gte(Dec.ONE)) throw new CalcError('Math ERROR', 'atanh domain error');
      if (x.isZero()) return Dec.ZERO;
      const wp = p + 8;
      const ratio = Dec.ONE.add(x, wp).div(Dec.ONE.sub(x, wp), wp);
      return ratio.ln(wp).div(Dec.TWO, p);
    }

    // ---- Combinatorics (Manual p.11) ----
    static factorial(xVal) {
      const x = Dec.from(xVal);
      if (!x.isInt() || x.isNeg() || x.gt(Dec.fromInt(69))) {
        throw new CalcError('Math ERROR', 'Factorial domain error (0..69)');
      }
      const n = Number(x.toBigInt());
      let prod = 1n;
      for (let i = 2; i <= n; i++) prod *= BigInt(i);
      return new Dec(1, prod, 0, WORK_PREC).checkRange();
    }

    static nPr(nVal, rVal) {
      const n = Dec.from(nVal);
      const r = Dec.from(rVal);
      if (!n.isInt() || !r.isInt() || n.isNeg() || r.isNeg() || r.gt(n) || n.gte(Dec.from('1e10'))) {
        throw new CalcError('Math ERROR', 'nPr domain error');
      }
      const ni = Number(n.toBigInt());
      const ri = Number(r.toBigInt());
      let res = Dec.ONE;
      for (let i = 0; i < ri; i++) {
        res = res.mul(Dec.fromInt(ni - i), WORK_PREC).checkRange();
      }
      return res;
    }

    static nCr(nVal, rVal) {
      const n = Dec.from(nVal);
      const r = Dec.from(rVal);
      if (!n.isInt() || !r.isInt() || n.isNeg() || r.isNeg() || r.gt(n) || n.gte(Dec.from('1e10'))) {
        throw new CalcError('Math ERROR', 'nCr domain error');
      }
      const ni = Number(n.toBigInt());
      let ri = Number(r.toBigInt());
      if (ri > ni - ri) ri = ni - ri;
      // Use BigInt exact multiplication & division when reasonable
      if (ri <= 1000) {
        let num = 1n;
        let den = 1n;
        const nb = BigInt(ni);
        for (let i = 1; i <= ri; i++) {
          num *= (nb - BigInt(ri - i));
          den *= BigInt(i);
          if (i % 10 === 0 || i === ri) {
            // Exact division check at end
          }
        }
        const q = num / den;
        return new Dec(1, q, 0, WORK_PREC).checkRange();
      }
      throw new CalcError('Math ERROR', 'nCr overflow');
    }

    // ---- String Conversion ----
    toSciString(sigDigits) {
      if (this.coeff === 0n) return '0';
      const d = sigDigits ? this.roundToSig(sigDigits) : this;
      if (d.coeff === 0n) return '0';
      const s = d.coeff.toString();
      const lead = d.sign < 0 ? '-' : '';
      const e = d.sc + s.length - 1;
      if (s.length === 1) return `${lead}${s}e${e}`;
      return `${lead}${s[0]}.${s.slice(1)}e${e}`;
    }

    toPlainString(maxDigits) {
      if (this.coeff === 0n) return '0';
      const d = maxDigits ? this.roundToSig(maxDigits) : this;
      if (d.coeff === 0n) return '0';
      const s = d.coeff.toString();
      const lead = d.sign < 0 ? '-' : '';
      const e = d.sc;
      if (e >= 0) {
        return lead + s + '0'.repeat(e);
      }
      const split = s.length + e;
      if (split > 0) {
        return lead + s.slice(0, split) + '.' + s.slice(split);
      }
      return lead + '0.' + '0'.repeat(-split) + s;
    }

    toString() {
      return this.toPlainString(18);
    }

    // ---- Constructors ----
    static fromInt(n) {
      if (n === 0) return Dec.ZERO;
      if (typeof n === 'bigint') {
        return new Dec(n < 0n ? -1 : 1, n < 0n ? -n : n, 0, WORK_PREC);
      }
      const sign = n < 0 ? -1 : 1;
      return new Dec(sign, BigInt(Math.abs(Math.trunc(n))), 0, WORK_PREC);
    }

    static fromPow10(exp) {
      return new Dec(1, 1n, exp, WORK_PREC);
    }

    static fromString(str) {
      const s = String(str).trim().replace(/[−–]/g, '-').replace(/×10\^?/i, 'e');
      if (!s) throw new CalcError('Syntax ERROR', 'Empty number');
      const m = s.match(/^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/);
      if (!m) throw new CalcError('Syntax ERROR', `Invalid number: ${str}`);
      const sign = m[1] === '-' ? -1 : 1;
      const intPart = m[2] || '';
      const fracPart = m[3] || m[4] || '';
      const expPart = m[5] ? parseInt(m[5], 10) : 0;
      const allDigits = (intPart + fracPart).replace(/^0+/, '');
      if (!allDigits) return Dec.ZERO;
      const exp = expPart - fracPart.length;
      return new Dec(sign, BigInt(allDigits), exp, WORK_PREC);
    }

    static from(val) {
      if (val instanceof Dec) return val;
      if (typeof val === 'bigint') return Dec.fromInt(val);
      if (typeof val === 'string') return Dec.fromString(val);
      if (typeof val === 'number') {
        if (!Number.isFinite(val)) throw new CalcError('Math ERROR', 'Non-finite number');
        if (val === 0) return Dec.ZERO;
        // Convert cleanly via toString / exponential
        return Dec.fromString(val.toString());
      }
      throw new CalcError('Math ERROR', 'Invalid Dec value');
    }
  }

  // Static fundamental constants (30+ digit precision)
  Dec.ZERO = Object.freeze(new Dec(1, 0n, 0, WORK_PREC));
  Dec.ONE = Object.freeze(new Dec(1, 1n, 0, WORK_PREC));
  Dec.NEG_ONE = Object.freeze(new Dec(-1, 1n, 0, WORK_PREC));
  Dec.TWO = Object.freeze(new Dec(1, 2n, 0, WORK_PREC));
  Dec.THREE = Object.freeze(new Dec(1, 3n, 0, WORK_PREC));
  Dec.TEN = Object.freeze(new Dec(1, 10n, 0, WORK_PREC));

  Dec.PI_30 = Object.freeze(Dec.fromString('3.14159265358979323846264338328'));
  Dec.E_30 = Object.freeze(Dec.fromString('2.71828182845904523536028747135'));
  Dec.LN10 = Object.freeze(Dec.fromString('2.30258509299404568401799145468'));
  Dec.PI = Object.freeze(new Dec(1, Dec.PI_30.coeff, Dec.PI_30.sc, 18));
  Dec.E = Object.freeze(new Dec(1, Dec.E_30.coeff, Dec.E_30.sc, 18));

  const api = { Dec, CalcError, pow10, bigSqrtInt, bigAbs };
  F789.Dec = Dec;
  F789.CalcError = CalcError;
  F789.DecUtil = { pow10, bigSqrtInt, bigAbs, bigRoundDiv, bigFloorDiv };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
