/* Canon F-789SGA — Exact Symbolic Engine (Rationals, Surds, Pi Multiples)
 * Supports Maths (Natural Textbook) output and F⇔D / a b/c ⇔ d/c toggling.
 * Forms:
 *   - 'rat':  num / den  (BigInt reduced, den > 0)
 *   - 'pi':   (num / den) * π  (BigInt reduced, num !== 0, den > 0)
 *   - 'surd': (a*√r1 + b*√r2) / d  (square-free r1, r2 >= 1, r1 < r2 or b=0, gcd(|a|,|b|,d)=1)
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const DecMod = F789.Dec ? { Dec: F789.Dec, CalcError: F789.CalcError } : require('./decimal.js');
  const Dec = DecMod.Dec;
  const CalcError = DecMod.CalcError;

  const MAX_EXACT_DIGITS = 18;
  const MAX_DENOM = 999999999n;

  function bigAbs(x) { return x < 0n ? -x : x; }
  function bigGcd(a, b) {
    a = bigAbs(a); b = bigAbs(b);
    while (b !== 0n) { const t = a % b; a = b; b = t; }
    return a === 0n ? 1n : a;
  }
  function bigLcm(a, b) {
    if (a === 0n || b === 0n) return 0n;
    return bigAbs(a / bigGcd(a, b) * b);
  }
  function bigSqrtExact(n) {
    if (n < 0n) return null;
    if (n < 2n) return n;
    let x = 1n << BigInt((n.toString(2).length + 1) >> 1);
    while (true) {
      const y = (x + n / x) >> 1n;
      if (y >= x) return x * x === n ? x : null;
      x = y;
    }
  }
  function bigSqrtFloor(n) {
    if (n < 2n) return n;
    let x = 1n << BigInt((n.toString(2).length + 1) >> 1);
    while (true) {
      const y = (x + n / x) >> 1n;
      if (y >= x) return x;
      x = y;
    }
  }

  // Factor square-free part of positive BigInt n -> { out, rad } so n = out^2 * rad
  // Bounds trial division so huge numbers stay instant.
  function simplifyRadicand(n) {
    if (n <= 0n) return null;
    if (n === 1n) return { out: 1n, rad: 1n };
    const sq = bigSqrtExact(n);
    if (sq !== null) return { out: sq, rad: 1n };
    if (n > 1000000000000n) return null; // avoid slow factoring on huge integers
    let out = 1n;
    let rad = n;
    while (rad % 4n === 0n) { out *= 2n; rad /= 4n; }
    let f = 3n;
    const limit = 10000n;
    while (f * f <= rad && f <= limit) {
      const f2 = f * f;
      while (rad % f2 === 0n) {
        out *= f;
        rad /= f2;
      }
      f += 2n;
    }
    return { out, rad };
  }

  function tooBig(x) {
    return bigAbs(x).toString().length > MAX_EXACT_DIGITS;
  }

  class Exact {
    constructor(data) {
      this.kind = data.kind;
      Object.assign(this, data);
    }

    static rat(num, den) {
      num = BigInt(num);
      den = BigInt(den === undefined ? 1n : den);
      if (den === 0n) throw new CalcError('Math ERROR', 'Division by zero');
      if (num === 0n) return Exact.ZERO;
      if (den < 0n) { num = -num; den = -den; }
      const g = bigGcd(num, den);
      num /= g; den /= g;
      if (tooBig(num) || tooBig(den)) return null;
      return new Exact({ kind: 'rat', num, den });
    }

    static pi(num, den) {
      num = BigInt(num === undefined ? 1n : num);
      den = BigInt(den === undefined ? 1n : den);
      if (den === 0n) throw new CalcError('Math ERROR', 'Division by zero');
      if (num === 0n) return Exact.ZERO;
      if (den < 0n) { num = -num; den = -den; }
      const g = bigGcd(num, den);
      num /= g; den /= g;
      if (tooBig(num) || tooBig(den)) return null;
      return new Exact({ kind: 'pi', num, den });
    }

    // Build canonical surd from list of { c: BigInt, r: BigInt } terms over denom d > 0
    static surdFromTerms(terms, d) {
      d = BigInt(d);
      if (d === 0n) throw new CalcError('Math ERROR', 'Division by zero');
      if (d < 0n) { d = -d; terms = terms.map(t => ({ c: -t.c, r: t.r })); }
      const map = new Map();
      for (const t of terms) {
        if (t.c === 0n) continue;
        const sf = simplifyRadicand(t.r);
        if (!sf) return null;
        const c = t.c * sf.out;
        const key = sf.rad.toString();
        map.set(key, (map.get(key) || 0n) + c);
      }
      const list = [];
      for (const [k, c] of map.entries()) {
        if (c !== 0n) list.push({ c, r: BigInt(k) });
      }
      if (list.length === 0) return Exact.ZERO;
      if (list.length > 2) return null; // Canon displays at most 2 radical terms (Manual p.13)
      // Sort: r=1 first if present, else ascending r
      list.sort((a, b) => (a.r < b.r ? -1 : a.r > b.r ? 1 : 0));
      if (list.length === 1 && list[0].r === 1n) {
        return Exact.rat(list[0].c, d);
      }
      let g = d;
      for (const t of list) g = bigGcd(g, t.c);
      d /= g;
      for (const t of list) {
        t.c /= g;
        if (tooBig(t.c) || tooBig(t.r)) return null;
      }
      if (tooBig(d)) return null;
      return new Exact({ kind: 'surd', terms: list, den: d });
    }

    static fromDecimalString(str) {
      const s = String(str).trim().replace(/[−–]/g, '-');
      const m = s.match(/^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/);
      if (!m) return null;
      const sign = m[1] === '-' ? -1n : 1n;
      const intPart = m[2] || '';
      const fracPart = m[3] || m[4] || '';
      const exp = (m[5] ? parseInt(m[5], 10) : 0) - fracPart.length;
      const raw = (intPart + fracPart).replace(/^0+/, '');
      if (!raw) return Exact.ZERO;
      if (Math.abs(exp) > 15 || raw.length > 15) return null;
      let num = sign * BigInt(raw);
      let den = 1n;
      if (exp >= 0) num *= 10n ** BigInt(exp);
      else den = 10n ** BigInt(-exp);
      return Exact.rat(num, den);
    }

    static fromDec(dec) {
      if (dec.isZero()) return Exact.ZERO;
      if (dec.isInt() && dec.order() <= 16) {
        return Exact.rat(dec.toBigInt(), 1n);
      }
      const s = dec.toPlainString(16);
      if (dec.order() <= 9 && dec.sc >= -10) {
        return Exact.fromDecimalString(s);
      }
      return null;
    }

    toTerms() {
      if (this.kind === 'rat') return this.num === 0n ? [] : [{ c: this.num, r: 1n }];
      if (this.kind === 'surd') return this.terms.map(t => ({ c: t.c, r: t.r }));
      return null;
    }

    isZero() {
      return this.kind === 'rat' && this.num === 0n;
    }

    isOne() {
      return this.kind === 'rat' && this.num === 1n && this.den === 1n;
    }

    isRat() { return this.kind === 'rat'; }
    isPi() { return this.kind === 'pi'; }
    isSurd() { return this.kind === 'surd'; }

    isNeg() {
      if (this.isZero()) return false;
      if (this.kind === 'rat' || this.kind === 'pi') return this.num < 0n;
      return this.toDec().isNeg();
    }

    toDec() {
      if (this.kind === 'rat') {
        if (this.num === 0n) return Dec.ZERO;
        return Dec.fromInt(this.num).div(Dec.fromInt(this.den));
      }
      if (this.kind === 'pi') {
        return Dec.fromInt(this.num).mul(Dec.PI_30).div(Dec.fromInt(this.den));
      }
      // surd
      let sum = Dec.ZERO;
      for (const t of this.terms) {
        const rv = t.r === 1n ? Dec.ONE : Dec.fromInt(t.r).sqrt();
        sum = sum.add(Dec.fromInt(t.c).mul(rv));
      }
      return sum.div(Dec.fromInt(this.den));
    }

    // Whether Canon Maths mode displays this exact form vs decimal fallback
    fitsDisplayLimit() {
      if (this.kind === 'rat') {
        if (this.den === 1n) return bigAbs(this.num).toString().length <= 10;
        if (this.den > MAX_DENOM) return false;
        // Integer/num/den + separator marks <= 10 digits (Manual p.19)
        const nLen = bigAbs(this.num).toString().length;
        const dLen = this.den.toString().length;
        return (nLen + dLen + 1) <= 10;
      }
      if (this.kind === 'pi') {
        if (this.den === 1n) return bigAbs(this.num).toString().length <= 9;
        return bigAbs(this.num).toString().length <= 6 && this.den.toString().length <= 5;
      }
      if (this.kind === 'surd') {
        if (this.den > 9999n) return false;
        for (const t of this.terms) {
          if (bigAbs(t.c) > 9999n || t.r > 9999n) return false;
        }
        return true;
      }
      return false;
    }

    neg() {
      if (this.isZero()) return Exact.ZERO;
      if (this.kind === 'rat') return new Exact({ kind: 'rat', num: -this.num, den: this.den });
      if (this.kind === 'pi') return new Exact({ kind: 'pi', num: -this.num, den: this.den });
      return new Exact({ kind: 'surd', terms: this.terms.map(t => ({ c: -t.c, r: t.r })), den: this.den });
    }

    abs() {
      return this.isNeg() ? this.neg() : this;
    }

    static add(a, b) {
      if (!a || !b) return null;
      if (a.isZero()) return b;
      if (b.isZero()) return a;
      if (a.kind === 'pi' && b.kind === 'pi') {
        const d = bigLcm(a.den, b.den);
        const n = a.num * (d / a.den) + b.num * (d / b.den);
        return Exact.pi(n, d);
      }
      if (a.kind === 'pi' || b.kind === 'pi') return null;
      if (a.kind === 'rat' && b.kind === 'rat') {
        const d = bigLcm(a.den, b.den);
        return Exact.rat(a.num * (d / a.den) + b.num * (d / b.den), d);
      }
      const d = bigLcm(a.den, b.den);
      const ta = a.toTerms().map(t => ({ c: t.c * (d / a.den), r: t.r }));
      const tb = b.toTerms().map(t => ({ c: t.c * (d / b.den), r: t.r }));
      return Exact.surdFromTerms(ta.concat(tb), d);
    }

    static sub(a, b) {
      if (!a || !b) return null;
      return Exact.add(a, b.neg());
    }

    static mul(a, b) {
      if (!a || !b) return null;
      if (a.isZero() || b.isZero()) return Exact.ZERO;
      if (a.kind === 'rat' && b.kind === 'rat') {
        return Exact.rat(a.num * b.num, a.den * b.den);
      }
      if (a.kind === 'pi' && b.kind === 'rat') {
        return Exact.pi(a.num * b.num, a.den * b.den);
      }
      if (a.kind === 'rat' && b.kind === 'pi') {
        return Exact.pi(a.num * b.num, a.den * b.den);
      }
      if (a.kind === 'pi' || b.kind === 'pi') return null;
      // Both rat/surd
      const ta = a.toTerms();
      const tb = b.toTerms();
      const out = [];
      for (const x of ta) {
        for (const y of tb) {
          out.push({ c: x.c * y.c, r: x.r * y.r });
        }
      }
      return Exact.surdFromTerms(out, a.den * b.den);
    }

    static inv(a) {
      if (!a) return null;
      if (a.isZero()) throw new CalcError('Math ERROR', 'Division by zero');
      if (a.kind === 'rat') return Exact.rat(a.den, a.num);
      if (a.kind === 'pi') return null; // 1/π is not a rational multiple of π
      if (a.kind === 'surd') {
        if (a.terms.length === 1) {
          const t = a.terms[0];
          // d / (c*√r) = (d*√r) / (c*r)
          return Exact.surdFromTerms([{ c: a.den, r: t.r }], t.c * t.r);
        }
        if (a.terms.length === 2) {
          // Rationalize: d / (c1√r1 + c2√r2) = d*(c1√r1 - c2√r2) / (c1²r1 - c2²r2)
          const t1 = a.terms[0], t2 = a.terms[1];
          const denom = t1.c * t1.c * t1.r - t2.c * t2.c * t2.r;
          if (denom === 0n) return null;
          return Exact.surdFromTerms([
            { c: a.den * t1.c, r: t1.r },
            { c: -a.den * t2.c, r: t2.r }
          ], denom);
        }
      }
      return null;
    }

    static div(a, b) {
      if (!a || !b) return null;
      if (b.isZero()) throw new CalcError('Math ERROR', 'Division by zero');
      if (a.isZero()) return Exact.ZERO;
      if (a.kind === 'pi' && b.kind === 'pi') {
        return Exact.rat(a.num * b.den, a.den * b.num);
      }
      if (a.kind === 'pi' && b.kind === 'rat') {
        return Exact.pi(a.num * b.den, a.den * b.num);
      }
      if (a.kind === 'rat' && b.kind === 'rat') {
        return Exact.rat(a.num * b.den, a.den * b.num);
      }
      const bi = Exact.inv(b);
      if (!bi) return null;
      return Exact.mul(a, bi);
    }

    static sqrt(a) {
      if (!a) return null;
      if (a.isZero()) return Exact.ZERO;
      if (a.isNeg()) throw new CalcError('Math ERROR', 'Sqrt of negative number');
      if (a.kind === 'rat') {
        // √(num/den) = √(num*den) / den
        const nd = a.num * a.den;
        return Exact.surdFromTerms([{ c: 1n, r: nd }], a.den);
      }
      // Simple radical denesting: √((p ± q√r) / d)
      if (a.kind === 'surd' && a.terms.length === 2 && a.terms[0].r === 1n) {
        const p = a.terms[0].c;
        const q = a.terms[1].c;
        const r = a.terms[1].r;
        const d = a.den;
        // Multiply top/bottom by 2d to make denominator (2d)^2 => pull out 1/(2d)
        // √(2dp ± 2dq√r) / √(2d²) -> check p² - q²r is perfect square s²
        const disc = p * p - q * q * r;
        const s = bigSqrtExact(disc);
        if (s !== null) {
          // √(p ± q√r) = √((p+s)/2) ± √((p-s)/2)
          // Over √d => multiply numerator & denominator by √(2d):
          // (√(d*(p+s)) + sign*√(d*(p-s))) / (d*√2) -> simplify using Exact.div
          const sgn = q < 0n ? -1n : 1n;
          const n1 = (p + s) * 2n * d;
          const n2 = (p - s) * 2n * d;
          return Exact.surdFromTerms([
            { c: 1n, r: n1 },
            { c: sgn, r: n2 }
          ], 2n * d);
        }
      }
      return null;
    }

    static powInt(a, n) {
      if (!a) return null;
      if (n === 0) return Exact.ONE;
      if (Math.abs(n) > 12) return null;
      if (n < 0) {
        const pos = Exact.powInt(a, -n);
        return pos ? Exact.inv(pos) : null;
      }
      let res = Exact.ONE;
      let base = a;
      let k = n;
      while (k > 0) {
        if (k & 1) {
          res = Exact.mul(res, base);
          if (!res) return null;
        }
        k = Math.floor(k / 2);
        if (k > 0) {
          base = Exact.mul(base, base);
          if (!base) return null;
        }
      }
      return res;
    }

    // ---- Exact Trig Table (Canon Manual p.30) ----
    // Deg: multiples of 15° (|x| < 9e9)
    // Rad: multiples of π/12 (|x| < 20π)
    // Gra: multiples of 50/3 (|x| < 10000)
    static _exactAngleStep15(valObj, unit) {
      const ex = valObj && valObj.exact;
      if (!ex) return null;
      if (unit === 'DEG') {
        if (!ex.isRat()) return null;
        if (valObj.dec.abs().gte(Dec.from('9e9'))) return null;
        // ex = k * 15 <=> ex / 15 is integer
        if (ex.den === 1n && ex.num % 15n === 0n) {
          const step = ((ex.num / 15n) % 24n + 24n) % 24n;
          return Number(step);
        }
        return null;
      }
      if (unit === 'RAD') {
        if (ex.isZero()) return 0;
        if (!ex.isPi()) return null;
        if (valObj.dec.abs().gte(Dec.fromInt(20).mul(Dec.PI_30))) return null;
        // (num/den)π / (π/12) = (12 * num) / den
        if ((12n * ex.num) % ex.den === 0n) {
          const step = (((12n * ex.num) / ex.den) % 24n + 24n) % 24n;
          return Number(step);
        }
        return null;
      }
      if (unit === 'GRA') {
        if (!ex.isRat()) return null;
        if (valObj.dec.abs().gte(Dec.fromInt(10000))) return null;
        // (num/den) / (50/3) = (3*num)/(50*den)
        const n = 3n * ex.num;
        const d = 50n * ex.den;
        if (n % d === 0n) {
          const step = ((n / d) % 24n + 24n) % 24n;
          return Number(step);
        }
        return null;
      }
      return null;
    }

    static trigSin(valObj, unit) {
      const step = Exact._exactAngleStep15(valObj, unit);
      if (step === null) return null;
      const q = step % 12;
      const neg = step >= 12;
      let res = null;
      if (q === 0) res = Exact.ZERO;
      else if (q === 1 || q === 11) res = Exact.surdFromTerms([{ c: -1n, r: 2n }, { c: 1n, r: 6n }], 4n); // (√6-√2)/4
      else if (q === 2 || q === 10) res = Exact.rat(1n, 2n);
      else if (q === 3 || q === 9) res = Exact.surdFromTerms([{ c: 1n, r: 2n }], 2n);
      else if (q === 4 || q === 8) res = Exact.surdFromTerms([{ c: 1n, r: 3n }], 2n);
      else if (q === 5 || q === 7) res = Exact.surdFromTerms([{ c: 1n, r: 2n }, { c: 1n, r: 6n }], 4n); // (√6+√2)/4
      else if (q === 6) res = Exact.ONE;
      return neg && res ? res.neg() : res;
    }

    static trigCos(valObj, unit) {
      const step = Exact._exactAngleStep15(valObj, unit);
      if (step === null) return null;
      return Exact.trigSin({ exact: Exact.rat((step + 6) * 15, 1), dec: Dec.fromInt(((step + 6) % 24) * 15) }, 'DEG');
    }

    static trigTan(valObj, unit) {
      const step = Exact._exactAngleStep15(valObj, unit);
      if (step === null) return null;
      if (step === 6 || step === 18) throw new CalcError('Math ERROR', 'tan undefined');
      const q = step % 12;
      if (q === 0) return Exact.ZERO;
      if (q === 1) return Exact.surdFromTerms([{ c: 2n, r: 1n }, { c: -1n, r: 3n }], 1n); // 2-√3
      if (q === 2) return Exact.surdFromTerms([{ c: 1n, r: 3n }], 3n); // √3/3
      if (q === 3) return Exact.ONE;
      if (q === 4) return Exact.surdFromTerms([{ c: 1n, r: 3n }], 1n); // √3
      if (q === 5) return Exact.surdFromTerms([{ c: 2n, r: 1n }, { c: 1n, r: 3n }], 1n); // 2+√3
      if (q === 7) return Exact.surdFromTerms([{ c: -2n, r: 1n }, { c: -1n, r: 3n }], 1n); // -2-√3
      if (q === 8) return Exact.surdFromTerms([{ c: -1n, r: 3n }], 1n); // -√3
      if (q === 9) return Exact.NEG_ONE;
      if (q === 10) return Exact.surdFromTerms([{ c: -1n, r: 3n }], 3n); // -√3/3
      if (q === 11) return Exact.surdFromTerms([{ c: -2n, r: 1n }, { c: 1n, r: 3n }], 1n); // -2+√3
      return null;
    }

    static _exactAngleFromDeg(degNum, degDen, unit) {
      if (unit === 'DEG') return Exact.rat(degNum, degDen);
      if (unit === 'RAD') return Exact.pi(degNum, degDen * 180n);
      // GRA: deg * 10 / 9
      return Exact.rat(degNum * 10n, degDen * 9n);
    }

    static _eqSurd(ex, target) {
      if (!ex || !target) return false;
      if (ex.kind !== target.kind) return false;
      if (ex.kind === 'rat') return ex.num === target.num && ex.den === target.den;
      if (ex.kind === 'surd') {
        if (ex.den !== target.den || ex.terms.length !== target.terms.length) return false;
        return ex.terms.every((t, i) => t.c === target.terms[i].c && t.r === target.terms[i].r);
      }
      return false;
    }

    static invSin(ex, unit) {
      if (!ex) return null;
      if (ex.isZero()) return Exact.ZERO;
      const neg = ex.isNeg();
      const a = ex.abs();
      let deg = null;
      if (Exact._eqSurd(a, Exact.ONE)) deg = 90n;
      else if (Exact._eqSurd(a, Exact.rat(1n, 2n))) deg = 30n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 1n, r: 2n }], 2n))) deg = 45n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 1n, r: 3n }], 2n))) deg = 60n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: -1n, r: 2n }, { c: 1n, r: 6n }], 4n))) deg = 15n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 1n, r: 2n }, { c: 1n, r: 6n }], 4n))) deg = 75n;
      if (deg === null) return null;
      return Exact._exactAngleFromDeg(neg ? -deg : deg, 1n, unit);
    }

    static invCos(ex, unit) {
      if (!ex) return null;
      if (ex.isZero()) return Exact._exactAngleFromDeg(90n, 1n, unit);
      const neg = ex.isNeg();
      const a = ex.abs();
      let deg = null;
      if (Exact._eqSurd(a, Exact.ONE)) deg = neg ? 180n : 0n;
      else if (Exact._eqSurd(a, Exact.rat(1n, 2n))) deg = neg ? 120n : 60n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 1n, r: 2n }], 2n))) deg = neg ? 135n : 45n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 1n, r: 3n }], 2n))) deg = neg ? 150n : 30n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: -1n, r: 2n }, { c: 1n, r: 6n }], 4n))) deg = neg ? 105n : 75n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 1n, r: 2n }, { c: 1n, r: 6n }], 4n))) deg = neg ? 165n : 15n;
      if (deg === null) return null;
      return Exact._exactAngleFromDeg(deg, 1n, unit);
    }

    static invTan(ex, unit) {
      if (!ex) return null;
      if (ex.isZero()) return Exact.ZERO;
      const neg = ex.isNeg();
      const a = ex.abs();
      let deg = null;
      if (Exact._eqSurd(a, Exact.ONE)) deg = 45n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 1n, r: 3n }], 3n))) deg = 30n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 1n, r: 3n }], 1n))) deg = 60n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 2n, r: 1n }, { c: -1n, r: 3n }], 1n))) deg = 15n;
      else if (Exact._eqSurd(a, Exact.surdFromTerms([{ c: 2n, r: 1n }, { c: 1n, r: 3n }], 1n))) deg = 75n;
      if (deg === null) return null;
      return Exact._exactAngleFromDeg(neg ? -deg : deg, 1n, unit);
    }
  }

  Exact.ZERO = Object.freeze(new Exact({ kind: 'rat', num: 0n, den: 1n }));
  Exact.ONE = Object.freeze(new Exact({ kind: 'rat', num: 1n, den: 1n }));
  Exact.NEG_ONE = Object.freeze(new Exact({ kind: 'rat', num: -1n, den: 1n }));
  Exact.PI = Object.freeze(new Exact({ kind: 'pi', num: 1n, den: 1n }));

  const api = { Exact, bigGcd, bigLcm, simplifyRadicand };
  F789.Exact = Exact;
  F789.ExactUtil = { bigGcd, bigLcm, simplifyRadicand, bigSqrtExact, bigSqrtFloor };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
