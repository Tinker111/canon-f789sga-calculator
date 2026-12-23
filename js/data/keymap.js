/* Canon F-789SGA — Official 52-Key Physical Layout Map
 * Verified pixel-for-pixel against Canon Canada front product photo
 * (Canon_F-789SGA_Side_V2_580X580.png) and User Instructions (E-IE-522).
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};

  // Each key defines:
  //   id: unique internal key id
  //   label: main legend on keycap (HTML allowed for crisp math glyphs)
  //   shift: gold legend above key (left)
  //   alpha: steel-blue legend above key (right)
  //   green: green BASE-N direct legend above key
  //   cplx: direct symbol in CPLX mode (tiny italic above/corner)
  //   style: visual class ('ctrl' | 'dpad' | 'apps' | 'convt' | 'sci' | 'num' | 'op' | 'ca' | 'eq')
  //   stoVar: memory register name (19 total: 0-9, A-F, M, X, Y)
  //   kbd: PC keyboard shortcut hint(s)
  const KEYS = {
    // ---- Upper Control Cluster ----
    SHIFT:  { id: 'SHIFT',  label: '',       shift: 'Shift',  alpha: '',       style: 'ctrl',   kbd: ['s', 'Shift'] },
    ALPHA:  { id: 'ALPHA',  label: '',       shift: '',       alpha: 'Alpha',  style: 'ctrl',   kbd: ['a'] },
    UP:     { id: 'UP',     label: '▲',      shift: '',       alpha: '',       style: 'dpad',   kbd: ['ArrowUp'] },
    DOWN:   { id: 'DOWN',   label: '▼',      shift: '',       alpha: '',       style: 'dpad',   kbd: ['ArrowDown'] },
    LEFT:   { id: 'LEFT',   label: '◄',      shift: '',       alpha: '',       style: 'dpad',   kbd: ['ArrowLeft'] },
    RIGHT:  { id: 'RIGHT',  label: '►',      shift: '',       alpha: '',       style: 'dpad',   kbd: ['ArrowRight'] },
    MODE:   { id: 'MODE',   label: 'MODE',   shift: 'SET-UP', alpha: '',       style: 'ctrl',   kbd: ['m'] },
    ON:     { id: 'ON',     label: 'ON',     shift: '',       alpha: '',       style: 'ctrl',   kbd: ['o'] },
    APPS:   { id: 'APPS',   label: '',       shift: 'Apps',   alpha: '',       style: 'apps',   kbd: ['p'] },
    CONVT:  { id: 'CONVT',  label: 'CONVT',  shift: 'C-VALUE',alpha: '',       style: 'convt',  kbd: ['u'] },

    // ---- Row 3 (Sci): CALC, x⁻¹, [gap D-pad], ∫□■, ENG ----
    CALC:   { id: 'CALC',   label: 'CALC',   shift: 'Solve',  alpha: '=',      style: 'sci',    kbd: [] },
    INV:    { id: 'INV',    label: 'x<sup>−1</sup>', shift: 'x!', alpha: ':',  style: 'sci',    kbd: ['!'] },
    INT:    { id: 'INT',    label: '<span class="k-int">∫<sub>□</sub><sup>■</sup></span>', shift: '<span class="k-deriv"><sup>d</sup>/<sub>dx</sub>□</span>', alpha: '', cplx: '∠', style: 'sci', kbd: [] },
    ENG:    { id: 'ENG',    label: 'ENG',    shift: '◄ENG',   alpha: '',       cplx: 'i', style: 'sci', kbd: ['i'] },

    // ---- Row 4 (Sci): □/□, √□, x^□, x², log, ln ----
    FRAC:   { id: 'FRAC',   label: '<span class="k-frac"><span class="k-frac-n">■</span><span class="k-frac-d">□</span></span>', shift: '<span class="k-mixed-ico"><span>□</span><span class="k-frac"><span class="k-frac-n">■</span><span class="k-frac-d">□</span></span></span>', green: 'DEC', style: 'sci', kbd: [] },
    SQRT:   { id: 'SQRT',   label: '√<span class="k-box">□</span>', shift: '<sup>3</sup>√<span class="k-box">□</span>', green: 'HEX', style: 'sci', kbd: ['r'] },
    POW:    { id: 'POW',    label: 'x<sup>□</sup>', shift: '<sup>□</sup>√<span class="k-box">■</span>', green: 'BIN', style: 'sci', kbd: ['^'] },
    SQR:    { id: 'SQR',    label: 'x<sup>2</sup>', shift: 'x<sup>3</sup>', green: 'OCT', style: 'sci', kbd: [] },
    LOG:    { id: 'LOG',    label: 'log',    shift: '10<sup>□</sup>', alpha: 'log<sub>■</sub>□', style: 'sci', kbd: ['g'] },
    LN:     { id: 'LN',     label: 'ln',     shift: 'e<sup>□</sup>',  green: '◄Blk', style: 'sci', kbd: ['n'] },

    // ---- Row 5 (Sci): (-), °'", hyp, sin, cos, tan ----
    NEG:    { id: 'NEG',    label: '(−)',    shift: '',       alpha: 'A',      style: 'sci', stoVar: 'A', kbd: [] },
    DMS:    { id: 'DMS',    label: '° ′ ″',  shift: 'PFact',  alpha: 'B',      style: 'sci', stoVar: 'B', kbd: [] },
    HYP:    { id: 'HYP',    label: 'hyp',    shift: '',       alpha: 'C',      style: 'sci', stoVar: 'C', kbd: ['h'] },
    SIN:    { id: 'SIN',    label: 'sin',    shift: 'sin<sup>−1</sup>', alpha: 'D', style: 'sci', stoVar: 'D', kbd: [] },
    COS:    { id: 'COS',    label: 'cos',    shift: 'cos<sup>−1</sup>', alpha: 'E', style: 'sci', stoVar: 'E', kbd: [] },
    TAN:    { id: 'TAN',    label: 'tan',    shift: 'tan<sup>−1</sup>', alpha: 'F', style: 'sci', stoVar: 'F', kbd: [] },

    // ---- Row 6 (Sci): RCL, Abs, (, ), F⇔D, M+ ----
    RCL:    { id: 'RCL',    label: 'RCL',    shift: 'STO',    alpha: '',       style: 'sci',    kbd: [] },
    ABS:    { id: 'ABS',    label: 'Abs',    shift: '',       alpha: '',       style: 'sci',    kbd: [] },
    LPAREN: { id: 'LPAREN', label: '(',      shift: '%',      alpha: '',       style: 'sci',    kbd: ['('] },
    RPAREN: { id: 'RPAREN', label: ')',      shift: ',',      alpha: 'X',      style: 'sci', stoVar: 'X', kbd: [')', ','] },
    FD:     { id: 'FD',     label: 'F⇔D',    shift: '<span class="k-tiny">a<sup>b</sup>/<sub>c</sub>⇔<sup>d</sup>/<sub>c</sub></span>', alpha: 'Y', style: 'sci', stoVar: 'Y', kbd: ['f'] },
    MPLUS:  { id: 'MPLUS',  label: 'M+',     shift: 'M−',     alpha: 'M',      style: 'sci', stoVar: 'M', kbd: [] },

    // ---- Numeric & Operator Pad (Rows 7–10, 5 columns) ----
    N7:     { id: 'N7',     label: '7',      shift: '',       alpha: '',       style: 'num', stoVar: '7', kbd: ['7'] },
    N8:     { id: 'N8',     label: '8',      shift: '',       alpha: '',       style: 'num', stoVar: '8', kbd: ['8'] },
    N9:     { id: 'N9',     label: '9',      shift: 'CLR',    alpha: '',       style: 'num', stoVar: '9', kbd: ['9'] },
    DEL:    { id: 'DEL',    label: 'DEL',    shift: 'Insert', alpha: '',       style: 'op',  kbd: ['Backspace'] },
    CA:     { id: 'CA',     label: 'CA',     shift: 'OFF',    alpha: '',       style: 'ca',  kbd: ['Escape', 'Delete'] },

    N4:     { id: 'N4',     label: '4',      shift: '',       alpha: '',       style: 'num', stoVar: '4', kbd: ['4'] },
    N5:     { id: 'N5',     label: '5',      shift: '',       alpha: '',       style: 'num', stoVar: '5', kbd: ['5'] },
    N6:     { id: 'N6',     label: '6',      shift: '',       alpha: '',       style: 'num', stoVar: '6', kbd: ['6'] },
    MUL:    { id: 'MUL',    label: '×',      shift: 'nPr',    alpha: '',       style: 'op',  kbd: ['*'] },
    DIV:    { id: 'DIV',    label: '÷',      shift: 'nCr',    alpha: '',       style: 'op',  kbd: ['/'] },

    N1:     { id: 'N1',     label: '1',      shift: '',       alpha: '',       style: 'num', stoVar: '1', kbd: ['1'] },
    N2:     { id: 'N2',     label: '2',      shift: '',       alpha: '',       style: 'num', stoVar: '2', kbd: ['2'] },
    N3:     { id: 'N3',     label: '3',      shift: '',       alpha: '',       style: 'num', stoVar: '3', kbd: ['3'] },
    ADD:    { id: 'ADD',    label: '+',      shift: 'Pol(',   alpha: '',       style: 'op',  kbd: ['+'] },
    SUB:    { id: 'SUB',    label: '−',      shift: 'Rec(',   alpha: '',       style: 'op',  kbd: ['-'] },

    N0:     { id: 'N0',     label: '0',      shift: 'ROUND',  alpha: '',       style: 'num', stoVar: '0', kbd: ['0'] },
    DOT:    { id: 'DOT',    label: '·',      shift: 'Rand',   alpha: 'i-Rand', style: 'num', kbd: ['.'] },
    EXP:    { id: 'EXP',    label: 'EXP',    shift: 'π',      alpha: 'e',      style: 'op',  kbd: ['e'] },
    ANS:    { id: 'ANS',    label: 'Ans',    shift: 'DRG►',   alpha: '',       style: 'op',  kbd: [] },
    EQ:     { id: 'EQ',     label: '=',      shift: '',       alpha: '',       style: 'eq',  kbd: ['Enter', '='] }
  };

  // Ordered physical rows for rendering
  const SCI_ROWS = [
    ['CALC', 'INV', null, null, 'INT', 'ENG'],
    ['FRAC', 'SQRT', 'POW', 'SQR', 'LOG', 'LN'],
    ['NEG', 'DMS', 'HYP', 'SIN', 'COS', 'TAN'],
    ['RCL', 'ABS', 'LPAREN', 'RPAREN', 'FD', 'MPLUS']
  ];

  const NUM_ROWS = [
    ['N7', 'N8', 'N9', 'DEL', 'CA'],
    ['N4', 'N5', 'N6', 'MUL', 'DIV'],
    ['N1', 'N2', 'N3', 'ADD', 'SUB'],
    ['N0', 'DOT', 'EXP', 'ANS', 'EQ']
  ];

  // All 19 memory variable names (Canon Manual p.17)
  const MEMORY_VARS = [
    '0','1','2','3','4','5','6','7','8','9',
    'A','B','C','D','E','F','M','X','Y'
  ];

  // Build reverse lookup for PC keyboard
  const KBD_MAP = {};
  for (const k of Object.values(KEYS)) {
    if (k.kbd) {
      for (const ch of k.kbd) KBD_MAP[ch] = k.id;
    }
  }
  KBD_MAP['%'] = 'PERCENT_DIRECT';

  const api = { KEYS, SCI_ROWS, NUM_ROWS, MEMORY_VARS, KBD_MAP };
  F789.KEYMAP = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
