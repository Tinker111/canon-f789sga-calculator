/* Canon F-789SGA — Central Controller & Key Dispatch State Machine
 * Handles all 52 physical keys across all 8 modes, modal screens, power ON/OFF,
 * 7-min auto-power-off, STO/RCL, M+/M-, F⇔D, a b/c ⇔ d/c, ENG/◄ENG, DMS, PFact,
 * Replay, multi-statements (Disp), Error Locator, C-VALUE (79), and CONVT (172).
 */
(function (root) {
  'use strict';

  const F789 = root.F789 = root.F789 || {};
  const Dec = F789.Dec || require('../math/decimal.js').Dec;
  const CalcError = F789.CalcError || require('../math/decimal.js').CalcError;
  const Exact = F789.Exact || require('../math/exact.js').Exact;
  const NumTheory = F789.NumTheory || require('../math/number-theory.js');
  const KEYMAP = F789.KEYMAP || require('../data/keymap.js');
  const CONSTANTS = F789.CONSTANTS || require('../data/constants.js').CONSTANTS;
  const CONVERSIONS = F789.CONVERSIONS || require('../data/conversions.js');
  const ExprTree = F789.ExprTree || require('./expr-tree.js').ExprTree;
  const Evaluator = F789.Evaluator || require('./evaluator.js');
  const State = F789.State || require('./state.js');
  const Storage = F789.Storage || require('./storage.js');
  const Menus = F789.Menus || require('./menus.js');
  const StatMode = F789.StatMode || require('../modes/stat.js');
  const BaseNMode = F789.BaseNMode || require('../modes/base-n.js');
  const EqnMode = F789.EqnMode || require('../modes/eqn.js');
  const TableMode = F789.TableMode || require('../modes/table.js');
  const MatrixMode = F789.MatrixMode || require('../modes/matrix.js');
  const VectorMode = F789.VectorMode || require('../modes/vector.js');
  const CalcSolve = F789.CalcSolve || require('../modes/calc-solve.js');

  const AUTO_OFF_MS = 7 * 60 * 1000; // 7 minutes (Canon spec)

  class Controller {
    constructor(state, opts) {
      this.state = state || State.createState();
      this.opts = opts || {};
      this._autoOffTimer = null;
      this.onChange = null;
      if (!this.opts.noStorage) Storage.load(this.state);
      this._resetAutoOff();
    }

    _emit() {
      if (this.onChange) this.onChange(this.state);
    }

    _save() {
      if (!this.opts.noStorage) Storage.save(this.state);
    }

    _resetAutoOff() {
      if (this.opts.noTimer) return;
      if (this._autoOffTimer) clearTimeout(this._autoOffTimer);
      if (!this.state.powerOn) return;
      this._autoOffTimer = setTimeout(() => {
        this.state.powerOn = false;
        this.state.screen = null;
        this.state.shift = false;
        this.state.alpha = false;
        this._emit();
      }, AUTO_OFF_MS);
      if (this._autoOffTimer && typeof this._autoOffTimer.unref === 'function') {
        this._autoOffTimer.unref();
      }
    }

    _pushTrail(label) {
      if (!label) return;
      this.state.trail.push(label);
      if (this.state.trail.length > 18) this.state.trail.shift();
    }

    _clearModifiers() {
      this.state.shift = false;
      this.state.alpha = false;
      this.state.stoPending = false;
      this.state.rclPending = false;
    }

    _ctx() {
      const s = this.state;
      return {
        mode: s.mode,
        angleUnit: s.settings.angleUnit,
        numFmt: s.settings.numFmt,
        numDigits: s.settings.numDigits,
        vars: s.vars,
        ans: s.ans,
        ansBase: s.ansBase,
        base: s.base,
        stat: s.stat,
        mats: s.mats,
        matAns: s.matAns,
        vcts: s.vcts,
        vctAns: s.vctAns
      };
    }

    // ---- Main Key Entry Point ----
    press(keyId) {
      const s = this.state;
      this._resetAutoOff();

      // Power OFF: only ON wakes the calculator
      if (!s.powerOn) {
        if (keyId === 'ON') {
          s.powerOn = true;
          s.screen = null;
          this._clearModifiers();
          s.expr.clear();
          s.lastExpr = null;
          s.result = null;
          this._pushTrail('ON');
          this._emit();
        }
        return;
      }

      // Handle virtual direct '%' from PC keyboard
      if (keyId === 'PERCENT_DIRECT') {
        s.shift = true;
        return this.press('LPAREN');
      }

      // Trail logging (human-readable)
      const def = KEYMAP.KEYS[keyId];
      if (def) {
        let lbl = def.label ? def.label.replace(/<[^>]+>/g, '') : keyId;
        if (s.shift && def.shift) lbl = `Shift→${def.shift.replace(/<[^>]+>/g, '')}`;
        else if (s.alpha && def.alpha) lbl = `Alpha→${def.alpha.replace(/<[^>]+>/g, '')}`;
        this._pushTrail(lbl || keyId);
      }

      // Global ON key: clears error/modal/expression, keeps memory & mode
      if (keyId === 'ON') {
        this._clearModifiers();
        s.screen = null;
        s.expr.clear();
        s.lastExpr = null;
        s.result = null;
        s.multiResults = null;
        s.resultView = null;
        if (s.mode === 'TABLE') s.screen = { type: 'TABLE_FUNC' };
        this._emit();
        return;
      }

      // Global Shift + CA => OFF
      if (s.shift && keyId === 'CA') {
        this._clearModifiers();
        s.powerOn = false;
        s.screen = null;
        s.replay = [];
        s.replayIdx = -1;
        this._save();
        this._emit();
        return;
      }

      // Modifier keys
      if (keyId === 'SHIFT') {
        s.shift = !s.shift;
        if (s.shift) { s.alpha = false; }
        this._emit();
        return;
      }
      if (keyId === 'ALPHA') {
        s.alpha = !s.alpha;
        if (s.alpha) { s.shift = false; }
        this._emit();
        return;
      }

      // Modal screen routing
      if (s.screen) {
        const handled = this._handleScreenKey(keyId);
        if (handled) { this._emit(); return; }
      }

      // STO / RCL pending variable selection (all 19 vars: 0-9, A-F, M, X, Y)
      if (s.stoPending || s.rclPending) {
        if (keyId === 'CA') { this._clearModifiers(); this._emit(); return; }
        const varName = def && def.stoVar;
        if (varName) {
          const isSto = s.stoPending;
          this._clearModifiers();
          if (isSto) this._doStore(varName);
          else this._doRecall(varName);
          this._emit();
          return;
        }
        // Any other key cancels pending STO/RCL
        this._clearModifiers();
      }

      // Multi-statement Disp stepping: pressing = steps to next statement!
      if (s.multiResults && s.multiIndex < s.multiResults.length - 1 && (keyId === 'EQ' || keyId === 'RIGHT')) {
        s.multiIndex++;
        s.result = s.multiResults[s.multiIndex];
        s.resultView = null;
        if (s.result.kind === 'real' || s.result.kind === 'complex') s.ans = s.result;
        this._save();
        this._emit();
        return;
      }

      // Shift + MODE => SET-UP
      if (s.shift && keyId === 'MODE') {
        s.shift = false;
        s.screen = { type: 'SETUP', page: 0 };
        this._emit();
        return;
      }
      // MODE menu
      if (keyId === 'MODE') {
        this._clearModifiers();
        s.screen = { type: 'MODE', page: 0 };
        this._emit();
        return;
      }
      // Shift + 9 => CLR
      if (s.shift && keyId === 'N9') {
        s.shift = false;
        s.screen = { type: 'CLR', page: 0 };
        this._emit();
        return;
      }
      // Apps menu
      if (keyId === 'APPS') {
        this._clearModifiers();
        if (s.mode === 'TABLE') {
          s.screen = { type: 'APPS', page: 0 };
        } else {
          s.screen = { type: 'APPS', page: 0 };
        }
        this._emit();
        return;
      }
      // Shift + CONVT => C-VALUE (79 scientific constants)
      if (s.shift && keyId === 'CONVT') {
        s.shift = false;
        s.screen = { type: 'CVALUE', page: 0, cursor: 0, numBuf: '', numActive: true };
        this._emit();
        return;
      }
      // CONVT => 172 Metric Conversions
      if (keyId === 'CONVT') {
        this._clearModifiers();
        s.screen = { type: 'CONVT', page: 0, cursor: 0, fromUnit: null, fromCat: null };
        this._emit();
        return;
      }
      // Shift + RCL => STO
      if (s.shift && keyId === 'RCL') {
        s.shift = false;
        s.stoPending = true;
        s.rclPending = false;
        this._emit();
        return;
      }
      // RCL
      if (keyId === 'RCL') {
        this._clearModifiers();
        s.rclPending = true;
        s.stoPending = false;
        this._emit();
        return;
      }
      // Shift + DEL => Insert/Overwrite toggle (Line mode only, Manual p.9)
      if (s.shift && keyId === 'DEL') {
        s.shift = false;
        if (State.effectiveIoMode(s) === 'LINE') {
          s.insertMode = !s.insertMode;
        }
        this._emit();
        return;
      }
      // Shift + Ans => DRG► angle unit menu
      if (s.shift && keyId === 'ANS') {
        s.shift = false;
        s.screen = { type: 'DRG', page: 0 };
        this._emit();
        return;
      }
      // HYP sub-menu (when not Alpha C)
      if (keyId === 'HYP' && !s.alpha && !s.shift && s.mode !== 'BASE') {
        s.screen = { type: 'HYP', page: 0 };
        this._emit();
        return;
      }

      // CA: Clear current expression & result (in TABLE returns to f(x)=)
      if (keyId === 'CA') {
        this._clearModifiers();
        s.expr.clear();
        s.lastExpr = null;
        s.result = null;
        s.multiResults = null;
        s.resultView = null;
        s.replayIdx = -1;
        this._emit();
        return;
      }

      // Dispatch main key logic
      try {
        this._handleCalcKey(keyId);
      } catch (err) {
        this._handleError(err);
      }
      this._emit();
    }

    // ---- Insert helper (auto-starts fresh expression after result, or chains Ans for ops) ----
    _prepareForInput(isContinuationOp) {
      const s = this.state;
      if (s.result !== null) {
        if (isContinuationOp) {
          s.expr.clear();
          s.expr.insertAtom({ type: 'var', value: 'Ans', label: 'Ans', bytes: 1 });
        } else {
          s.expr.clear();
        }
        s.lastExpr = null;
        s.result = null;
        s.multiResults = null;
        s.resultView = null;
        s.replayIdx = -1;
      }
    }

    _ins(atom, isCont) {
      this._prepareForInput(!!isCont);
      const overwrite = State.effectiveIoMode(this.state) === 'LINE' && !this.state.insertMode;
      this.state.expr.insertAtom(atom, overwrite);
    }

    _insTpl(type, initialSlot) {
      this._prepareForInput(false);
      this.state.expr.insertTemplate(type, initialSlot);
    }

    _insFn(fn, label) {
      this._prepareForInput(false);
      const overwrite = State.effectiveIoMode(this.state) === 'LINE' && !this.state.insertMode;
      this.state.expr.insertAtom({ type: 'fn', value: fn, label: label || (fn + '('), bytes: 2 }, overwrite);
    }

    // ---- Main Calculation Key Handler ----
    _handleCalcKey(keyId) {
      const s = this.state;
      const sh = s.shift;
      const al = s.alpha;
      s.shift = false;
      s.alpha = false;
      const io = State.effectiveIoMode(s);

      // Post-result transformations when pressing F⇔D, Shift+F⇔D, ENG, Shift+ENG, DMS, Shift+DMS (PFact)
      if (s.result !== null && !sh && !al) {
        if (keyId === 'FD') { this._toggleFD(); return; }
        if (keyId === 'ENG' && s.result.kind === 'real') { this._shiftEng(1); return; }
        if (keyId === 'DMS' && s.result.kind === 'real') { this._toggleDMS(); return; }
      }
      if (s.result !== null && sh && !al) {
        if (keyId === 'FD') { this._toggleMixedImproper(); return; }
        if (keyId === 'ENG' && s.result.kind === 'real') { this._shiftEng(-1); return; }
        if (keyId === 'DMS') { this._doPFact(); return; }
      }

      // BASE mode direct keys (green legends: DEC, HEX, BIN, OCT, ◄Blk)
      if (s.mode === 'BASE' && !sh && !al) {
        if (keyId === 'FRAC') { this._switchBase('DEC'); return; }
        if (keyId === 'SQRT') { this._switchBase('HEX'); return; }
        if (keyId === 'POW')  { this._switchBase('BIN'); return; }
        if (keyId === 'SQR')  { this._switchBase('OCT'); return; }
        if (keyId === 'LN')   { s.baseBlock = (s.baseBlock + 1); return; }
        // In HEX mode, A..F keys work directly without pressing Alpha!
        if (s.base === 'HEX' && ['NEG','DMS','HYP','SIN','COS','TAN'].includes(keyId)) {
          const hexMap = { NEG:'A', DMS:'B', HYP:'C', SIN:'D', COS:'E', TAN:'F' };
          this._ins({ type: 'hexDigit', value: hexMap[keyId], label: hexMap[keyId] });
          return;
        }
      }

      // CPLX mode direct keys: [ENG] => i, [INT] => ∠
      if (s.mode === 'CPLX' && !sh && !al) {
        if (keyId === 'ENG') { this._ins({ type: 'imagI', value: 'i', label: 'i' }); return; }
        if (keyId === 'INT') { this._ins({ type: 'angleSym', value: '∠', label: '∠' }); return; }
      }

      // Alpha legends (Variables A-F, X, Y, M, '=', ':', log_a(b), i-Rand, e)
      if (al) {
        const varMap = { NEG:'A', DMS:'B', HYP:'C', SIN:'D', COS:'E', TAN:'F', RPAREN:'X', FD:'Y', MPLUS:'M' };
        if (varMap[keyId]) {
          this._ins({ type: 'var', value: varMap[keyId], label: varMap[keyId] });
          return;
        }
        if (keyId === 'CALC') { this._ins({ type: 'eq', value: '=', label: '=' }); return; }
        if (keyId === 'INV')  { this._ins({ type: 'colon', value: ':', label: ':' }); return; }
        if (keyId === 'DOT')  { this._insFn('iRand', 'i~Rand('); return; }
        if (keyId === 'EXP')  { this._ins({ type: 'const', value: 'e', label: 'e' }); return; }
        if (keyId === 'LOG')  {
          if (io === 'MATHS') this._insTpl('logBase', 'base');
          else this._insFn('logBase', 'log(');
          return;
        }
        return;
      }

      // Shift legends
      if (sh) {
        switch (keyId) {
          case 'CALC':  this._startSolve(); return;
          case 'INV':   this._ins({ type: 'postfix', value: 'fact', label: '!' }, true); return;
          case 'INT':
            if (io === 'MATHS') this._insTpl('deriv', 'expr');
            else this._insFn('deriv', 'd/dx(');
            return;
          case 'FRAC':
            if (io === 'MATHS') this._insTpl('mixedFrac', 'whole');
            else this._ins({ type: 'linFrac', value: '_|', label: '⌟' }, true);
            return;
          case 'SQRT':
            if (io === 'MATHS') this._insTpl('cbrt', 'body');
            else this._insFn('cbrt', '³√(');
            return;
          case 'POW':
            if (io === 'MATHS') this._insTpl('nthRoot', 'index');
            else this._ins({ type: 'linNthRoot', value: 'ˣ√', label: 'ˣ√' }, true);
            return;
          case 'SQR':
            this._ins({ type: 'postfix', value: 'cub', label: '³' }, true); return;
          case 'LOG':
            if (io === 'MATHS') {
              this._prepareForInput(false);
              s.expr.insertAtom({ type: 'digit', value: '1', label: '1' });
              s.expr.insertAtom({ type: 'digit', value: '0', label: '0' });
              s.expr.insertTemplate('pow', 'exp');
            } else this._insFn('pow10', '10^(');
            return;
          case 'LN':
            if (io === 'MATHS') {
              this._prepareForInput(false);
              s.expr.insertAtom({ type: 'const', value: 'e', label: 'e' });
              s.expr.insertTemplate('pow', 'exp');
            } else this._insFn('exp', 'e^(');
            return;
          case 'SIN':   this._insFn('asin', 'sin⁻¹('); return;
          case 'COS':   this._insFn('acos', 'cos⁻¹('); return;
          case 'TAN':   this._insFn('atan', 'tan⁻¹('); return;
          case 'LPAREN':this._ins({ type: 'postfix', value: 'pct', label: '%' }, true); return;
          case 'RPAREN':this._ins({ type: 'comma', value: ',', label: ',' }); return;
          case 'MPLUS': this._doMAddSub(true); return;
          case 'MUL':   this._ins({ type: 'op', value: 'nPr', label: 'P' }, true); return;
          case 'DIV':   this._ins({ type: 'op', value: 'nCr', label: 'C' }, true); return;
          case 'ADD':   this._insFn('Pol', 'Pol('); return;
          case 'SUB':   this._insFn('Rec', 'Rec('); return;
          case 'N0':    this._insFn('ROUND', 'ROUND('); return;
          case 'DOT':   this._ins({ type: 'const', value: 'Rand', label: 'Rand' }); return;
          case 'EXP':   this._ins({ type: 'const', value: 'pi', label: 'π' }); return;
          case 'EQ':    this._evaluate(true); return;
        }
        return;
      }

      // Navigation & Editing
      if (keyId === 'LEFT') {
        if (s.result !== null && s.lastExpr) {
          s.expr = s.lastExpr.clone();
          s.expr.moveToEnd();
          s.result = null; s.lastExpr = null; s.multiResults = null;
          return;
        }
        s.expr.moveLeft(); return;
      }
      if (keyId === 'RIGHT') {
        if (s.result !== null && s.lastExpr) {
          s.expr = s.lastExpr.clone();
          s.expr.moveToStart();
          s.result = null; s.lastExpr = null; s.multiResults = null;
          return;
        }
        s.expr.moveRight(); return;
      }
      if (keyId === 'UP') {
        if (s.result !== null || s.expr.isEmpty()) {
          this._replayStep(-1); return;
        }
        s.expr.moveUp(); return;
      }
      if (keyId === 'DOWN') {
        if (s.result !== null || s.replayIdx >= 0) {
          this._replayStep(1); return;
        }
        s.expr.moveDown(); return;
      }
      if (keyId === 'DEL') {
        if (s.result !== null && s.lastExpr) {
          s.expr = s.lastExpr.clone();
          s.result = null; s.lastExpr = null;
          return;
        }
        if (io === 'LINE' && !s.insertMode) s.expr.deleteAt();
        else s.expr.deleteBack();
        return;
      }

      // Digits 0..9
      if (/^N[0-9]$/.test(keyId)) {
        const d = keyId[1];
        this._ins({ type: 'digit', value: d, label: d });
        return;
      }

      // Primary Keys
      switch (keyId) {
        case 'DOT':    this._ins({ type: 'dot', value: '.', label: '.' }); break;
        case 'EXP':    this._ins({ type: 'exp', value: 'E', label: '×10' }); break;
        case 'ADD':    this._ins({ type: 'op', value: '+', label: '+' }, true); break;
        case 'SUB':    this._ins({ type: 'op', value: '-', label: '−' }, true); break;
        case 'MUL':    this._ins({ type: 'op', value: '×', label: '×' }, true); break;
        case 'DIV':    this._ins({ type: 'op', value: '÷', label: '÷' }, true); break;
        case 'NEG':    this._ins({ type: 'neg', value: '-', label: '−' }); break;
        case 'DMS':    this._ins({ type: 'postfix', value: 'dms', label: '°' }, true); break;
        case 'LPAREN': this._ins({ type: 'lparen', value: '(', label: '(' }); break;
        case 'RPAREN': this._ins({ type: 'rparen', value: ')', label: ')' }); break;
        case 'ANS':    this._ins({ type: 'var', value: 'Ans', label: 'Ans' }); break;
        case 'INV':    this._ins({ type: 'postfix', value: 'inv', label: '⁻¹' }, true); break;
        case 'SQR':    this._ins({ type: 'postfix', value: 'sqr', label: '²' }, true); break;
        case 'FRAC':
          if (io === 'MATHS') this._insTpl('frac');
          else this._ins({ type: 'linFrac', value: '_|', label: '⌟' }, true);
          break;
        case 'SQRT':
          if (io === 'MATHS') this._insTpl('sqrt', 'body');
          else this._insFn('sqrt', '√(');
          break;
        case 'POW':
          if (io === 'MATHS') this._insTpl('pow', 'exp');
          else this._ins({ type: 'linPow', value: '^', label: '^(' }, true);
          break;
        case 'INT':
          if (io === 'MATHS') this._insTpl('integral', 'expr');
          else this._insFn('int', '∫(');
          break;
        case 'ABS':
          if (io === 'MATHS') this._insTpl('abs', 'body');
          else this._insFn('abs', 'Abs(');
          break;
        case 'LOG':    this._insFn('log', 'log('); break;
        case 'LN':     this._insFn('ln', 'ln('); break;
        case 'SIN':    this._insFn('sin', 'sin('); break;
        case 'COS':    this._insFn('cos', 'cos('); break;
        case 'TAN':    this._insFn('tan', 'tan('); break;
        case 'MPLUS':  this._doMAddSub(false); break;
        case 'CALC':   this._startCalc(); break;
        case 'EQ':     this._evaluate(false); break;
      }
    }

    // ---- Evaluation ----
    _evaluate(forceApprox) {
      const s = this.state;
      // In TABLE mode, pressing = starts parameter prompt Start? / End? / Step?
      if (s.mode === 'TABLE') {
        if (s.expr.isEmpty()) return;
        s.table.expr = s.expr.clone();
        s.screen = { type: 'TABLE_PARAM', stepIdx: 0, input: s.table.start };
        return;
      }
      if (s.expr.isEmpty()) {
        if (s.lastExpr) {
          s.expr = s.lastExpr.clone();
        } else {
          return;
        }
      }
      const snapshot = s.expr.clone();
      const results = Evaluator.evaluateSeq(s.expr.root, this._ctx());
      if (!results || results.length === 0) return;

      // Apply side effects for each statement (STO, Q…r -> C/D, Pol/Rec -> X/Y)
      for (const r of results) {
        if (r.kind === 'qr') {
          s.vars.C = Evaluator.realVal(r.q, Exact.fromDec(r.q));
          s.vars.D = Evaluator.realVal(r.r, Exact.fromDec(r.r));
        } else if (r.kind === 'pol') {
          s.vars.X = Evaluator.realVal(r.r, Exact.fromDec(r.r));
          s.vars.Y = Evaluator.realVal(r.theta, Exact.fromDec(r.theta));
        } else if (r.kind === 'rec') {
          s.vars.X = Evaluator.realVal(r.x, Exact.fromDec(r.x));
          s.vars.Y = Evaluator.realVal(r.y, Exact.fromDec(r.y));
        } else if (r.kind === 'matrix') {
          s.matAns = r.value;
        } else if (r.kind === 'vector') {
          s.vctAns = r.value;
        } else if (r.kind === 'base') {
          s.ansBase = r.value;
          s.baseBlock = 0;
        }
        if (r.stoTarget) {
          if (r.kind === 'real' || r.kind === 'complex') {
            s.vars[r.stoTarget] = r;
          }
        }
      }

      s.lastExpr = snapshot;
      s.multiResults = results.length > 1 ? results : null;
      s.multiIndex = 0;
      const shown = results[0];
      s.result = shown;
      s.resultView = forceApprox ? { forceDecimal: true } : null;

      // Update Ans (except error)
      if (shown.kind === 'real' || shown.kind === 'complex' || shown.kind === 'qr' || shown.kind === 'pol' || shown.kind === 'rec') {
        s.ans = shown.kind === 'complex' ? shown : Evaluator.realVal(shown.dec, shown.exact);
      }

      // If Matrix or Vector result, offer interactive grid preview
      if (shown.kind === 'matrix') {
        s.screen = { type: 'MATX_RESULT', matrix: shown.value, name: 'MatAns', r: 0, c: 0 };
      } else if (shown.kind === 'vector') {
        s.screen = { type: 'VCTR_RESULT', vector: shown.value, name: 'VctAns', i: 0 };
      }

      // Store in Replay history (COMP mode, Manual p.22)
      if (s.mode === 'COMP') {
        s.replay.push({ expr: snapshot, result: shown });
        if (s.replay.length > 30) s.replay.shift();
        s.replayIdx = -1;
      }
      this._save();
    }

    _replayStep(dir) {
      const s = this.state;
      if (!s.replay || s.replay.length === 0) return;
      if (s.replayIdx === -1) {
        s.replayIdx = dir < 0 ? s.replay.length - 1 : 0;
      } else {
        s.replayIdx = (s.replayIdx + dir + s.replay.length) % s.replay.length;
      }
      const item = s.replay[s.replayIdx];
      s.lastExpr = item.expr.clone();
      s.result = item.result;
      s.resultView = null;
      s.multiResults = null;
    }

    // ---- Memory: STO / RCL / M+ / M- ----
    _doStore(varName) {
      const s = this.state;
      let val = null;
      if (s.result && (s.result.kind === 'real' || s.result.kind === 'complex')) {
        val = s.result;
      } else if (!s.expr.isEmpty()) {
        const res = Evaluator.evaluateSeq(s.expr.root, this._ctx());
        val = res[res.length - 1];
        s.lastExpr = s.expr.clone();
        s.result = val;
        s.resultView = null;
      } else {
        val = s.ans;
      }
      if (val && (val.kind === 'real' || val.kind === 'complex')) {
        s.vars[varName] = val;
        s.ans = val;
        this._save();
      }
    }

    _doRecall(varName) {
      const s = this.state;
      const v = s.vars[varName] || Evaluator.realVal(Dec.ZERO, Exact.ZERO);
      s.lastExpr = new ExprTree([{ type: 'var', value: varName, label: varName }]);
      s.result = v;
      s.resultView = null;
      s.expr.clear();
    }

    _doMAddSub(isSub) {
      const s = this.state;
      let val = s.result;
      if (!s.expr.isEmpty()) {
        const res = Evaluator.evaluateSeq(s.expr.root, this._ctx());
        val = res[res.length - 1];
        s.lastExpr = s.expr.clone();
        s.result = val;
        s.resultView = null;
      }
      if (!val || val.kind !== 'real') return;
      const curM = s.vars.M || Evaluator.realVal(Dec.ZERO, Exact.ZERO);
      const nextDec = isSub ? curM.dec.sub(val.dec).checkRange().norm18() : curM.dec.add(val.dec).checkRange().norm18();
      const nextEx = (curM.exact && val.exact) ? (isSub ? Exact.sub(curM.exact, val.exact) : Exact.add(curM.exact, val.exact)) : null;
      s.vars.M = Evaluator.realVal(nextDec, nextEx);
      s.ans = val;
      this._save();
    }

    // ---- Post-Result Transformations ----
    _toggleFD() {
      const s = this.state;
      if (!s.result || (s.result.kind !== 'real' && s.result.kind !== 'complex' && s.result.kind !== 'dms')) return;
      if (s.result.kind === 'dms') {
        s.result = Evaluator.realVal(s.result.dec, s.result.exact);
        s.resultView = { forceDecimal: true };
        return;
      }
      s.resultView = s.resultView || {};
      s.resultView.forceDecimal = !s.resultView.forceDecimal;
      delete s.resultView.engShift;
    }

    _toggleMixedImproper() {
      const s = this.state;
      if (!s.result || s.result.kind !== 'real') return;
      s.resultView = s.resultView || {};
      const cur = s.resultView.fracFmt || s.settings.fracFmt;
      s.resultView.fracFmt = cur === 'DC' ? 'ABC' : 'DC';
      s.resultView.forceDecimal = false;
    }

    _shiftEng(delta) {
      const s = this.state;
      if (!s.result || s.result.kind !== 'real') return;
      s.resultView = s.resultView || {};
      if (typeof s.resultView.engShift !== 'number') {
        // First ENG press snaps to base engineering exponent (shift = 0)
        // First ◄ENG press snaps to base engineering exponent + 3? No, Canon snaps to base (0).
        s.resultView.engShift = 0;
      } else {
        // On Canon F-789SGA: ENG lowers exponent by 3 (e.g. -3 -> -6); ◄ENG raises by 3 (-6 -> -3)
        s.resultView.engShift -= delta;
      }
    }

    _toggleDMS() {
      const s = this.state;
      if (!s.result) return;
      if (s.result.kind === 'dms') {
        s.result = Evaluator.realVal(s.result.dec, s.result.exact);
        s.resultView = { forceDecimal: true };
      } else if (s.result.kind === 'real') {
        s.result = { kind: 'dms', dec: s.result.dec, exact: s.result.exact };
      }
    }

    _doPFact() {
      const s = this.state;
      if (!s.result) return;
      if (s.result.kind === 'pfact') {
        s.result = Evaluator.realVal(Dec.fromInt(s.result.pf.original), Exact.rat(s.result.pf.original, 1n));
        return;
      }
      if (s.result.kind !== 'real') {
        throw new CalcError('Math ERROR', 'PFact requires positive integer');
      }
      const pf = NumTheory.pfact(s.result.dec);
      s.result = { kind: 'pfact', pf, dec: Dec.fromInt(pf.original) };
    }

    _switchBase(nextBase) {
      const s = this.state;
      s.base = nextBase;
      s.baseBlock = 0;
      if (s.result && s.result.kind === 'base') {
        s.result = { kind: 'base', value: s.result.value, base: nextBase };
      }
    }

    // ---- CALC & SOLVE Entry ----
    _startCalc() {
      const s = this.state;
      if (s.mode !== 'COMP' && s.mode !== 'CPLX') return;
      const exprTree = !s.expr.isEmpty() ? s.expr.clone() : s.lastCalcExpr;
      if (!exprTree || exprTree.isEmpty()) return;
      s.lastCalcExpr = exprTree;
      // Strip optional `Y=` LHS for display & evaluation
      let seq = exprTree.root;
      let eqIdx = seq.findIndex(n => n.type === 'eq');
      let evalSeq = eqIdx >= 0 ? seq.slice(eqIdx + 1) : seq;
      const vars = CalcSolve.extractVars(evalSeq);
      if (vars.length === 0) {
        s.expr = exprTree.clone();
        this._evaluate(false);
        return;
      }
      const first = vars[0];
      const curVal = s.vars[first] ? s.vars[first].dec.toPlainString(10) : '0';
      s.screen = { type: 'CALC_PROMPT', exprTree, evalSeq, vars, idx: 0, input: curVal, fresh: true };
    }

    _startSolve() {
      const s = this.state;
      if (s.mode !== 'COMP') throw new CalcError('Syntax ERROR', 'SOLVE only in COMP mode');
      const exprTree = !s.expr.isEmpty() ? s.expr.clone() : s.lastExpr;
      if (!exprTree || exprTree.isEmpty()) return;
      const parsed = CalcSolve.parseSolveInput(exprTree.root);
      s.lastSolveParsed = parsed;
      const promptVars = parsed.otherVars.concat([parsed.targetVar]);
      const first = promptVars[0];
      const curVal = s.vars[first] ? s.vars[first].dec.toPlainString(10) : '0';
      s.screen = {
        type: 'SOLVE_PROMPT',
        exprTree,
        parsed,
        promptVars,
        idx: 0,
        input: curVal,
        fresh: true
      };
    }

    _handleError(err) {
      const s = this.state;
      const type = (err instanceof CalcError) ? err.type : 'Math ERROR';
      s.screen = {
        type: 'ERROR',
        errorType: type,
        message: err.message || type,
        tokenIndex: (err instanceof CalcError) ? err.tokenIndex : null
      };
    }

    // ---- Modal Screen Key Handling ----
    _handleScreenKey(keyId) {
      const s = this.state;
      const sc = s.screen;

      // ERROR screen
      if (sc.type === 'ERROR') {
        if (keyId === 'CA') { s.screen = null; s.expr.clear(); s.result = null; return true; }
        if (keyId === 'LEFT' || keyId === 'RIGHT') {
          const idx = sc.tokenIndex;
          s.screen = null;
          s.result = null;
          if (typeof idx === 'number' && idx >= 0 && idx <= s.expr.root.length) {
            s.expr.path = [];
            s.expr.index = idx;
          }
          return true;
        }
        return true;
      }

      // Generic paged menus (MODE, SETUP, APPS, HYP, DRG, CLR, STAT_TYPE, STAT_SUB)
      if (['MODE','SETUP','APPS','HYP','DRG','CLR','STAT_TYPE','STAT_SUB'].includes(sc.type)) {
        const menu = this._getMenuForScreen(sc);
        if (keyId === 'CA' || keyId === 'APPS' || keyId === 'MODE') {
          if (keyId === 'MODE' && sc.type !== 'MODE') { s.screen = { type: 'MODE', page: 0 }; return true; }
          s.screen = null;
          return true;
        }
        if (keyId === 'DOWN' && menu.pages.length > 1) {
          sc.page = (sc.page + 1) % menu.pages.length; return true;
        }
        if (keyId === 'UP' && menu.pages.length > 1) {
          sc.page = (sc.page - 1 + menu.pages.length) % menu.pages.length; return true;
        }
        if (/^N[1-9]$/.test(keyId)) {
          const item = menu.pages[sc.page].find(it => it.key === keyId[1]);
          if (item) { this._execMenuAction(item.action); return true; }
        }
        return true;
      }

      // SETUP sub-prompts (Fix 0~9?, Sci 0~9?, Norm 1~2?, CPLX, STAT, DISP)
      if (sc.type === 'SETUP_SUB') {
        if (keyId === 'CA') { s.screen = null; return true; }
        if (/^N[0-9]$/.test(keyId)) {
          const n = parseInt(keyId[1], 10);
          if (sc.sub === 'FIX') { s.settings.numFmt = 'FIX'; s.settings.numDigits = n; s.screen = null; this._save(); return true; }
          if (sc.sub === 'SCI') { s.settings.numFmt = 'SCI'; s.settings.numDigits = n; s.screen = null; this._save(); return true; }
          if (sc.sub === 'NORM' && (n === 1 || n === 2)) { s.settings.numFmt = n === 1 ? 'NORM1' : 'NORM2'; s.screen = null; this._save(); return true; }
          if (sc.sub === 'CPLX' && (n === 1 || n === 2)) { s.settings.cplxFmt = n === 1 ? 'ABI' : 'POLAR'; s.screen = null; this._save(); return true; }
          if (sc.sub === 'STAT' && (n === 1 || n === 2)) { s.settings.statFreq = n === 1; s.screen = null; this._save(); return true; }
          if (sc.sub === 'DISP' && (n === 1 || n === 2)) { s.settings.decimalChar = n === 1 ? 'DOT' : 'COMMA'; s.screen = null; this._save(); return true; }
        }
        return true;
      }

      // CONTRAST adjustment (Manual p.3)
      if (sc.type === 'CONTRAST') {
        if (keyId === 'LEFT')  { s.settings.contrast = Math.max(1, s.settings.contrast - 1); this._save(); return true; }
        if (keyId === 'RIGHT') { s.settings.contrast = Math.min(15, s.settings.contrast + 1); this._save(); return true; }
        if (keyId === 'CA' || keyId === 'EQ') { s.screen = null; return true; }
        return true;
      }

      // CLR confirmation
      if (sc.type === 'CLR_CONFIRM') {
        if (keyId === 'EQ') {
          if (sc.target === 'SETUP') Storage.resetSetup(s);
          else if (sc.target === 'MCL') Storage.resetMemory(s);
          else if (sc.target === 'ALL') Storage.resetAll(s);
          s.screen = null;
          return true;
        }
        if (keyId === 'CA') { s.screen = null; return true; }
        return true;
      }

      // C-VALUE (79 scientific constants browser, Manual p.23)
      if (sc.type === 'CVALUE') {
        const perPage = 5;
        const maxPage = Math.ceil(CONSTANTS.length / perPage) - 1;
        if (keyId === 'CA' || keyId === 'CONVT') { s.screen = null; return true; }
        if (keyId === 'DOWN') { sc.page = (sc.page + 1) % (maxPage + 1); sc.cursor = 0; sc.numActive = false; sc.numBuf = ''; return true; }
        if (keyId === 'UP')   { sc.page = (sc.page - 1 + maxPage + 1) % (maxPage + 1); sc.cursor = 0; sc.numActive = false; sc.numBuf = ''; return true; }
        if (keyId === 'RIGHT') {
          sc.numActive = false; sc.numBuf = '';
          const count = Math.min(perPage, CONSTANTS.length - sc.page * perPage);
          sc.cursor = (sc.cursor + 1) % count;
          return true;
        }
        if (keyId === 'LEFT') {
          sc.numActive = false; sc.numBuf = '';
          const count = Math.min(perPage, CONSTANTS.length - sc.page * perPage);
          sc.cursor = (sc.cursor - 1 + count) % count;
          return true;
        }
        if (/^N[0-9]$/.test(keyId)) {
          sc.numActive = true;
          sc.numBuf = (sc.numBuf + keyId[1]).slice(-2);
          const no = parseInt(sc.numBuf, 10);
          if (no >= 1 && no <= CONSTANTS.length) {
            sc.page = Math.floor((no - 1) / perPage);
            sc.cursor = (no - 1) % perPage;
          }
          return true;
        }
        if (keyId === 'EQ') {
          let c = null;
          if (sc.numActive && sc.numBuf) {
            const no = parseInt(sc.numBuf, 10);
            c = CONSTANTS[no - 1];
          } else {
            c = CONSTANTS[sc.page * perPage + sc.cursor];
          }
          if (c) {
            s.screen = null;
            this._ins({ type: 'const', constNo: c.no, label: c.sym, bytes: 2 });
          }
          return true;
        }
        return true;
      }

      // CONVT (172 Metric Conversions, 8 pages, 36 symbols, Manual p.27-28)
      if (sc.type === 'CONVT') {
        const cats = CONVERSIONS.CATEGORIES;
        if (keyId === 'CA' || keyId === 'CONVT') { s.screen = null; return true; }
        if (keyId === 'DOWN') { sc.page = (sc.page + 1) % cats.length; sc.cursor = 0; return true; }
        if (keyId === 'UP')   { sc.page = (sc.page - 1 + cats.length) % cats.length; sc.cursor = 0; return true; }
        const units = cats[sc.page].units;
        if (keyId === 'RIGHT') { sc.cursor = (sc.cursor + 1) % units.length; return true; }
        if (keyId === 'LEFT')  { sc.cursor = (sc.cursor - 1 + units.length) % units.length; return true; }
        if (keyId === 'EQ') {
          const picked = units[sc.cursor];
          if (sc.fromUnit === null) {
            sc.fromUnit = picked;
            sc.fromCat = sc.page;
            return true;
          }
          // Completed conversion pair (from -> to)
          const fromU = sc.fromUnit;
          const catIdx = sc.fromCat;
          s.screen = null;
          this._prepareForInput(true);
          this._ins({
            type: 'conv',
            catIdx,
            fromId: fromU.id,
            toId: picked.id,
            label: `${fromU.label}▶${picked.label}`,
            bytes: 3
          }, true);
          return true;
        }
        return true;
      }

      // EQN menu, input, results
      if (sc.type === 'EQN_INPUT') {
        return this._handleEqnInput(keyId, sc);
      }
      if (sc.type === 'EQN_RESULT') {
        if (keyId === 'CA') { s.screen = { type: 'EQN_INPUT', input: '', fresh: true, row: 0, col: 0 }; return true; }
        if (keyId === 'DOWN' || keyId === 'EQ') { s.eqn.idx = (s.eqn.idx + 1) % s.eqn.solutions.length; return true; }
        if (keyId === 'UP') { s.eqn.idx = (s.eqn.idx - 1 + s.eqn.solutions.length) % s.eqn.solutions.length; return true; }
        return true;
      }

      // STAT data grid
      if (sc.type === 'STAT_DATA') {
        return this._handleStatData(keyId, sc);
      }

      // MATX / VCTR screens
      if (sc.type === 'MATX_PICK') return this._handleMatxPick(keyId, sc);
      if (sc.type === 'MATX_DIM')  return this._handleMatxDim(keyId, sc);
      if (sc.type === 'MATX_DATA') return this._handleMatxData(keyId, sc);
      if (sc.type === 'MATX_RESULT') {
        if (keyId === 'CA') { s.screen = null; return true; }
        if (keyId === 'RIGHT') { sc.c = Math.min(sc.matrix.cols - 1, sc.c + 1); return true; }
        if (keyId === 'LEFT')  { sc.c = Math.max(0, sc.c - 1); return true; }
        if (keyId === 'DOWN')  { sc.r = Math.min(sc.matrix.rows - 1, sc.r + 1); return true; }
        if (keyId === 'UP')    { sc.r = Math.max(0, sc.r - 1); return true; }
        if (keyId === 'APPS')  { s.screen = { type: 'APPS', page: 0 }; return true; }
        return true;
      }

      if (sc.type === 'VCTR_PICK') return this._handleVctrPick(keyId, sc);
      if (sc.type === 'VCTR_DIM')  return this._handleVctrDim(keyId, sc);
      if (sc.type === 'VCTR_DATA') return this._handleVctrData(keyId, sc);
      if (sc.type === 'VCTR_RESULT') {
        if (keyId === 'CA') { s.screen = null; return true; }
        if (keyId === 'RIGHT' || keyId === 'DOWN') { sc.i = Math.min(sc.vector.dim - 1, sc.i + 1); return true; }
        if (keyId === 'LEFT' || keyId === 'UP')    { sc.i = Math.max(0, sc.i - 1); return true; }
        if (keyId === 'APPS') { s.screen = { type: 'APPS', page: 0 }; return true; }
        return true;
      }

      // TABLE parameter prompts & result table
      if (sc.type === 'TABLE_PARAM') return this._handleTableParam(keyId, sc);
      if (sc.type === 'TABLE_RESULT') {
        if (keyId === 'CA') { s.screen = null; return true; }
        if (keyId === 'DOWN') { s.table.cursor = Math.min(s.table.rows.length - 1, s.table.cursor + 1); return true; }
        if (keyId === 'UP')   { s.table.cursor = Math.max(0, s.table.cursor - 1); return true; }
        return true;
      }

      // CALC prompt
      if (sc.type === 'CALC_PROMPT') return this._handleCalcPrompt(keyId, sc);
      // SOLVE prompt / continue / result
      if (sc.type === 'SOLVE_PROMPT') return this._handleSolvePrompt(keyId, sc);
      if (sc.type === 'SOLVE_CONTINUE') {
        if (keyId === 'EQ') {
          const res = CalcSolve.solve(sc.parsed, sc.lastRoot, this._ctx(), 80);
          if (res.converged) {
            s.vars[res.targetVar] = Evaluator.realVal(res.root, Exact.fromDec(res.root));
            s.ans = s.vars[res.targetVar];
            s.screen = { type: 'SOLVE_RESULT', targetVar: res.targetVar, root: res.root, residual: res.residual };
          } else if (res.needsContinue) {
            sc.lastRoot = res.root;
          } else {
            s.screen = { type: 'ERROR', errorType: "Can't Solve", message: "Can't Solve" };
          }
          return true;
        }
        if (keyId === 'CA') { s.screen = null; return true; }
        return true;
      }
      if (sc.type === 'SOLVE_RESULT') {
        if (keyId === 'CA' || keyId === 'EQ') {
          s.result = Evaluator.realVal(sc.root, Exact.fromDec(sc.root));
          s.lastExpr = sc.exprTree || null;
          s.screen = null;
          this._save();
          return true;
        }
        return true;
      }

      return false;
    }

    _getMenuForScreen(sc) {
      if (sc.type === 'MODE') return Menus.MODE_MENU;
      if (sc.type === 'SETUP') return Menus.SETUP_MENU;
      if (sc.type === 'APPS') return Menus.getAppsMenu(this.state);
      if (sc.type === 'HYP') return Menus.HYP_MENU;
      if (sc.type === 'DRG') return Menus.DRG_MENU;
      if (sc.type === 'CLR') return Menus.CLR_MENU;
      if (sc.type === 'STAT_TYPE') return Menus.STAT_TYPE_MENU;
      if (sc.type === 'STAT_SUB') return Menus.getStatSubMenu(sc.sub, this.state.stat);
      return { pages: [[]] };
    }

    _execMenuAction(act) {
      const s = this.state;
      switch (act.type) {
        case 'setMode':
          s.mode = act.mode;
          s.expr.clear(); s.lastExpr = null; s.result = null; s.multiResults = null;
          s.replay = []; s.replayIdx = -1;
          s.screen = null;
          if (act.mode === 'STAT') s.screen = { type: 'STAT_TYPE', page: 0 };
          else if (act.mode === 'EQN') s.screen = { type: 'APPS', page: 0 };
          else if (act.mode === 'MATX') s.screen = { type: 'MATX_PICK', op: 'DIM' };
          else if (act.mode === 'VCTR') s.screen = { type: 'VCTR_PICK', op: 'DIM' };
          else if (act.mode === 'BASE') { s.base = 'DEC'; s.baseBlock = 0; }
          this._save();
          break;
        case 'setup':
          s.settings[act.prop] = act.val;
          s.screen = null;
          this._save();
          break;
        case 'setupSub':
          s.screen = { type: 'SETUP_SUB', sub: act.sub };
          break;
        case 'contrast':
          s.screen = { type: 'CONTRAST' };
          break;
        case 'clrConfirm':
          s.screen = { type: 'CLR_CONFIRM', target: act.target };
          break;
        case 'insertFn':
          s.screen = null;
          this._insFn(act.fn, act.label);
          break;
        case 'insertAtom':
          s.screen = null;
          this._ins(act.atom);
          break;
        case 'insertCalc':
          s.screen = null;
          if (State.effectiveIoMode(s) === 'MATHS') this._insTpl(act.tpl, 'expr');
          else this._insFn(act.fn, act.label);
          break;
        case 'statType':
          s.screen = { type: 'STAT_TYPE', page: 0 };
          break;
        case 'statSetType':
          s.stat = StatMode.createStatState(act.typeNum);
          s.screen = { type: 'STAT_DATA', row: 0, col: 0, input: '', editing: false };
          this._save();
          break;
        case 'statData':
          s.screen = { type: 'STAT_DATA', row: 0, col: 0, input: '', editing: false };
          break;
        case 'statSub':
          s.screen = { type: 'STAT_SUB', sub: act.sub, page: 0 };
          break;
        case 'statEdit':
          if (act.op === 'DELA') { s.stat.rows = []; this._save(); }
          s.screen = { type: 'STAT_DATA', row: 0, col: 0, input: '', editing: false };
          break;
        case 'statT': {
          s.screen = null;
          if (s.result && s.result.kind === 'real') {
            const tv = StatMode.tVariate(s.stat, s.result.dec);
            s.result = Evaluator.realVal(tv, null);
            s.ans = s.result;
          } else if (!s.expr.isEmpty()) {
            const v = Evaluator.evaluateSeq(s.expr.root, this._ctx())[0];
            if (v && v.kind === 'real') {
              const tv = StatMode.tVariate(s.stat, v.dec);
              s.lastExpr = s.expr.clone();
              s.result = Evaluator.realVal(tv, null);
              s.ans = s.result;
            }
          }
          break;
        }
        case 'eqnSelect': {
          const info = EqnMode.EQN_TYPES[act.typeNum];
          const coeffs = [];
          for (let r = 0; r < info.rows; r++) coeffs.push(new Array(info.cols).fill(Dec.ZERO));
          s.eqn = { typeNum: act.typeNum, info, coeffs, solutions: [], idx: 0 };
          s.screen = { type: 'EQN_INPUT', row: 0, col: 0, input: '', editing: false };
          break;
        }
        case 'matxPick':
          s.screen = { type: 'MATX_PICK', op: act.op };
          break;
        case 'vctrPick':
          s.screen = { type: 'VCTR_PICK', op: act.op };
          break;
      }
    }

    // ---- Helper for simple numeric text editing in cells/prompts ----
    _editSimpleInput(keyId, curStr, fresh) {
      if (keyId === 'DEL') return { str: fresh ? '' : curStr.slice(0, -1), fresh: false, changed: true };
      if (/^N[0-9]$/.test(keyId)) return { str: (fresh ? '' : curStr) + keyId[1], fresh: false, changed: true };
      if (keyId === 'DOT') return { str: (fresh ? '' : curStr) + '.', fresh: false, changed: true };
      if (keyId === 'NEG' || keyId === 'SUB') return { str: (fresh ? '' : curStr) + '-', fresh: false, changed: true };
      if (keyId === 'EXP') return { str: (fresh ? '' : curStr) + 'e', fresh: false, changed: true };
      return { str: curStr, fresh, changed: false };
    }

    _parseSimpleDec(str) {
      if (!str || str === '-' || str === '.') return Dec.ZERO;
      return Dec.fromString(str);
    }

    // ---- EQN Input ----
    _handleEqnInput(keyId, sc) {
      const s = this.state;
      const eq = s.eqn;
      const ed = this._editSimpleInput(keyId, sc.input, !sc.editing);
      if (ed.changed) { sc.input = ed.str; sc.editing = true; return true; }
      if (keyId === 'EQ') {
        if (sc.editing) {
          eq.coeffs[sc.row][sc.col] = this._parseSimpleDec(sc.input);
          sc.input = ''; sc.editing = false;
        }
        // Advance cell
        if (sc.col + 1 < eq.info.cols) sc.col++;
        else if (sc.row + 1 < eq.info.rows) { sc.row++; sc.col = 0; }
        else {
          // Solve!
          try {
            if (eq.typeNum <= 3) eq.solutions = EqnMode.solveLinear(eq.coeffs);
            else eq.solutions = EqnMode.solvePolynomial(eq.coeffs[0]);
            eq.idx = 0;
            s.screen = { type: 'EQN_RESULT' };
          } catch (e) { this._handleError(e); }
        }
        return true;
      }
      if (keyId === 'RIGHT' && sc.col + 1 < eq.info.cols) { sc.col++; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'LEFT'  && sc.col > 0) { sc.col--; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'DOWN'  && sc.row + 1 < eq.info.rows) { sc.row++; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'UP'    && sc.row > 0) { sc.row--; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'CA')   { s.screen = { type: 'APPS', page: 0 }; return true; }
      if (keyId === 'APPS') { s.screen = { type: 'APPS', page: 0 }; return true; }
      return true;
    }

    // ---- STAT Data Editor ----
    _handleStatData(keyId, sc) {
      const s = this.state;
      const st = s.stat;
      const maxCols = 1 + (st.is2Var ? 1 : 0) + (s.settings.statFreq ? 1 : 0);
      const ed = this._editSimpleInput(keyId, sc.input, !sc.editing);
      if (ed.changed) { sc.input = ed.str; sc.editing = true; return true; }
      if (keyId === 'EQ') {
        if (sc.editing) {
          const val = this._parseSimpleDec(sc.input);
          while (st.rows.length <= sc.row) {
            if (st.rows.length >= StatMode.maxRows(st.type, s.settings.statFreq)) {
              this._handleError(new CalcError('Insufficient MEM', 'STAT table full'));
              return true;
            }
            st.rows.push({ x: Dec.ZERO, y: Dec.ZERO, freq: Dec.ONE });
          }
          if (sc.col === 0) st.rows[sc.row].x = val;
          else if (sc.col === 1 && st.is2Var) st.rows[sc.row].y = val;
          else st.rows[sc.row].freq = val;
          sc.input = ''; sc.editing = false;
          this._save();
        }
        sc.row = Math.min(StatMode.maxRows(st.type, s.settings.statFreq) - 1, sc.row + 1);
        return true;
      }
      if (keyId === 'DEL' && !sc.editing && sc.row < st.rows.length) {
        st.rows.splice(sc.row, 1); this._save(); return true;
      }
      if (keyId === 'RIGHT' && sc.col + 1 < maxCols) { sc.col++; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'LEFT'  && sc.col > 0) { sc.col--; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'DOWN'  && sc.row < st.rows.length) { sc.row++; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'UP'    && sc.row > 0) { sc.row--; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'CA')   { s.screen = null; return true; }
      if (keyId === 'APPS') { s.screen = { type: 'APPS', page: 0 }; return true; }
      return true;
    }

    // ---- MATX Pick / Dim / Data ----
    _handleMatxPick(keyId, sc) {
      const s = this.state;
      if (keyId === 'CA') { s.screen = null; return true; }
      const map = { N1:'MatA', N2:'MatB', N3:'MatC', N4:'MatD' };
      if (map[keyId]) {
        const name = map[keyId];
        if (sc.op === 'DIM') {
          s.screen = { type: 'MATX_DIM', name, step: 'ROWS' };
        } else {
          if (!s.mats[name]) s.mats[name] = MatrixMode.create(2, 2);
          s.screen = { type: 'MATX_DATA', name, r: 0, c: 0, input: '', editing: false };
        }
        return true;
      }
      return true;
    }
    _handleMatxDim(keyId, sc) {
      const s = this.state;
      if (keyId === 'CA') { s.screen = null; return true; }
      if (/^N[1-4]$/.test(keyId)) {
        const n = parseInt(keyId[1], 10);
        if (sc.step === 'ROWS') { sc.rows = n; sc.step = 'COLS'; return true; }
        s.mats[sc.name] = MatrixMode.create(sc.rows, n);
        this._save();
        s.screen = { type: 'MATX_DATA', name: sc.name, r: 0, c: 0, input: '', editing: false };
        return true;
      }
      return true;
    }
    _handleMatxData(keyId, sc) {
      const s = this.state;
      const m = s.mats[sc.name];
      const ed = this._editSimpleInput(keyId, sc.input, !sc.editing);
      if (ed.changed) { sc.input = ed.str; sc.editing = true; return true; }
      if (keyId === 'EQ') {
        if (sc.editing) {
          m.data[sc.r][sc.c] = this._parseSimpleDec(sc.input);
          sc.input = ''; sc.editing = false; this._save();
        }
        if (sc.c + 1 < m.cols) sc.c++;
        else if (sc.r + 1 < m.rows) { sc.r++; sc.c = 0; }
        return true;
      }
      if (keyId === 'RIGHT' && sc.c + 1 < m.cols) { sc.c++; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'LEFT'  && sc.c > 0) { sc.c--; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'DOWN'  && sc.r + 1 < m.rows) { sc.r++; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'UP'    && sc.r > 0) { sc.r--; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'CA')   { s.screen = null; return true; }
      if (keyId === 'APPS') { s.screen = { type: 'APPS', page: 0 }; return true; }
      return true;
    }

    // ---- VCTR Pick / Dim / Data ----
    _handleVctrPick(keyId, sc) {
      const s = this.state;
      if (keyId === 'CA') { s.screen = null; return true; }
      const map = { N1:'VctA', N2:'VctB', N3:'VctC', N4:'VctD' };
      if (map[keyId]) {
        const name = map[keyId];
        if (sc.op === 'DIM') {
          s.screen = { type: 'VCTR_DIM', name };
        } else {
          if (!s.vcts[name]) s.vcts[name] = VectorMode.create(3);
          s.screen = { type: 'VCTR_DATA', name, i: 0, input: '', editing: false };
        }
        return true;
      }
      return true;
    }
    _handleVctrDim(keyId, sc) {
      const s = this.state;
      if (keyId === 'CA') { s.screen = null; return true; }
      if (keyId === 'N1' || keyId === 'N2') {
        const dim = keyId === 'N1' ? 3 : 2;
        s.vcts[sc.name] = VectorMode.create(dim);
        this._save();
        s.screen = { type: 'VCTR_DATA', name: sc.name, i: 0, input: '', editing: false };
        return true;
      }
      return true;
    }
    _handleVctrData(keyId, sc) {
      const s = this.state;
      const v = s.vcts[sc.name];
      const ed = this._editSimpleInput(keyId, sc.input, !sc.editing);
      if (ed.changed) { sc.input = ed.str; sc.editing = true; return true; }
      if (keyId === 'EQ') {
        if (sc.editing) {
          v.values[sc.i] = this._parseSimpleDec(sc.input);
          sc.input = ''; sc.editing = false; this._save();
        }
        if (sc.i + 1 < v.dim) sc.i++;
        return true;
      }
      if ((keyId === 'RIGHT' || keyId === 'DOWN') && sc.i + 1 < v.dim) { sc.i++; sc.input=''; sc.editing=false; return true; }
      if ((keyId === 'LEFT' || keyId === 'UP') && sc.i > 0) { sc.i--; sc.input=''; sc.editing=false; return true; }
      if (keyId === 'CA')   { s.screen = null; return true; }
      if (keyId === 'APPS') { s.screen = { type: 'APPS', page: 0 }; return true; }
      return true;
    }

    // ---- TABLE Parameters ----
    _handleTableParam(keyId, sc) {
      const s = this.state;
      if (keyId === 'CA') { s.screen = null; return true; }
      const ed = this._editSimpleInput(keyId, sc.input, sc.fresh);
      if (ed.changed) { sc.input = ed.str; sc.fresh = false; return true; }
      if (keyId === 'EQ') {
        if (sc.stepIdx === 0) {
          s.table.start = sc.input || '1';
          sc.stepIdx = 1; sc.input = s.table.end; sc.fresh = true; return true;
        }
        if (sc.stepIdx === 1) {
          s.table.end = sc.input || '5';
          sc.stepIdx = 2; sc.input = s.table.step; sc.fresh = true; return true;
        }
        s.table.step = sc.input || '1';
        try {
          s.table.rows = TableMode.generate(
            s.table.expr.root,
            Dec.fromString(s.table.start),
            Dec.fromString(s.table.end),
            Dec.fromString(s.table.step),
            this._ctx()
          );
          s.table.cursor = 0;
          s.screen = { type: 'TABLE_RESULT' };
        } catch (e) { this._handleError(e); }
        return true;
      }
      return true;
    }

    // ---- CALC Prompt ----
    _handleCalcPrompt(keyId, sc) {
      const s = this.state;
      if (keyId === 'CA') { s.screen = null; return true; }
      const ed = this._editSimpleInput(keyId, sc.input, sc.fresh);
      if (ed.changed) { sc.input = ed.str; sc.fresh = false; return true; }
      if (keyId === 'EQ') {
        const varName = sc.vars[sc.idx];
        const d = this._parseSimpleDec(sc.input);
        s.vars[varName] = Evaluator.realVal(d, Exact.fromDec(d));
        if (sc.idx + 1 < sc.vars.length) {
          sc.idx++;
          const nxt = sc.vars[sc.idx];
          sc.input = s.vars[nxt] ? s.vars[nxt].dec.toPlainString(10) : '0';
          sc.fresh = true;
        } else {
          try {
            const res = Evaluator.evaluateSeq(sc.evalSeq, this._ctx())[0];
            s.lastExpr = sc.exprTree.clone();
            s.result = res;
            s.resultView = null;
            s.ans = res;
            s.screen = null;
            this._save();
          } catch (e) { this._handleError(e); }
        }
        return true;
      }
      return true;
    }

    // ---- SOLVE Prompt ----
    _handleSolvePrompt(keyId, sc) {
      const s = this.state;
      if (keyId === 'CA') { s.screen = null; return true; }
      const ed = this._editSimpleInput(keyId, sc.input, sc.fresh);
      if (ed.changed) { sc.input = ed.str; sc.fresh = false; return true; }
      if (keyId === 'EQ') {
        const varName = sc.promptVars[sc.idx];
        const d = this._parseSimpleDec(sc.input);
        s.vars[varName] = Evaluator.realVal(d, Exact.fromDec(d));
        if (sc.idx + 1 < sc.promptVars.length) {
          sc.idx++;
          const nxt = sc.promptVars[sc.idx];
          sc.input = s.vars[nxt] ? s.vars[nxt].dec.toPlainString(10) : '0';
          sc.fresh = true;
        } else {
          const guess = d;
          try {
            const res = CalcSolve.solve(sc.parsed, guess, this._ctx(), 60);
            if (res.converged) {
              s.vars[res.targetVar] = Evaluator.realVal(res.root, Exact.fromDec(res.root));
              s.ans = s.vars[res.targetVar];
              s.screen = { type: 'SOLVE_RESULT', exprTree: sc.exprTree, targetVar: res.targetVar, root: res.root, residual: res.residual };
              this._save();
            } else if (res.needsContinue) {
              s.screen = { type: 'SOLVE_CONTINUE', parsed: sc.parsed, lastRoot: res.root };
            } else {
              s.screen = { type: 'ERROR', errorType: "Can't Solve", message: "Can't Solve" };
            }
          } catch (e) { this._handleError(e); }
        }
        return true;
      }
      return true;
    }
  }

  const api = { Controller };
  F789.Controller = Controller;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
