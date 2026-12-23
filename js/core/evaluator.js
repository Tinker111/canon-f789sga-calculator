/* Canon F-789SGA — 15-Level Precedence Expression Parser & Evaluator
 * Exact precedence order per Canon F-789SGA User Instructions (E-IE-522) pp.14-15:
 *   1st: Recall memory (A-F, 0-9, M, X, Y, Ans), Rand
 *   2nd: Parentheses ( )
 *   3rd: Prefix functions with ( : Pol(, Rec(, ∫, d/dx, ∑, ∏, P(, Q(, R(, Det(, Trn(, Ide(, Adj(, Inv(,
 *        Arg(, Conjg(, Real(, Imag(, sin(, cos(, tan(, sin⁻¹(, cos⁻¹(, tan⁻¹(, sinh(, cosh(, tanh(,
 *        sinh⁻¹(, cosh⁻¹(, tanh⁻¹(, log(, ln(, e^(, 10^(, √(, ³√(, Abs(, ROUND(, LCM(, GCD(, Q…r(, Mod(, Max(, Min(, i~Rand(
 *   4th: Postfix / powers / roots: x², x³, x⁻¹, x!, ° ' ", °, ʳ, ᵍ, ^(, ˣ√, %, log_ab, EXP
 *   5th: Fractions: a b/c, d/c (linear _| )
 *   6th: Prefix sign: (-), Base-N prefixes (d, h, b, o, Neg, Not)
 *   7th: Stat estimates (x̂, ŷ, x̂1, x̂2), Metric conversion commands
 *   8th: Omitted multiplication (2π, 5A, 2√(3), Asin(30))  <-- tighter than × / ÷!
 *   9th: nPr, nCr, polar angle symbol ∠
 *  10th: Dot product · (vectors)
 *  11th: ×, ÷
 *  12th: +, −
 *  13th: Logical AND (and)
 *  14th: Logical OR, XOR, XNOR (or, xor, xnor)
 *  15th: Multi-statement (:), STO, =
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;
  const Exact = F789.Exact || require('../math/exact.js').Exact;
  const Complex = F789.Complex || require('../math/complex.js').Complex;
  const Calculus = F789.Calculus || require('../math/calculus.js');
  const NumTheory = F789.NumTheory || require('../math/number-theory.js');
  const ConstantsAPI = F789.ConstantsAPI || require('../data/constants.js');
  const ConversionsAPI = F789.CONVERSIONS || require('../data/conversions.js');

  const MAX_DEPTH = 128;

  // Value constructor: { kind: 'real', dec, exact }
  function realVal(dec, exact) {
    const d = dec instanceof Dec ? dec : (exact ? exact.toDec() : Dec.ZERO);
    return { kind: 'real', dec: d, exact: exact !== undefined ? exact : null };
  }
  function isRealVal(v) { return v && v.kind === 'real'; }
  function isCplxVal(v) { return v && v.kind === 'complex'; }
  function isMatVal(v)  { return v && v.kind === 'matrix'; }
  function isVctVal(v)  { return v && v.kind === 'vector'; }

  function toReal(v) {
    if (isRealVal(v)) return v;
    if (isCplxVal(v) && v.value.isReal()) return realVal(v.value.re.dec, v.value.re.exact);
    throw new CalcError('Math ERROR', 'Expected real value');
  }
  function toCplx(v) {
    if (isCplxVal(v)) return v.value;
    if (isRealVal(v)) return Complex.fromReal({ dec: v.dec, exact: v.exact });
    throw new CalcError('Math ERROR', 'Expected complex value');
  }

  // ---- Preprocess raw ExprTree sequence into lexer tokens ----
  function tokenize(seq, mode) {
    const out = [];
    let i = 0;
    while (i < seq.length) {
      const node = seq[i];
      // Merge consecutive digits/dot (and optional EXP exponent) into a single number token
      if (node.type === 'digit' || node.type === 'dot') {
        if (mode === 'BASE') {
          let s = '';
          while (i < seq.length && (seq[i].type === 'digit' || seq[i].type === 'hexDigit')) {
            s += seq[i].value;
            i++;
          }
          if (i < seq.length && seq[i].type === 'dot') {
            throw new CalcError('Syntax ERROR', 'Decimals not allowed in BASE mode', i);
          }
          out.push({ type: 'BASE_NUM', raw: s, idx: i - 1 });
          continue;
        }
        let s = '';
        let dots = 0;
        let start = i;
        while (i < seq.length && (seq[i].type === 'digit' || seq[i].type === 'dot')) {
          if (seq[i].type === 'dot') {
            dots++;
            if (dots > 1) throw new CalcError('Syntax ERROR', 'Multiple decimal points', i);
          }
          s += seq[i].value;
          i++;
        }
        if (s === '.') throw new CalcError('Syntax ERROR', 'Lone decimal point', start);
        // Optional scientific EXP immediately following mantissa
        if (i < seq.length && seq[i].type === 'exp') {
          i++; // skip EXP
          let expSign = '';
          if (i < seq.length && (seq[i].type === 'neg' || (seq[i].type === 'op' && (seq[i].value === '+' || seq[i].value === '-')))) {
            expSign = (seq[i].type === 'neg' || seq[i].value === '-') ? '-' : '+';
            i++;
          }
          let expDigits = '';
          while (i < seq.length && seq[i].type === 'digit') {
            expDigits += seq[i].value;
            i++;
          }
          if (!expDigits) throw new CalcError('Syntax ERROR', 'Missing exponent', i);
          s += 'e' + expSign + expDigits;
        }
        out.push({ type: 'NUM', raw: s, idx: start });
        continue;
      }

      // Standalone EXP means 1×10^...
      if (node.type === 'exp') {
        const start = i;
        i++;
        let expSign = '';
        if (i < seq.length && (seq[i].type === 'neg' || (seq[i].type === 'op' && (seq[i].value === '+' || seq[i].value === '-')))) {
          expSign = (seq[i].type === 'neg' || seq[i].value === '-') ? '-' : '+';
          i++;
        }
        let expDigits = '';
        while (i < seq.length && seq[i].type === 'digit') {
          expDigits += seq[i].value;
          i++;
        }
        if (!expDigits) throw new CalcError('Syntax ERROR', 'Missing exponent', start);
        out.push({ type: 'NUM', raw: '1e' + expSign + expDigits, idx: start });
        continue;
      }

      // HEX digits in BASE mode when typed as A..F
      if (mode === 'BASE' && (node.type === 'hexDigit' || (node.type === 'var' && /^[A-F]$/.test(node.value)))) {
        let s = '';
        const start = i;
        while (i < seq.length && (seq[i].type === 'digit' || seq[i].type === 'hexDigit' || (seq[i].type === 'var' && /^[A-F]$/.test(seq[i].value)))) {
          s += seq[i].value;
          i++;
        }
        out.push({ type: 'BASE_NUM', raw: s, idx: start });
        continue;
      }

      // Linear fraction separator _| (Line mode)
      if (node.type === 'linFrac') {
        out.push({ type: 'LIN_FRAC', idx: i });
        i++;
        continue;
      }

      out.push(Object.assign({}, node, { idx: i }));
      i++;
    }
    return out;
  }

  // Split tokens by top-level colon ':' for multi-statements
  function splitStatements(tokens) {
    const stmts = [];
    let cur = [];
    let depth = 0;
    for (const t of tokens) {
      if (t.type === 'lparen' || t.type === 'fn') depth++;
      else if (t.type === 'rparen') depth = Math.max(0, depth - 1);
      if (t.type === 'colon' && depth === 0) {
        stmts.push(cur);
        cur = [];
      } else {
        cur.push(t);
      }
    }
    if (cur.length > 0 || stmts.length === 0) stmts.push(cur);
    return stmts;
  }

  // Can an implicit multiplication happen between prev token and next token?
  function startsImplicitMulOperand(tok) {
    if (!tok) return false;
    return (
      tok.type === 'lparen' ||
      tok.type === 'fn' ||
      tok.type === 'var' ||
      tok.type === 'const' ||
      tok.type === 'mat' ||
      tok.type === 'vct' ||
      tok.type === 'stat' ||
      tok.type === 'sqrt' ||
      tok.type === 'cbrt' ||
      tok.type === 'nthRoot' ||
      tok.type === 'logBase' ||
      tok.type === 'abs' ||
      tok.type === 'integral' ||
      tok.type === 'deriv' ||
      tok.type === 'sum' ||
      tok.type === 'prod' ||
      tok.type === 'frac' ||
      tok.type === 'mixedFrac'
    );
  }

  // ---- Main Evaluation Entry ----
  // ctx: { mode, angleUnit, vars, ans, matAns, vctAns, mats, vcts, stat, base, numFmt, numDigits, isInsideCalc }
  function evaluateSeq(seq, ctx) {
    const tokens = tokenize(seq, ctx.mode);
    if (tokens.length === 0) return [];
    const stmts = splitStatements(tokens);
    const results = [];
    for (const st of stmts) {
      if (st.length === 0) continue;
      // Check trailing conversion operator like `►r∠θ` or `►a+bi` or `STO var`
      let cplxDisplay = null;
      let stoTarget = null;
      let endSlice = st.length;
      if (st.length >= 2 && st[st.length - 2].type === 'sto' && st[st.length - 1].type === 'var') {
        stoTarget = st[st.length - 1].value;
        endSlice = st.length - 2;
      }
      if (endSlice >= 1 && st[endSlice - 1].type === 'cplxConv') {
        cplxDisplay = st[endSlice - 1].value; // 'polar' | 'rect'
        endSlice -= 1;
      }
      const exprTokens = st.slice(0, endSlice);
      if (exprTokens.length === 0) throw new CalcError('Syntax ERROR', 'Empty expression');
      let res;
      if (ctx.mode === 'BASE') {
        res = evalBaseTokens(exprTokens, ctx);
      } else {
        res = evalMathTokens(exprTokens, ctx, 0);
      }
      if (cplxDisplay && (isRealVal(res) || isCplxVal(res))) {
        const cv = toCplx(res);
        res = { kind: 'complex', value: cv, forceFmt: cplxDisplay };
      }
      if (stoTarget) {
        res.stoTarget = stoTarget;
      }
      results.push(res);
    }
    return results;
  }

  // ---- Mathematical Evaluator (COMP, CPLX, STAT, EQN-input, TABLE, MATX, VCTR) ----
  function evalMathTokens(tokens, ctx, depth) {
    if (depth > MAX_DEPTH) throw new CalcError('Stack ERROR', 'Recursion limit');
    let pos = 0;

    function peek() { return tokens[pos] || null; }
    function next() { return tokens[pos++] || null; }

    function checkDepth(d) {
      if (d > MAX_DEPTH) throw new CalcError('Stack ERROR', 'Expression too complex');
    }

    // Precedence 12: +, - (also handles Canon %: A+B%, A-B%)
    function parseAddSub(d) {
      checkDepth(d);
      let left = parseMulDiv(d + 1);
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = next().value;
        const rightStart = pos;
        let right = parseMulDiv(d + 1);
        // Check Canon % rule: 100 + 20% = 100 * (1 + 0.2) = 120
        if (right && right._wasPercent && isRealVal(left) && isRealVal(right)) {
          const pct = right; // already divided by 100
          const delta = applyBinary('×', left, pct, ctx);
          left = applyBinary(op, left, delta, ctx);
        } else {
          left = applyBinary(op, left, right, ctx);
        }
      }
      return left;
    }

    // Precedence 11: ×, ÷
    function parseMulDiv(d) {
      checkDepth(d);
      let left = parseDot(d + 1);
      while (peek() && peek().type === 'op' && (peek().value === '×' || peek().value === '÷')) {
        const op = next().value;
        const right = parseDot(d + 1);
        left = applyBinary(op, left, right, ctx);
      }
      return left;
    }

    // Precedence 10: Vector Dot product '·'
    function parseDot(d) {
      checkDepth(d);
      let left = parsePermComb(d + 1);
      while (peek() && peek().type === 'vctDot') {
        next();
        const right = parsePermComb(d + 1);
        if (!isVctVal(left) || !isVctVal(right)) throw new CalcError('Syntax ERROR', 'Dot requires vectors');
        const VectorMode = F789.VectorMode || require('../modes/vector.js');
        left = realVal(VectorMode.dot(left.value, right.value));
      }
      return left;
    }

    // Precedence 9: nPr, nCr, complex polar ∠
    function parsePermComb(d) {
      checkDepth(d);
      let left = parseImplicitMul(d + 1);
      while (peek()) {
        const t = peek();
        if (t.type === 'op' && (t.value === 'nPr' || t.value === 'nCr')) {
          next();
          const right = parseImplicitMul(d + 1);
          const a = toReal(left).dec;
          const b = toReal(right).dec;
          const r = t.value === 'nPr' ? Dec.nPr(a, b) : Dec.nCr(a, b);
          left = realVal(r, Exact.fromDec(r));
        } else if (t.type === 'angleSym') {
          if (ctx.mode !== 'CPLX') throw new CalcError('Syntax ERROR', '∠ only in CPLX mode', t.idx);
          next();
          const right = parseImplicitMul(d + 1);
          const rv = toReal(left);
          const thv = toReal(right);
          if (rv.dec.isNeg()) throw new CalcError('Math ERROR', 'Negative polar modulus');
          left = { kind: 'complex', value: Complex.fromPolar(rv, thv, ctx.angleUnit) };
        } else {
          break;
        }
      }
      return left;
    }

    // Precedence 8: Omitted multiplication (2π, 5A, 2sin(30), 2√3)
    // TIGHTER than × / ÷ so 1÷2π = 1÷(2π) = 0.1591549431 (Manual p.15!)
    function parseImplicitMul(d) {
      checkDepth(d);
      let left = parseUnary(d + 1);
      while (peek()) {
        const t = peek();
        // Complex imaginary unit 'i' immediately after operand (e.g. 4i)
        if (t.type === 'imagI' && ctx.mode === 'CPLX') {
          next();
          left = applyBinary('×', left, { kind: 'complex', value: Complex.I }, ctx);
          continue;
        }
        if (startsImplicitMulOperand(t)) {
          // Don't treat a postfix or metric conversion as implicit mul
          const right = parseUnary(d + 1);
          left = applyBinary('×', left, right, ctx);
        } else {
          break;
        }
      }
      return left;
    }

    // Precedence 6: Unary prefix (+ / − / -)
    function parseUnary(d) {
      checkDepth(d);
      const t = peek();
      if (t && (t.type === 'neg' || (t.type === 'op' && (t.value === '-' || t.value === '+')))) {
        const isNeg = t.type === 'neg' || t.value === '-';
        next();
        const operand = parseUnary(d + 1);
        if (!isNeg) return operand;
        if (isRealVal(operand)) {
          return realVal(operand.dec.neg(), operand.exact ? operand.exact.neg() : null);
        }
        if (isCplxVal(operand)) {
          return { kind: 'complex', value: operand.value.neg() };
        }
        if (isMatVal(operand)) {
          const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
          return { kind: 'matrix', value: MatrixMode.negate(operand.value) };
        }
        if (isVctVal(operand)) {
          const VectorMode = F789.VectorMode || require('../modes/vector.js');
          return { kind: 'vector', value: VectorMode.negate(operand.value) };
        }
      }
      return parseFraction(d + 1);
    }

    // Precedence 5: Linear fractions a _| b  and mixed a _| b _| c
    function parseFraction(d) {
      checkDepth(d);
      let first = parsePostfix(d + 1);
      if (peek() && peek().type === 'LIN_FRAC') {
        next();
        const second = parsePostfix(d + 1);
        if (peek() && peek().type === 'LIN_FRAC') {
          next();
          const third = parsePostfix(d + 1);
          // Mixed fraction: whole + sign(whole) * num / den
          const w = toReal(first), n = toReal(second), den = toReal(third);
          const frac = applyBinary('÷', n, den, ctx);
          return w.dec.isNeg() ? applyBinary('-', w, frac, ctx) : applyBinary('+', w, frac, ctx);
        }
        return applyBinary('÷', first, second, ctx);
      }
      return first;
    }

    // Precedence 4: Postfix operators (x², x³, x⁻¹, x!, %, °, ʳ, ᵍ, DMS, ^, metric conversion)
    function parsePostfix(d) {
      checkDepth(d);
      let val = parsePrimary(d + 1);
      while (peek()) {
        const t = peek();
        if (t.type === 'pow') {
          next();
          const expVal = toReal(evalMathTokens(tokenize(t.exp, ctx.mode), ctx, d + 1));
          val = applyPower(val, expVal);
          continue;
        }
        if (t.type === 'linPow') {
          next();
          const expVal = toReal(parseUnary(d + 1));
          val = applyPower(val, expVal);
          continue;
        }
        if (t.type === 'linNthRoot') {
          // x ˣ√ y
          next();
          const rad = toReal(parseUnary(d + 1));
          const r = Dec.nthRoot(toReal(val).dec, rad.dec).norm18();
          val = realVal(r, null);
          continue;
        }
        if (t.type === 'postfix') {
          if (t.value === 'sqr') { next(); val = applyPower(val, realVal(Dec.TWO, Exact.rat(2n, 1n))); }
          else if (t.value === 'cub') { next(); val = applyPower(val, realVal(Dec.THREE, Exact.rat(3n, 1n))); }
          else if (t.value === 'inv') { next(); val = applyPower(val, realVal(Dec.NEG_ONE, Exact.NEG_ONE)); }
          else if (t.value === 'fact') {
            next();
            const r = Dec.factorial(toReal(val).dec);
            val = realVal(r, Exact.fromDec(r));
          }
          else if (t.value === 'pct') {
            next();
            const rv = toReal(val);
            const hundred = realVal(Dec.fromInt(100), Exact.rat(100n, 1n));
            val = applyBinary('÷', rv, hundred, ctx);
            val._wasPercent = true;
          }
          else if (t.value === 'dms') {
            // DMS literal chaining: 86°37°34.2° -> 86 + 37/60 + 34.2/3600 (Manual p.21)
            next();
            let deg = toReal(val).dec;
            let min = Dec.ZERO;
            let sec = Dec.ZERO;
            const sign = deg.isNeg() ? -1 : 1;
            const absDeg = deg.abs();
            // Optional minutes number immediately following
            if (peek() && peek().type === 'NUM') {
              min = Dec.fromString(next().raw);
              if (peek() && peek().type === 'postfix' && peek().value === 'dms') {
                next();
                if (peek() && peek().type === 'NUM') {
                  sec = Dec.fromString(next().raw);
                  if (peek() && peek().type === 'postfix' && peek().value === 'dms') next();
                }
              }
            }
            const total = absDeg
              .add(min.div(Dec.fromInt(60)))
              .add(sec.div(Dec.fromInt(3600)));
            const signed = sign < 0 ? total.neg() : total;
            const ex = (Exact.fromDec(absDeg) && Exact.fromDec(min) && Exact.fromDec(sec))
              ? Exact.add(
                  Exact.add(Exact.fromDec(absDeg), Exact.div(Exact.fromDec(min), Exact.rat(60n, 1n))),
                  Exact.div(Exact.fromDec(sec), Exact.rat(3600n, 1n))
                )
              : null;
            const signedEx = ex && sign < 0 ? ex.neg() : ex;
            val = realVal(signed.norm18(), signedEx);
            val._isDms = true;
          }
          else if (t.value === 'angleDeg' || t.value === 'angleRad' || t.value === 'angleGra') {
            next();
            const rv = toReal(val);
            const fromU = t.value === 'angleDeg' ? 'DEG' : t.value === 'angleRad' ? 'RAD' : 'GRA';
            val = convertAngleUnit(rv, fromU, ctx.angleUnit);
          }
          else {
            break;
          }
          continue;
        }
        // Metric conversion command (e.g. `5 ft²▶m²`)
        if (t.type === 'conv') {
          next();
          const rv = toReal(val);
          const converted = ConversionsAPI.convert(rv.dec, t.catIdx, t.fromId, t.toId);
          val = realVal(converted, null);
          continue;
        }
        // Stat estimate operators (postfix on number: `30ŷ`, `50x̂1`)
        if (t.type === 'statEst') {
          next();
          const StatMode = F789.StatMode || require('../modes/stat.js');
          const rv = toReal(val).dec;
          const res = StatMode.estimate(ctx.stat, t.value, rv);
          val = realVal(res.norm18(), null);
          continue;
        }
        break;
      }
      return val;
    }

    // Precedence 1, 2, 3: Atoms, Parentheses, 2D Templates, Functions
    function parsePrimary(d) {
      checkDepth(d);
      const t = peek();
      if (!t) throw new CalcError('Syntax ERROR', 'Unexpected end of expression');

      if (t.type === 'NUM') {
        next();
        const dec = Dec.fromString(t.raw).checkRange();
        const exact = Exact.fromDecimalString(t.raw);
        return realVal(dec, exact);
      }

      if (t.type === 'imagI') {
        if (ctx.mode !== 'CPLX') throw new CalcError('Syntax ERROR', 'i only in CPLX mode', t.idx);
        next();
        return { kind: 'complex', value: Complex.I };
      }

      if (t.type === 'const') {
        next();
        if (t.value === 'pi') return realVal(Dec.PI, Exact.PI);
        if (t.value === 'e')  return realVal(Dec.E, null);
        if (t.value === 'Rand') {
          const r = NumTheory.rand();
          return realVal(r.dec, r.exact);
        }
        if (t.constNo) {
          const c = ConstantsAPI.getByNo(t.constNo);
          if (!c) throw new CalcError('Argument ERROR', 'Invalid constant');
          return realVal(Dec.fromString(c.value), null);
        }
      }

      if (t.type === 'var') {
        next();
        if (t.value === 'Ans') {
          return ctx.ans || realVal(Dec.ZERO, Exact.ZERO);
        }
        const v = ctx.vars && ctx.vars[t.value];
        if (!v) return realVal(Dec.ZERO, Exact.ZERO);
        return v;
      }

      if (t.type === 'mat') {
        next();
        if (ctx.mode !== 'MATX') throw new CalcError('Syntax ERROR', 'Matrix only in MATX mode', t.idx);
        const m = t.value === 'MatAns' ? ctx.matAns : (ctx.mats && ctx.mats[t.value]);
        if (!m) throw new CalcError('Dimension ERROR', `${t.value} not defined`);
        return { kind: 'matrix', value: m };
      }

      if (t.type === 'vct') {
        next();
        if (ctx.mode !== 'VCTR') throw new CalcError('Syntax ERROR', 'Vector only in VCTR mode', t.idx);
        const v = t.value === 'VctAns' ? ctx.vctAns : (ctx.vcts && ctx.vcts[t.value]);
        if (!v) throw new CalcError('Dimension ERROR', `${t.value} not defined`);
        return { kind: 'vector', value: v };
      }

      if (t.type === 'stat') {
        next();
        if (ctx.mode !== 'STAT') throw new CalcError('Syntax ERROR', 'STAT token only in STAT mode', t.idx);
        const StatMode = F789.StatMode || require('../modes/stat.js');
        const r = StatMode.getTokenValue(ctx.stat, t.value);
        return realVal(r.norm18(), Exact.fromDec(r));
      }

      if (t.type === 'lparen') {
        next();
        const inner = parseAddSub(d + 1);
        if (peek() && peek().type === 'rparen') next(); // allow omitted trailing ')'
        return inner;
      }

      // 2D Templates
      if (t.type === 'frac') {
        next();
        const n = evalMathTokens(tokenize(t.num, ctx.mode), ctx, d + 1);
        const den = evalMathTokens(tokenize(t.den, ctx.mode), ctx, d + 1);
        return applyBinary('÷', n, den, ctx);
      }
      if (t.type === 'mixedFrac') {
        next();
        const w = toReal(evalMathTokens(tokenize(t.whole, ctx.mode), ctx, d + 1));
        const n = toReal(evalMathTokens(tokenize(t.num, ctx.mode), ctx, d + 1));
        const den = toReal(evalMathTokens(tokenize(t.den, ctx.mode), ctx, d + 1));
        const f = applyBinary('÷', n, den, ctx);
        return w.dec.isNeg() ? applyBinary('-', w, f, ctx) : applyBinary('+', w, f, ctx);
      }
      if (t.type === 'sqrt') {
        next();
        const body = evalMathTokens(tokenize(t.body, ctx.mode), ctx, d + 1);
        return applySqrt(body, ctx);
      }
      if (t.type === 'cbrt') {
        next();
        const body = toReal(evalMathTokens(tokenize(t.body, ctx.mode), ctx, d + 1));
        const r = body.dec.cbrt().norm18();
        return realVal(r, Exact.fromDec(r));
      }
      if (t.type === 'nthRoot') {
        next();
        const idx = toReal(evalMathTokens(tokenize(t.index, ctx.mode), ctx, d + 1));
        const body = toReal(evalMathTokens(tokenize(t.body, ctx.mode), ctx, d + 1));
        const r = Dec.nthRoot(idx.dec, body.dec).norm18();
        return realVal(r, null);
      }
      if (t.type === 'logBase') {
        next();
        const base = toReal(evalMathTokens(tokenize(t.base, ctx.mode), ctx, d + 1));
        const arg = toReal(evalMathTokens(tokenize(t.arg, ctx.mode), ctx, d + 1));
        return applyLogBase(base, arg);
      }
      if (t.type === 'abs') {
        next();
        const body = evalMathTokens(tokenize(t.body, ctx.mode), ctx, d + 1);
        return applyAbs(body);
      }
      if (t.type === 'integral') {
        next();
        if (ctx.mode !== 'COMP') throw new CalcError('Syntax ERROR', '∫ only in COMP mode');
        if (ctx.isInsideCalc) throw new CalcError('Syntax ERROR', 'Cannot nest ∫');
        const lo = toReal(evalMathTokens(tokenize(t.lower, ctx.mode), ctx, d + 1)).dec;
        const hi = toReal(evalMathTokens(tokenize(t.upper, ctx.mode), ctx, d + 1)).dec;
        const r = Calculus.integrate(xDec => {
          const subCtx = Object.assign({}, ctx, {
            isInsideCalc: true,
            vars: Object.assign({}, ctx.vars, { X: realVal(xDec, null) })
          });
          return toReal(evalMathTokens(tokenize(t.expr, ctx.mode), subCtx, d + 1)).dec;
        }, lo, hi);
        return realVal(r, Exact.fromDec(r));
      }
      if (t.type === 'deriv') {
        next();
        if (ctx.mode !== 'COMP') throw new CalcError('Syntax ERROR', 'd/dx only in COMP mode');
        if (ctx.isInsideCalc) throw new CalcError('Syntax ERROR', 'Cannot nest d/dx');
        const pt = toReal(evalMathTokens(tokenize(t.point, ctx.mode), ctx, d + 1)).dec;
        const r = Calculus.differentiate(xDec => {
          const subCtx = Object.assign({}, ctx, {
            isInsideCalc: true,
            vars: Object.assign({}, ctx.vars, { X: realVal(xDec, null) })
          });
          return toReal(evalMathTokens(tokenize(t.expr, ctx.mode), subCtx, d + 1)).dec;
        }, pt);
        return realVal(r, Exact.fromDec(r));
      }
      if (t.type === 'sum' || t.type === 'prod') {
        next();
        if (ctx.mode !== 'COMP') throw new CalcError('Syntax ERROR', `${t.type} only in COMP mode`);
        if (ctx.isInsideCalc) throw new CalcError('Syntax ERROR', `Cannot nest ${t.type}`);
        const lo = toReal(evalMathTokens(tokenize(t.lower, ctx.mode), ctx, d + 1)).dec;
        const hi = toReal(evalMathTokens(tokenize(t.upper, ctx.mode), ctx, d + 1)).dec;
        const runner = t.type === 'sum' ? Calculus.sum : Calculus.prod;
        const r = runner(xDec => {
          const subCtx = Object.assign({}, ctx, {
            isInsideCalc: true,
            vars: Object.assign({}, ctx.vars, { X: realVal(xDec, Exact.fromDec(xDec)) })
          });
          return toReal(evalMathTokens(tokenize(t.expr, ctx.mode), subCtx, d + 1));
        }, lo, hi);
        return realVal(r.dec, r.exact);
      }

      // Prefix Functions with '('
      if (t.type === 'fn') {
        next();
        const fnName = t.value;
        // Special calculus functions in Line mode: ∫(expr, a, b[, n]), d/dx(expr, a[, dx]), ∑(expr, a, b), ∏(expr, a, b)
        if (fnName === 'int' || fnName === 'deriv' || fnName === 'sum' || fnName === 'prod') {
          const argSlices = readRawCommaSlices();
          if (fnName === 'int') {
            if (argSlices.length < 3 || argSlices.length > 4) throw new CalcError('Argument ERROR', '∫(f(x),a,b[,n])');
            const lo = toReal(evalMathTokens(argSlices[1], ctx, d + 1)).dec;
            const hi = toReal(evalMathTokens(argSlices[2], ctx, d + 1)).dec;
            const tol = argSlices[3] ? toReal(evalMathTokens(argSlices[3], ctx, d + 1)).dec : undefined;
            const r = Calculus.integrate(xDec => {
              const subCtx = Object.assign({}, ctx, { isInsideCalc: true, vars: Object.assign({}, ctx.vars, { X: realVal(xDec, null) }) });
              return toReal(evalMathTokens(argSlices[0], subCtx, d + 1)).dec;
            }, lo, hi, tol);
            return realVal(r, Exact.fromDec(r));
          }
          if (fnName === 'deriv') {
            if (argSlices.length < 2 || argSlices.length > 3) throw new CalcError('Argument ERROR', 'd/dx(f(x),a[,dx])');
            const pt = toReal(evalMathTokens(argSlices[1], ctx, d + 1)).dec;
            const dx = argSlices[2] ? toReal(evalMathTokens(argSlices[2], ctx, d + 1)).dec : undefined;
            const r = Calculus.differentiate(xDec => {
              const subCtx = Object.assign({}, ctx, { isInsideCalc: true, vars: Object.assign({}, ctx.vars, { X: realVal(xDec, null) }) });
              return toReal(evalMathTokens(argSlices[0], subCtx, d + 1)).dec;
            }, pt, dx);
            return realVal(r, Exact.fromDec(r));
          }
          if (argSlices.length !== 3) throw new CalcError('Argument ERROR', `${fnName}(f(x),a,b)`);
          const lo = toReal(evalMathTokens(argSlices[1], ctx, d + 1)).dec;
          const hi = toReal(evalMathTokens(argSlices[2], ctx, d + 1)).dec;
          const runner = fnName === 'sum' ? Calculus.sum : Calculus.prod;
          const r = runner(xDec => {
            const subCtx = Object.assign({}, ctx, { isInsideCalc: true, vars: Object.assign({}, ctx.vars, { X: realVal(xDec, Exact.fromDec(xDec)) }) });
            return toReal(evalMathTokens(argSlices[0], subCtx, d + 1));
          }, lo, hi);
          return realVal(r.dec, r.exact);
        }

        // Standard comma-separated evaluated arguments
        const args = [];
        if (peek() && peek().type !== 'rparen') {
          while (true) {
            args.push(parseAddSub(d + 1));
            if (peek() && peek().type === 'comma') { next(); continue; }
            break;
          }
        }
        if (peek() && peek().type === 'rparen') next();
        return applyFunction(fnName, args, ctx);
      }

      throw new CalcError('Syntax ERROR', `Unexpected token: ${t.type} ${t.value || ''}`, t.idx);
    }

    function readRawCommaSlices() {
      const slices = [];
      let cur = [];
      let depth = 0;
      while (peek()) {
        const tok = peek();
        if (tok.type === 'lparen' || tok.type === 'fn') {
          depth++;
          cur.push(next());
        } else if (tok.type === 'rparen') {
          if (depth === 0) {
            next();
            break;
          }
          depth--;
          cur.push(next());
        } else if (tok.type === 'comma' && depth === 0) {
          next();
          slices.push(cur);
          cur = [];
        } else {
          cur.push(next());
        }
      }
      if (cur.length > 0) slices.push(cur);
      return slices;
    }

    const result = parseAddSub(depth);
    if (pos < tokens.length) {
      throw new CalcError('Syntax ERROR', 'Unexpected trailing token', tokens[pos].idx);
    }
    return result;
  }

  // ---- Operations ----
  function applyBinary(op, a, b, ctx) {
    // Matrix ops
    if (isMatVal(a) || isMatVal(b)) {
      const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
      if (isMatVal(a) && isMatVal(b)) {
        if (op === '+') return { kind: 'matrix', value: MatrixMode.add(a.value, b.value) };
        if (op === '-') return { kind: 'matrix', value: MatrixMode.sub(a.value, b.value) };
        if (op === '×') return { kind: 'matrix', value: MatrixMode.mul(a.value, b.value) };
        throw new CalcError('Syntax ERROR', 'Invalid matrix operation');
      }
      if (op === '×') {
        const mat = isMatVal(a) ? a.value : b.value;
        const sc = toReal(isMatVal(a) ? b : a).dec;
        return { kind: 'matrix', value: MatrixMode.scalarMul(mat, sc) };
      }
      throw new CalcError('Dimension ERROR', 'Matrix/scalar mismatch');
    }

    // Vector ops
    if (isVctVal(a) || isVctVal(b)) {
      const VectorMode = F789.VectorMode || require('../modes/vector.js');
      if (isVctVal(a) && isVctVal(b)) {
        if (op === '+') return { kind: 'vector', value: VectorMode.add(a.value, b.value) };
        if (op === '-') return { kind: 'vector', value: VectorMode.sub(a.value, b.value) };
        if (op === '×') return { kind: 'vector', value: VectorMode.cross(a.value, b.value) };
        throw new CalcError('Syntax ERROR', 'Invalid vector operation');
      }
      if (op === '×') {
        const vct = isVctVal(a) ? a.value : b.value;
        const sc = toReal(isVctVal(a) ? b : a).dec;
        return { kind: 'vector', value: VectorMode.scalarMul(vct, sc) };
      }
      if (op === '÷' && isVctVal(a) && isRealVal(b)) {
        return { kind: 'vector', value: VectorMode.scalarMul(a.value, Dec.ONE.div(b.dec)) };
      }
      throw new CalcError('Dimension ERROR', 'Vector/scalar mismatch');
    }

    // Complex ops
    if (isCplxVal(a) || isCplxVal(b)) {
      const ca = toCplx(a), cb = toCplx(b);
      let r;
      if (op === '+') r = Complex.add(ca, cb);
      else if (op === '-') r = Complex.sub(ca, cb);
      else if (op === '×') r = Complex.mul(ca, cb);
      else if (op === '÷') r = Complex.div(ca, cb);
      else throw new CalcError('Math ERROR', 'Unsupported complex operator');
      return { kind: 'complex', value: r };
    }

    // Real ops
    const ra = toReal(a), rb = toReal(b);
    let dec, exact = null;
    if (op === '+') {
      dec = ra.dec.add(rb.dec).checkRange().norm18();
      if (ra.exact && rb.exact) exact = Exact.add(ra.exact, rb.exact);
    } else if (op === '-') {
      dec = ra.dec.sub(rb.dec).checkRange().norm18();
      if (ra.exact && rb.exact) exact = Exact.sub(ra.exact, rb.exact);
    } else if (op === '×') {
      dec = ra.dec.mul(rb.dec).checkRange().norm18();
      if (ra.exact && rb.exact) exact = Exact.mul(ra.exact, rb.exact);
      else if (ra.dec.sc >= -100 && rb.dec.sc >= -100 && ra.dec.coeff < 1000000n && rb.dec.coeff < 1000000n) {
        // Handle exact scientific literal cancellation like (4E75)(-2E-79) = -1/1250 (Manual p.17!)
        exact = Exact.fromDec(dec);
      }
    } else if (op === '÷') {
      dec = ra.dec.div(rb.dec).checkRange().norm18();
      if (ra.exact && rb.exact) exact = Exact.div(ra.exact, rb.exact);
    }
    return realVal(dec, exact);
  }

  function applyPower(base, expVal) {
    if (isMatVal(base)) {
      if (!expVal.dec.isInt()) throw new CalcError('Math ERROR', 'Matrix power must be integer');
      const n = Number(expVal.dec.toBigInt());
      const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
      return { kind: 'matrix', value: MatrixMode.pow(base.value, n) };
    }
    if (isCplxVal(base)) {
      if (!expVal.dec.isInt()) throw new CalcError('Math ERROR', 'Complex power must be integer');
      const n = Number(expVal.dec.toBigInt());
      return { kind: 'complex', value: Complex.powInt(base.value, n) };
    }
    const rb = toReal(base);
    const dec = rb.dec.pow(expVal.dec).checkRange().norm18();
    let exact = null;
    if (rb.exact && expVal.dec.isInt() && Math.abs(expVal.dec.toNumber()) <= 12) {
      exact = Exact.powInt(rb.exact, Number(expVal.dec.toBigInt()));
    } else if (rb.exact && expVal.exact && expVal.exact.isRat() && expVal.exact.den === 2n && Math.abs(Number(expVal.exact.num)) <= 7) {
      const sq = Exact.sqrt(rb.exact);
      if (sq) exact = Exact.powInt(sq, Number(expVal.exact.num));
    }
    return realVal(dec, exact);
  }

  function applySqrt(val, ctx) {
    if (isCplxVal(val) || (ctx.mode === 'CPLX' && isRealVal(val) && val.dec.isNeg())) {
      return { kind: 'complex', value: Complex.sqrt(toCplx(val)) };
    }
    const rv = toReal(val);
    const dec = rv.dec.sqrt().norm18();
    const exact = rv.exact ? Exact.sqrt(rv.exact) : null;
    return realVal(dec, exact);
  }

  function applyLogBase(base, arg) {
    const dec = arg.dec.logBase(base.dec).norm18();
    let exact = null;
    // Exact integer log check (e.g., log_3(81) = 4, log_2(8) = 3)
    if (dec.isInt() && Math.abs(dec.toNumber()) < 50) {
      const n = Number(dec.toBigInt());
      if (base.exact && arg.exact) {
        const test = Exact.powInt(base.exact, n);
        if (test && test.kind === 'rat' && arg.exact.kind === 'rat' && test.num === arg.exact.num && test.den === arg.exact.den) {
          exact = Exact.rat(BigInt(n), 1n);
        }
      }
    }
    return realVal(dec, exact);
  }

  function applyAbs(val) {
    if (isCplxVal(val)) {
      const a = val.value.absVal();
      return realVal(a.dec.norm18(), a.exact);
    }
    if (isVctVal(val)) {
      const VectorMode = F789.VectorMode || require('../modes/vector.js');
      return realVal(VectorMode.abs(val.value).norm18(), null);
    }
    if (isMatVal(val)) {
      const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
      return { kind: 'matrix', value: MatrixMode.abs(val.value) };
    }
    const rv = toReal(val);
    return realVal(rv.dec.abs(), rv.exact ? rv.exact.abs() : null);
  }

  function convertAngleUnit(val, fromU, toU) {
    if (fromU === toU) return val;
    const toDeg = { DEG: Dec.ONE, GRA: Dec.from('0.9'), RAD: Dec.fromInt(180).div(Dec.PI_30) };
    const fromDeg = { DEG: Dec.ONE, GRA: Dec.fromInt(10).div(Dec.fromInt(9)), RAD: Dec.PI_30.div(Dec.fromInt(180)) };
    const dec = val.dec.mul(toDeg[fromU]).mul(fromDeg[toU]).norm18();
    let exact = null;
    if (val.exact && val.exact.isRat() && fromU === 'DEG' && toU === 'RAD') {
      exact = Exact.pi(val.exact.num, val.exact.den * 180n);
    } else if (val.exact && val.exact.isPi() && fromU === 'RAD' && toU === 'DEG') {
      exact = Exact.rat(val.exact.num * 180n, val.exact.den);
    } else if (val.exact && val.exact.isPi() && fromU === 'RAD' && toU === 'GRA') {
      exact = Exact.rat(val.exact.num * 200n, val.exact.den);
    } else if (val.exact && val.exact.isRat() && fromU === 'DEG' && toU === 'GRA') {
      exact = Exact.rat(val.exact.num * 10n, val.exact.den * 9n);
    } else if (val.exact && val.exact.isRat() && fromU === 'GRA' && toU === 'DEG') {
      exact = Exact.rat(val.exact.num * 9n, val.exact.den * 10n);
    }
    return realVal(dec, exact);
  }

  function applyFunction(name, args, ctx) {
    const unit = ctx.angleUnit || 'DEG';
    const one = () => {
      if (args.length !== 1) throw new CalcError('Argument ERROR', `${name} takes 1 argument`);
      return args[0];
    };
    switch (name) {
      case 'sin': {
        const v = toReal(one());
        const d = Dec.sin(v.dec, unit).norm18();
        return realVal(d, Exact.trigSin(v, unit));
      }
      case 'cos': {
        const v = toReal(one());
        const d = Dec.cos(v.dec, unit).norm18();
        return realVal(d, Exact.trigCos(v, unit));
      }
      case 'tan': {
        const v = toReal(one());
        const d = Dec.tan(v.dec, unit).norm18();
        return realVal(d, Exact.trigTan(v, unit));
      }
      case 'asin': {
        const v = toReal(one());
        const d = Dec.asin(v.dec, unit).norm18();
        return realVal(d, v.exact ? Exact.invSin(v.exact, unit) : null);
      }
      case 'acos': {
        const v = toReal(one());
        const d = Dec.acos(v.dec, unit).norm18();
        return realVal(d, v.exact ? Exact.invCos(v.exact, unit) : null);
      }
      case 'atan': {
        const v = toReal(one());
        const d = Dec.atan(v.dec, unit).norm18();
        return realVal(d, v.exact ? Exact.invTan(v.exact, unit) : null);
      }
      case 'sinh':  return realVal(Dec.sinh(toReal(one()).dec).norm18(), null);
      case 'cosh':  return realVal(Dec.cosh(toReal(one()).dec).norm18(), null);
      case 'tanh':  return realVal(Dec.tanh(toReal(one()).dec).norm18(), null);
      case 'asinh': return realVal(Dec.asinh(toReal(one()).dec).norm18(), null);
      case 'acosh': return realVal(Dec.acosh(toReal(one()).dec).norm18(), null);
      case 'atanh': return realVal(Dec.atanh(toReal(one()).dec).norm18(), null);
      case 'sqrt':  return applySqrt(one(), ctx);
      case 'cbrt': {
        const d = toReal(one()).dec.cbrt().norm18();
        return realVal(d, Exact.fromDec(d));
      }
      case 'log': {
        const v = toReal(one());
        const d = v.dec.log10().norm18();
        return realVal(d, d.isInt() ? Exact.fromDec(d) : null);
      }
      case 'ln': {
        const v = toReal(one());
        const d = v.dec.ln().norm18();
        return realVal(d, d.isZero() ? Exact.ZERO : null);
      }
      case 'logBase': {
        if (args.length !== 2) throw new CalcError('Argument ERROR', 'log_a(b) takes 2 args');
        return applyLogBase(toReal(args[0]), toReal(args[1]));
      }
      case 'pow10': {
        const v = toReal(one());
        const d = Dec.TEN.pow(v.dec).checkRange().norm18();
        return realVal(d, v.exact && v.exact.isRat() && v.exact.den === 1n && Math.abs(Number(v.exact.num)) <= 12 ? Exact.powInt(Exact.rat(10n, 1n), Number(v.exact.num)) : null);
      }
      case 'exp': {
        const v = toReal(one());
        const d = v.dec.exp().checkRange().norm18();
        return realVal(d, d.eq(Dec.ONE) ? Exact.ONE : null);
      }
      case 'abs':   return applyAbs(one());
      case 'Arg': {
        const c = toCplx(one());
        const a = c.argVal(unit);
        return realVal(a.dec.norm18(), a.exact);
      }
      case 'Conjg': {
        return { kind: 'complex', value: toCplx(one()).conjg() };
      }
      case 'Real': {
        const c = toCplx(one());
        return realVal(c.re.dec.norm18(), c.re.exact);
      }
      case 'Imag': {
        const c = toCplx(one());
        return realVal(c.im.dec.norm18(), c.im.exact);
      }
      case 'LCM':   return realVal(NumTheory.lcm(args.map(a => toReal(a).dec)), null);
      case 'GCD':   return realVal(NumTheory.gcd(args.map(a => toReal(a).dec)), null);
      case 'Mod': {
        if (args.length !== 2) throw new CalcError('Argument ERROR', 'Mod takes 2 arguments');
        const r = NumTheory.mod(toReal(args[0]).dec, toReal(args[1]).dec);
        return realVal(r.norm18(), Exact.fromDec(r));
      }
      case 'Qrem': {
        if (args.length !== 2) throw new CalcError('Argument ERROR', 'Q…r takes 2 arguments');
        const qr = NumTheory.quotRem(toReal(args[0]).dec, toReal(args[1]).dec);
        return { kind: 'qr', dec: qr.q, exact: Exact.fromDec(qr.q), q: qr.q, r: qr.r };
      }
      case 'Max':   return NumTheory.maxList(args.map(toReal));
      case 'Min':   return NumTheory.minList(args.map(toReal));
      case 'iRand': {
        if (args.length !== 2) throw new CalcError('Argument ERROR', 'i-Rand takes 2 arguments');
        const r = NumTheory.iRand(toReal(args[0]).dec, toReal(args[1]).dec);
        return realVal(r, Exact.fromDec(r));
      }
      case 'ROUND': {
        const v = toReal(one());
        let d = v.dec;
        if (ctx.numFmt === 'FIX') d = d.roundToFixed(ctx.numDigits);
        else if (ctx.numFmt === 'SCI') d = d.roundToSig(ctx.numDigits === 0 ? 10 : ctx.numDigits);
        else d = d.roundToSig(10);
        return realVal(d, Exact.fromDec(d));
      }
      case 'Pol': {
        if (args.length !== 2) throw new CalcError('Argument ERROR', 'Pol takes 2 arguments');
        const p = NumTheory.pol(toReal(args[0]).dec, toReal(args[1]).dec, unit);
        return { kind: 'pol', dec: p.r, exact: Exact.fromDec(p.r), r: p.r, theta: p.theta };
      }
      case 'Rec': {
        if (args.length !== 2) throw new CalcError('Argument ERROR', 'Rec takes 2 arguments');
        const r = NumTheory.rec(toReal(args[0]).dec, toReal(args[1]).dec, unit);
        return { kind: 'rec', dec: r.x, exact: Exact.fromDec(r.x), x: r.x, y: r.y };
      }
      // STAT Normal Distribution functions P(, Q(, R(
      case 'distrP': case 'distrQ': case 'distrR': {
        const StatMode = F789.StatMode || require('../modes/stat.js');
        const tVal = toReal(one()).dec;
        const r = StatMode.distribution(name, tVal);
        return realVal(r.norm18(), null);
      }
      // Matrix functions
      case 'Det': {
        const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
        const m = one();
        if (!isMatVal(m)) throw new CalcError('Syntax ERROR', 'Det requires matrix');
        return realVal(MatrixMode.det(m.value).norm18(), null);
      }
      case 'Trn': {
        const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
        const m = one();
        if (!isMatVal(m)) throw new CalcError('Syntax ERROR', 'Trn requires matrix');
        return { kind: 'matrix', value: MatrixMode.trn(m.value) };
      }
      case 'Ide': {
        const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
        const m = one();
        if (isMatVal(m)) return { kind: 'matrix', value: MatrixMode.ide(m.value.rows) };
        const n = toReal(m).dec;
        if (!n.isInt()) throw new CalcError('Argument ERROR', 'Ide dimension must be integer');
        return { kind: 'matrix', value: MatrixMode.ide(Number(n.toBigInt())) };
      }
      case 'Adj': {
        const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
        const m = one();
        if (!isMatVal(m)) throw new CalcError('Syntax ERROR', 'Adj requires matrix');
        return { kind: 'matrix', value: MatrixMode.adj(m.value) };
      }
      case 'Inv': {
        const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
        const m = one();
        if (!isMatVal(m)) throw new CalcError('Syntax ERROR', 'Inv requires matrix');
        return { kind: 'matrix', value: MatrixMode.inv(m.value) };
      }
      default:
        throw new CalcError('Syntax ERROR', `Unknown function: ${name}`);
    }
  }

  // ---- BASE-N 32-bit Signed Integer Evaluator (Manual p.39-40) ----
  function evalBaseTokens(tokens, ctx) {
    const BaseN = F789.BaseNMode || require('../modes/base-n.js');
    return BaseN.evaluate(tokens, ctx.base || 'DEC', ctx.ansBase || 0);
  }

  const api = {
    evaluateSeq,
    tokenize,
    realVal,
    isRealVal,
    isCplxVal,
    isMatVal,
    isVctVal
  };
  F789.Evaluator = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
