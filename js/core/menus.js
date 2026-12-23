/* Canon F-789SGA — Official Menu Definitions (Verified vs Manual E-IE-522 pp.3-7, 30, 37, 40-62) */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};

  const MODE_MENU = {
    title: null,
    pages: [[
      { key: '1', label: 'COMP',  action: { type: 'setMode', mode: 'COMP' } },
      { key: '2', label: 'CPLX',  action: { type: 'setMode', mode: 'CPLX' } },
      { key: '3', label: 'STAT',  action: { type: 'setMode', mode: 'STAT' } },
      { key: '4', label: 'BASE',  action: { type: 'setMode', mode: 'BASE' } },
      { key: '5', label: 'EQN',   action: { type: 'setMode', mode: 'EQN' } },
      { key: '6', label: 'TABLE', action: { type: 'setMode', mode: 'TABLE' } },
      { key: '7', label: 'MATX',  action: { type: 'setMode', mode: 'MATX' } },
      { key: '8', label: 'VCTR',  action: { type: 'setMode', mode: 'VCTR' } }
    ]]
  };

  const SETUP_MENU = {
    pages: [
      [
        { key: '1', label: 'Maths', action: { type: 'setup', prop: 'ioMode', val: 'MATHS' } },
        { key: '2', label: 'Line',  action: { type: 'setup', prop: 'ioMode', val: 'LINE' } },
        { key: '3', label: 'Deg',   action: { type: 'setup', prop: 'angleUnit', val: 'DEG' } },
        { key: '4', label: 'Rad',   action: { type: 'setup', prop: 'angleUnit', val: 'RAD' } },
        { key: '5', label: 'Gra',   action: { type: 'setup', prop: 'angleUnit', val: 'GRA' } },
        { key: '6', label: 'Fix',   action: { type: 'setupSub', sub: 'FIX' } },
        { key: '7', label: 'Sci',   action: { type: 'setupSub', sub: 'SCI' } },
        { key: '8', label: 'Norm',  action: { type: 'setupSub', sub: 'NORM' } }
      ],
      [
        { key: '1', label: 'ab/c',      action: { type: 'setup', prop: 'fracFmt', val: 'ABC' } },
        { key: '2', label: 'd/c',       action: { type: 'setup', prop: 'fracFmt', val: 'DC' } },
        { key: '3', label: 'CPLX',      action: { type: 'setupSub', sub: 'CPLX' } },
        { key: '4', label: 'STAT',      action: { type: 'setupSub', sub: 'STAT' } },
        { key: '5', label: 'Disp',      action: { type: 'setupSub', sub: 'DISP' } },
        { key: '6', label: '◄CONT►',    action: { type: 'contrast' } }
      ]
    ]
  };

  const CLR_MENU = {
    title: 'Clear',
    pages: [[
      { key: '1', label: 'SetUp', action: { type: 'clrConfirm', target: 'SETUP' } },
      { key: '2', label: 'MCL',   action: { type: 'clrConfirm', target: 'MCL' } },
      { key: '3', label: 'All',   action: { type: 'clrConfirm', target: 'ALL' } }
    ]]
  };

  const HYP_MENU = {
    pages: [[
      { key: '1', label: 'sinh',   action: { type: 'insertFn', fn: 'sinh', label: 'sinh(' } },
      { key: '2', label: 'cosh',   action: { type: 'insertFn', fn: 'cosh', label: 'cosh(' } },
      { key: '3', label: 'tanh',   action: { type: 'insertFn', fn: 'tanh', label: 'tanh(' } },
      { key: '4', label: 'sinh⁻¹', action: { type: 'insertFn', fn: 'asinh', label: 'sinh⁻¹(' } },
      { key: '5', label: 'cosh⁻¹', action: { type: 'insertFn', fn: 'acosh', label: 'cosh⁻¹(' } },
      { key: '6', label: 'tanh⁻¹', action: { type: 'insertFn', fn: 'atanh', label: 'tanh⁻¹(' } }
    ]]
  };

  const DRG_MENU = {
    pages: [[
      { key: '1', label: '°', action: { type: 'insertAtom', atom: { type: 'postfix', value: 'angleDeg', label: '°' } } },
      { key: '2', label: 'ʳ', action: { type: 'insertAtom', atom: { type: 'postfix', value: 'angleRad', label: 'ʳ' } } },
      { key: '3', label: 'ᵍ', action: { type: 'insertAtom', atom: { type: 'postfix', value: 'angleGra', label: 'ᵍ' } } }
    ]]
  };

  // Mode-specific Apps Menus (exact items from asa_p04.png - asa_p06.png!)
  function getAppsMenu(state) {
    switch (state.mode) {
      case 'COMP':
      case 'TABLE':
        return {
          pages: [[
            { key: '1', label: '∏',    action: { type: 'insertCalc', tpl: 'prod', fn: 'prod', label: '∏(' } },
            { key: '2', label: '∑',    action: { type: 'insertCalc', tpl: 'sum',  fn: 'sum',  label: '∑(' } },
            { key: '3', label: 'Max',  action: { type: 'insertFn', fn: 'Max',  label: 'Max(' } },
            { key: '4', label: 'Min',  action: { type: 'insertFn', fn: 'Min',  label: 'Min(' } },
            { key: '5', label: 'Q…r',  action: { type: 'insertFn', fn: 'Qrem', label: 'Q…r(' } },
            { key: '6', label: 'Mod',  action: { type: 'insertFn', fn: 'Mod',  label: 'Mod(' } },
            { key: '7', label: 'LCM',  action: { type: 'insertFn', fn: 'LCM',  label: 'LCM(' } },
            { key: '8', label: 'GCD',  action: { type: 'insertFn', fn: 'GCD',  label: 'GCD(' } }
          ]]
        };
      case 'CPLX':
        return {
          pages: [[
            { key: '1', label: '►r∠θ',  action: { type: 'insertAtom', atom: { type: 'cplxConv', value: 'polar', label: '►r∠θ' } } },
            { key: '2', label: '►a+bi', action: { type: 'insertAtom', atom: { type: 'cplxConv', value: 'rect',  label: '►a+bi' } } },
            { key: '3', label: 'Arg',   action: { type: 'insertFn', fn: 'Arg',   label: 'Arg(' } },
            { key: '4', label: 'Conjg', action: { type: 'insertFn', fn: 'Conjg', label: 'Conjg(' } },
            { key: '5', label: 'Real',  action: { type: 'insertFn', fn: 'Real',  label: 'Real(' } },
            { key: '6', label: 'Imag',  action: { type: 'insertFn', fn: 'Imag',  label: 'Imag(' } }
          ]]
        };
      case 'STAT': {
        const items = [
          { key: '1', label: 'Type',  action: { type: 'statType' } },
          { key: '2', label: 'Data',  action: { type: 'statData' } },
          { key: '3', label: 'Edit',  action: { type: 'statSub', sub: 'EDIT' } },
          { key: '4', label: 'S-SUM', action: { type: 'statSub', sub: 'SUM' } },
          { key: '5', label: 'S-VAR', action: { type: 'statSub', sub: 'VAR' } },
          { key: '6', label: 'S-PTS', action: { type: 'statSub', sub: 'PTS' } },
          { key: '7', label: 'Distr', action: { type: 'statSub', sub: 'DISTR' } }
        ];
        if (state.stat.is2Var) items.push({ key: '8', label: 'Reg', action: { type: 'statSub', sub: 'REG' } });
        return { pages: [items] };
      }
      case 'BASE':
        return {
          pages: [
            [
              { key: '1', label: 'and',  action: { type: 'insertAtom', atom: { type: 'baseOp', value: 'and',  label: 'and' } } },
              { key: '2', label: 'or',   action: { type: 'insertAtom', atom: { type: 'baseOp', value: 'or',   label: 'or' } } },
              { key: '3', label: 'xor',  action: { type: 'insertAtom', atom: { type: 'baseOp', value: 'xor',  label: 'xor' } } },
              { key: '4', label: 'xnor', action: { type: 'insertAtom', atom: { type: 'baseOp', value: 'xnor', label: 'xnor' } } },
              { key: '5', label: 'Not',  action: { type: 'insertAtom', atom: { type: 'baseOp', value: 'Not',  label: 'Not(' } } },
              { key: '6', label: 'Neg',  action: { type: 'insertAtom', atom: { type: 'baseOp', value: 'Neg',  label: 'Neg(' } } }
            ],
            [
              { key: '1', label: 'd', action: { type: 'insertAtom', atom: { type: 'basePrefix', value: 'd', label: 'd' } } },
              { key: '2', label: 'h', action: { type: 'insertAtom', atom: { type: 'basePrefix', value: 'h', label: 'h' } } },
              { key: '3', label: 'b', action: { type: 'insertAtom', atom: { type: 'basePrefix', value: 'b', label: 'b' } } },
              { key: '4', label: 'o', action: { type: 'insertAtom', atom: { type: 'basePrefix', value: 'o', label: 'o' } } }
            ]
          ]
        };
      case 'EQN':
        return {
          pages: [
            [
              { key: '1', label: '2 unknown EQN', action: { type: 'eqnSelect', typeNum: 1 } },
              { key: '2', label: '3 unknown EQN', action: { type: 'eqnSelect', typeNum: 2 } },
              { key: '3', label: '4 unknown EQN', action: { type: 'eqnSelect', typeNum: 3 } }
            ],
            [
              { key: '1', label: 'Quad  EQN', action: { type: 'eqnSelect', typeNum: 4 } },
              { key: '2', label: 'Cubic EQN', action: { type: 'eqnSelect', typeNum: 5 } },
              { key: '3', label: 'Quart EQN', action: { type: 'eqnSelect', typeNum: 6 } }
            ]
          ],
          singleCol: true
        };
      case 'MATX':
        return {
          pages: [
            [
              { key: '1', label: 'Dim',    action: { type: 'matxPick', op: 'DIM' } },
              { key: '2', label: 'Data',   action: { type: 'matxPick', op: 'DATA' } },
              { key: '3', label: 'MatA',   action: { type: 'insertAtom', atom: { type: 'mat', value: 'MatA', label: 'MatA' } } },
              { key: '4', label: 'MatB',   action: { type: 'insertAtom', atom: { type: 'mat', value: 'MatB', label: 'MatB' } } },
              { key: '5', label: 'MatC',   action: { type: 'insertAtom', atom: { type: 'mat', value: 'MatC', label: 'MatC' } } },
              { key: '6', label: 'MatD',   action: { type: 'insertAtom', atom: { type: 'mat', value: 'MatD', label: 'MatD' } } },
              { key: '7', label: 'MatAns', action: { type: 'insertAtom', atom: { type: 'mat', value: 'MatAns', label: 'MatAns' } } }
            ],
            [
              { key: '1', label: 'Det', action: { type: 'insertFn', fn: 'Det', label: 'Det(' } },
              { key: '2', label: 'Trn', action: { type: 'insertFn', fn: 'Trn', label: 'Trn(' } },
              { key: '3', label: 'Ide', action: { type: 'insertFn', fn: 'Ide', label: 'Ide(' } },
              { key: '4', label: 'Adj', action: { type: 'insertFn', fn: 'Adj', label: 'Adj(' } },
              { key: '5', label: 'Inv', action: { type: 'insertFn', fn: 'Inv', label: 'Inv(' } }
            ]
          ]
        };
      case 'VCTR':
        return {
          pages: [[
            { key: '1', label: 'Dim',    action: { type: 'vctrPick', op: 'DIM' } },
            { key: '2', label: 'Data',   action: { type: 'vctrPick', op: 'DATA' } },
            { key: '3', label: 'VctA',   action: { type: 'insertAtom', atom: { type: 'vct', value: 'VctA', label: 'VctA' } } },
            { key: '4', label: 'VctB',   action: { type: 'insertAtom', atom: { type: 'vct', value: 'VctB', label: 'VctB' } } },
            { key: '5', label: 'VctC',   action: { type: 'insertAtom', atom: { type: 'vct', value: 'VctC', label: 'VctC' } } },
            { key: '6', label: 'VctD',   action: { type: 'insertAtom', atom: { type: 'vct', value: 'VctD', label: 'VctD' } } },
            { key: '7', label: 'VctAns', action: { type: 'insertAtom', atom: { type: 'vct', value: 'VctAns', label: 'VctAns' } } },
            { key: '8', label: 'Dot',    action: { type: 'insertAtom', atom: { type: 'vctDot', value: '·', label: '·' } } }
          ]]
        };
      default:
        return { pages: [[]] };
    }
  }

  const STAT_TYPE_MENU = {
    pages: [[
      { key: '1', label: 'SD',     action: { type: 'statSetType', typeNum: 1 } },
      { key: '2', label: 'Lin',    action: { type: 'statSetType', typeNum: 2 } },
      { key: '3', label: 'Quad',   action: { type: 'statSetType', typeNum: 3 } },
      { key: '4', label: 'Log',    action: { type: 'statSetType', typeNum: 4 } },
      { key: '5', label: 'e EXP',  action: { type: 'statSetType', typeNum: 5 } },
      { key: '6', label: 'ab EXP', action: { type: 'statSetType', typeNum: 6 } },
      { key: '7', label: 'Pwr',    action: { type: 'statSetType', typeNum: 7 } },
      { key: '8', label: 'Inv',    action: { type: 'statSetType', typeNum: 8 } }
    ]]
  };

  function getStatSubMenu(sub, stat) {
    if (sub === 'EDIT') {
      return { pages: [[
        { key: '1', label: 'Ins',   action: { type: 'statEdit', op: 'INS' } },
        { key: '2', label: 'Del-A', action: { type: 'statEdit', op: 'DELA' } }
      ]] };
    }
    if (sub === 'SUM') {
      const items = [
        { key: '1', label: '∑x²', action: { type: 'insertAtom', atom: { type: 'stat', value: 'sumX2', label: '∑x²' } } },
        { key: '2', label: '∑x',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'sumX',  label: '∑x' } } }
      ];
      if (stat.is2Var) {
        items.push(
          { key: '3', label: '∑y²',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'sumY2',  label: '∑y²' } } },
          { key: '4', label: '∑y',   action: { type: 'insertAtom', atom: { type: 'stat', value: 'sumY',   label: '∑y' } } },
          { key: '5', label: '∑xy',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'sumXY',  label: '∑xy' } } },
          { key: '6', label: '∑x³',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'sumX3',  label: '∑x³' } } },
          { key: '7', label: '∑x²y', action: { type: 'insertAtom', atom: { type: 'stat', value: 'sumX2Y', label: '∑x²y' } } },
          { key: '8', label: '∑x⁴',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'sumX4',  label: '∑x⁴' } } }
        );
      }
      return { pages: [items] };
    }
    if (sub === 'VAR') {
      const items = [
        { key: '1', label: 'n',     action: { type: 'insertAtom', atom: { type: 'stat', value: 'n',       label: 'n' } } },
        { key: '2', label: 'x̄',     action: { type: 'insertAtom', atom: { type: 'stat', value: 'meanX',   label: 'x̄' } } },
        { key: '3', label: 'xσn',   action: { type: 'insertAtom', atom: { type: 'stat', value: 'sdPopX',  label: 'xσn' } } },
        { key: '4', label: 'xσn-1', action: { type: 'insertAtom', atom: { type: 'stat', value: 'sdSampX', label: 'xσn-1' } } }
      ];
      if (stat.is2Var) {
        items.push(
          { key: '5', label: 'ȳ',     action: { type: 'insertAtom', atom: { type: 'stat', value: 'meanY',   label: 'ȳ' } } },
          { key: '6', label: 'yσn',   action: { type: 'insertAtom', atom: { type: 'stat', value: 'sdPopY',  label: 'yσn' } } },
          { key: '7', label: 'yσn-1', action: { type: 'insertAtom', atom: { type: 'stat', value: 'sdSampY', label: 'yσn-1' } } }
        );
      }
      return { pages: [items] };
    }
    if (sub === 'PTS') {
      if (!stat.is2Var) {
        return { pages: [[
          { key: '1', label: 'minX', action: { type: 'insertAtom', atom: { type: 'stat', value: 'minX', label: 'minX' } } },
          { key: '2', label: 'maxX', action: { type: 'insertAtom', atom: { type: 'stat', value: 'maxX', label: 'maxX' } } },
          { key: '3', label: 'med',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'med',  label: 'med' } } },
          { key: '4', label: 'mode', action: { type: 'insertAtom', atom: { type: 'stat', value: 'mode', label: 'mode' } } },
          { key: '5', label: 'Q1',   action: { type: 'insertAtom', atom: { type: 'stat', value: 'q1',   label: 'Q1' } } },
          { key: '6', label: 'Q3',   action: { type: 'insertAtom', atom: { type: 'stat', value: 'q3',   label: 'Q3' } } },
          { key: '7', label: 'R',    action: { type: 'insertAtom', atom: { type: 'stat', value: 'R',    label: 'R' } } }
        ]] };
      }
      return { pages: [[
        { key: '1', label: 'minX', action: { type: 'insertAtom', atom: { type: 'stat', value: 'minX', label: 'minX' } } },
        { key: '2', label: 'maxX', action: { type: 'insertAtom', atom: { type: 'stat', value: 'maxX', label: 'maxX' } } },
        { key: '3', label: 'minY', action: { type: 'insertAtom', atom: { type: 'stat', value: 'minY', label: 'minY' } } },
        { key: '4', label: 'maxY', action: { type: 'insertAtom', atom: { type: 'stat', value: 'maxY', label: 'maxY' } } }
      ]] };
    }
    if (sub === 'DISTR') {
      return { pages: [[
        { key: '1', label: 'P(', action: { type: 'insertFn', fn: 'distrP', label: 'P(' } },
        { key: '2', label: 'Q(', action: { type: 'insertFn', fn: 'distrQ', label: 'Q(' } },
        { key: '3', label: 'R(', action: { type: 'insertFn', fn: 'distrR', label: 'R(' } },
        { key: '4', label: 't',  action: { type: 'statT' } }
      ]] };
    }
    if (sub === 'REG') {
      if (stat.type === 'QUAD') {
        return { pages: [[
          { key: '1', label: 'A',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'regA', label: 'A' } } },
          { key: '2', label: 'B',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'regB', label: 'B' } } },
          { key: '3', label: 'C',  action: { type: 'insertAtom', atom: { type: 'stat', value: 'regC', label: 'C' } } },
          { key: '4', label: 'x̂1', action: { type: 'insertAtom', atom: { type: 'statEst', value: 'xhat1', label: 'x̂1' } } },
          { key: '5', label: 'x̂2', action: { type: 'insertAtom', atom: { type: 'statEst', value: 'xhat2', label: 'x̂2' } } },
          { key: '6', label: 'ŷ',  action: { type: 'insertAtom', atom: { type: 'statEst', value: 'yhat',  label: 'ŷ' } } }
        ]] };
      }
      return { pages: [[
        { key: '1', label: 'A', action: { type: 'insertAtom', atom: { type: 'stat', value: 'regA', label: 'A' } } },
        { key: '2', label: 'B', action: { type: 'insertAtom', atom: { type: 'stat', value: 'regB', label: 'B' } } },
        { key: '3', label: 'r', action: { type: 'insertAtom', atom: { type: 'stat', value: 'regR', label: 'r' } } },
        { key: '4', label: 'x̂', action: { type: 'insertAtom', atom: { type: 'statEst', value: 'xhat', label: 'x̂' } } },
        { key: '5', label: 'ŷ', action: { type: 'insertAtom', atom: { type: 'statEst', value: 'yhat', label: 'ŷ' } } }
      ]] };
    }
    return { pages: [[]] };
  }

  const api = { MODE_MENU, SETUP_MENU, CLR_MENU, HYP_MENU, DRG_MENU, STAT_TYPE_MENU, getAppsMenu, getStatSubMenu };
  F789.Menus = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
