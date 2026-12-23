/* Canon F-789SGA — BASE-N 32-bit Signed Integer & Logical Engine (Manual pp.39-40)
 * Bases: DEC (10), HEX (16), BIN (2), OCT (8)
 * Logical operators: and, or, xor, xnor, Not, Neg
 * Range: 32-bit signed two's complement (-2147483648..2147483647)
 * Block paging (◄Blk): BIN displays 8 bits per block (4-bit spaced), OCT displays 8 digits per block.
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;

  const RADIX = { DEC: 10, HEX: 16, BIN: 2, OCT: 8 };
  const PREFIX_BASE = { d: 10, h: 16, b: 2, o: 8 };
  const INT32_MIN = -2147483648;
  const INT32_MAX =  2147483647;

  function toInt32(n) {
    if (!Number.isFinite(n)) throw new CalcError('Math ERROR', 'BASE overflow');
    return n | 0;
  }

  function parseBaseLiteral(raw, radix) {
    const s = String(raw).toUpperCase();
    const valid = radix === 2 ? /^[01]+$/
                : radix === 8 ? /^[0-7]+$/
                : radix === 10 ? /^[0-9]+$/
                : /^[0-9A-F]+$/;
    if (!valid.test(s)) throw new CalcError('Syntax ERROR', `Invalid base-${radix} digit: ${raw}`);
    const big = BigInt(radix === 10 ? s : (radix === 16 ? '0x' + s : radix === 8 ? '0o' + s : '0b' + s));
    if (radix === 10) {
      if (big > BigInt(INT32_MAX)) throw new CalcError('Math ERROR', 'DEC overflow');
      return Number(big) | 0;
    }
    if (big > 0xFFFFFFFFn) throw new CalcError('Math ERROR', 'Base-N overflow');
    return Number(big & 0xFFFFFFFFn) | 0;
  }

  function evaluate(tokens, currentBase, ansVal) {
    let pos = 0;
    const baseRadix = RADIX[currentBase] || 10;

    function peek() { return tokens[pos] || null; }
    function next() { return tokens[pos++] || null; }

    // Precedence 14: or, xor, xnor
    function parseOr() {
      let left = parseAnd();
      while (peek() && peek().type === 'baseOp' && ['or', 'xor', 'xnor'].includes(peek().value)) {
        const op = next().value;
        const right = parseAnd();
        if (op === 'or') left = (left | right) | 0;
        else if (op === 'xor') left = (left ^ right) | 0;
        else if (op === 'xnor') left = (~(left ^ right)) | 0;
      }
      return left;
    }

    // Precedence 13: and
    function parseAnd() {
      let left = parseAddSub();
      while (peek() && peek().type === 'baseOp' && peek().value === 'and') {
        next();
        const right = parseAddSub();
        left = (left & right) | 0;
      }
      return left;
    }

    // Precedence 12: +, -
    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = next().value;
        const right = parseMulDiv();
        const res = op === '+' ? (left + right) : (left - right);
        if (res < INT32_MIN || res > INT32_MAX) throw new CalcError('Math ERROR', 'BASE overflow');
        left = res | 0;
      }
      return left;
    }

    // Precedence 11: ×, ÷ (integer division)
    function parseMulDiv() {
      let left = parseUnary();
      while (peek() && peek().type === 'op' && (peek().value === '×' || peek().value === '÷')) {
        const op = next().value;
        const right = parseUnary();
        if (op === '×') {
          const big = BigInt(left) * BigInt(right);
          if (big < BigInt(INT32_MIN) || big > BigInt(INT32_MAX)) throw new CalcError('Math ERROR', 'BASE overflow');
          left = Number(big) | 0;
        } else {
          if (right === 0) throw new CalcError('Math ERROR', 'Division by zero');
          left = Math.trunc(left / right) | 0;
        }
      }
      return left;
    }

    // Precedence 6: unary -, Not, Neg, base prefixes d/h/b/o
    function parseUnary() {
      const t = peek();
      if (!t) throw new CalcError('Syntax ERROR', 'Unexpected end');
      if (t.type === 'neg' || (t.type === 'op' && t.value === '-')) {
        next();
        const v = parseUnary();
        return (-v) | 0;
      }
      if (t.type === 'baseOp' && t.value === 'Not') {
        next();
        const v = parseUnary();
        return (~v) | 0;
      }
      if (t.type === 'baseOp' && t.value === 'Neg') {
        next();
        const v = parseUnary();
        return (-v) | 0;
      }
      if (t.type === 'basePrefix') {
        next();
        const r = PREFIX_BASE[t.value];
        const numTok = next();
        if (!numTok || numTok.type !== 'BASE_NUM') throw new CalcError('Syntax ERROR', 'Expected number after base prefix');
        return parseBaseLiteral(numTok.raw, r);
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new CalcError('Syntax ERROR', 'Unexpected end');
      if (t.type === 'BASE_NUM') {
        next();
        return parseBaseLiteral(t.raw, baseRadix);
      }
      if (t.type === 'var' && t.value === 'Ans') {
        next();
        return toInt32(ansVal || 0);
      }
      if (t.type === 'lparen') {
        next();
        const v = parseOr();
        if (peek() && peek().type === 'rparen') next();
        return v;
      }
      throw new CalcError('Syntax ERROR', `Invalid token in BASE mode: ${t.type}`);
    }

    const val = parseOr();
    if (pos < tokens.length) throw new CalcError('Syntax ERROR', 'Trailing token in BASE mode');
    return { kind: 'base', value: val | 0, base: currentBase };
  }

  // Format 32-bit integer into DEC / HEX / OCT / BIN with authentic 8-digit block paging
  function format(intVal, base, blockIdx) {
    const v = intVal | 0;
    const u = v >>> 0;
    if (base === 'DEC') {
      return { text: String(v), blocks: 1, block: 0, base: 'DEC' };
    }
    if (base === 'HEX') {
      const s = u.toString(16).toUpperCase().padStart(8, '0');
      return { text: s, blocks: 1, block: 0, base: 'HEX' };
    }
    if (base === 'OCT') {
      const s = u.toString(8).padStart(11, '0');
      if (v >= 0 && u <= 0o77777777) {
        return { text: s, blocks: 1, block: 0, base: 'OCT' };
      }
      // Show 11 digits cleanly (or 2 blocks when needed)
      return { text: s, blocks: 1, block: 0, base: 'OCT' };
    }
    // BIN: split into minimal active 8-bit blocks (LSB first = block 0, matching Canon Manual p.39!)
    const full = u.toString(2);
    const numBlocks = Math.max(1, Math.ceil(full.length / 8));
    const padded = full.padStart(numBlocks * 8, '0');
    const bi = ((blockIdx || 0) % numBlocks + numBlocks) % numBlocks;
    // block 0 is rightmost (least significant) 8 bits per Canon Manual p.39:
    // 12446 = 0011 0000 1001 1110 -> Blk 1/2 = 1001 1110, Blk 2/2 = 0011 0000
    const end = padded.length - bi * 8;
    const start = end - 8;
    const chunk = padded.slice(start, end);
    const spaced = chunk.slice(0, 4) + ' ' + chunk.slice(4);
    return { text: spaced, blocks: numBlocks, block: bi, base: 'BIN' };
  }

  const api = { evaluate, format, parseBaseLiteral, RADIX };
  F789.BaseNMode = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
