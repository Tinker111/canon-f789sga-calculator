# Canon F-789SGA Web Scientific Calculator

A zero-build, offline-capable HTML, CSS, and JavaScript replica of the **Canon F-789SGA Scientific Calculator**, verified against Canon Canada's hardware layout and Canon's 66-page *F-789SGA User Instructions (`E-IE-522`)*.

## Live Demo

- **GitHub Pages:** https://tinker111.github.io/canon-f789sga-calculator/
- **Offline / Local Use:** Double-click `index.html` directly in your browser — no build step, bundler, or local server required.

## Features

- **Authentic Hardware & Dark Studio Theme:** All **52 physical buttons** (gold `Shift`, blue `Alpha`, green `BASE-N`, italic `CPLX`, gold `Apps`, coral-red `CA`, crisp `■/□` vinculum bar, 4-button circular D-pad, 4-cell solar panel, and silver-spray faceplate on a dark studio backdrop).
- **High-Contrast Hybrid Dot-Matrix LCD:** **19-icon top status bar**, bold near-black input & result ink, 2D Natural Textbook (`Maths`) and `Line` modes, blinking Insert/Overwrite & low-memory cursors, adjustable **Contrast** (`Shift` → `SET-UP` → `▼` → `6:◄CONT►`), and `ON` / `Shift` + `CA (OFF)` power state.
- **High-Precision & Exact Symbolic Engine:** Custom `BigInt`-backed decimal engine (28 working / 18 internal digits, range `±1×10⁻⁹⁹` to `±9.999999999×10⁹⁹` or `0`), exact fractions, simplified surds, `π` multiples, exact `15°` trig table, `F⇔D`, `a b/c ⇔ d/c`, `ENG`/`◄ENG`, `DMS`, and Canon's 15-level precedence order (`1÷2π = 0.1591549431`, `-2² = -4`).
- **All 8 Calculation Modes & `Apps` Menus:**
  1. `COMP` — `∏`, `∑`, `Max`, `Min`, `Q…r`, floored `Mod`, `LCM`, `GCD`, `PFact`, `Pol`/`Rec`, Gauss-Kronrod `∫`, Richardson `d/dx`
  2. `CPLX` — `a+bi`, `r∠θ`, `►r∠θ`, `►a+bi`, `Arg`, `Conjg`, `Real`, `Imag`, direct `i` & `∠`
  3. `STAT` — `SD` + 7 regression models (`Lin`, `Quad`, `Log`, `e EXP`, `ab EXP`, `Pwr`, `Inv`), `FREQ`, `S-SUM`, `S-VAR`, `S-PTS`, `Reg`, Normal Distribution `P/Q/R/t`
  4. `BASE` — 32-bit signed `DEC`/`HEX`/`BIN`/`OCT`, `and`/`or`/`xor`/`xnor`/`Not`/`Neg`, mixed prefixes `d`/`h`/`b`/`o`, `◄Blk` 8-bit paging
  5. `EQN` — 2, 3, and 4-unknown simultaneous linear equations + Quadratic, Cubic, and Quartic polynomials
  6. `TABLE` — `f(x)` tables up to 30 rows
  7. `MATX` — 4 matrices `MatA`–`MatD` up to `4×4` (`Det`, `Trn`, `Ide`, `Adj`, `Inv`, `Abs`)
  8. `VCTR` — 4 vectors `VctA`–`VctD` 2D/3D (`Dot`, Cross, `Abs`)
- **`CALC` & `SOLVE`:** Interactive variable prompting and Newton-Raphson solver outputting root and `L-R` residual.
- **Built-in Reference Data:** All **79 CODATA 2010 scientific constants**, **172 metric conversion pairs** across 8 categories, **19 memory registers** (`0–9, A–F, M, X, Y`) persisted via `localStorage`, and a collapsible dark **Slide Cover Reference** drawer (searchable constants, conversions, keyboard shortcuts, Keystroke Trail, optional Web Audio click, zoom, and reset).

## Running Automated Tests

Requires Node.js (zero external dependencies):

```bash
node tests/run-tests.js
```

## Notes

Independent educational web project inspired by the Canon F-789SGA scientific calculator. Canon and F-789SGA are trademarks of Canon Inc.
