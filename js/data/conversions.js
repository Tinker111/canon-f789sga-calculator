/* Canon F-789SGA — Official 172 Metric Conversions (8 Categories, 36 Symbols)
 * Transcribed verbatim from Canon F-789SGA User Instructions (E-IE-522) pp.27-28.
 * Pairs: 9*8 + 7*6 + 2*1 + 5*4 + 5*4 + 2*1 + 4*3 + 2*1 = 72+42+2+20+20+2+12+2 = 172 pairs.
 * Note: 'mil' in Page 1 (distance) is the imperial length unit (0.001 in = 0.0254 mm);
 *       Canon's printed table had a typo labeling its English name "milliliter".
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;

  const CATEGORIES = [
    {
      page: 1,
      id: 'distance',
      name: 'distance',
      units: [
        { id: 'feet', label: 'feet', name: 'feet',       toBase: '0.3048' },
        { id: 'm',    label: 'm',    name: 'meter',      toBase: '1' },
        { id: 'mil',  label: 'mil',  name: 'mil (0.001 in)', toBase: '0.0000254' },
        { id: 'mm',   label: 'mm',   name: 'millimeter', toBase: '0.001' },
        { id: 'in',   label: 'in',   name: 'inch',       toBase: '0.0254' },
        { id: 'cm',   label: 'cm',   name: 'centimeter', toBase: '0.01' },
        { id: 'yd',   label: 'yd',   name: 'yard',       toBase: '0.9144' },
        { id: 'mile', label: 'mile', name: 'mile',       toBase: '1609.344' },
        { id: 'km',   label: 'km',   name: 'kilometer',  toBase: '1000' }
      ]
    },
    {
      page: 2,
      id: 'area',
      name: 'area',
      units: [
        { id: 'ft2',      label: 'ft²',   name: 'square foot',      toBase: '0.09290304' },
        { id: 'yd2',      label: 'yd²',   name: 'square yard',      toBase: '0.83612736' },
        { id: 'm2',       label: 'm²',    name: 'square meter',     toBase: '1' },
        { id: 'mile2',    label: 'mile²', name: 'square mile',      toBase: '2589988.110336' },
        { id: 'km2',      label: 'km²',   name: 'square kilometer', toBase: '1000000' },
        { id: 'ha',       label: 'ha',    name: 'hectare',          toBase: '10000' },
        { id: 'acres',    label: 'acres', name: 'acre',             toBase: '4046.8564224' }
      ]
    },
    {
      page: 3,
      id: 'temperature',
      name: 'temperature',
      affine: true,
      units: [
        { id: 'F', label: '°F', name: 'degree Fahrenheit' },
        { id: 'C', label: '°C', name: 'degree Celsius' }
      ]
    },
    {
      page: 4,
      id: 'capacity',
      name: 'capacity',
      units: [
        { id: 'gal',   label: 'gal',   name: 'gallon (U.K.)',       toBase: '4.54609' },
        { id: 'liter', label: 'liter', name: 'liter',               toBase: '1' },
        { id: 'B.gal', label: 'B.gal', name: 'gallon (U.S.)',       toBase: '3.785411784' },
        { id: 'pint',  label: 'pint',  name: 'pint (U.S.)',         toBase: '0.473176473' },
        { id: 'fl.oz', label: 'fl.oz', name: 'fluid ounces (U.S.)', toBase: '0.0295735295625' }
      ]
    },
    {
      page: 5,
      id: 'weight',
      name: 'weight',
      units: [
        { id: 'Tr.oz', label: 'Tr.oz', name: 'ounce (troy/apothecary)', toBase: '31.1034768' },
        { id: 'oz',    label: 'oz',    name: 'ounces',                  toBase: '28.349523125' },
        { id: 'lb',    label: 'lb',    name: 'libra (pound)',           toBase: '453.59237' },
        { id: 'Kg',    label: 'Kg',    name: 'kilogram',                toBase: '1000' },
        { id: 'g',     label: 'g',     name: 'gram',                    toBase: '1' }
      ]
    },
    {
      page: 6,
      id: 'energy',
      name: 'energy',
      units: [
        { id: 'J',     label: 'J',     name: 'joule',   toBase: '1' },
        { id: 'cal.f', label: 'cal.f', name: 'calorie', toBase: '4.1868' }
      ]
    },
    {
      page: 7,
      id: 'pressure',
      name: 'pressure',
      units: [
        { id: 'atm',   label: 'atm',   name: 'standard atmosphere',   toBase: '101.325' },
        { id: 'Kpa',   label: 'Kpa',   name: 'kilopascal',            toBase: '1' },
        { id: 'mmHg',  label: 'mmHg',  name: 'millimeter of mercury', toBaseNum: '101.325', toBaseDen: '760' },
        { id: 'cmH2O', label: 'cmH₂O', name: 'centimeter of water',   toBase: '0.0980665' }
      ]
    },
    {
      page: 8,
      id: 'speed',
      name: 'speed',
      units: [
        { id: 'm/s',  label: 'm/s',  name: 'meter per second',     toBase: '1' },
        { id: 'km/h', label: 'km/h', name: 'kilometer per hour',   toBaseNum: '1', toBaseDen: '3.6' }
      ]
    }
  ];

  function unitFactor(u) {
    if (u.toBase) return Dec.fromString(u.toBase);
    return Dec.fromString(u.toBaseNum).div(Dec.fromString(u.toBaseDen));
  }

  function convert(valueDec, categoryIndex, fromId, toId) {
    const val = Dec.from(valueDec);
    const cat = CATEGORIES[categoryIndex];
    if (!cat) throw new CalcError('Argument ERROR', 'Invalid conversion category');
    if (fromId === toId) return val;
    if (cat.id === 'temperature') {
      if (fromId === 'F' && toId === 'C') {
        return val.sub(Dec.fromInt(32)).mul(Dec.fromInt(5)).div(Dec.fromInt(9)).checkRange().norm18();
      }
      if (fromId === 'C' && toId === 'F') {
        return val.mul(Dec.fromInt(9)).div(Dec.fromInt(5)).add(Dec.fromInt(32)).checkRange().norm18();
      }
      throw new CalcError('Argument ERROR', 'Invalid temperature conversion');
    }
    const uFrom = cat.units.find(u => u.id === fromId);
    const uTo = cat.units.find(u => u.id === toId);
    if (!uFrom || !uTo) throw new CalcError('Argument ERROR', 'Invalid conversion unit');
    const baseVal = val.mul(unitFactor(uFrom));
    return baseVal.div(unitFactor(uTo)).checkRange().norm18();
  }

  function totalSymbols() {
    return CATEGORIES.reduce((acc, c) => acc + c.units.length, 0);
  }

  function totalPairs() {
    return CATEGORIES.reduce((acc, c) => acc + c.units.length * (c.units.length - 1), 0);
  }

  function getCategory(idx) { return CATEGORIES[idx] || null; }

  const api = { CATEGORIES, convert, totalSymbols, totalPairs, getCategory };
  F789.CONVERSIONS = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
