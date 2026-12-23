/* Canon F-789SGA — Number Theory, Coordinate Conversion & Utility Functions
 * Verified against Canon F-789SGA User Instructions (E-IE-522) pp.12-13, 31-36:
 *  - PFact: factors 1..9,999,999,999 by primes up to 3 digits (<=997); remainder in ()
 *  - LCM / GCD: up to 3 positive integers <= 9,999,999,999,999; 0 if any arg is 0
 *  - Q...r(x, y): quotient Q (stored in C & Ans) and remainder r (stored in D)
 *  - Mod(x, y): floored modulus (Mod(23,5)=3, Mod(-23,5)=2; returns x if y=0)
 *  - Max / Min: up to 5 expressions
 *  - Rand (0.000..0.999) / i~Rand(a, b)
 *  - Pol(x, y) -> r, θ (stored in X, Y); Rec(r, θ) -> x, y (stored in X, Y)
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('./decimal.js').Dec;
  const CalcError = F789.CalcError || require('./decimal.js').CalcError;
  const Exact = F789.Exact || require('./exact.js').Exact;

  // All 168 primes <= 997 (3-digit primes per Canon Manual p.34)
  const PRIMES_3DIGIT = (function () {
    const sieve = new Array(1000).fill(true);
    sieve[0] = sieve[1] = false;
    for (let i = 2; i * i < 1000; i++) {
      if (sieve[i]) {
        for (let j = i * i; j < 1000; j += i) sieve[j] = false;
      }
    }
    const list = [];
    for (let i = 2; i < 1000; i++) if (sieve[i]) list.push(BigInt(i));
    return list;
  })();

  const MAX_10 = 9999999999n;
  const MAX_13 = 9999999999999n;

  function bigGcd(a, b) {
    a = a < 0n ? -a : a;
    b = b < 0n ? -b : b;
    while (b !== 0n) { const t = a % b; a = b; b = t; }
    return a;
  }

  function bigLcm(a, b) {
    if (a === 0n || b === 0n) return 0n;
    return (a / bigGcd(a, b)) * b;
  }

  // Prime Factorization (Manual p.34)
  function pfact(dec) {
    const d = Dec.from(dec);
    if (!d.isInt() || d.lte(Dec.ZERO)) {
      throw new CalcError('Math ERROR', 'PFact requires positive integer');
    }
    const n = d.toBigInt();
    if (n <= 0n || n > MAX_10) {
      throw new CalcError('Math ERROR', 'PFact range: 1..9999999999');
    }
    if (n === 1n) {
      return { original: n, factors: [{ p: 1n, exp: 1 }], remainder: null };
    }
    let rem = n;
    const factors = [];
    for (const p of PRIMES_3DIGIT) {
      if (p * p > rem) break;
      if (rem % p === 0n) {
        let exp = 0;
        while (rem % p === 0n) {
          rem /= p;
          exp++;
        }
        factors.push({ p, exp });
      }
    }
    let remainder = null;
    if (rem > 1n) {
      if (rem <= 997n) {
        factors.push({ p: rem, exp: 1 });
      } else {
        remainder = rem;
      }
    }
    return { original: n, factors, remainder };
  }

  function formatPFactText(pf) {
    const parts = pf.factors.map(f => f.exp > 1 ? `${f.p}^${f.exp}` : `${f.p}`);
    if (pf.remainder !== null) parts.push(`(${pf.remainder})`);
    return parts.join('×');
  }

  // GCD of 1..3 integers
  function gcd(decList) {
    if (!decList || decList.length === 0 || decList.length > 3) {
      throw new CalcError('Argument ERROR', 'GCD accepts 1 to 3 arguments');
    }
    const nums = decList.map(v => {
      const d = Dec.from(v);
      if (!d.isInt() || d.isNeg()) throw new CalcError('Math ERROR', 'GCD requires positive integers');
      const n = d.toBigInt();
      if (n > MAX_13) throw new CalcError('Math ERROR', 'GCD range exceeded');
      return n;
    });
    if (nums.some(n => n === 0n)) return Dec.ZERO;
    const g = nums.reduce((acc, n) => bigGcd(acc, n));
    return Dec.fromInt(g);
  }

  // LCM of 1..3 integers
  function lcm(decList) {
    if (!decList || decList.length === 0 || decList.length > 3) {
      throw new CalcError('Argument ERROR', 'LCM accepts 1 to 3 arguments');
    }
    const nums = decList.map(v => {
      const d = Dec.from(v);
      if (!d.isInt() || d.isNeg()) throw new CalcError('Math ERROR', 'LCM requires positive integers');
      const n = d.toBigInt();
      if (n > MAX_13) throw new CalcError('Math ERROR', 'LCM range exceeded');
      return n;
    });
    if (nums.some(n => n === 0n)) return Dec.ZERO;
    const l = nums.reduce((acc, n) => bigLcm(acc, n));
    const res = Dec.fromInt(l);
    return res.checkRange();
  }

  // Quotient & Remainder Q…r(x, y) (Manual p.12, 35)
  function quotRem(xDec, yDec) {
    const x = Dec.from(xDec);
    const y = Dec.from(yDec);
    if (!x.isInt() || !y.isInt() || x.isNeg() || y.isNeg()) {
      throw new CalcError('Math ERROR', 'Q…r requires non-negative integers');
    }
    const xb = x.toBigInt();
    const yb = y.toBigInt();
    if (xb > MAX_13 || yb > MAX_13) {
      throw new CalcError('Math ERROR', 'Q…r range exceeded');
    }
    if (yb === 0n) {
      throw new CalcError('Math ERROR', 'Division by zero');
    }
    const q = xb / yb;
    const r = xb % yb;
    if (q > MAX_10 || r > MAX_10) {
      throw new CalcError('Math ERROR', 'Q…r result out of range');
    }
    return { q: Dec.fromInt(q), r: Dec.fromInt(r) };
  }

  // Mod(x, y): Canon Manual p.13 & p.33 => Mod(23,5)=3, Mod(-23,5)=2, y=0 => x
  function mod(xDec, yDec) {
    const x = Dec.from(xDec);
    const y = Dec.from(yDec);
    if (x.abs().gte(Dec.from('1e13')) || y.abs().gte(Dec.from('1e13'))) {
      throw new CalcError('Math ERROR', 'Mod range exceeded');
    }
    if (y.isZero()) return x;
    return x.mod(y);
  }

  // Max / Min (up to 5 values, Manual p.32)
  function maxList(valList) {
    if (!valList || valList.length === 0 || valList.length > 5) {
      throw new CalcError('Argument ERROR', 'Max accepts 1 to 5 arguments');
    }
    let best = valList[0];
    for (let i = 1; i < valList.length; i++) {
      if (valList[i].dec.gt(best.dec)) best = valList[i];
    }
    return best;
  }

  function minList(valList) {
    if (!valList || valList.length === 0 || valList.length > 5) {
      throw new CalcError('Argument ERROR', 'Min accepts 1 to 5 arguments');
    }
    let best = valList[0];
    for (let i = 1; i < valList.length; i++) {
      if (valList[i].dec.lt(best.dec)) best = valList[i];
    }
    return best;
  }

  // Random number 0.000..0.999 (Manual p.31)
  function rand() {
    const n = Math.floor(Math.random() * 1000);
    return {
      dec: Dec.fromInt(n).div(Dec.fromInt(1000)),
      exact: Exact.rat(BigInt(n), 1000n)
    };
  }

  // Integer random i~Rand(a, b) (Manual p.12, 31)
  function iRand(aDec, bDec) {
    const a = Dec.from(aDec);
    const b = Dec.from(bDec);
    if (!a.isInt() || !b.isInt() || a.isNeg() || b.isNeg() || a.gte(Dec.from('1e10')) || b.gte(Dec.from('1e10'))) {
      throw new CalcError('Math ERROR', 'i-Rand range: 0..9999999999');
    }
    const lo = Math.min(Number(a.toBigInt()), Number(b.toBigInt()));
    const hi = Math.max(Number(a.toBigInt()), Number(b.toBigInt()));
    const n = lo + Math.floor(Math.random() * (hi - lo + 1));
    return Dec.fromInt(n);
  }

  // Rectangular -> Polar (Manual p.35-36)
  function pol(xDec, yDec, angleUnit) {
    const x = Dec.from(xDec);
    const y = Dec.from(yDec);
    const r = x.mul(x).add(y.mul(y)).sqrt().checkRange().norm18();
    const theta = Dec.atan2(y, x, angleUnit || 'DEG').norm18();
    return { r, theta };
  }

  // Polar -> Rectangular (Manual p.36)
  function rec(rDec, thetaDec, angleUnit) {
    const r = Dec.from(rDec);
    const th = Dec.from(thetaDec);
    if (r.isNeg()) throw new CalcError('Math ERROR', 'r must be >= 0');
    const unit = angleUnit || 'DEG';
    const x = r.mul(Dec.cos(th, unit)).norm18();
    const y = r.mul(Dec.sin(th, unit)).norm18();
    return { x, y };
  }

  const api = {
    pfact,
    formatPFactText,
    gcd,
    lcm,
    quotRem,
    mod,
    maxList,
    minList,
    rand,
    iRand,
    pol,
    rec
  };
  F789.NumTheory = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
