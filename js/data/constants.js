/* Canon F-789SGA — Official 79 Scientific Constants (CODATA 2010)
 * Transcribed verbatim from Canon F-789SGA User Instructions (E-IE-522) pp.24-26.
 * Displayed 5 symbols per page on LCD (16 pages total).
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};

  const CONSTANTS = [
    { no: 1,  sym: 'mp',   name: 'Proton mass',                                value: '1.672621777e-27',    unit: 'kg' },
    { no: 2,  sym: 'mn',   name: 'Neutron mass',                               value: '1.674927351e-27',    unit: 'kg' },
    { no: 3,  sym: 'me',   name: 'Electron mass',                              value: '9.10938291e-31',     unit: 'kg' },
    { no: 4,  sym: 'mμ',   name: 'Muon mass',                                  value: '1.883531475e-28',    unit: 'kg' },
    { no: 5,  sym: 'a0',   name: 'Bohr radius α/4πR∞',                         value: '0.52917721092e-10',  unit: 'm' },
    { no: 6,  sym: 'h',    name: 'Planck constant',                            value: '6.62606957e-34',     unit: 'J s' },
    { no: 7,  sym: 'μN',   name: 'Nuclear magneton eħ/2mp',                    value: '5.05078353e-27',     unit: 'J T⁻¹' },
    { no: 8,  sym: 'μB',   name: 'Bohr magneton eħ/2me',                       value: '927.400968e-26',     unit: 'J T⁻¹' },
    { no: 9,  sym: 'ħ',    name: 'Reduced Planck constant h/2π',               value: '1.054571726e-34',    unit: 'J s' },
    { no: 10, sym: 'α',    name: 'Fine-structure constant e²/4πε0ħc',          value: '7.2973525698e-3',    unit: '' },
    { no: 11, sym: 're',   name: 'Classical electron radius α²a0',             value: '2.8179403267e-15',   unit: 'm' },
    { no: 12, sym: 'λc',   name: 'Compton wavelength h/mec',                   value: '2.4263102389e-12',   unit: 'm' },
    { no: 13, sym: 'γp',   name: 'Proton gyromagnetic ratio 2μp/ħ',            value: '2.675222005e8',      unit: 's⁻¹ T⁻¹' },
    { no: 14, sym: 'λc,p', name: 'Proton Compton wavelength h/mpc',            value: '1.32140985623e-15',  unit: 'm' },
    { no: 15, sym: 'λc,n', name: 'Neutron Compton wavelength h/mnc',           value: '1.3195909068e-15',   unit: 'm' },
    { no: 16, sym: 'R∞',   name: 'Rydberg constant α²mec/2h',                  value: '10973731.568539',    unit: 'm⁻¹' },
    { no: 17, sym: 'u',    name: '(unified) atomic mass unit',                 value: '1.660538921e-27',    unit: 'kg' },
    { no: 18, sym: 'μp',   name: 'Proton magnetic moment',                     value: '1.410606743e-26',    unit: 'J T⁻¹' },
    { no: 19, sym: 'μe',   name: 'Electron magnetic moment',                   value: '-928.476430e-26',    unit: 'J T⁻¹' },
    { no: 20, sym: 'μn',   name: 'Neutron magnetic moment',                    value: '-0.96623647e-26',    unit: 'J T⁻¹' },
    { no: 21, sym: 'μμ',   name: 'Muon magnetic moment',                       value: '-4.49044807e-26',    unit: 'J T⁻¹' },
    { no: 22, sym: 'F',    name: 'Faraday constant NAe',                       value: '96485.3365',         unit: 'C mol⁻¹' },
    { no: 23, sym: 'e',    name: 'Elementary charge',                          value: '1.602176565e-19',    unit: 'C' },
    { no: 24, sym: 'NA',   name: 'Avogadro constant',                          value: '6.02214129e23',      unit: 'mol⁻¹' },
    { no: 25, sym: 'k',    name: 'Boltzmann constant R/NA',                    value: '1.3806488e-23',      unit: 'J K⁻¹' },
    { no: 26, sym: 'Vm',   name: 'Molar volume of ideal gas RT/p',             value: '22.413968e-3',       unit: 'm³ mol⁻¹' },
    { no: 27, sym: 'R',    name: 'Molar gas constant',                         value: '8.3144621',          unit: 'J mol⁻¹ K⁻¹' },
    { no: 28, sym: 'c0',   name: 'Speed of light in vacuum',                   value: '299792458',          unit: 'm s⁻¹' },
    { no: 29, sym: 'c1',   name: 'First radiation constant 2πhc²',             value: '3.74177153e-16',     unit: 'W m²' },
    { no: 30, sym: 'c2',   name: 'Second radiation constant hc/k',             value: '1.4387770e-2',       unit: 'm K' },
    { no: 31, sym: 'σ',    name: 'Stefan-Boltzmann constant',                  value: '5.670373e-8',        unit: 'W m⁻² K⁻⁴' },
    { no: 32, sym: 'ε0',   name: 'Electric constant 1/μ0c²',                   value: '8.854187817e-12',    unit: 'F m⁻¹' },
    { no: 33, sym: 'μ0',   name: 'Magnetic constant',                          value: '12.566370614e-7',    unit: 'N A⁻²' },
    { no: 34, sym: 'Φ0',   name: 'Magnetic flux quantum h/2e',                 value: '2.067833758e-15',    unit: 'Wb' },
    { no: 35, sym: 'g',    name: 'Standard acceleration of gravity',           value: '9.80665',            unit: 'm s⁻²' },
    { no: 36, sym: 'G0',   name: 'Conductance quantum 2e²/h',                  value: '7.7480917346e-5',    unit: 'S' },
    { no: 37, sym: 'Z0',   name: 'Characteristic impedance of vacuum',         value: '376.730313461',      unit: 'Ω' },
    { no: 38, sym: 't',    name: 'Celsius temperature',                        value: '273.15',             unit: '' },
    { no: 39, sym: 'G',    name: 'Newtonian constant of gravitation',          value: '6.67384e-11',        unit: 'm³ kg⁻¹ s⁻²' },
    { no: 40, sym: 'atm',  name: 'Standard atmosphere',                        value: '101325',             unit: 'Pa' },
    { no: 41, sym: 'gp',   name: 'Proton g-factor 2μp/μN',                     value: '5.585694713',        unit: '' },
    { no: 42, sym: 'ƛc,n', name: 'λc,n / 2π',                                  value: '0.21001941568e-15',  unit: 'm' },
    { no: 43, sym: 'lP',   name: 'Planck length',                              value: '1.616199e-35',       unit: 'm' },
    { no: 44, sym: 'tP',   name: 'Planck time',                                value: '5.39106e-44',        unit: 's' },
    { no: 45, sym: 'mP',   name: 'Planck mass',                                value: '2.17651e-8',         unit: 'kg' },
    { no: 46, sym: 'mu',   name: 'Atomic mass constant',                       value: '1.660538921e-27',    unit: 'kg' },
    { no: 47, sym: 'eV',   name: 'Electron volt (e/c) J',                      value: '1.602176565e-19',    unit: 'J' },
    { no: 48, sym: 'NAh',  name: 'Molar Planck constant',                      value: '3.9903127176e-10',   unit: 'J s mol⁻¹' },
    { no: 49, sym: 'b',    name: 'Wien displacement law constant',             value: '2.8977721e-3',       unit: 'm K' },
    { no: 50, sym: 'a',    name: 'Lattice parameter of Si (22.5°C)',           value: '543.1020504e-12',    unit: 'm' },
    { no: 51, sym: 'Eh',   name: 'Hartree energy e²/4πε0a0',                   value: '4.35974434e-18',     unit: 'J' },
    { no: 52, sym: 'n0',   name: 'Loschmidt constant NA/Vm',                   value: '2.6867805e25',       unit: 'm⁻³' },
    { no: 53, sym: 'G0⁻¹', name: 'Inverse of conductance quantum',             value: '12906.4037217',      unit: 'Ω' },
    { no: 54, sym: 'KJ',   name: 'Josephson constant 2e/h',                    value: '483597.870e9',       unit: 'Hz V⁻¹' },
    { no: 55, sym: 'RK',   name: 'Von Klitzing constant h/e²',                 value: '25812.8074434',      unit: 'Ω' },
    { no: 56, sym: 'ƛc',   name: 'λc / 2π',                                    value: '386.15926800e-15',   unit: 'm' },
    { no: 57, sym: 'σe',   name: 'Thomson cross section (8π/3)re²',            value: '0.6652458734e-28',   unit: 'm²' },
    { no: 58, sym: 'ae',   name: 'Electron magnetic moment anomaly',           value: '1.15965218076e-3',   unit: '' },
    { no: 59, sym: 'ge',   name: 'Electron g-factor -2(1+ae)',                 value: '-2.00231930436153',  unit: '' },
    { no: 60, sym: 'γe',   name: 'Electron gyromagnetic ratio 2|μe|/ħ',        value: '1.760859708e11',     unit: 's⁻¹ T⁻¹' },
    { no: 61, sym: 'aμ',   name: 'Muon magnetic moment anomaly',               value: '1.16592091e-3',      unit: '' },
    { no: 62, sym: 'gμ',   name: 'Muon g-factor -2(1+aμ)',                     value: '-2.0023318418',      unit: '' },
    { no: 63, sym: 'λc,μ', name: 'Muon Compton wavelength h/mμc',              value: '11.73444103e-15',    unit: 'm' },
    { no: 64, sym: 'ƛc,μ', name: 'λc,μ / 2π',                                  value: '1.867594294e-15',    unit: 'm' },
    { no: 65, sym: 'λc,τ', name: 'Tau Compton wavelength h/mτc',               value: '0.697787e-15',       unit: 'm' },
    { no: 66, sym: 'ƛc,τ', name: 'λc,τ / 2π',                                  value: '0.111056e-15',       unit: 'm' },
    { no: 67, sym: 'mτ',   name: 'Tau mass',                                   value: '3.16747e-27',        unit: 'kg' },
    { no: 68, sym: 'ƛc,p', name: 'λc,p / 2π',                                  value: '0.21030891047e-15',  unit: 'm' },
    { no: 69, sym: "μ'p",  name: 'Shielded proton magnetic moment (H2O, 25°C)',value: '1.410570499e-26',    unit: 'J T⁻¹' },
    { no: 70, sym: 'gn',   name: 'Neutron g-factor 2μn/μN',                    value: '-3.82608545',        unit: '' },
    { no: 71, sym: 'γn',   name: 'Neutron gyromagnetic ratio 2|μn|/ħ',         value: '1.83247179e8',       unit: 's⁻¹ T⁻¹' },
    { no: 72, sym: 'md',   name: 'Deuteron mass',                              value: '3.34358348e-27',     unit: 'kg' },
    { no: 73, sym: 'μd',   name: 'Deuteron magnetic moment',                   value: '0.433073489e-26',    unit: 'J T⁻¹' },
    { no: 74, sym: 'mh',   name: 'Helion mass',                                value: '5.00641234e-27',     unit: 'kg' },
    { no: 75, sym: "μ'h",  name: 'Shielded helion magnetic moment (gas, 25°C)',value: '-1.074553044e-26',   unit: 'J T⁻¹' },
    { no: 76, sym: "γ'h",  name: 'Shielded helion gyromagnetic ratio',         value: '2.037894659e8',      unit: 's⁻¹ T⁻¹' },
    { no: 77, sym: 'mα',   name: 'Alpha particle mass',                        value: '6.64465675e-27',     unit: 'kg' },
    { no: 78, sym: "γ'p",  name: 'Shielded proton gyromagnetic ratio',         value: '2.675153268e8',      unit: 's⁻¹ T⁻¹' },
    { no: 79, sym: "σ'p",  name: 'Proton magnetic shielding correction',       value: '25.694e-6',          unit: '' }
  ];

  function getByNo(no) {
    return CONSTANTS.find(c => c.no === no) || null;
  }

  function getBySym(sym) {
    return CONSTANTS.find(c => c.sym === sym) || null;
  }

  const api = { CONSTANTS, getByNo, getBySym };
  F789.CONSTANTS = CONSTANTS;
  F789.ConstantsAPI = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
