/* Canon F-789SGA — Comprehensive Automated Verification Suite
 * Tests math engine, exact symbolic engine, 79 constants, 172 conversions,
 * all 8 modes, CALC/SOLVE, calculus, number theory, and full keystroke sequences
 * against Canon F-789SGA User Instructions (E-IE-522).
 */
'use strict';

const path = require('path');
const rootDir = path.resolve(__dirname, '..');

// Load all modules in browser dependency order
const { Dec, CalcError } = require(path.join(rootDir, 'js/math/decimal.js'));
const { Exact } = require(path.join(rootDir, 'js/math/exact.js'));
const { Complex } = require(path.join(rootDir, 'js/math/complex.js'));
const Calculus = require(path.join(rootDir, 'js/math/calculus.js'));
const NumTheory = require(path.join(rootDir, 'js/math/number-theory.js'));
const KEYMAP = require(path.join(rootDir, 'js/data/keymap.js'));
const { CONSTANTS } = require(path.join(rootDir, 'js/data/constants.js'));
const CONVERSIONS = require(path.join(rootDir, 'js/data/conversions.js'));
const { ExprTree } = require(path.join(rootDir, 'js/core/expr-tree.js'));
const Evaluator = require(path.join(rootDir, 'js/core/evaluator.js'));
const Formatter = require(path.join(rootDir, 'js/core/formatter.js'));
const StatMode = require(path.join(rootDir, 'js/modes/stat.js'));
const BaseNMode = require(path.join(rootDir, 'js/modes/base-n.js'));
const EqnMode = require(path.join(rootDir, 'js/modes/eqn.js'));
const TableMode = require(path.join(rootDir, 'js/modes/table.js'));
const MatrixMode = require(path.join(rootDir, 'js/modes/matrix.js'));
const VectorMode = require(path.join(rootDir, 'js/modes/vector.js'));
const CalcSolve = require(path.join(rootDir, 'js/modes/calc-solve.js'));
const State = require(path.join(rootDir, 'js/core/state.js'));
const { Controller } = require(path.join(rootDir, 'js/core/controller.js'));

let passed = 0;
let failed = 0;

function assert(name, cond, detail) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${name}${detail ? ' -> ' + detail : ''}`);
  }
}

function approxEq(a, b, tol = 1e-8) {
  const na = (a instanceof Dec) ? a.toNumber() : Number(a);
  const nb = (b instanceof Dec) ? b.toNumber() : Number(b);
  return Math.abs(na - nb) <= tol * Math.max(1, Math.abs(nb));
}

function assertThrows(name, fn, expectedType) {
  try {
    fn();
    failed++;
    console.error(`FAIL: ${name} -> did not throw (expected ${expectedType})`);
  } catch (e) {
    if (!expectedType || e.type === expectedType) passed++;
    else {
      failed++;
      console.error(`FAIL: ${name} -> threw ${e.type || e.message}, expected ${expectedType}`);
    }
  }
}

function newCtrl() {
  return new Controller(State.createState(), { noStorage: true, noTimer: true });
}

function pressAll(ctrl, keys) {
  for (const k of keys) ctrl.press(k);
  return ctrl.state;
}

function fmt(ctrl, opts) {
  return Formatter.formatValue(ctrl.state.result, ctrl.state.settings, opts || ctrl.state.resultView || {}).text;
}

// ============================================================
// 1. High-Precision Decimal Engine (No IEEE-754 drift!)
// ============================================================
assert('0.1 + 0.2 === 0.3 exact', Dec.from('0.1').add(Dec.from('0.2')).eq(Dec.from('0.3')));
assert('sin(180°) === 0 exact', Dec.sin(Dec.fromInt(180), 'DEG').isZero());
assert('cos(90°) === 0 exact', Dec.cos(Dec.fromInt(90), 'DEG').isZero());
assert('sin(90°) === 1 exact', Dec.sin(Dec.fromInt(90), 'DEG').eq(Dec.ONE));
assert('cos(180°) === -1 exact', Dec.cos(Dec.fromInt(180), 'DEG').eq(Dec.NEG_ONE));
assert('sin(270°) === -1 exact', Dec.sin(Dec.fromInt(270), 'DEG').eq(Dec.NEG_ONE));
assertThrows('tan(90°) => Math ERROR', () => Dec.tan(Dec.fromInt(90), 'DEG'), 'Math ERROR');
assertThrows('tan(100 gra) => Math ERROR', () => Dec.tan(Dec.fromInt(100), 'GRA'), 'Math ERROR');
assertThrows('tan(π/2 rad) => Math ERROR', () => Dec.tan(Dec.PI_30.div(Dec.TWO), 'RAD'), 'Math ERROR');
assertThrows('div by 0 => Math ERROR', () => Dec.ONE.div(Dec.ZERO), 'Math ERROR');
assertThrows('overflow 10^100 => Math ERROR', () => Dec.fromPow10(100).checkRange(), 'Math ERROR');
assert('underflow 10^-100 => 0', Dec.fromPow10(-100).checkRange().isZero());
assert('sqrt(2)^2 approx 2', approxEq(Dec.TWO.sqrt().mul(Dec.TWO.sqrt()), 2, 1e-22));
assert('cbrt(-27) === -3', Dec.fromInt(-27).cbrt().eq(Dec.fromInt(-3)));
assert('ln(e) approx 1', approxEq(Dec.E_30.ln(), 1, 1e-22));
assert('exp(0) === 1', Dec.ZERO.exp().eq(Dec.ONE));
assert('log10(1000) === 3', Dec.fromInt(1000).log10().eq(Dec.THREE));
assert('5! === 120', Dec.factorial(Dec.fromInt(5)).eq(Dec.fromInt(120)));
assert('69! succeeds', Dec.factorial(Dec.fromInt(69)).order() === 98);
assertThrows('70! => Math ERROR', () => Dec.factorial(Dec.fromInt(70)), 'Math ERROR');
assert('10P3 === 720', Dec.nPr(Dec.fromInt(10), Dec.fromInt(3)).eq(Dec.fromInt(720)));
assert('5C2 === 10', Dec.nCr(Dec.fromInt(5), Dec.fromInt(2)).eq(Dec.fromInt(10)));
assert('sinh(2.5)-cosh(2.5) Manual p.30', approxEq(Dec.sinh(Dec.from('2.5')).sub(Dec.cosh(Dec.from('2.5'))), -0.08208499862, 1e-9));
assert('acosh(45) Manual p.30', approxEq(Dec.acosh(Dec.fromInt(45)), 4.499686191, 1e-8));
assert('e^-3 + 10^1.2 + ln(3) Manual p.29', approxEq(
  Dec.fromInt(-3).exp().add(Dec.TEN.pow(Dec.from('1.2'))).add(Dec.THREE.ln()),
  16.99733128, 1e-7
));

// ============================================================
// 2. Exact Symbolic Engine & Keystroke Precedence Tests
// ============================================================
{
  const c = newCtrl();
  pressAll(c, ['LPAREN','NEG','N2','DOT','N5','RPAREN','SQR','EQ']);
  assert('(-2.5)^2 = 25/4 (Manual p.17)', fmt(c) === '25/4', fmt(c));

  // (4E75)(-2E-79) = -1/1250 (Manual p.17)
  pressAll(c, ['CA','LPAREN','N4','EXP','N7','N5','RPAREN','LPAREN','NEG','N2','EXP','NEG','N7','N9','RPAREN','EQ']);
  assert('(4E75)(-2E-79) = -1/1250 (Manual p.17)', fmt(c) === '−1/1250', fmt(c));

  // -2^2 = -4 vs (-2)^2 = 4 (Manual p.15)
  pressAll(c, ['CA','NEG','N2','SQR','EQ']);
  assert('-2^2 = -4 (Manual p.15)', fmt(c) === '−4', fmt(c));
  pressAll(c, ['CA','LPAREN','NEG','N2','RPAREN','SQR','EQ']);
  assert('(-2)^2 = 4 (Manual p.15)', fmt(c) === '4', fmt(c));

  // Implicit multiplication tighter than ÷: 1÷2π = 0.1591549431 (Manual p.15)
  pressAll(c, ['CA','N1','DIV','N2','SHIFT','EXP','EQ']);
  assert('1÷2π = 0.1591549431 (Manual p.15)', approxEq(c.state.result.dec, 0.1591549431, 1e-9), fmt(c));

  // 1÷2A = 1/4 when A=2 (Manual p.15)
  pressAll(c, ['CA','N2','SHIFT','RCL','NEG','CA','N1','DIV','N2','ALPHA','NEG','EQ']);
  assert('1÷2A = 1/4 when A=2 (Manual p.15)', fmt(c) === '1/4', fmt(c));

  // Exact trig surds (Manual p.30)
  pressAll(c, ['CA','SIN','N6','N0','EQ']);
  assert('sin(60°) = √3/2', fmt(c) === '(√3)/2', fmt(c));
  pressAll(c, ['FD']);
  assert('F⇔D sin(60°) decimal', approxEq(c.state.result.dec, 0.8660254038, 1e-9));

  pressAll(c, ['CA','SIN','N1','N5','EQ']);
  assert('sin(15°) = (√6-√2)/4', fmt(c) === '(−√2+√6)/4' || fmt(c) === '(√6−√2)/4', fmt(c));

  pressAll(c, ['CA','SIN','N4','N5','RPAREN','INV','EQ']);
  assert('sin(45°)^-1 = √2 (Manual p.30)', fmt(c) === '√2', fmt(c));

  // Radian mode exact: sin(π/4) + √2 = 3√2/2 (Manual p.2!)
  pressAll(c, ['SHIFT','MODE','N4']); // Rad
  pressAll(c, ['CA','SIN','SHIFT','EXP','FRAC','N4','RIGHT','RPAREN','ADD','SQRT','N2','EQ']);
  assert('sin(π/4)+√2 = 3√2/2 (Manual p.2)', fmt(c) === '(3√2)/2', fmt(c));

  // π ÷ 8 = π/8 (Manual p.20)
  pressAll(c, ['CA','SHIFT','EXP','DIV','N8','EQ']);
  assert('π÷8 = π/8 (Manual p.20)', fmt(c) === 'π/8', fmt(c));

  // Back to Deg
  pressAll(c, ['SHIFT','MODE','N3']);

  // 2/√3 + 2 => rationalized (2√3)/3 + 2 => (6+2√3)/3 (Manual p.20)
  // Two RIGHT presses: exit sqrt.body, then exit frac.den
  pressAll(c, ['CA','N2','FRAC','SQRT','N3','RIGHT','RIGHT','ADD','N2','EQ']);
  assert('2/√3 + 2 = (6+2√3)/3 (Manual p.20)', fmt(c) === '(6+2√3)/3', fmt(c));

  // Mixed fraction 1 1/2 + 5/6 = 7/3, Shift+F⇔D => 2 1/3 (Manual p.19)
  pressAll(c, ['CA','SHIFT','FRAC','N1','RIGHT','N1','RIGHT','N2','RIGHT','ADD','N5','FRAC','N6','EQ']);
  assert('1 1/2 + 5/6 = 7/3 (Manual p.19)', fmt(c) === '7/3', fmt(c));
  pressAll(c, ['SHIFT','FD']);
  assert('Shift+F⇔D toggles mixed 2 1/3', fmt(c) === '2 1/3', fmt(c));

  // log_3(81) - log(1) = 4 (Manual p.29)
  pressAll(c, ['CA','ALPHA','LOG','N3','RIGHT','N8','N1','RIGHT','SUB','LOG','N1','EQ']);
  assert('log_3(81) - log(1) = 4 (Manual p.29)', fmt(c) === '4', fmt(c));

  // Percentage (Manual p.21)
  pressAll(c, ['CA','N8','N2','N0','MUL','N2','N5','SHIFT','LPAREN','EQ']);
  assert('820×25% = 205 (Manual p.21)', fmt(c) === '205', fmt(c));
  pressAll(c, ['CA','N7','N5','N0','DIV','N1','N2','N5','N0','SHIFT','LPAREN','EQ']);
  assert('750÷1250% = 60 (Manual p.21)', fmt(c) === '60', fmt(c));

  // DMS (Manual p.21): 86°37'34.2" ÷ 0.7 = 123°45'6"
  pressAll(c, ['CA','N8','N6','DMS','N3','N7','DMS','N3','N4','DOT','N2','DMS','DIV','N0','DOT','N7','EQ']);
  assert('DMS 86°37′34.2″ ÷ 0.7 = 123°45′6″', approxEq(c.state.result.dec, 123 + 45/60 + 6/3600, 1e-7), fmt(c));
  pressAll(c, ['DMS']);
  assert('DMS display format 123°45′6″', fmt(c) === '123°45′6″', fmt(c));

  // ENG / ◄ENG (Manual p.36)
  pressAll(c, ['CA','N1','DIV','N2','N0','N0','EQ','ENG']);
  assert('1÷200 ENG = 5×10^-3', fmt(c, c.state.resultView) === '5×10^-3', fmt(c, c.state.resultView));
  pressAll(c, ['ENG']);
  assert('1÷200 ENG×2 = 5000×10^-6', fmt(c, c.state.resultView) === '5000×10^-6', fmt(c, c.state.resultView));
  pressAll(c, ['SHIFT','ENG']);
  assert('1÷200 ◄ENG = 5×10^-3', fmt(c, c.state.resultView) === '5×10^-3', fmt(c, c.state.resultView));

  // Multi-statement ':' and Disp stepping (Manual p.22)
  pressAll(c, ['CA','N1','MUL','N1','N2','ALPHA','INV','N2','ADD','N2','N5','EQ']);
  assert('Multi-statement 1st result = 12', fmt(c) === '12', fmt(c));
  assert('Multi-statement Disp active', c.state.multiResults && c.state.multiIndex === 0);
  pressAll(c, ['EQ']);
  assert('Multi-statement 2nd result = 27', fmt(c) === '27', fmt(c));

  // All 19 memory vars STO/RCL + M+/M-
  pressAll(c, ['CA','N1','N2','N3','ADD','N4','N5','N6','MPLUS','ANS','SQR','EQ']);
  assert('123+456 M+, Ans^2 = 335241 (Manual p.18)', fmt(c) === '335241', fmt(c));
  assert('M holds 579', c.state.vars.M.dec.eq(Dec.fromInt(579)));
  pressAll(c, ['CA','N7','N8','N9','N9','N0','N0','SUB','ANS','EQ']);
  assert('789900-Ans = 454659 (Manual p.18)', fmt(c) === '454659', fmt(c));
  pressAll(c, ['SHIFT','N9','N2','EQ']); // CLR MCL
  assert('MCL clears M', c.state.vars.M.dec.isZero());

  // Power OFF/ON preserves vars (Manual p.3, 18)
  pressAll(c, ['N4','N2','SHIFT','RCL','RPAREN']); // 42 -> X
  assert('42 -> X', c.state.vars.X.dec.eq(Dec.fromInt(42)));
  pressAll(c, ['SHIFT','CA']); // OFF
  assert('Shift+CA powers off', !c.state.powerOn);
  pressAll(c, ['ON']); // ON
  assert('ON wakes calculator', c.state.powerOn);
  assert('X preserved across OFF/ON', c.state.vars.X.dec.eq(Dec.fromInt(42)));

  // CLR All resets everything
  pressAll(c, ['SHIFT','N9','N3','EQ']);
  assert('CLR All clears X', c.state.vars.X.dec.isZero());
}

// ============================================================
// 3. Number Theory (Manual pp.32-36)
// ============================================================
{
  const pf1 = NumTheory.pfact(Dec.fromString('9999999999'));
  assert('PFact(9999999999) = 3^2×11×41×271×(9091)', NumTheory.formatPFactText(pf1) === '3^2×11×41×271×(9091)', NumTheory.formatPFactText(pf1));
  const pf2 = NumTheory.pfact(Dec.fromInt(1777));
  assert('PFact(1777) = (1777)', NumTheory.formatPFactText(pf2) === '(1777)', NumTheory.formatPFactText(pf2));
  assert('LCM(15,27,39) = 1755', NumTheory.lcm([15,27,39].map(Dec.fromInt)).eq(Dec.fromInt(1755)));
  assert('GCD(12,24,60) = 12', NumTheory.gcd([12,24,60].map(Dec.fromInt)).eq(Dec.fromInt(12)));
  const qr = NumTheory.quotRem(Dec.fromInt(35), Dec.fromInt(10));
  assert('Q…r(35,10) => Q=3, R=5', qr.q.eq(Dec.fromInt(3)) && qr.r.eq(Dec.fromInt(5)));
  assert('Mod(23,5) = 3 (Manual p.33)', NumTheory.mod(Dec.fromInt(23), Dec.fromInt(5)).eq(Dec.fromInt(3)));
  assert('Mod(-23,5) = 2 (Manual p.33!)', NumTheory.mod(Dec.fromInt(-23), Dec.fromInt(5)).eq(Dec.fromInt(2)));
  assert('Mod(7,0) = 7 (Manual p.13)', NumTheory.mod(Dec.fromInt(7), Dec.ZERO).eq(Dec.fromInt(7)));

  const pol = NumTheory.pol(Dec.ONE, Dec.THREE.sqrt(), 'DEG');
  assert('Pol(1,√3) r=2, θ=60° (Manual p.36)', approxEq(pol.r, 2) && approxEq(pol.theta, 60));
  const rec = NumTheory.rec(Dec.TWO, Dec.fromInt(60), 'DEG');
  assert('Rec(2,60°) x=1, y=1.732050808 (Manual p.36)', approxEq(rec.x, 1) && approxEq(rec.y, 1.732050808, 1e-8));
}

// ============================================================
// 4. Data Integrity: 79 Constants & 172 Metric Conversions
// ============================================================
assert('Keymap has all 52 physical buttons', Object.keys(KEYMAP.KEYS).length === 52, Object.keys(KEYMAP.KEYS).length);
assert('Memory vars count === 19', KEYMAP.MEMORY_VARS.length === 19);
assert('Scientific constants count === 79', CONSTANTS.length === 79, CONSTANTS.length);
assert('All 79 constants parse as valid Dec', CONSTANTS.every(c => Dec.fromString(c.value) instanceof Dec));
assert('Metric conversion categories === 8', CONVERSIONS.CATEGORIES.length === 8);
assert('Metric conversion symbols === 36', CONVERSIONS.totalSymbols() === 36, CONVERSIONS.totalSymbols());
assert('Metric conversion directed pairs === 172', CONVERSIONS.totalPairs() === 172, CONVERSIONS.totalPairs());

// Manual p.23: g + 35 = 44.80665, Ans × 50 = 2240.3325
{
  const gVal = Dec.fromString(CONSTANTS[34].value);
  assert('g + 35 = 44.80665 (Manual p.23)', gVal.add(Dec.fromInt(35)).eq(Dec.from('44.80665')));
  assert('Ans × 50 = 2240.3325 (Manual p.23)', gVal.add(Dec.fromInt(35)).mul(Dec.fromInt(50)).eq(Dec.from('2240.3325')));
}
// Manual p.28: 10 + (5 ft² -> m²) = 10.4645152
assert('10 + (5 ft²→m²) = 10.4645152 (Manual p.28)', approxEq(Dec.TEN.add(CONVERSIONS.convert(Dec.fromInt(5), 1, 'ft2', 'm2')), 10.4645152, 1e-7));
assert('100°C -> 212°F', CONVERSIONS.convert(Dec.fromInt(100), 2, 'C', 'F').eq(Dec.fromInt(212)));
assert('32°F -> 0°C', CONVERSIONS.convert(Dec.fromInt(32), 2, 'F', 'C').eq(Dec.ZERO));
assert('1 in -> 2.54 cm', CONVERSIONS.convert(Dec.ONE, 0, 'in', 'cm').eq(Dec.from('2.54')));
assert('1000 mil -> 1 in', approxEq(CONVERSIONS.convert(Dec.fromInt(1000), 0, 'mil', 'in'), 1, 1e-12));

// ============================================================
// 5. CPLX Mode (Manual pp.37-38)
// ============================================================
{
  const c = newCtrl();
  pressAll(c, ['MODE','N2']); // CPLX
  pressAll(c, ['N3','ADD','N4','ENG','APPS','N1','EQ']); // 3+4i ►r∠θ
  const p = c.state.result.value.toPolar('DEG');
  assert('3+4i ►r∠θ = 5∠53.13010235 (Manual p.37)', approxEq(p.r.dec, 5) && approxEq(p.theta.dec, 53.13010235, 1e-7));

  pressAll(c, ['CA','SQRT','N2','RIGHT','INT','N4','N5','APPS','N2','EQ']); // √2∠45 ►a+bi = 1+i
  assert('√2∠45 ►a+bi = 1+i (Manual p.37)', approxEq(c.state.result.value.re.dec, 1) && approxEq(c.state.result.value.im.dec, 1));

  pressAll(c, ['CA','ABS','N6','ADD','N8','ENG','EQ']);
  assert('Abs(6+8i) = 10 (Manual p.38)', approxEq(c.state.result.dec, 10));

  pressAll(c, ['CA','APPS','N3','N6','ADD','N8','ENG','EQ']);
  assert('Arg(6+8i) = 53.13010235 (Manual p.38)', approxEq(c.state.result.dec, 53.13010235, 1e-7));

  pressAll(c, ['CA','APPS','N4','N3','ADD','N4','ENG','EQ']);
  assert('Conjg(3+4i) = 3-4i (Manual p.38)', approxEq(c.state.result.value.re.dec, 3) && approxEq(c.state.result.value.im.dec, -4));

  pressAll(c, ['CA','APPS','N5','N2','N3','INT','N5','N4','EQ']);
  assert('Real(23∠54) = 13.5190608 (Manual p.38)', approxEq(c.state.result.dec, 13.5190608, 1e-6));

  pressAll(c, ['CA','APPS','N6','N2','N3','INT','N5','N4','EQ']);
  assert('Imag(23∠54) = 18.60739087 (Manual p.38)', approxEq(c.state.result.dec, 18.60739087, 1e-6));
}

// ============================================================
// 6. BASE-N Mode (Manual pp.39-40)
// ============================================================
{
  const r1 = BaseNMode.evaluate([
    { type: 'BASE_NUM', raw: '10101011' }, { type: 'op', value: '+' },
    { type: 'BASE_NUM', raw: '1100' }, { type: 'op', value: '-' },
    { type: 'BASE_NUM', raw: '1001' }, { type: 'op', value: '×' },
    { type: 'BASE_NUM', raw: '101' }, { type: 'op', value: '÷' },
    { type: 'BASE_NUM', raw: '10' }
  ], 'BIN', 0);
  assert('BIN 10101011+1100-1001×101÷10 = 10100001 (Manual p.39)', BaseNMode.format(r1.value, 'BIN', 0).text === '1010 0001');

  const r2 = BaseNMode.evaluate([
    { type: 'BASE_NUM', raw: '789ABC' },
    { type: 'baseOp', value: 'xnor' },
    { type: 'BASE_NUM', raw: '147258' }
  ], 'HEX', 0);
  assert('HEX 789ABC xnor 147258 = FF93171B (Manual p.40)', BaseNMode.format(r2.value, 'HEX', 0).text === 'FF93171B');

  const r3 = BaseNMode.evaluate([
    { type: 'baseOp', value: 'Neg' },
    { type: 'BASE_NUM', raw: '789ABC' }
  ], 'HEX', 0);
  assert('HEX Neg(789ABC) = FF876544 (Manual p.40)', BaseNMode.format(r3.value, 'HEX', 0).text === 'FF876544');

  // 12446 -> HEX 000309E, BIN Blk 1/2 = 1001 1110, OCT 00000030236 (Manual p.39)
  assert('12446 HEX = 0000309E', BaseNMode.format(12446, 'HEX', 0).text === '0000309E');
  const b0 = BaseNMode.format(12446, 'BIN', 0);
  assert('12446 BIN Blk 1/2 = 1001 1110', b0.text === '1001 1110' && b0.blocks === 2);
  const b1 = BaseNMode.format(12446, 'BIN', 1);
  assert('12446 BIN Blk 2/2 = 0011 0000', b1.text === '0011 0000');
  assert('12446 OCT = 00000030236', BaseNMode.format(12446, 'OCT', 0).text === '00000030236');
}

// ============================================================
// 7. STAT Mode & Normal Distribution (Manual pp.44-46)
// ============================================================
{
  const sd = StatMode.createStatState(1);
  sd.rows = [75, 85, 90, 77, 79].map(x => ({ x: Dec.fromInt(x), y: Dec.ZERO, freq: Dec.ONE }));
  const sums = StatMode.computeSums(sd);
  const vars = StatMode.computeVars(sd);
  assert('SD ∑x² = 33120 (Manual p.44)', sums.sx2 === 33120);
  assert('SD ∑x = 406 (Manual p.44)', sums.sx === 406);
  assert('SD n = 5 (Manual p.44)', sums.n === 5);
  assert('SD x̄ = 81.2 (Manual p.44)', approxEq(vars.meanX, 81.2));
  assert('SD xσn = 5.528109984 (Manual p.44)', approxEq(vars.sdPopX, 5.528109984, 1e-8));
  assert('SD xσn-1 = 6.180614856 (Manual p.44)', approxEq(vars.sdSampX, 6.180614856, 1e-8));

  const pts = StatMode.computePoints(sd);
  assert('SD minX=75, maxX=90, med=79, R=15', pts.minX === 75 && pts.maxX === 90 && pts.med === 79 && pts.R === 15);

  // Quad regression (Manual pp.44-45)
  const qd = StatMode.createStatState(3);
  qd.rows = [[18,38],[35,54],[40,59],[21,40],[19,38]].map(([x,y]) => ({ x: Dec.fromInt(x), y: Dec.fromInt(y), freq: Dec.ONE }));
  assert('Quad 30ŷ = 48.69615715 (Manual p.45)', approxEq(StatMode.estimate(qd, 'yhat', Dec.fromInt(30)), 48.69615715, 1e-6));
  const x1 = StatMode.estimate(qd, 'xhat1', Dec.fromInt(50)).toNumber();
  const x2 = StatMode.estimate(qd, 'xhat2', Dec.fromInt(50)).toNumber();
  assert('Quad 50x̂1,x̂2 (Manual p.45)', (approxEq(x1, 31.30538226, 1e-5) && approxEq(x2, -167.1096731, 1e-4)) || (approxEq(x2, 31.30538226, 1e-5) && approxEq(x1, -167.1096731, 1e-4)));

  // Normal Distribution (Manual p.46): 20,43,26,46,20,43 at x=26
  const ds = StatMode.createStatState(1);
  ds.rows = [20,43,26,46,20,43].map(x => ({ x: Dec.fromInt(x), y: Dec.ZERO, freq: Dec.ONE }));
  const tv = StatMode.tVariate(ds, Dec.fromInt(26));
  assert('Distr 26t = -0.6236095645 (Manual p.46)', approxEq(tv, -0.6236095645, 1e-8));
  assert('Distr P(t) = 0.26644 (Manual p.46)', approxEq(StatMode.distribution('distrP', tv), 0.26644, 1e-4));
}

// ============================================================
// 8. EQN Mode (Manual pp.48-49)
// ============================================================
{
  // 3-unknown linear (Manual p.48)
  const lin3 = EqnMode.solveLinear([
    [2, 4, -4, 20],
    [2, -2, 4, 8],
    [5, -2, -2, 20]
  ]);
  assert('EQN 3-unknown X=11/2, Y=3, Z=3/4 (Manual p.48)',
    approxEq(lin3[0].dec, 5.5) && approxEq(lin3[1].dec, 3) && approxEq(lin3[2].dec, 0.75));
  assert('EQN exact fractions', lin3[0].exact.num === 11n && lin3[0].exact.den === 2n);

  // Cubic: 5x³ + 2x² - 2x + 1 = 0 (Manual p.49)
  const cub = EqnMode.solvePolynomial([5, 2, -2, 1]);
  assert('Cubic X1 = -1 (Manual p.49)', cub[0].kind === 'real' && approxEq(cub[0].dec, -1, 1e-8));
  assert('Cubic X2 = 3/10 + 0.331662479i (Manual p.49)',
    cub[1].kind === 'complex' && approxEq(cub[1].value.re.dec, 0.3, 1e-8) && approxEq(cub[1].value.im.dec, 0.331662479, 1e-7));
  assert('Cubic X3 = 3/10 - 0.331662479i (Manual p.49)',
    cub[2].kind === 'complex' && approxEq(cub[2].value.re.dec, 0.3, 1e-8) && approxEq(cub[2].value.im.dec, -0.331662479, 1e-7));

  // Quartic: (x-1)(x-2)(x-3)(x-4) = x⁴ - 10x³ + 35x² - 50x + 24
  const qt = EqnMode.solvePolynomial([1, -10, 35, -50, 24]);
  assert('Quartic roots 4,3,2,1', [4,3,2,1].every((r, i) => qt[i].kind === 'real' && approxEq(qt[i].dec, r, 1e-7)));
}

// ============================================================
// 9. Calculus (Manual pp.32, 51-52 + Canon Photo Formula!)
// ============================================================
{
  // EXACT formula printed on Canon Canada's F-789SGA photo: ∫₀^(π/4) cos(X)^-2 dx = 1!
  const c = newCtrl();
  pressAll(c, ['SHIFT','MODE','N4']); // Rad
  pressAll(c, ['INT','COS','ALPHA','RPAREN','RPAREN','POW','NEG','N2','RIGHT','DOWN','N0','UP','SHIFT','EXP','FRAC','N4','EQ']);
  assert('Canon photo formula ∫₀^(π/4) cos(X)^-2 dx = 1', !!c.state.result && approxEq(c.state.result.dec, 1, 1e-9), c.state.screen ? JSON.stringify(c.state.screen) : fmt(c));

  // Manual p.52: ∫₂³ (5x⁴ + 3x² + 2x + 1) dx = 236
  const intVal = Calculus.integrate(
    x => x.powInt(4).mul(Dec.fromInt(5)).add(x.powInt(2).mul(Dec.THREE)).add(x.mul(Dec.TWO)).add(Dec.ONE),
    Dec.TWO, Dec.THREE
  );
  assert('∫₂³ (5x⁴+3x²+2x+1) dx = 236 (Manual p.52)', approxEq(intVal, 236, 1e-8), intVal.toString());

  // Manual p.51: d/dx(sin(3x+30)) at x=10 (Rad) = 0.02617993878
  const derDeg = Calculus.differentiate(
    x => Dec.sin(x.mul(Dec.THREE).add(Dec.fromInt(30)), 'DEG'),
    Dec.fromInt(10), Dec.from('1e-8')
  );
  assert('d/dx(sin(3x+30))|_{x=10} DEG = 0.02617993878 (Manual p.51)', approxEq(derDeg, 0.02617993878, 1e-8), derDeg.toString());

  // Manual p.32: ∏(x+1, 0, 5) = 720, ∑(x+1, 1, 5) = 20
  const prodRes = Calculus.prod(x => ({ dec: x.add(Dec.ONE), exact: Exact.fromDec(x.add(Dec.ONE)) }), Dec.ZERO, Dec.fromInt(5));
  assert('∏(x+1, 0, 5) = 720 (Manual p.32)', prodRes.dec.eq(Dec.fromInt(720)));
  const sumRes = Calculus.sum(x => ({ dec: x.add(Dec.ONE), exact: Exact.fromDec(x.add(Dec.ONE)) }), Dec.ONE, Dec.fromInt(5));
  assert('∑(x+1, 1, 5) = 20 (Manual p.32)', sumRes.dec.eq(Dec.fromInt(20)));
}

// ============================================================
// 10. MATX & VCTR (Manual pp.54-62)
// ============================================================
{
  const matA = MatrixMode.create(3, 3, [[1,2,3],[4,5,6],[7,8,9]]);
  const matB = MatrixMode.create(3, 3, [[9,8,7],[6,5,4],[3,2,1]]);
  const matAB = MatrixMode.mul(matA, matB);
  assert('MatA×MatB [0,0] = 30 (Manual p.54)', matAB.data[0][0].eq(Dec.fromInt(30)));
  assert('MatA×MatB [1,1] = 69 (Manual p.54)', matAB.data[1][1].eq(Dec.fromInt(69)));

  const matC = MatrixMode.create(3, 3, [[10,-5,3],[-4,9,2],[1,7,-3]]);
  assert('Det(C) = -471 (Manual p.55)', MatrixMode.det(matC).eq(Dec.fromInt(-471)));

  const matAdj = MatrixMode.adj(MatrixMode.create(2, 2, [[2,3],[4,5]]));
  assert('Adj([[2,3],[4,5]]) = [[5,-3],[-4,2]] (Manual p.57)',
    matAdj.data[0][0].eq(Dec.fromInt(5)) && matAdj.data[0][1].eq(Dec.fromInt(-3)) &&
    matAdj.data[1][0].eq(Dec.fromInt(-4)) && matAdj.data[1][1].eq(Dec.TWO));

  const matInv = MatrixMode.inv(MatrixMode.create(2, 2, [[8,2],[3,6]]));
  assert('Inv([[8,2],[3,6]]) [0,0] = 0.1428571429 (Manual p.57)', approxEq(matInv.data[0][0], 1/7, 1e-9));

  // Vector Manual p.62: A=(-1,0,1), B=(1,2,0)
  const vA = VectorMode.create(3, [-1, 0, 1]);
  const vB = VectorMode.create(3, [1, 2, 0]);
  assert('VctA·VctB = -1 (Manual p.62)', VectorMode.dot(vA, vB).eq(Dec.NEG_ONE));
  const vCross = VectorMode.cross(vA, vB);
  assert('VctA×VctB = [-2,1,-2] (Manual p.62)',
    vCross.values[0].eq(Dec.fromInt(-2)) && vCross.values[1].eq(Dec.ONE) && vCross.values[2].eq(Dec.fromInt(-2)));
  const unitPerp = VectorMode.scalarMul(vCross, Dec.ONE.div(VectorMode.abs(vCross)));
  assert('Unit perp vec = (-2/3, 1/3, -2/3) (Manual p.62)',
    approxEq(unitPerp.values[0], -2/3, 1e-9) && approxEq(unitPerp.values[1], 1/3, 1e-9) && approxEq(unitPerp.values[2], -2/3, 1e-9));
}

// ============================================================
// 11. TABLE & CALC & SOLVE (Manual pp.49-51, 63)
// ============================================================
{
  // TABLE: f(x) = X³ + 3X² - 2X, 1..5 step 1 (Manual p.63)
  const rows = TableMode.generate(
    [
      { type: 'var', value: 'X' }, { type: 'postfix', value: 'cub' },
      { type: 'op', value: '+' }, { type: 'digit', value: '3' },
      { type: 'var', value: 'X' }, { type: 'postfix', value: 'sqr' },
      { type: 'op', value: '-' }, { type: 'digit', value: '2' },
      { type: 'var', value: 'X' }
    ],
    Dec.ONE, Dec.fromInt(5), Dec.ONE, { vars: {} }
  );
  assert('TABLE row values 2,16,48,104,190 (Manual p.63)',
    rows.length === 5 && rows[0].fx.eq(Dec.TWO) && rows[1].fx.eq(Dec.fromInt(16)) &&
    rows[2].fx.eq(Dec.fromInt(48)) && rows[3].fx.eq(Dec.fromInt(104)) && rows[4].fx.eq(Dec.fromInt(190)));
  assertThrows('TABLE >30 rows => Insufficient MEM', () =>
    TableMode.generate([{ type: 'var', value: 'X' }], Dec.ONE, Dec.fromInt(40), Dec.ONE, { vars: {} }),
    'Insufficient MEM'
  );

  // SOLVE (Manual p.50): X = (1/3)πB²C (B=5, C=20) => 523.5987756
  const c = newCtrl();
  pressAll(c, [
    'ALPHA','RPAREN','ALPHA','CALC',
    'N1','FRAC','N3','RIGHT','SHIFT','EXP',
    'ALPHA','DMS','SQR','ALPHA','HYP',
    'SHIFT','CALC', // Solve!
    'N5','EQ',      // B = 5
    'N2','N0','EQ', // C = 20
    'N0','EQ'       // initial X = 0
  ]);
  assert('SOLVE X=(1/3)πB²C = 523.5987756 (Manual p.50)',
    c.state.screen && c.state.screen.type === 'SOLVE_RESULT' && approxEq(c.state.screen.root, 523.5987756, 1e-6),
    c.state.screen ? JSON.stringify(c.state.screen.type) : 'null'
  );
}

console.log(`\n========================================`);
console.log(`Canon F-789SGA Test Results: ${passed} passed, ${failed} failed`);
console.log(`========================================`);
process.exit(failed > 0 ? 1 : 0);
